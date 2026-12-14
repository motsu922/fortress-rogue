import { appendFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import { Battle, TURRET_SHOT } from '../src/core/battle';
if (process.env.TURRET_ERR !== undefined) { TURRET_SHOT.errAngle = TURRET_SHOT.errPower = Number(process.env.TURRET_ERR); }
import type { UnitSetup } from '../src/core/types';
import { FIXED_DT } from '../src/data/balance';
import { TANKS } from '../src/data/tanks';
import type { TankId } from '../src/data/tanks';
import { FIELD_PULSE, WEAPONS } from '../src/data/weapons';
import { RARITY_BONUS } from '../src/combat/loadout';
import { STAR_MAX, initialStars } from '../src/meta/collection';
import { maxLevelFor } from '../src/meta/progression';
import { poolOf } from '../src/meta/gacha';
import { AiController } from '../src/ui/aiController';
import { CONTRIB_KINDS } from '../src/core/contrib';

/** 試しの案の数値（その場で書き換える。コードには入れない） */
function applyPatch(spec: string) {
  const T = TANKS as Record<string, any>;
  const W = WEAPONS as Record<string, any>;
  for (const p of spec.split(';').filter(Boolean)) {
    const [k, v] = p.split('=');
    const n = Number(v);
    const [a, b] = k.split('.');
    if (a === 'SR' || a === 'SSR' || a === 'R') { RARITY_BONUS[a] = { hp: n, power: n }; continue; }
    if (a === 'SSRx') { RARITY_BONUS.SSR = { hp: RARITY_BONUS.SSR.hp * n, power: RARITY_BONUS.SSR.power * n }; continue; }
    if (a === 'S') { T[b].statSkill = n ? { ...T[b].statSkill, mult: n } : undefined; continue; } // S.id=mult（0 で無し）
    if (a === 'F') { (FIELD_PULSE as Record<string, number>)[b] = n; continue; }
    if (a === 'W') { // W.weapon.path=value  e.g. W.tin_soldier.turret.damage
      const parts = k.split('.').slice(1);
      let o = W[parts[0]];
      for (const q of parts.slice(1, -1)) o = q === 'warhead' ? o.warhead : (o.warhead?.[q] ?? o[q]);
      o[parts[parts.length - 1]] = n; continue;
    }
    T[a][b] = n; // id.maxHp / id.firepower
  }
}
type Growth = 'A' | 'B' | 'C';
function grown(id: TankId, team: number, name: string, g: Growth): UnitSetup {
  const def = TANKS[id];
  const s0 = initialStars(id);
  const stars = g === 'A' ? s0 : g === 'B' ? Math.min(STAR_MAX, s0 + 2) : STAR_MAX;
  const lv = g === 'A' ? 30 : maxLevelFor(stars);
  const sl = g === 'A' ? 1 : g === 'B' ? 3 : 5;
  const skillLevels = Object.fromEntries(def.weapons.map((w) => [w, sl]));
  return { tankId: id, team, controller: 'ai', difficulty: 'normal', name, level: lv, stars, tankLimitBreak: stars - s0, skillLevels, ...(process.env.DUEL_NOEXEC ? { noExecute: true } : {}) };
}
const FIRES: Record<string, number> = {};
function play(units: UnitSetup[], seed: number, stageId: string, me: number) {
  const b = new Battle({ seed, stageId, mode: 'vsAi', units, atb: true });
  const ai = new AiController(b);
  let guard = 0, turns = 0;
  while (b.phase !== 'over' && guard++ < 400_000 && turns < 120) {
    for (const e of b.drainEvents()) { if (e.type === 'turnStart') { turns++; ai.begin(e.unitId); } const ev = e as { unitId?: number; weaponId?: string; type: string }; if (ev.weaponId && ev.unitId === me) FIRES[ev.type + ':' + ev.weaponId] = (FIRES[ev.type + ':' + ev.weaponId] ?? 0) + 1; }
    if (b.phase === 'aiming') ai.update(FIXED_DT);
    b.step();
  }
  const alive = b.tanks.filter((t) => t.alive && !t.dormant);
  const t0 = alive.filter((t) => t.team === 0), t1 = alive.filter((t) => t.team === 1);
  const frac = (team: number) => { const m = b.tanks.filter((t) => t.team === team); return m.reduce((a, t) => a + (t.alive ? Math.max(0, t.hp) : 0), 0) / m.reduce((a, t) => a + t.maxHp, 0); };
  const res = b.phase === 'over' && t0.length && !t1.length ? 1 : b.phase === 'over' && t1.length && !t0.length ? 0 : (frac(0) > frac(1) ? 0.75 : 0.25);
  const row = b.contrib.totals().get(me) as Record<string, number> | undefined;
  return { res, turns, hp0: frac(0), hp1: frac(1), contrib: [row?.total ?? 0, ...CONTRIB_KINDS.map((k) => row?.[k] ?? 0)].map((v) => Math.round(v)) };
}
const run = process.env.DUEL ? describe : describe.skip;
run('duel', () => {
  it('sim', () => {
    if (process.env.DUEL_PATCH) applyPatch(process.env.DUEL_PATCH);
    // わざの差し替え（例 DUEL_WEAPONS=guardian:leap,knock_strike）
    for (const p of (process.env.DUEL_WEAPONS ?? '').split(';').filter(Boolean)) { const [id, ws] = p.split(':'); (TANKS as Record<string, any>)[id].weapons = ws.split(','); }
    const [si, sn] = (process.env.DUEL_SHARD ?? '0/1').split('/').map(Number);
    const g = (process.env.DUEL_GROWTH ?? 'A') as Growth;
    const pool = poolOf('tank').map((p) => p.id as TankId);
    const refs = (process.env.DUEL_REFS ?? 'storm,medic,phantom_mirage,frost_witch').split(',') as TankId[];
    const stages = (process.env.DUEL_STAGES ?? 'canyon,highland').split(',');
    const only = process.env.DUEL_ONLY?.split(',');
    const jobs = pool.filter((c) => !only || only.includes(c));
    jobs.forEach((c, ji) => {
      if (ji % sn !== si) return;
      for (const r of refs) stages.forEach((stg, k) => {
        for (const side of [0, 1]) {
          const seed = 300 + k * 17 + side * 5;
          const mine = [c, 'guardian', 'vulcan'] as TankId[], theirs = [r, 'guardian', 'vulcan'] as TankId[];
          const units = [...mine.map((id, i) => grown(id, side, `A${i}`, g)), ...theirs.map((id, i) => grown(id, 1 - side, `B${i}`, g))];
          units.sort((a, b) => a.team - b.team);
          const me = units.findIndex((u) => u.name === 'A0');
          const t0 = Date.now();
          const o = play(units, seed, stg, me);
          const mineRes = side === 0 ? o.res : 1 - o.res;
          appendFileSync(process.env.DUEL_OUT!, [c, r, stg, side, mineRes, o.turns, (side === 0 ? o.hp0 : o.hp1).toFixed(2), (side === 0 ? o.hp1 : o.hp0).toFixed(2), Date.now() - t0, ...o.contrib].join('\t') + '\n');
        }
      });
    });
    if (process.env.DUEL_FIRES) appendFileSync(process.env.DUEL_FIRES, JSON.stringify(FIRES) + '\n');
  }, 36_000_000);
});
