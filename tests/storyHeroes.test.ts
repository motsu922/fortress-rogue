import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import type { UnitSetup } from '../src/core/types';
import { poolOf } from '../src/meta/gacha';
import { HERO_LIST, TANKS, isBigPrey } from '../src/data/tanks';
import type { TankId } from '../src/data/tanks';
import { hasPortrait } from '../src/data/portraits';
import { existsSync, readFileSync } from 'node:fs';

const pair = (me: TankId, foe: TankId): UnitSetup[] => [
  { tankId: me, team: 0, controller: 'ai', name: 'P' },
  { tankId: foe, team: 1, controller: 'ai', name: 'E' },
];

describe('ストーリーの専用キャラが仲間になる（DECISIONS 479）', () => {
  it('ザカール（SSR）・ドラクス（SR）は召喚に出て、敵の冥府の召喚士・ドラクスは敵専用のまま', () => {
    const pool = poolOf('tank');
    expect(pool.find((p) => p.id === 'zakar')?.rarity).toBe('SSR');
    expect(pool.find((p) => p.id === 'drax_hunter')?.rarity).toBe('SR');
    expect(HERO_LIST.some((t) => t.id === 'abyss_summoner' || t.id === 'drax')).toBe(false);
    // 敵のわざ・強さは変わらない
    expect(TANKS.abyss_summoner.weapons).toEqual(['normal', 'airstrike', 'meteor']);
    expect(TANKS.drax.weapons).toEqual(['normal', 'bulwark', 'terrain']);
    expect(TANKS.drax.weaponNames?.terrain).toBe('大地割り');
  });
  it('絵：戦闘の姿は敵と同じ絵、一枚絵もある', () => {
    const m = JSON.parse(readFileSync('public/sprites/manifest.json', 'utf-8'));
    // 描き直し後は同じ戦闘絵を別名でも書き出す。画像とコマの定義を両方照合する。
    for (const [id, enemy] of [['zakar', 'abyss_summoner'], ['drax_hunter', 'drax']] as const) {
      const { file, ...sheet } = m.units[id];
      const { file: enemyFile, ...enemySheet } = m.units[enemy];
      expect(enemyFile).toBe(`${enemy}.png`);
      expect(sheet).toEqual(enemySheet);
      const image = readFileSync(`public/sprites/${file}`);
      expect(image.equals(readFileSync(`public/sprites/${enemyFile}`))).toBe(true);
      expect(hasPortrait(id)).toBe(true);
      expect(existsSync(`public/portraits/${id}.webp`)).toBe(true);
    }
  });
  it('ザカール：冥府の門は冥府の兵を呼び、竜の群れは脆弱を付ける', () => {
    const b = new Battle({ seed: 1, stageId: 'fortress', mode: 'vsAi', units: pair('zakar', 'storm') });
    const gate = b.weaponFor(b.tanks[0], 'meteor');
    expect(gate.warhead.turret).toMatchObject({ kind: 'shadow', hp: 500, damage: 100, turns: 3 });
    expect(b.weaponFor(b.tanks[0], 'airstrike').airstrike?.bomb.vuln).toBe(0.25);
    expect(b.defOf(b.tanks[0]).weaponNames?.meteor).toBe('冥府の門');
  });
  it('ザカール：時間切れの冥府の兵は爆ぜて近くの敵を傷つける（倒された兵は爆ぜない）', () => {
    const b = new Battle({ seed: 1, stageId: 'fortress', mode: 'vsAi', units: pair('zakar', 'storm') });
    const z = b.tanks[0];
    const foe = b.tanks[1];
    const hp0 = foe.hp;
    b.turrets.push({ id: 99, ownerId: z.id, team: z.team, x: foe.x, y: foe.y, hp: 300, maxHp: 500, turnsLeft: 1, damage: 0, range: 0, kind: 'shadow' });
    (b as unknown as { turretsAtTurnEnd(t: typeof z): void }).turretsAtTurnEnd(z);
    expect(b.turrets.some((q) => q.id === 99)).toBe(false);
    expect(foe.hp).toBeLessThan(hp0);
    // 倒された兵（HP 0）は爆ぜない
    const c = new Battle({ seed: 1, stageId: 'fortress', mode: 'vsAi', units: pair('zakar', 'storm') });
    const f2 = c.tanks[1];
    const hp1 = f2.hp;
    c.turrets.push({ id: 98, ownerId: 0, team: 0, x: f2.x, y: f2.y, hp: 0, maxHp: 500, turnsLeft: 1, damage: 0, range: 0, kind: 'shadow' });
    (c as unknown as { turretsAtTurnEnd(t: (typeof c.tanks)[number]): void }).turretsAtTurnEnd(c.tanks[0]);
    expect(f2.hp).toBe(hp1);
  });
  it('ドラクス：網は移動を封じ、ボス・大きな魔物と移動封じの敵への一撃が強い', () => {
    const b = new Battle({ seed: 1, stageId: 'lair', mode: 'vsAi', units: pair('drax_hunter', 'golem') });
    expect(b.weaponFor(b.tanks[0], 'terrain').warhead.root).toBe(true);
    expect(b.weaponFor(b.tanks[0], 'bulwark').warhead.shield).toBeTruthy();
    const d = b.tanks[0];
    const boss = b.tanks[1];
    expect(b.incomingMult(d, boss)).toBeCloseTo(1.3);
    boss.rooted = true;
    expect(b.incomingMult(d, boss)).toBeCloseTo(1.69);
    // 小さな魔物・英雄は大物ではない
    expect(isBigPrey(TANKS.goblin_archer)).toBe(false);
    expect(isBigPrey(TANKS.storm)).toBe(false);
    expect(isBigPrey(TANKS.troll)).toBe(true);
    // ほかのキャラには付かない
    const c = new Battle({ seed: 1, stageId: 'lair', mode: 'vsAi', units: pair('guardian', 'golem') });
    expect(c.incomingMult(c.tanks[0], c.tanks[1])).toBeCloseTo(1);
  });
});

