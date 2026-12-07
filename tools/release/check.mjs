/**
 * 公開前のチェック（DECISIONS 299）：仮の値・テスト用の設定が残っていないかを一覧にする。
 * 使い方：npm run release:check（問題があれば終了コード 1）
 */
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(p, 'utf8');
const issues = [];
const ok = [];
const check = (cond, good, bad) => (cond ? ok.push(good) : issues.push(bad));

const cap = read('capacitor.config.ts');
const pbx = read('ios/App/App.xcodeproj/project.pbxproj');
const plist = read('ios/App/App/Info.plist');
const mon = read('src/data/monetizeConfig.ts');
const legal = read('src/data/legal.ts');
const gacha = read('src/data/gacha.ts');
const ver = read('src/data/version.ts');

const appId = cap.match(/appId:\s*'([^']+)'/)?.[1] ?? '';
const bundles = [...pbx.matchAll(/PRODUCT_BUNDLE_IDENTIFIER = ([^;]+);/g)].map((m) => m[1]);
check(appId && !appId.startsWith('com.example'), `バンドルID：${appId}`, `バンドルIDが仮のまま（capacitor.config.ts の appId = ${appId}）`);
check(bundles.every((b) => b === appId), 'Xcode のバンドルIDが capacitor.config.ts と同じ', `Xcode の PRODUCT_BUNDLE_IDENTIFIER（${[...new Set(bundles)].join(', ')}）が appId と違う`);
const prefix = mon.match(/productPrefix:\s*'([^']+)'/)?.[1] ?? '';
check(prefix === `${appId}.`, `課金の商品IDの先頭：${prefix}`, `monetizeConfig の productPrefix（${prefix}）が「バンドルID + .」（${appId}.）と違う`);
check(/enabled:\s*true/.test(mon), '広告・課金：本物', '広告・課金がまだテスト（monetizeConfig の enabled: false）');
check(/testing:\s*false/.test(mon), 'AdMob：テスト広告ではない', 'AdMob がテスト広告のまま（monetizeConfig の admob.testing: true）');
check(!mon.includes('ca-app-pub-3940256099942544'), '広告ユニットIDが本物', '広告ユニットIDが Google のテスト用のまま（monetizeConfig の rewardedIos）');
check(!plist.includes('ca-app-pub-3940256099942544'), 'AdMob アプリIDが本物', 'Info.plist の GADApplicationIdentifier が Google のテスト用のまま');
check(plist.includes('NSUserTrackingUsageDescription'), 'トラッキングの説明文あり', 'Info.plist に NSUserTrackingUsageDescription が無い');
check(/unlockAllHeroes:\s*false/.test(gacha), '全キャラ解放のお試しは OFF', 'data/gacha.ts の unlockAllHeroes が true');
check(/freePulls:\s*false/.test(gacha), 'テスト用の無料召喚は OFF', 'data/gacha.ts の freePulls が true（召喚が無料のまま）');
const opBlock = legal.slice(legal.indexOf('export const OPERATOR'), legal.indexOf('} as const;'));
const left = [...new Set(opBlock.match(/'[^']*【[^】]*】[^']*'/g)?.flatMap((q) => q.match(/【[^】]*】/g) ?? []) ?? [])];
check(left.length === 0, '運営者の情報は記入済み', `src/data/legal.ts の OPERATOR に未記入：${left.join(' / ')}`);
const v = ver.match(/'([^']+)'/)?.[1];
const mv = [...new Set([...pbx.matchAll(/MARKETING_VERSION = ([^;]+);/g)].map((m) => m[1]))];
check(mv.length === 1 && mv[0] === v, `バージョン：${v}`, `バージョンが揃っていない（data/version.ts = ${v}、Xcode = ${mv.join(', ')}）`);

for (const s of ok) console.log(`  ✓ ${s}`);
for (const s of issues) console.log(`  ✗ ${s}`);
console.log(issues.length ? `\n公開前に直すこと：${issues.length} 件（docs/RELEASE.md）` : '\n公開の準備はできています');
process.exit(issues.length ? 1 : 0);
