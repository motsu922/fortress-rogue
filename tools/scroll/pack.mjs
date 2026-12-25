// 試作だけを素材込みの HTML にまとめる。通常の dist / iOS / セーブデータは不使用。
import { build } from 'vite';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';

async function bundle(entry, format) {
  const [out] = await build({
    configFile: false, publicDir: false, logLevel: 'warn',
    build: { write: false, target: 'es2022', lib: { entry, formats: [format], name: 'Meadow' } },
  });
  return out.output;
}
const [assets] = await bundle('src/scroll/assets.ts', 'es');
const { sources, sounds } = await import('data:text/javascript;base64,' + Buffer.from(assets.code).toString('base64'));
const manifest = JSON.parse(await readFile('public/sprites/manifest.json', 'utf8'));
const files = {};
const mime = { '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.json': 'application/json' };
await Promise.all([
  ...new Set([...Object.values(sources(manifest)),...Object.values(sources(manifest,undefined,true))]), 'sprites/manifest.json', 'sprites/icons/skill_icons.json',
  'audio/bgm_grass.mp3', ...sounds.map(id => 'audio/sfx/sfx_' + id + '.mp3'),
].map(async path => {
  const data = await readFile('public/' + path);
  files[path] = 'data:' + mime[extname(path)] + ';base64,' + data.toString('base64');
}));
const chunks = await bundle('src/scroll/main.ts', 'iife');
const js = chunks.find(c => c.type === 'chunk').code;
const css = chunks.find(c => c.fileName.endsWith('.css')).source;
const page = (await readFile('scroll.html', 'utf8')).replace('</head>', () => '<style>' + css + '</style></head>')
  .replace(/<script type="module".*?<\/script>/, () => '<script>window.meadowFiles=' + JSON.stringify(files) + ';\n' + js + '</script>');
const dir = resolve('art/preview/scroll');
await mkdir(dir, { recursive: true });
await writeFile(dir + '/Valley.html', page);
await writeFile(dir + '/Meadow.html', page.replace('<body>', '<body data-view="side">'));
console.log('見下ろし版 ' + dir + '/Valley.html ・ 横版 Meadow.html');