describe('バルド・オルガ（DECISIONS 479）', () => {
  it('召喚に出て、絵がある', () => {
    const pool = poolOf('tank');
    expect(pool.find((p) => p.id === 'baldo')?.rarity).toBe('SR');
    expect(pool.find((p) => p.id === 'olga')?.rarity).toBe('SSR');
    const m = JSON.parse(readFileSync('public/sprites/manifest.json', 'utf-8'));
    for (const id of ['baldo', 'olga'] as TankId[]) {
      expect(existsSync(`public/sprites/${m.units[id].file}`)).toBe(true);
      expect(hasPortrait(id)).toBe(true);
    }
  });
  it('バルド：HPが半分以下だと受けるダメージが減る', () => {
    const b = new Battle({ seed: 1, stageId: 'fortress', mode: 'vsAi', units: pair('baldo', 'storm') });
    const me = b.tanks[0];
    const foe = b.tanks[1];
    const full = b.incomingMult(foe, me);
    me.hp = Math.floor(me.maxHp * 0.4);
    expect(b.incomingMult(foe, me)).toBeCloseTo(full * 0.8);
    expect(b.weaponFor(me, 'bulwark').warhead.shield?.amount).toBe(300);
  });
  it('オルガ：師の教えは仲間のわざの待ちを縮める', () => {
    const b = new Battle({ seed: 1, stageId: 'fortress', mode: 'vsAi', units: [
      { tankId: 'olga', team: 0, controller: 'ai', name: 'O' },
      { tankId: 'storm', team: 0, controller: 'ai', name: 'A' },
      { tankId: 'guardian', team: 1, controller: 'ai', name: 'E' },
    ] });
    const w = b.weaponFor(b.tanks[0], 'rally');
    expect(w.warhead.buff?.cdCut).toBe(2);
    expect(w.cooldownTurns).toBe(1);
  });
});
