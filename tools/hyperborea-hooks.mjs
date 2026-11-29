// Idempotently wires src/js/hyperborea.js (Hyperborea, beyond Agartha's north gate) into src/js/game.js.
// Runs after the agartha hooks (name order) and anchors on them.
//   node tools/hyperborea-hooks.mjs src/js
import fs from 'fs';
import path from 'path';
const arg = process.argv[2] || 'src/js';
const f = arg.endsWith('.js') ? arg : path.join(arg, 'game.js');
let s = fs.readFileSync(f, 'utf8'); const before = s;
const HOOKS = [
  [["import { makeAgartha } from './agartha.js';"], "\nimport { makeHyperborea } from './hyperborea.js';", 'after', "import { makeHyperborea } from './hyperborea.js';"],
  [['window.__G = {'], "// hyperborea: the land beyond the north wind, reached from Agartha's north gate (src/js/hyperborea.js)\nconst hyperborea = makeHyperborea({ scene, G, P, cat, camera, quests, say, toast, Sfx, addCash, hemi, post, agartha });\n", 'before', 'const hyperborea = makeHyperborea('],
  [['    agartha.update(dt);'], '\n    hyperborea.update(dt);', 'after', 'hyperborea.update(dt);'],
];
let missing = 0;
for (const [anchors, add, where, marker] of HOOKS) {
  if (s.includes(marker)) continue;
  const a = anchors.find((x) => s.includes(x));
  if (!a) { console.error(`game.js: anchor missing: ${JSON.stringify(anchors[0])}`); missing++; continue; }
  s = s.replace(a, where === 'after' ? a + add : where === 'before' ? add + a : add);
}
if (missing) { console.error(`hyperborea-hooks: ${missing} anchor(s) missing; game.js left unchanged`); process.exit(1); }
if (!/window\.__G = \{[^}]*\bhyperborea,/.test(s)) s = s.replace('window.__G = { G, P,', 'window.__G = { G, P, hyperborea,');
if (s !== before) { fs.writeFileSync(f, s); console.log('game.js: hooked (hyperborea)'); } else console.log('already hooked');
