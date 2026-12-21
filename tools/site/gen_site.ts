/**
 * 開発者サイト「YSGAMING」（App Store のサポートURL・プライバシーポリシーURLの置き場所）を site/ に作る。
 * 法律のページは src/data/legal.ts（ゲーム内の表示と同じ元）から作るので、中身は必ずアプリと揃う。
 * 使い方：npm run site   → site/ を GitHub Pages などにそのまま置く
 * 置き場所：site/index.html がサイトのトップ、site/arch-chronicle/ がアプリのページ。
 *   OPERATOR.siteUrl は「…/arch-chronicle/」にする（資金決済法の表示が siteUrl + terms.html を指すため）。
 */
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { APP_NAME, LEGAL, OPERATOR } from '../../src/data/legal.ts';
import type { LegalId } from '../../src/data/legal.ts';

const OUT = 'site';
const BRAND = 'YSGAMING';
const APP_DIR = 'arch-chronicle';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const linkify = (s: string) =>
  esc(s)
    .replace(/https?:\/\/[^\s）)]+/g, (u) => `<a href="${u}">${u}</a>`)
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, (m) => `<a href="mailto:${m}">${m}</a>`);
const isEmail = (s: string) => /^[\w.+-]+@[\w-]+\.[\w.-]+$/.test(s);
const year = new Date().getFullYear();

const CSS = `
:root{--bg:#120d1a;--panel:#1d1528;--line:#3a2c4d;--text:#f2e8f6;--sub:#b9a9cc;--gold:#e2bd66;--link:#9cc8ff}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--text);font:16px/1.8 "Hiragino Kaku Gothic ProN","Hiragino Sans","Noto Sans JP",sans-serif;-webkit-text-size-adjust:100%}
a{color:var(--link)}
header.top{border-bottom:1px solid var(--line);background:rgba(18,13,26,.92);position:sticky;top:0;z-index:5;backdrop-filter:blur(6px)}
header.top .in{max-width:960px;margin:0 auto;padding:12px 20px;display:flex;align-items:center;justify-content:space-between;gap:12px}
.logo{font-family:Cinzel,serif;font-weight:800;letter-spacing:.12em;color:var(--gold);text-decoration:none;font-size:18px}
nav.menu a{color:var(--sub);text-decoration:none;font-size:14px;margin-left:14px}
nav.menu a:hover{color:var(--text)}
main{max-width:960px;margin:0 auto;padding:28px 20px 64px}
.narrow{max-width:760px}
h1{color:var(--gold);font-size:28px;line-height:1.35;margin:8px 0 12px}
h2{color:var(--gold);font-size:19px;margin:32px 0 8px}
h3{font-size:16px;margin:20px 0 4px}
p{margin:6px 0}
.lead{color:var(--sub);font-size:17px}
.hero{border-radius:14px;overflow:hidden;position:relative;margin:4px 0 24px;border:1px solid var(--line)}
.hero img{display:block;width:100%;height:auto}
.hero .cap{position:absolute;left:0;right:0;bottom:0;padding:48px 20px 18px;background:linear-gradient(transparent,rgba(10,6,16,.92))}
.hero .cap h1{margin:0;font-size:30px}
.hero .cap h1.brand{font-family:Cinzel,serif;font-size:clamp(32px,7vw,52px);letter-spacing:.1em;line-height:1.05}
.hero .cap p{margin:2px 0 0;color:#e9dcf2}
.card{display:flex;gap:16px;align-items:center;background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:16px;text-decoration:none;color:var(--text)}
.card img{width:84px;height:84px;border-radius:18px;flex:none}
.card .t{font-weight:700;font-size:18px}
.card .s{color:var(--sub);font-size:14px}
.badge{display:inline-block;border:1px solid var(--gold);color:var(--gold);border-radius:999px;padding:1px 10px;font-size:12px;margin-left:6px;vertical-align:middle}
.heroes{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:12px 0}
@media(min-width:720px){.heroes{grid-template-columns:repeat(6,1fr)}}
.heroes figure{margin:0;background:var(--panel);border:1px solid var(--line);border-radius:10px;overflow:hidden}
.heroes img{display:block;width:100%;aspect-ratio:3/4;object-fit:cover}
.heroes figcaption{font-size:12px;padding:4px 6px;color:var(--sub);text-align:center;line-height:1.4}
.heroes figcaption b{display:block;color:var(--text);font-size:13px}
ul.feat{padding-left:1.2em;margin:6px 0}
.links{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}
.links a{background:var(--panel);border:1px solid var(--line);border-radius:999px;padding:6px 14px;text-decoration:none;font-size:14px}
.box{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:14px 16px;margin:12px 0}
dl.legal dt{color:var(--gold);font-weight:700;margin-top:18px}
dl.legal dd{margin:2px 0 0}
footer{border-top:1px solid var(--line);color:var(--sub);font-size:13px}
footer .in{max-width:960px;margin:0 auto;padding:20px;display:flex;flex-wrap:wrap;gap:6px 16px}
footer a{color:var(--sub)}
.crumb{font-size:13px;color:var(--sub)}
.crumb a{color:var(--sub)}
`;

