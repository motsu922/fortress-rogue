import { expect, it } from 'vitest';
import { addMaterials, addUnit, materialCount, newSave } from '../src/meta/collection';
import { planSkillPoint, usePointBooks } from '../src/meta/enhance';
import { catchUpLevel, catchUpXp, giveXp, maxLevel, skillPointsTotal, unitLevel, xpForLevel } from '../src/meta/progression';
import { levelGuide } from '../src/ui/levelGuide';

it('所持3人の到達点を基準にし、育成支援は主力と上限を越えない',()=>{
  const s=newSave();
  s.units.forEach((u,i)=>u.xp=xpForLevel([23,19,14][i]));
  const u=addUnit(s,'shino');
  expect(catchUpLevel(s)).toBe(14);
  expect(levelGuide(s,u).support).toContain('Lv14');
  expect(catchUpXp(u,50,14)).toBe(50);
  expect(catchUpXp(u,0,14)).toBe(0);
  expect(catchUpXp(s.units[2],50,14)).toBe(0);
  u.xp=xpForLevel(14)-79;
  expect(catchUpXp(u,50,14)).toBe(29);
  giveXp(u,79);
  expect(levelGuide(s,u).support).toBe('');
  u.xp=xpForLevel(maxLevel(u))-52;
  expect(catchUpXp(u,50,41)).toBe(2);
});

it('スキルポイントまでの超過を最小にする。余分な書を使わず正しい到達値を出す',()=>{
  const s=newSave(),u=s.units[0];
  s.materials={book_s:7,book_m:5,book_l:2};
  u.xp=xpForLevel(10)-460;
  const pt=skillPointsTotal(u),goal=planSkillPoint(s,u)!;
  expect(goal.items).toEqual([{book:'book_s',count:2},{book:'book_m',count:1}]);
  expect(goal.goal).toBe(10);
  expect(usePointBooks(s,u,goal)).toBe(true);
  expect(unitLevel(u)).toBe(goal.to);
  expect(skillPointsTotal(u)-pt).toBe(goal.points);
  expect(u.xp).toBe(xpForLevel(10));
  expect(s.materials).toMatchObject({book_s:5,book_m:4,book_l:2});
  expect(usePointBooks(s,u,goal)).toBe(false);
});

it('大きい書が複数の節目を越えるときも実際のポイント数を予告する',()=>{
  const s=newSave(),u=s.units[0];
  s.materials={book_l:8};
  const plan=planSkillPoint(s,u)!;
  expect(plan.total).toBe(1);
  expect(plan.points).toBe(2);
  expect(plan.to).toBe(11);
  expect(usePointBooks(s,u,plan)).toBe(true);
  expect(materialCount(s,'book_l')).toBe(7);
});

it('不足や訓練での変化は消費前に再確認。上限以降の目標は出さない',()=>{
  const s=newSave(),u=s.units[0];
  s.materials={book_s:1};
  const plan=planSkillPoint(s,u)!;
  expect(plan.missing).toBe(xpForLevel(5)-80);
  expect(usePointBooks(s,u,plan)).toBe(false);
  addMaterials(s,{book_m:1});
  const ready=planSkillPoint(s,u)!;
  giveXp(u,xpForLevel(5)-60);
  expect(usePointBooks(s,u,ready)).toBe(false);
  expect(s.materials).toMatchObject({book_s:1,book_m:1});
  u.xp=xpForLevel(maxLevel(u));
  expect(planSkillPoint(s,u)).toBeUndefined();
});
