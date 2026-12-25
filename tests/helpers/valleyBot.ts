import { ScrollBattle } from '../../src/core/scrollBattle';
import { FIXED_DT } from '../../src/data/balance';
import { planBasic, powerFor, isArc } from '../../src/core/drawnAttack';
import { Rng } from '../../src/core/rng';
/** プレイヤー役：選んだ英雄で約 every 秒ごとに引いて撃つ。先読みあり、角度±err度・強さ±err%のぶれ。 */
export function playBot(g: ScrollBattle, seed: number, every = 1.1, err = 5, maxT = 400) {
  const rng = new Rng(seed);
  const shooter = g.heroes.find(h => h.def.basic !== 'slash') ?? g.heroes[0];
  let wait = 1.5, holding = 0;
  for (let t = 0; t < maxT / FIXED_DT && g.state === 'play'; t++) {
    if (shooter.hp > 0) {
      if (holding > 0) {
        holding -= FIXED_DT;
        if (holding <= 0) {
          const target = g.enemies.filter(e => e.awake && e.hp > 0).sort((a, b) => Math.hypot(a.x-shooter.x, a.depth-shooter.depth) - Math.hypot(b.x-shooter.x, b.depth-shooter.depth))[0];
          if (target) {
            let ax = target.x, ad = target.depth;
            for (let i = 0; i < 2; i++) {
              const d = Math.hypot(ax-shooter.x, ad-shooter.depth);
              const p = planBasic(shooter, Math.atan2(ad-shooter.depth, ax-shooter.x), powerFor(shooter, d), g.travel, g.edge, g.terrain);
              if (isArc(shooter.def.basic)) { ax = target.x + target.vx*p.duration; ad = target.depth + target.vd*p.duration; }
            }
            const d = Math.hypot(ax-shooter.x, ad-shooter.depth);
            const angle = Math.atan2(ad-shooter.depth, ax-shooter.x) + rng.range(-err, err) * Math.PI / 180;
            const power = powerFor(shooter, d) * (1 + rng.range(-err, err) / 100);
            g.input({ kind: 'draw', shot: planBasic(shooter, angle, power, g.travel, g.edge, g.terrain) });
          } else g.input({ kind: 'hold', index: -1 });
          wait = every;
        }
      } else if ((wait -= FIXED_DT) <= 0 && g.enemies.some(e => e.awake && e.hp > 0)) {
        g.input({ kind: 'hold', index: shooter.index });
        holding = .3;
      }
    }
    g.step(); g.events.length = 0;
  }
  return g;
}
