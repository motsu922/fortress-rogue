/**
 * src/data/legal.ts から公開用のページ（public/legal/*.html）を作る（DECISIONS 299）。
 * 使い方：node --experimental-strip-types tools/release/gen_legal_html.ts
 * できたページを GitHub Pages などに置き、その URL を App Store Connect と OPERATOR.siteUrl に書く。
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { APP_NAME, LEGAL } from '../../src/data/legal.ts';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const linkify = (s: string) => esc(s).replace(/https?:\/\/[^\s）)]+/g, (u) => `<a href="${u}">${u}</a>`);
const NAMES: Record<string, string> = { privacy: 'privacy', terms: 'terms', tokushoho: 'tokushoho', shikin: 'shikin' };

mkdirSync('public/legal', { recursive: true });
const nav = Object.entries(LEGAL).map(([id, d]) => `<a href="${NAMES[id]}.html">${esc(d.title)}</a>`).join(' ・ ');
for (const [id, doc] of Object.entries(LEGAL)) {
  const body = doc.sections.map(([h, t]) => `<h2>${esc(h)}</h2>\n${t.split('\n').map((p) => `<p>${linkify(p)}</p>`).join('\n')}`).join('\n');
  const html = `<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(doc.title)}｜${esc(APP_NAME)}</title>
<style>body{margin:0;background:#16101f;color:#f2e8f6;font:16px/1.8 "Hiragino Kaku Gothic ProN","Noto Sans JP",sans-serif}main{max-width:760px;margin:0 auto;padding:32px 20px 64px}h1{color:#e2bd66;font-size:26px;line-height:1.3}h2{font-size:17px;color:#e2bd66;margin:28px 0 4px}p{margin:4px 0}a{color:#9cc8ff}nav{font-size:14px;color:#b4a4c8;margin-bottom:8px}</style>
</head><body><main><nav>${esc(APP_NAME)}：${nav}</nav><h1>${esc(doc.title)}</h1>
${body}
</main></body></html>
`;
  writeFileSync(`public/legal/${NAMES[id]}.html`, html);
}
console.log('wrote public/legal/*.html');
