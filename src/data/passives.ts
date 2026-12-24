import { COVER_REDUCTION, type TankDef } from './tanks';
import { MAX_SKILL_LEVEL } from './skillLevels';

// 通常技の説明とは分け、実際の自動効果と表示値を同じ定義から作る。
// Lv2〜4 は各1段階、Lv5 だけ2段階伸びる。
export function passiveOf(d: TankDef, level = 1) {
  const lv = Math.max(1, Math.min(MAX_SKILL_LEVEL, Math.floor(level) || 1));
  const n = lv === MAX_SKILL_LEVEL ? lv : lv - 1;
  const pct = (v: number) => Math.round(v * 1000) / 10 + '％';
  const mult = (v: number) => '×' + Number(v.toFixed(3));
  const effect = (label: string, value: string | number, text: string, bonus: Partial<TankDef>, name = d.trait.name) =>
    ({ title: `パッシブ【${name}】Lv${lv}`, text, bonus, lv, label, value: String(value) });
  switch (d.id) {
    case 'guardian': case 'seraph_knight': case 'abyss_knight': case 'elf_archer': case 'baldo': {
      const intercept = d.intercept! + 4 * n;
      return effect('かばう距離', intercept, `距離${intercept}以内の仲間をかばう。肩代わり時のダメージを${pct(COVER_REDUCTION)}軽減。`, { intercept }, 'かばう');
    }
    case 'storm': {
      const shotHitPad = (d.shotHitPad ?? 0) + (lv === MAX_SKILL_LEVEL ? 1 : 0);
      const guideMult = d.guideMult! + n * .1;
      return effect('予測線', mult(guideMult) + (lv === MAX_SKILL_LEVEL ? '・判定＋1' : ''), '予測線の長さ' + mult(guideMult) + '。ボス以外は頭への命中で一撃必殺。' + (lv === MAX_SKILL_LEVEL ? '矢の当たり判定が1広がる。' : ''), { guideMult, shotHitPad });
    }
    case 'vulcan': case 'frost_witch': case 'star_princess': case 'olga': {
      const range = d.homing!.range + 6 * n;
      return effect('追尾距離', range, `追尾する弾が敵を捉える距離が${range}になる。`, { homing: { ...d.homing!, range } }, '魔法追尾');
    }
    case 'phantom': {
      const hitRefundMove = d.hitRefundMove! + 5 * n;
      return effect('移動力回復', hitRefundMove, `斬撃が命中すると移動力が${hitRefundMove}戻る。ジャンプの消費なし。`, { hitRefundMove });
    }
    case 'shino': {
      const hookCostMult = d.hookCostMult! - .05 * n;
      return effect('フック消費', pct(hookCostMult) + (lv === MAX_SKILL_LEVEL ? '・歩行距離＋10％' : ''), 'ジャンプの消費なし。フックの消費は通常の' + pct(hookCostMult) + '。' + (lv === MAX_SKILL_LEVEL ? '歩ける距離＋10％。' : ''), { hookCostMult, moveRange: d.moveRange * (lv === MAX_SKILL_LEVEL ? 1.1 : 1) });
    }
    case 'phantom_mirage': case 'magnet_tinker': case 'porter': {
      const bonus = d.markOnHit!.bonus + n * .03;
      return effect('印の威力', mult(1 + bonus), '攻撃命中で弱点の印を付け、仲間の次の一撃を' + mult(1 + bonus) + 'にする。', { markOnHit: { bonus } }, '弱点の印');
    }
    case 'iron_gunner': {
      const rail = d.weaponHeadAdd!.rail! + n * .1;
      return effect('頭への倍率', '＋' + Number(rail.toFixed(2)), '狙撃弾の頭への命中倍率＋' + Number(rail.toFixed(2)), { weaponHeadAdd: { ...d.weaponHeadAdd, rail } });
    }
    case 'medic':
      return effect('行動短縮', n * 5, '味方への頭の一撃必殺を防ぐ。' + (n ? `回復した仲間の行動を${n * 5}早める。` : ''), { healHaste: n * 5 });
    case 'crimson_sword': {
      const attack = d.lastStand!.attack + .03 * n;
      return effect('最大攻撃上昇', pct(attack), '残りHPが少ないほど攻撃力が上がる。最大＋' + pct(attack) + '。一度だけHP1で耐える。', { lastStand: { ...d.lastStand!, attack } });
    }
    case 'dragonblood': {
      const rate = d.wrath!.rate + .04 * n;
      return effect('蓄積率', pct(rate), '被ダメージの' + pct(rate) + 'を蓄え、次の命中時に上乗せ。上限は最大HPの80％。', { wrath: { ...d.wrath!, rate } });
    }
    case 'shadow_hunter': {
      const power = d.preyHunt!.mult + .05 * n;
      return effect('影矢の威力', mult(power), '獲物に向かう影矢の威力' + mult(power) + '。', { preyHunt: { mult: power } });
    }
    case 'storm_dragoon': {
      const damage = d.landShock!.damage + 10 * n;
      return effect('着地威力', damage, `ジャンプの着地時、周囲に威力${damage}の衝撃波を放つ。`, { landShock: { ...d.landShock!, damage } });
    }
    case 'smoke_alchemist': {
      const corrode = d.corrode! + n * .02;
      return effect('毒への追加ダメージ', pct(corrode), '毒を与えた敵が仲間から受けるダメージ＋' + pct(corrode), { corrode });
    }
    case 'cat_blades': {
      const rangedHunt = d.rangedHunt! + n * .08;
      return effect('後衛への威力', mult(rangedHunt), '手番最初の跳び掛かりは後衛に威力' + mult(rangedHunt), { rangedHunt });
    }
    case 'twilight_priest': {
      const lowHpHealMult = d.lowHpHealMult! + n * .05;
      return effect('回復量', mult(lowHpHealMult), 'HP半分以下の仲間への回復量' + mult(lowHpHealMult), { lowHpHealMult });
    }
    case 'flower_fairy': {
      const regen = d.healRegen!;
      const rate = regen.pct + n * .006;
      return effect('毎手番の回復', pct(rate), `癒した仲間は${regen.turns}手番、毎回HPを${pct(rate)}回復。`, { healRegen: { ...regen, pct: rate } });
    }
    case 'powder_alchemist': {
      const pyro = d.pyro! + n * .05;
      return effect('火の海での威力', mult(pyro), '味方の火の海にいる敵への威力' + mult(pyro), { pyro });
    }
    case 'quick_gunner':
      return effect('待ち時間短縮', pct(.02 * n), '同じ手番に2回撃てる。' + (n ? '手番の待ち時間−' + pct(.02 * n) : ''), { delayMult: d.delayMult * (1 - .02 * n) });
    case 'harmonia': {
      const lullaby = d.lullaby! + .05 * n;
      return effect('起こす一撃', mult(lullaby), '子守歌で眠らせた敵を起こす一撃の威力' + mult(lullaby), { lullaby });
    }
    case 'marionetta': case 'clock_tinker': {
      const turretAura = (d.turretAura ?? 0) + .03 * n;
      return effect('使い魔の攻撃上昇', pct(turretAura), (d.openingFamiliar ? '開幕にからくり騎士を召喚。' : '') + (turretAura ? '味方の使い魔の攻撃＋' + pct(turretAura) : ''), { turretAura });
    }
    case 'life_mage': {
      const self = d.twinTurn!.self - .003 * n;
      return effect('消費HP', pct(self), '2回続けて行動。2回のうち最初だけ最大HPの' + pct(self) + 'を消費。', { twinTurn: { self } });
    }
    case 'firework_maker': {
      const crowdBlast: [number, number, number] = [...d.crowdBlast!];
      crowdBlast.forEach((_, i) => crowdBlast[i] = d.crowdBlast![i] + .05 * n);
      return effect('2・3・4体以上', crowdBlast.map(mult).join('／'), '爆発に巻き込んだ敵が2・3・4体以上で威力' + crowdBlast.map(mult).join('／'), { crowdBlast });
    }
    case 'flag_captain': {
      const radius = d.flagBearer!.radius + 5 * n;
      return effect('旗の範囲（横×縦）', `${radius}×${radius * .6}`, `横${radius}・高さ${radius * .6}以内の仲間1人を投げ旗で加速。陽光の旗印か待機で再行動、号令なら最大2人。`, { flagBearer: { radius } });
    }
    case 'zakar': {
      const damage = d.familiarBurst!.damage + 15 * n;
      return effect('爆発威力', damage, `開幕に冥府の兵を1体召喚。兵の時間切れ時に威力${damage}の爆発。`, { familiarBurst: { ...d.familiarBurst!, damage } });
    }
    case 'drax_hunter': {
      const big = d.hunter!.big + .03 * n;
      return effect('対ボス・大型', mult(big), 'ボス・大きな魔物への威力' + mult(big) + '。移動封じ中はさらに×1.3。', { hunter: { ...d.hunter!, big } });
    }
    case 'glen': case 'setsuna': {
      const form = d.fieldForm!;
      const attack = form.attack + .05 * n;
      return effect('変身中の攻撃', mult(attack), (d.id === 'glen' ? '火の海' : '凍る大地・吹雪') + 'で' + form.name + 'に変身。攻撃' + mult(attack) + (form.taken < 1 ? '、被ダメージ35％減。' : '。'), { fieldForm: { ...form, attack } });
    }
    default: return null;
  }
}
