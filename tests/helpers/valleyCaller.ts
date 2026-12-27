import { type Enemy, ScrollBattle, alive } from '../../src/core/scrollBattle';
import { gap2, onField } from '../../src/core/valleyEffects';
import { radiusFor } from '../../src/core/valleyPowers';
/**
 * 技を指示するプレイヤー役（DECISIONS 745）：0.35秒ごとに状況を見て、回復・盾・構え崩し・得な攻撃の順に1つ指示する。
 * 狙って撃つ・回避はしない。step の前に毎回呼ぶ。
 */
export function caller(g: ScrollBattle) {
  let next = 0;
  return () => {
    if (g.time < next || g.energy === undefined || g.heroes.some(h => h.order)) return;
    next = g.time + .35;
    const live = g.heroes.filter(alive), foes = g.enemies.filter(e => onField(e) && live.some(h => gap2(h, e) < 620));
    if (!foes.length || !live.length) return;
    const low = Math.min(...live.map(h => h.hp / h.maxHp)), hurt = live.filter(h => h.hp < h.maxHp * .7).length;
    let best: { index: number; slot: number; foe?: Enemy; score: number; price: number } | undefined;
    for (const h of live) for (let i = 1; i < h.def.kit!.moves.length; i++) {
      if (g.powers.reason(h, i)) continue;
      const m = h.def.kit!.moves[i], w = m.w, a = w.warhead, price = g.powers.price(h, i);
      let score = 0, foe: Enemy | undefined;
      if (w.revive) score = 60;
      else if (a.heal || a.zone?.kind === 'heal' || w.instant?.kind === 'sanctuary') score = low < .55 || hurt > 1 ? 40 : 0;
      else if (w.teamShield || a.shield) score = low < .75 && live.some(t => !(t.fx.barrier > 0)) ? 30 : 0;
      else if (m.power > 0) for (const e of foes) {
        const near = foes.filter(t => gap2(t, e) < Math.max(40, radiusFor(m))).length;
        const value = g.powers.blow(h, i) * Math.min(4, near) / Math.max(1, price) / 100 * (g.winding(e) ? 4 : 1);
        if (value > score) { score = value; foe = e; }
      }
      if (score > (best?.score ?? 0)) best = { index: h.index, slot: i, foe, score, price };
    }
    if (best && best.price <= g.energy) g.input({ kind: 'order', index: best.index, slot: best.slot, ...(best.foe ? { target: { kind: 'foe' as const, index: g.enemies.indexOf(best.foe) } } : {}) });
  };
}
