// Idempotently wires src/js/agartha.js (the stone gate in the Hollow Woods and the land of Agartha) into src/js/game.js.
// Runs after the hens hooks (name order) and anchors on them.
//   node tools/agartha-hooks.mjs src/js
import fs from 'fs';
import path from 'path';
const arg = process.argv[2] || 'src/js';
const f = arg.endsWith('.js') ? arg : path.join(arg, 'game.js');
let s = fs.readFileSync(f, 'utf8'); const before = s;
const HOOKS = [
  [["import { makeCave } from './cave.js';"], "\nimport { makeAgartha } from './agartha.js';", 'after', "import { makeAgartha } from './agartha.js';"],
  [['window.__G = {'], "// agartha: the stone gate in the Hollow Woods and the world inside the world (src/js/agartha.js)\nconst agartha = makeAgartha({ scene, G, P, cat, camera, quests, say, toast, Sfx, addCash, hemi, post, camTurn: (d) => { camYaw += d; return camYaw; } });\n", 'before', 'const agartha = makeAgartha('],
  [['    cave.update(dt);'], '\n    agartha.update(dt);', 'after', 'agartha.update(dt);'],
];
let missing = 0;
for (const [anchors, add, where, marker] of HOOKS) {
  if (s.includes(marker)) continue;
  const a = anchors.find((x) => s.includes(x));
  if (!a) { console.error(`game.js: anchor missing: ${JSON.stringify(anchors[0])}`); missing++; continue; }
  s = s.replace(a, where === 'after' ? a + add : where === 'before' ? add + a : add);
}
if (missing) { console.error(`agartha-hooks: ${missing} anchor(s) missing; game.js left unchanged`); process.exit(1); }
if (!/window\.__G = \{[^}]*\bagartha,/.test(s)) s = s.replace('window.__G = { G, P,', 'window.__G = { G, P, agartha,');
if (s !== before) { fs.writeFileSync(f, s); console.log('game.js: hooked (agartha)'); } else console.log('already hooked');
