// Folds a world saved from the dev build's editor into the repo: node tools/world-import.mjs <maple-grove-world.json>
// Splits it into world/terrain.json, world/ground.json and world/edits.json, which build.mjs bakes into every build
// (window.__MG_WORLD) and the QA tool serves as the saved world. The same three files can come from the dev artifact's db
// (collection `world`: docs terrain, ground, edits).
import fs from 'fs';
import path from 'path';
const f = process.argv[2];
if (!f) { console.error('usage: node tools/world-import.mjs <maple-grove-world.json>'); process.exit(1); }
const w = JSON.parse(fs.readFileSync(f, 'utf8'));
fs.mkdirSync('world', { recursive: true });
for (const k of ['terrain', 'ground', 'edits']) {
  if (!w[k]) continue;
  fs.writeFileSync(path.join('world', k + '.json'), JSON.stringify(w[k]) + '\n');
  console.log(`world/${k}.json`, (JSON.stringify(w[k]).length / 1024).toFixed(1), 'KB', w[k].at ? new Date(w[k].at).toISOString() : '');
}
