/** オフラインの素材点検と発注用データの準備。API・認証・画像加工・ゲームへの書き込みは行わない。 */
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { direction } from './direction.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = resolve(here, '../../..');
const source = join(root, 'public');
const out = resolve(process.argv[2] ?? join(root, 'test-results/pixellab'));
const json = path => JSON.parse(readFileSync(path, 'utf8'));
const manifest = json(join(source, 'sprites/manifest.json'));
const server = await createServer({
  root, configFile: false, appType: 'custom', server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
let tanks;
try { tanks = await server.ssrLoadModule('/src/data/tanks.ts'); }
finally { await server.close(); }
const { TANKS, HERO_LIST } = tanks;
const names = {
  'form:glen_drake': 'グレン（火竜）', 'form:setsuna_wolf': 'セツナ（白狼）',
  'raid:abyss_wyvern': '空襲の飛竜', 'fam:knight': 'からくり騎士', 'fam:shadow': '影の兵',
  'fam:soldier': 'ぜんまい兵', 'fam:cannon': 'からくり砲台',
};
const labels = { idle: '待機', walk: '移動', aim: '狙い', attack: '攻撃', hit: '被弾', death: '戦闘不能',
  cast: '技', appear: '出現', shoot: '射撃', break: '破壊' };
const samples = ['shino', 'storm', 'dragonblood'];
function group(id, t) {
  if (t?.retired) return '引退';
  if (t?.shelved) return '保留';
  if (id.startsWith('fam:')) return '使い魔';
  if (id.startsWith('form:')) return '変身';
  if (id.startsWith('raid:')) return '空襲';
  if (t?.monster) return '魔物';
  if (t?.enemyOnly) return '敵専用';
  if (HERO_LIST.some(h => h.id === id)) return '英雄';
  throw Error('分類が未登録 ' + id);
}
const stage = (id, kind, t) => {
  if (samples.includes(id)) return 1;
  if (kind === '変身' || t?.rarity === 'SSR' && kind === '英雄') return 2;
  if (kind === '英雄') return 3;
  if (kind === '引退' || kind === '保留') return 5;
  return 4;
};
const pictures = {};
const planned = [];
const extra = [];
function other(kind, file) {
  if (!existsSync(join(source, file))) throw Error('未検出 ' + file);
  extra.push({ kind, file });
}
for (const [id, sheet] of [
  ...Object.entries(manifest.units), ...Object.entries(manifest.familiars).map(([id, d]) => ['fam:' + id, d]),
]) {
  if (id.endsWith('_roar')) { other('旧拡大演出・保管', 'sprites/' + sheet.file); continue; }
  const t = TANKS[id], kind = group(id, t);
  const { file, frameWidth: w, frameHeight: h, animations } = sheet;
  const binary = readFileSync(join(source, 'sprites', file));
  const width = binary.readUInt32BE(16), height = binary.readUInt32BE(20);
  if (binary.toString('ascii', 1, 4) !== 'PNG' || width % w || height % h) throw Error('セル寸法 ' + file);
  pictures[file] ??= binary.toString('base64');
  const { base, motions } = direction(id, t);
  const familiar = kind === '使い魔';
  const order = familiar ? ['appear','idle','aim','shoot','hit','break'] : ['idle','walk','aim','attack','hit','death','cast'];
  const actions = order.map((key, row) => {
    const a = animations[key];
    // 1コマ目の通し番号：空きマスを詰めたシート（DECISIONS 682）は start、無ければ row の頭
    const cols = width / w, first = x => x.start ?? x.row * cols;
    if (!a || !motions[key] || first(a) + a.frames > cols * (height / h) || first(a) < 0 ||
        a.frames < 1 || !(a.fps > 0)) throw Error(id + ' ' + key);
    const missing = sheet.missing?.includes(key) ?? false;
    // 待機の1コマを借りていた狙いは、専用の構えにする。ほかの速度は現状を引き継ぐ。
    const needsAim = key === 'aim' && first(a) === first(animations.idle);
    const frames = needsAim ? 4 : a.frames;
    const generate = Math.max(4, Math.ceil(frames / 2) * 2);
    if (generate > 16) throw Error(id + ' 必要なコマ数が上限超過');
    const loop = a.loop ?? (key === 'idle');
    const action = motions[key] + '. Face right throughout. Fixed camera, stay centered in the cell. Keep costume, proportions, contact line and colors consistent. Entire silhouette visible. No text, projectile trails, scenery, detached targets or camera shake.';
    return { key, label: labels[key], current: { row: a.row, start: first(a), frames: a.frames, fps: a.fps, missing, borrowed: needsAim },
      row, frames, fps: needsAim ? 10 : a.fps, loop, generate, action };
  });
  // 見本は待機行の先頭。キングスライムは共有PNGの下半分から読む。
  const scale = Math.min(1, 200 / Math.max(w,h));
  const size = value => Math.max(16, Math.ceil(value * scale / 4) * 4);
  const name = t?.name || names[id];
  if (!name) throw Error('名前が未登録 ' + id);
  const target = 'pixellab/' + id.replaceAll(':', '_') + '.png';
  planned.push({
    id, name, kind, phase: stage(id, kind, t), rarity: t?.rarity ?? '', role: t?.epithet ?? t?.role ?? '',
    file, cols: width / w, refRow: animations.idle.row, w, h, anchor: sheet.anchorY ?? 1, scale: sheet.scale ?? 1,
    base, generationSize: { width: size(w), height: size(h) }, oversized: scale < 1,
    target, outputWidth: w * Math.max(...actions.map(a => a.frames)), outputHeight: h * actions.length,
    actions, tools: t?.weapons ?? [],
  });
}
planned.sort((a,b) => a.phase - b.phase || samples.indexOf(a.id) - samples.indexOf(b.id));
if (new Set(planned.map(p => p.target)).size !== planned.length) throw Error('出力名の衝突');
for (const p of planned) p.shared = planned.filter(q => p.id !== q.id && q.file === p.file).map(q => q.name + '（' + q.kind + '）');
for (const h of HERO_LIST) if (!planned.some(p => p.id === h.id)) throw Error('英雄が未収録 ' + h.id);

for (const d of Object.values(manifest.effects)) other('着弾・効果', 'sprites/' + d.file);
other('使い魔の弾', 'sprites/' + manifest.familiarShot.file);
for (const d of Object.values(manifest.unused)) other('未採用・保管', 'sprites/' + d.file);
for (const file of readdirSync(join(source,'fields/skills')).filter(s => s.endsWith('.webp')))
  other('大技の連番', 'fields/skills/' + file);
for (const file of ['fields/fx_particles.webp', 'fields/astral_96.webp', 'fields/astral_176.webp', 'sprites/fx/drop_legend.png'])
  other('戦場・報酬演出', file);
for (const file of ['ui/destinations.webp', 'sprites/icons/ui_gear_sheet.png', 'sprites/gear/legend_sheet.png',
  'sprites/icons/opt_sheet.png', 'sprites/icons/skill_icons.webp']) other('UI・アイコン集', file);
const sum = (rows, get) => rows.reduce((n,r) => n + get(r), 0);
function totals(rows) {
  const actions = rows.flatMap(p => p.actions);
  return { sheets: rows.length, originals: new Set(rows.map(p => p.file)).size, clips: actions.length,
    missing: actions.filter(a => a.current.missing).length, borrowed: actions.filter(a => a.current.borrowed).length,
    current: sum(actions, a => a.current.frames), frames: sum(actions, a => a.frames), generate: sum(actions, a => a.generate),
    oversized: rows.filter(p => p.oversized).length };
}
const stages = ['全体','試作候補','SSR・変身','残る英雄','敵・使い魔','保留・引退'];
const counts = stages.map((_,i) => totals(planned.filter(p => !i || p.phase === i)));
const spec = { counts, stages, planned, extra };
mkdirSync(out, {recursive: true});
writeFileSync(join(out,'plan.json'), JSON.stringify(spec,null,2) + '\n');
const header = ['順番','分類','ID','名前','肩書','現行PNG','見本の行（0始まり）','同じPNGを使う相手','現状の狙い','大判要調整','原画の作業枠','新PNG案','最終寸法','種類','動き','出力行（0始まり）','採用コマ数','FPS','生成候補コマ数','原画の指示','動きの指示'];
const rows = planned.flatMap(p => p.actions.map(a => [p.phase,p.kind,p.id,p.name,p.role,p.file,p.refRow,p.shared.join('/'),
  p.actions.find(a => a.key==='aim').current.missing ? '要確認' : '専用', p.oversized ? '要' : '',
  p.generationSize.width+'×'+p.generationSize.height,p.target,p.outputWidth+'×'+p.outputHeight,a.key,a.label,a.row,a.frames,a.fps,a.generate,p.base,a.action]));
writeFileSync(join(out,'motions.csv'), '\uFEFF' + [header,...rows].map(row => row.map(v => '"' + String(v).replaceAll('"','""') + '"').join(',')).join('\r\n') + '\r\n');
const template = readFileSync(join(here,'review.html'),'utf8');
const inline = value => JSON.stringify(value).replaceAll('<', '\\u003c');
writeFileSync(join(out,'index.html'), template.replace('/*PLAN*/null', () => inline(spec))
  .replace('/*PICTURES*/null', () => inline(pictures)));
console.table(counts);
console.log('分類別', Object.fromEntries([...new Set(planned.map(p => p.kind))].map(k => [k,planned.filter(p => p.kind===k).length])));
console.log('別工程・保管', extra.length, 'ファイル');
