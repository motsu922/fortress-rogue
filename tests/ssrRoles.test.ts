import { expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import { HERO_LIST, type TankId } from '../src/data/tanks';
import type { WeaponDef, WeaponId } from '../src/data/weapons';

// SSRごとに、実際に複数を対象にできる技か、単体への決め技を指定する。
// 小さな爆風があるだけで全員を範囲役にしない。新規SSRは技の判定も追加する。
type Check = [WeaponId, (w: WeaponDef, basic: WeaponDef) => boolean];
const lineBombs = (w: WeaponDef) => !!w.airstrike && w.airstrike.bombs >= 2
  && w.airstrike.spacing > 0 && w.airstrike.bomb.damage > 0;
const roles: Partial<Record<TankId, Check>> = {
  abyss_knight: ['soul_chain', w => w.cast === 'soulChain' && w.warhead.blastRadius > 0],
  seraph_knight: ['sanctuary', w => w.instant?.kind === 'sanctuary'],
  storm_dragoon: ['thunder_spear', w => (w.warhead.chain?.count ?? 0) >= 2],
  star_princess: ['airstrike', lineBombs],
  flower_fairy: ['bloom', w => w.cast === 'bloom' && !!w.warhead.bloom],
  harmonia: ['sleep_pollen', w => !!w.warhead.sleep && w.warhead.blastRadius > 0],
  marionetta: ['grand_finale', w => w.cast === 'familiarBoost' && (w.familiarBoost?.mult ?? 0) > 1 && !!w.volleyMult],
  life_mage: ['rekindle', w => (w.warhead.rekindle ?? 0) >= 1 && w.warhead.blastRadius > 0],
  firework_maker: ['night_fireworks', lineBombs],
  flag_captain: ['banner_call', w => w.cast === 'banner' && (w.bannerCall?.count ?? 0) >= 2],
  zakar: ['airstrike', lineBombs],
  olga: ['rally', w => (w.warhead.buff?.radius ?? 0) > 0 && (w.warhead.buff?.attack ?? 0) > 1],
  shino: ['smoke_flash', (w, basic) => !!w.smoke && 'damage' in w.smoke && !!basic.melee
    && w.smoke.damage >= 2 * basic.melee.damage],
  glen: ['flame_wave', w => !!w.breath && w.breath.halfDeg > 0 && w.warhead.damage > 0],
  setsuna: ['blizzard', w => w.cast === 'hail' && (w.warhead.zone?.radius ?? 0) > 0],
};

for (const hero of HERO_LIST.filter(t => t.rarity === 'SSR')) {
  it(hero.name + 'に複数対象の技または単体の決め技がある', () => {
    const role = roles[hero.id];
    if (!role) throw Error(hero.name + 'の対象と効果を確認してください');
    const [id, check] = role;
    expect(hero.weapons).toContain(id);
    const b = new Battle({ mode: 'vsAi', stageId: 'highland', seed: 1, atb: true, units: [
      { tankId: hero.id, team: 0, controller: 'human', name: hero.name },
      { tankId: 'guardian', team: 1, controller: 'ai', difficulty: 'hard', name: '敵' },
    ] });
    expect(check(b.weaponFor(b.tanks[0], id), b.weaponFor(b.tanks[0], hero.weapons[0])), id).toBe(true);
  });
}