function page(opts: { title: string; depth: number; body: string; desc?: string }): string {
  const up = '../'.repeat(opts.depth);
  return `<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(opts.title)}</title>
${opts.depth === 0 && opts.desc ? `<meta name="claude:search" content="${BRAND} の公式サイト。個人開発のスマホゲームの紹介と、アプリのサポート・プライバシーポリシー・利用規約を載せたファンタジー調の暗い色のサイト。開発者サイト、ゲームスタジオのホームページ。">` : ''}
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cinzel:wght@700;800&display=swap">
${opts.desc ? `<meta name="description" content="${esc(opts.desc)}">` : ''}
<link rel="icon" href="${up}assets/icon-192.png">
<link rel="apple-touch-icon" href="${up}assets/icon-192.png">
<link rel="stylesheet" href="${up}assets/site.css">
</head><body>
<header class="top"><div class="in"><a class="logo" href="${up}index.html">${BRAND}</a>
<nav class="menu"><a href="${up}index.html#works">作品</a><a href="${up}${APP_DIR}/support.html">サポート</a></nav></div></header>
${opts.body}
<footer><div class="in"><span>© ${year} ${BRAND}</span>
<a href="${up}${APP_DIR}/support.html">お問い合わせ</a>
<a href="${up}${APP_DIR}/privacy.html">プライバシーポリシー</a>
<a href="${up}${APP_DIR}/terms.html">利用規約</a>
<a href="${up}${APP_DIR}/tokushoho.html">特定商取引法に基づく表記</a>
<a href="${up}${APP_DIR}/shikin.html">資金決済法に基づく表示</a></div></footer>
</body></html>
`;
}

const contact = () =>
  isEmail(OPERATOR.email) ? `<a href="mailto:${OPERATOR.email}">${OPERATOR.email}</a>` : esc(OPERATOR.email);

const HEROES: [string, string, string][] = [
  ['seraph_knight', 'セラフィナ', '天翼の聖騎士'],
  ['elf_archer', 'リーフェ', '森の射手'],
  ['frost_witch', 'フリージア', '氷雪の魔女'],
  ['gold_alchemist', 'アウレリア', '黄金の錬成師'],
  ['cannon_princess', 'カノン', '砲術姫'],
  ['saint', 'エルシア', '聖女'],
];

const LEGAL_FILES: Record<LegalId, string> = { tokushoho: 'tokushoho', shikin: 'shikin', privacy: 'privacy', terms: 'terms' };

