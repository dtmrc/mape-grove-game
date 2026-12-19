// Bundles src/ (game code + three.js) into one self-contained dist/index.html.
// Usage: npm install && node build.mjs
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { build } from 'esbuild';

const root = path.dirname(fileURLToPath(import.meta.url));
const src = (p) => path.join(root, 'src', p);

const out = await build({
  entryPoints: [src('js/game.js')], bundle: true, minify: true, format: 'iife', write: false, target: 'es2020',
  legalComments: 'none', loader: { '.glb': 'binary', '.bin': 'binary', '.webp': 'dataurl' },
});
const js = out.outputFiles[0].text;
let html = fs.readFileSync(src('index.html'), 'utf8');
html = html.replace(/<link rel="stylesheet" href="(style\.css)"\s*\/?>/, (_, f) => `<style>\n${fs.readFileSync(src(f), 'utf8')}</style>`);
html = html.replace(/<script src="js\/game\.js"><\/script>/, () => `<script>\n${js.replace(/<\/script/g, '<\\/script')}</script>`);
// The world as saved from the dev build's editor ("Save to world", folded in with tools/world-import.mjs) is baked into every
// build: world/terrain.json, ground.json, edits.json -> window.__MG_WORLD (2026-12-19).
const rdW = (f) => { try { return JSON.parse(fs.readFileSync(path.join(root, 'world', f), 'utf8')); } catch (e) { return null; } };
const world = { terrain: rdW('terrain.json'), ground: rdW('ground.json'), edits: rdW('edits.json') };
if (world.terrain || world.ground || world.edits) {
  html = html.replace('<script>', () => `<script>window.__MG_WORLD=${JSON.stringify(world).replace(/</g, '\\u003c')};</script>\n<script>`);
  console.log('baked world/ into the build');
}
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist/index.html'), html);
console.log(`dist/index.html written (${(html.length / 1024).toFixed(0)} KB)`);
