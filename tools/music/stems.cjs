// Per-channel loudness of the town music (solo each channel, offline render): use it to balance a mix.
// Usage: node tools/music/stems.cjs
const esbuild = require('esbuild'), { chromium } = require('playwright');
(async () => {
  const js = esbuild.buildSync({ entryPoints: [__dirname + '/../../src/js/music.js'], bundle: true, write: false, format: 'iife', globalName: 'MU', logLevel: 'silent' }).outputFiles[0].text;
  const b = await chromium.launch(); const p = await b.newPage(); await p.setContent('<html></html>'); await p.addScriptTag({ content: js });
  for (const id of ['day', 'night']) {

    const names = await p.evaluate((id) => Object.keys(MU.PIECES[id].ch), id);
    const out = [];
    for (const solo of names) {
      out.push(solo + ' ' + await p.evaluate(async ([id, solo]) => {
        const sr = 16000, secs = 140, ctx = new OfflineAudioContext(2, sr * secs, sr), e = MU.makeMusicEngine(ctx, ctx.destination, { seed: 1, vol: .33 });
        for (const k in e.pieces[id].ch) if (k !== solo) e.pieces[id].ch[k].node.gain.value = 0;
        const w = { [id]: 1 }; e.pump(0, w);
        for (let t = 0.25; t < secs; t += 0.25) ctx.suspend(t).then(() => { e.pump(t, w); ctx.resume(); });
        const buf = await ctx.startRendering(), L = buf.getChannelData(0); let sq = 0, pk = 0, act = 0;
        for (let i = 0; i < L.length; i++) { sq += L[i] * L[i]; pk = Math.max(pk, Math.abs(L[i])); }
        // rms over active (non silent) 0.5 s blocks
        let blk = sr / 2, asq = 0, an = 0; for (let i = 0; i + blk <= L.length; i += blk) { let s2 = 0; for (let j = i; j < i + blk; j++) s2 += L[j] * L[j]; if (s2 / blk > 1e-7) { asq += s2; an += blk; } }
        return `rms ${Math.sqrt(sq / L.length).toFixed(4)} activeRms ${Math.sqrt(asq / Math.max(1, an)).toFixed(4)} peak ${pk.toFixed(3)}`;
      }, [id, solo]));
    }
    console.log(id + '\n  ' + out.join('\n  '));
  }
  await b.close();
})();