function build() {
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(`${OUT}/assets/img`, { recursive: true });
  mkdirSync(`${OUT}/${APP_DIR}`, { recursive: true });
  writeFileSync(`${OUT}/assets/site.css`, CSS.trim() + '\n');
  writeFileSync(`${OUT}/.nojekyll`, '');
  copyFileSync('public/icon-192.png', `${OUT}/assets/icon-192.png`);
  copyFileSync('public/icon-512.png', `${OUT}/assets/img/arch-icon.png`);
  copyFileSync('public/story/ch1.webp', `${OUT}/assets/img/arch-hero.webp`);
  for (const [id] of HEROES) copyFileSync(`public/portraits/${id}.webp`, `${OUT}/assets/img/${id}.webp`);

  // ── トップ ──
  writeFileSync(
    `${OUT}/index.html`,
    page({
      title: `${BRAND}`,
      desc: `${BRAND} はスマホ向けのゲームをつくる個人開発のレーベルです。`,
      depth: 0,
      body: `<main>
<div class="hero"><img src="assets/img/arch-hero.webp" alt="">
<div class="cap"><h1 class="brand">${BRAND}</h1><p>スマホで遊べるゲームをつくっている、個人開発のレーベルです。</p></div></div>
<h2 id="works">作品</h2>
<a class="card" href="${APP_DIR}/index.html"><img src="assets/img/arch-icon.png" alt="">
<div><div class="t">${esc(APP_NAME)}<span class="badge">iPhone・近日配信</span></div>
<div class="s">風と地形を読み、角度と力を決めて放つ。ファンタジーのターン制射撃RPG。</div></div></a>
<h2>お問い合わせ</h2>
<p>アプリについてのご質問・不具合のご報告は、<a href="${APP_DIR}/support.html">サポートのページ</a>からお願いします。</p>
</main>`,
    }),
  );

  // ── アプリの紹介 ──
  const heroes = HEROES.map(
    ([id, n, e]) => `<figure><img src="../assets/img/${id}.webp" alt="${esc(n)}" loading="lazy"><figcaption><b>${esc(n)}</b>${esc(e)}</figcaption></figure>`,
  ).join('\n');
  writeFileSync(
    `${OUT}/${APP_DIR}/index.html`,
    page({
      title: `${APP_NAME}｜${BRAND}`,
      desc: '風と地形を読み、角度と力を決めて放つ。ファンタジーのターン制射撃RPG。',
      depth: 1,
      body: `<main>
<div class="crumb"><a href="../index.html">${BRAND}</a> ／ ${esc(APP_NAME)}</div>
<div class="hero"><img src="../assets/img/arch-hero.webp" alt="">
<div class="cap"><h1>${esc(APP_NAME)}</h1><p>狙って撃つ、ファンタジー戦略RPG</p></div></div>
<p class="lead">風と地形を読み、角度と力を決めて放つ。ファンタジーのターン制射撃RPG。</p>
<p><span class="badge" style="margin-left:0">iPhone・App Store で近日配信</span>　基本プレイ無料（アプリ内課金あり）</p>

<h2>狙って撃つ、気持ちいい戦闘</h2>
<p>崖の上から狙い撃ち、地面ごと吹き飛ばし、頭を射抜けば大ダメージ。行動のゲージがたまった者から動くので、テンポよく、でもじっくり戦えます。</p>

<h2>3人の仲間で挑む</h2>
<p>騎士・弓使い・魔法使い・聖職者・盗賊・錬金術師・銃士。30人の英雄が、それぞれにしかできない技を持っています。味方の体を通り抜けた一撃に仲間の力が宿る「連鎖」で、組み合わせは無限大です。</p>
<div class="heroes">
${heroes}
</div>

<h2>やりこみ</h2>
<ul class="feat"><li>ストーリー</li><li>ライバルとのランク戦</li><li>週替わりのイベント、毎日のミッション</li><li>レベル・覚醒・わざ・装備で英雄を育てる</li><li>放置で仲間が育つ訓練と、最大レベルでの閃き</li></ul>

<h2>動作環境</h2>
<p>iOS 15 以上の iPhone</p>

<h2>サポート・規約</h2>
<div class="links"><a href="support.html">サポート・お問い合わせ</a><a href="privacy.html">プライバシーポリシー</a><a href="terms.html">利用規約</a><a href="tokushoho.html">特定商取引法に基づく表記</a><a href="shikin.html">資金決済法に基づく表示</a></div>
</main>`,
    }),
  );

  // ── サポート ──
  writeFileSync(
    `${OUT}/${APP_DIR}/support.html`,
    page({
      title: `サポート｜${APP_NAME}｜${BRAND}`,
      desc: `${APP_NAME} のサポート・お問い合わせ`,
      depth: 1,
      body: `<main class="narrow">
<div class="crumb"><a href="../index.html">${BRAND}</a> ／ <a href="index.html">${esc(APP_NAME)}</a> ／ サポート</div>
<h1>サポート・お問い合わせ</h1>
<div class="box"><p><b>お問い合わせ先</b></p><p>${contact()}</p>
<p style="color:var(--sub);font-size:14px">お返事まで数日いただくことがあります。</p></div>
<p>不具合のご報告のときは、わかる範囲で次のことを書いてください。</p>
<ul class="feat"><li>お使いの iPhone の機種と iOS のバージョン</li><li>アプリのバージョン（App Store のページで確認できます）</li><li>起きたこと・起きた場面（スクリーンショットがあると助かります）</li></ul>

<h2>よくある質問</h2>
<h3>遊んだ記録はどこに保存されますか？</h3>
<p>お使いの端末の中にだけ保存します。運営者のサーバーには送りません。</p>
<h3>機種変更でデータを引き継げますか？</h3>
<p>いまは引き継ぎの機能がありません。端末の故障・機種変更・アプリの削除などで失われたデータは戻せません。</p>
<h3>購入したダイヤが届きません</h3>
<p>通信のよい場所でアプリを起動し直してください。それでも届かないときは、購入した日時と商品名を添えてお問い合わせください。</p>
<h3>返金はできますか？</h3>
<p>デジタルの商品の性質上、購入後の返品・キャンセルはお受けできません。返金は Apple の定める手続きによります（<a href="https://reportaproblem.apple.com/">https://reportaproblem.apple.com/</a>）。</p>
<h3>広告のトラッキングをやめたい</h3>
<p>端末の「設定 > プライバシーとセキュリティ > トラッキング」で変えられます。許可しなくても遊べます。</p>
<h3>データを消したい</h3>
<p>ゲームの「設定 > 所持データを初期化」か、アプリの削除で消せます。</p>
</main>`,
    }),
  );

  // ── 法律のページ（ゲーム内と同じ文） ──
  const nav = (Object.keys(LEGAL) as LegalId[]).map((id) => `<a href="${LEGAL_FILES[id]}.html">${esc(LEGAL[id].title)}</a>`).join('');
  for (const id of Object.keys(LEGAL) as LegalId[]) {
    const doc = LEGAL[id];
    const body = doc.sections
      .map(([h, t]) => `<dt>${esc(h)}</dt>\n<dd>${t.split('\n').map((p) => `<p>${linkify(p)}</p>`).join('\n')}</dd>`)
      .join('\n');
    writeFileSync(
      `${OUT}/${APP_DIR}/${LEGAL_FILES[id]}.html`,
      page({
        title: `${doc.title}｜${APP_NAME}｜${BRAND}`,
        depth: 1,
        body: `<main class="narrow">
<div class="crumb"><a href="../index.html">${BRAND}</a> ／ <a href="index.html">${esc(APP_NAME)}</a> ／ ${esc(doc.title)}</div>
<h1>${esc(doc.title)}</h1>
<dl class="legal">
${body}
</dl>
<div class="links" style="margin-top:28px">${nav}</div>
</main>`,
      }),
    );
  }

  writeFileSync(
    `${OUT}/404.html`,
    page({ title: `ページが見つかりません｜${BRAND}`, depth: 0, body: `<main><h1>ページが見つかりません</h1><p><a href="/">トップへ戻る</a></p></main>` }),
  );
  console.log(`wrote ${OUT}/`);
}

build();
