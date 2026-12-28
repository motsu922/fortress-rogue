import { PVP } from '../data/pvp';
import { ARENA, arenaHeroMods, arenaOf, arenaOpponents, gateOpponent, gateReady, teamStrength } from '../meta/arena';
import type { SaveData } from '../meta/collection';
import { applyDefenseLogs, buildDefense, pickOpponents, pvpOf, type PvpOpponent, type RemoteDefense } from '../meta/pvp';
import { persist, save } from '../meta/store';
import type { PvpBackend } from '../net/pvpBackend';

export type ArenaCard = PvpOpponent & { gate?: number };
export type ArenaPool = { list: RemoteDefense[]; uid: string | null };

/** ホームと冒険中で相手の強さ・選び方・昇格戦を揃える。 */
export function arenaCards(team: SaveData, remote?: ArenaPool | null): ArenaCard[] {
  const ai = arenaOpponents(team);
  const list: ArenaCard[] = remote ? pickOpponents(remote.list, remote.uid, teamStrength(team).power, arenaOf(team).seed, ai) : ai;
  const gate = gateReady(team);
  if (gate !== null) list[2] = { ...gateOpponent(team, gate), gate };
  return list;
}

export function arenaChallenge(o: ArenaCard) {
  return {
    difficulty: o.uid ? PVP.defenseAi : ARENA.tiers[o.tier].difficulty,
    enemyCount: 3,
    enemies: o.heroes.map(h => ({ tankId: h.tankId, level: h.level, stars: h.stars, gearMods: arenaHeroMods(h), skillLevels: h.skills })),
    arena: { tier: o.tier, name: o.name, uid: o.uid, gate: o.gate },
  };
}

/** 公開する守りには保存済みの編成を使う。冒険中の一時的な交代は含めない。 */
export async function syncArena(be: PvpBackend, active = () => true) {
  const uid = await be.uid();
  const logs = await be.myLogs(pvpOf(save).logSeen ?? 0, PVP.logKeep);
  if (!active() || pvpOf(save).optOut) throw new Error('闘技場を終了しました');
  const got = applyDefenseLogs(save, logs);
  if (got.fresh.length) persist();
  const d = buildDefense(save);
  if (d) {
    await be.putDefense(d);
    if (!active() || pvpOf(save).optOut) throw new Error('闘技場を終了しました');
    pvpOf(save).sentAt = Date.now();
    persist();
  }
  const { points } = arenaOf(save);
  const list = await be.findDefenses(Math.max(0, points - PVP.searchBelow), points + PVP.searchAbove, 40);
  return { uid, list, got };
}
