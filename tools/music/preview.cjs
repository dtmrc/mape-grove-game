// Renders the town music offline (OfflineAudioContext in headless Chromium) and writes stereo WAV previews plus
// loudness numbers. Usage: node tools/music/preview.cjs [seconds=90] [outDir=qa-out/music]
const path = require('path'), fs = require('fs');
const esbuild = require('esbuild');
const { chromium } = require('playwright');
(async () => {
  const secs = +(process.argv[2] || 100), out = process.argv[3] || 'qa-out/music';
  fs.mkdirSync(out, { recursive: true });
  const js = esbuild.buildSync({ entryPoints: [path.join(__dirname, '../../src/js/music.js')], bundle: true, write: false, format: 'iife', globalName: 'MU' }).outputFiles[0].text;
  const b = await chromium.launch(); const p = await b.newPage();
  await p.setContent('<html><body></body></html>'); await p.addScriptTag({ content: js });
  for (const id of ['day', 'night']) {
    const r = await p.evaluate(async ([id, secs]) => {
      const sr = 32000, ctx = new OfflineAudioContext(2, sr * secs, sr);
      const t0 = performance.now(), e = MU.makeMusicEngine(ctx, ctx.destination, { seed: 1, vol: 0.75 * 0.6 });   // music level x Sfx master
      const bankMs = performance.now() - t0, w = { day: id === 'day' ? 1 : 0, night: id === 'night' ? 1 : 0 };
      e.pump(0, w);   // then pump at render time (suspend/resume) so finished voices free their slots like in the game
      for (let t = 0.25; t < secs; t += 0.25) ctx.suspend(t).then(() => { e.pump(t, w); ctx.resume(); });
      const buf = await ctx.startRendering(), L = buf.getChannelData(0), R = buf.getChannelData(1);
      let sq = 0, pk = 0; for (let i = 0; i < L.length; i++) { sq += L[i] * L[i] + R[i] * R[i]; pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i])); }
      const pcm = new Int16Array(L.length * 2); for (let i = 0; i < L.length; i++) { pcm[2 * i] = Math.max(-1, Math.min(1, L[i])) * 32767; pcm[2 * i + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
      let bin = ''; const u8 = new Uint8Array(pcm.buffer); for (let i = 0; i < u8.length; i += 8192) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 8192));
      return { rms: Math.sqrt(sq / L.length / 2), peak: pk, sr, b64: btoa(bin), notes: e.played, dropped: e.dropped, bankMs };
    }, [id, secs]);
    const pcm = Buffer.from(r.b64, 'base64'), h = Buffer.alloc(44);
    h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVE', 8); h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22);
    h.writeUInt32LE(r.sr, 24); h.writeUInt32LE(r.sr * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
    fs.writeFileSync(path.join(out, `${id}.wav`), Buffer.concat([h, pcm]));
    console.log(id.padEnd(6), 'rms', r.rms.toFixed(3), 'peak', r.peak.toFixed(2), 'notes', r.notes, 'dropped', r.dropped, 'bank ms', r.bankMs.toFixed(0));
  }
  await b.close();
})();
