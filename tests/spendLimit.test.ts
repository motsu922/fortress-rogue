import { describe, expect, it } from 'vitest';
import { SPEND_LIMIT } from '../src/data/spendLimit';
import { GEM_PRODUCTS, STARTER_PACK } from '../src/data/shop';
import { LEGAL } from '../src/data/legal';
import { newSave, sanitizeSave } from '../src/meta/collection';
import { grantGemProduct, shopOf } from '../src/meta/shop';
import { ageOn, birthDial, capForAge, checkSpend, resetLabel, setBirth, spendInfo, spentThisMonth, validBirth } from '../src/meta/spendLimit';

const D = '2026-12-19';
const p4000 = GEM_PRODUCTS.find((p) => p.yen === 4000)!;
const p800 = GEM_PRODUCTS.find((p) => p.yen === 800)!;
const p1600 = GEM_PRODUCTS.find((p) => p.yen === 1600)!;

describe('年齢ごとの月の課金上限（DECISIONS 478）', () => {
  it('標準案：15歳以下は5,000円、16〜17歳は1万円、18歳から上限なし', () => {
    expect(SPEND_LIMIT.bands).toEqual([
      { maxAge: 15, yen: 5000 },
      { maxAge: 17, yen: 10000 },
    ]);
    expect(capForAge(8)).toBe(5000);
    expect(capForAge(15)).toBe(5000);
    expect(capForAge(16)).toBe(10000);
    expect(capForAge(17)).toBe(10000);
    expect(capForAge(18)).toBeNull();
    expect(capForAge(40)).toBeNull();
  });

  it('年齢は年と月で数え、生まれた月のあいだは誕生日の前として数える（低いほうの上限）', () => {
    expect(ageOn('2010-06', '2026-12-19')).toBe(16);
    expect(ageOn('2010-12', '2026-12-19')).toBe(15);
    expect(ageOn('2010-12', '2027-01-02')).toBe(16);
    expect(ageOn('2008-11', '2026-12-01')).toBe(18);
  });

  it('生まれた年と月は YYYY-MM だけ。一度決めたら変えられない', () => {
    expect(validBirth('2012-04')).toBe(true);
    expect(validBirth('2012-13')).toBe(false);
    expect(validBirth('2012-4')).toBe(false);
    const s = newSave();
    expect(checkSpend(s, D, 120)).toBe('needAge');
    expect(setBirth(s, D, '2014-05')).toBe(true);
    expect(setBirth(s, D, '1990-01')).toBe(false);
    expect(s.shop!.birth).toBe('2014-05');
  });

  it('ダイヤルは今年から10年前を指す（そのまま決めても子どもの上限）', () => {
    const d = birthDial(D);
    expect(d.max).toBe(2026);
    expect(d.start).toBe(2016);
    expect(capForAge(ageOn(`${d.start}-01`, D))).toBe(5000);
  });

  it('買った金額を月ごとに数え、上限を超える品は買えない。来月1日に戻る', () => {
    const s = newSave();
    setBirth(s, D, '2014-05');
    expect(checkSpend(s, D, p4000.yen)).toBe('ok');
    grantGemProduct(s, D, p4000.id, 'tx1');
    expect(spentThisMonth(s, D)).toBe(4000);
    expect(spendInfo(s, D).left).toBe(1000);
    expect(checkSpend(s, D, p800.yen)).toBe('ok');
    expect(checkSpend(s, D, p1600.yen)).toBe('over');
    grantGemProduct(s, D, p800.id, 'tx2');
    expect(spendInfo(s, D).left).toBe(200);
    expect(checkSpend(s, D, STARTER_PACK.yen)).toBe('ok');
    // 同じ取引は二重に数えない
    grantGemProduct(s, D, p800.id, 'tx2');
    expect(spentThisMonth(s, D)).toBe(4800);
    // 日が変わっても今月の分は残り、月が変わると戻る
    expect(spentThisMonth(s, '2026-12-31')).toBe(4800);
    expect(spentThisMonth(s, '2027-01-01')).toBe(0);
    expect(checkSpend(s, '2027-01-01', p4000.yen)).toBe('ok');
    grantGemProduct(s, '2027-01-01', p120().id, 'tx3');
    expect(spentThisMonth(s, '2027-01-01')).toBe(120);
    expect(resetLabel(D)).toBe('1月1日');
    expect(resetLabel('2027-01-05')).toBe('2月1日');
  });

  it('18歳以上は上限なし・未成年ではない', () => {
    const s = newSave();
    setBirth(s, D, '1990-03');
    for (let i = 0; i < 5; i++) grantGemProduct(s, D, p4000.id, `t${i}`);
    const i = spendInfo(s, D);
    expect(i.cap).toBeNull();
    expect(i.left).toBeNull();
    expect(i.minor).toBe(false);
    expect(checkSpend(s, D, p4000.yen)).toBe('ok');
  });

  it('16〜17歳は未成年で1万円まで', () => {
    const s = newSave();
    setBirth(s, D, '2009-06');
    const i = spendInfo(s, D);
    expect(i.age).toBe(17);
    expect(i.cap).toBe(10000);
    expect(i.minor).toBe(true);
  });

  it('年齢と今月の金額は保存して読み直しても残る（日が変わっても消えない）', () => {
    const s = newSave();
    setBirth(s, D, '2014-05');
    grantGemProduct(s, D, p4000.id, 'tx1');
    const back = sanitizeSave(JSON.parse(JSON.stringify(s)));
    expect(back.shop!.birth).toBe('2014-05');
    shopOf(back, '2026-12-20');
    expect(back.shop!.birth).toBe('2014-05');
    expect(spentThisMonth(back, '2026-12-20')).toBe(4000);
    // おかしな値は捨てる
    const bad = sanitizeSave({ ...JSON.parse(JSON.stringify(s)), shop: { ...s.shop, birth: '2014-99', spendMonth: 'x', spent: 5 } });
    expect(bad.shop!.birth).toBeUndefined();
    expect(bad.shop!.spendMonth).toBeUndefined();
  });

  it('利用規約の金額が上限の設定と合っている', () => {
    const t = LEGAL.terms.sections.find(([h]) => h === '未成年の方')![1];
    expect(t).toContain('5,000円');
    expect(t).toContain('10,000円');
  });
});

function p120() {
  return GEM_PRODUCTS.find((p) => p.yen === 120)!;
}
