import type { TankId } from './tanks';
import type { WeaponDef, WeaponId, WarheadDef } from './weapons';

/** 威力は弾1発分。追撃・範囲・遅延・回復も含めて1手の価値を決める。
 * 通常攻撃は型を反映した後の威力。進化による追加弾1発につき、元の1発分の23%を総威力に加える。 */
interface Plan {
  damage?: number;
  cd?: number;
  radius?: number;
  slow?: number;
  vuln?: number;
  shield?: number;
  speed?: number;
  tune?: (w: WeaponDef, h: WarheadDef) => void;
}
interface Kit {
  play: string;
  counter: string;
  skills: Partial<Record<WeaponId, Plan>>;
}
const shot = (damage: number, cd?: number, extra?: Plan): Plan => ({damage, cd, ...extra});
const jump = (damage: number, speed: number, shield: number, cd = 0): Plan => ({
  speed, shield, cd, tune(w) {
    if (w.leap) w.leap = {...w.leap, damage};
  },
});
const aid = (amount: number, radius: number): Plan => ({
  cd: 1, tune(_, h) {
    if (h.heal) h.heal = {amount: h.heal.amount + amount - 200, radius: Math.max(h.heal.radius, radius)};
  },
});
const turret = (power: number, cd = 0): Plan => ({
  cd, tune(_, h) {
    if (h.turret) h.turret = {...h.turret, damage: Math.round(h.turret.damage * power)};
  },
});
const area = (radius: number, cd: number): Plan => ({
  cd, tune(_, h) {
    if (h.buff) h.buff = {...h.buff, radius: Math.max(radius, h.buff.radius)};
    if (h.ammoMod) h.ammoMod = {...h.ammoMod, radius};
  },
});
const lightning = (damage: number, chain: number, range: number, cd = 1): Plan => ({
  damage, cd, tune(_, h) {
    if (h.chain) h.chain = {...h.chain, range, damage: chain};
  },
});
const raid = (damage: number, cd: number, radius: number): Plan => ({
  cd, tune(w) {
    const a = w.airstrike;
    if (a) w.airstrike = {...a, bomb: {...a.bomb, damage, blastRadius: Math.max(radius, a.bomb.blastRadius)}};
  },
});

// 対策も含めて1人ごとに定義。共用の武器・敵・別の英雄には伝播させない。
export const HERO_SKILLS: Partial<Record<TankId, Kit>> = {
  guardian: {play:'盾を張って飛び込み、仲間のそばから敵を押し出す', counter:'高低差を付け、押し出す先に崖を作らせない', skills:{
    leap:jump(310,535,.16), knock_strike:{tune(w){w.description+='見下ろしでは2秒スタンさせ、ボスの予備動作も止める。';if(w.melee) w.melee={...w.melee,reach:49,knock:300,stun:2,damage:Math.round(w.melee.damage*1.4)};}},
    oath_shield:{cd:1,tune(w){if(w.teamShield) w.teamShield={mult:w.teamShield.mult*2};}},
  }},
  storm: {play:'連射で削り、密集したら上空から拡散', counter:'天井の下か横に広がって受ける', skills:{
    normal:shot(95), bouncer:shot(235,1,{radius:36}), split:{},
  }},
  vulcan: {play:'重弾で足場を崩し、固まった相手には連鎖雷', counter:'味方と間隔を空け、流星を誘う', skills:{
    normal:shot(135), thunder:lightning(235,165,155), meteor:shot(355,2),
  }},
  vulcan_titan: {play:'味方が並べば分裂、遠い敵には追尾を渡す', counter:'強化弾を撃つ前に射手を止める', skills:{
    normal:shot(203), mod_scatter:area(115,1), mod_homing:area(125,0),
  }},
  phantom_mirage: {play:'決闘で狙う敵を固定し、次の狙撃で倒す', counter:'決闘の相手を守護役でかばう', skills:{
    bullet:shot(258), duel_shot:shot(290,1), rail:shot(370,2),
  }},
  phantom: {play:'遠くでは短剣で足を止め、近づいたら背後へ抜ける', counter:'背中を壁に向け、隠れ身が切れた所を狙う', skills:{
    stab:{shield:.13,tune(w){if(w.leap) w.leap={...w.leap,damage:Math.round((w.leap.damage??0)*1.18)};}},
    snare:shot(205,0,{slow:125,radius:42}), ambush:{},
  }},
  medic: {play:'範囲回復で立て直し、聖光で敵を弱らせる', counter:'回復範囲に入れないよう味方を分断する', skills:{
    normal:shot(74), repair:aid(275,96), holy:shot(290,2,{vuln:.18}),
  }},
  crimson_sword: {play:'特攻で距離を詰め、横一列を炎の剣で抜く', counter:'縦に散って炎の通り道を避ける', skills:{
    leap:jump(315,535,.12), crimson_slash:{cd:1}, flame_wave:shot(340,1,{radius:57}),
  }},
  dragonblood: {play:'竜爪で前に出て被弾を逆鱗に変え、近くの敵を一掃', counter:'逆鱗が溜まったら距離を取る', skills:{
    dragon_leap:jump(230,510,.08), wrath_burst:{radius:126}, bulwark:shot(138,1),
  }},
  abyss_knight: {play:'突撃から魂をつなぎ、影の兵をまとめて起爆', counter:'兵が密集する前に範囲攻撃で消す', skills:{
    leap:jump(318,520,.14),
    soul_chain:shot(172,1,{tune(_,h){h.blastRadius = Math.round(h.blastRadius * 1.2);}}),
    abyss_call:shot(322,3,{tune(_,h){h.blastRadius = Math.round(h.blastRadius * 1.25);}}),
  }},
  seraph_knight: {play:'味方の上を飛んで守り、救援か聖域で戦線を戻す', counter:'聖域の回復前に一人を集中攻撃する', skills:{
    seraph_leap:jump(365,590,.18), wing_rescue:shot(215,undefined,{radius:130}), sanctuary:{},
  }},
  elf_archer: {play:'蔓の壁で直線を遮り、橋で射線を通す', counter:'壁の上から投げ込むか足元を削る', skills:{
    normal:shot(257), vine_wall:shot(203,1), vine_bridge:shot(142,0),
  }},
  shadow_hunter: {play:'影渡りで横を取り、影縫いで逃げ道を断つ', counter:'影渡りの着地点を守り、味方を固めない', skills:{
    normal:shot(270), shadow_step:shot(171,0,{shield:.08}), root_arrow:shot(312,2,{slow:75}),
  }},
  storm_dragoon: {play:'槍で前後を貫き、雷雲から連鎖雷を重ねる', counter:'高さと距離をずらし連鎖先を消す', skills:{
    normal:shot(286), storm_cloud:{cd:1},
    thunder_spear:{...lightning(405,220,235,1),radius:42},
  }},
  frost_witch: {play:'氷弾で次の一撃を通し、氷の場で移動を封じる', counter:'足場を渡る前に氷の使い手を止める', skills:{
    normal:shot(74), frost_bolt:shot(229,0,{radius:41}), frozen_ground:shot(213,1,{radius:55}),
  }},
  star_princess: {play:'星門で射線を変え、上空から広い列を攻撃', counter:'天井のある足場に移る', skills:{
    normal:shot(86), star_gate:{shield:.18}, airstrike:raid(181,2,39),
  }},
  smoke_alchemist: {play:'毒を広げ、逃げ道に瘴気を置く', counter:'毒を解除して雲から離れる', skills:{
    normal:shot(177), poison:shot(154,1,{radius:60}), miasma_cloud:shot(211,2),
  }},
  anemone: {play:'人形を射程内に置き、守りながら追撃する', counter:'糸の守りを使う前に人形を壊す', skills:{
    puppet_turret:turret(.8), puppet_guard:{cd:1},
  }},
  iron_gunner: {play:'初手から貫通弾。壁には掘削、孤立した敵には狙撃', counter:'一直線を避け、別々の足場に立つ', skills:{
    bullet_pierce:shot(310,0), drill_shot:shot(365,1,{radius:64}), rail:shot(402,2),
  }},
  cat_blades: {play:'高所から弧を描いて斬り、入れ替えで孤立させる', counter:'上を取らせず、着地先に攻撃を置く', skills:{
    stab:{speed:490,shield:.12}, swap_blade:shot(274,1,{slow:85}), ambush:{},
  }},
  sakura_miko: {play:'桜の結界で仲間を癒し、盾を張りながら弱体を返す', counter:'結界外へ押し出し、直接攻撃する', skills:{
    normal:shot(79), sakura_field:{cd:1,tune(_,h){if(h.zone) h.zone={...h.zone,radius:150,amount:h.zone.amount+70};}},
    purge_return:shot(300,1,{radius:46,shield:.14}),
  }},
  twilight_priest: {play:'吸命で攻守を両立し、仲間が集まれば鼓舞', counter:'回復を封じて仲間から離す', skills:{
    life_drain:shot(245,0), repair:aid(230,80), rally:area(96,1),
  }},
  flower_fairy: {play:'花粉で毒と眠りを入れ、弱体が重なったら全体開花', counter:'開花前に弱体を解除する', skills:{
    sleep_pollen:shot(108,1,{radius:80,shield:.12,tune(w){w.nextDelayMult=.5;}}), repair:aid(213,85),
    bloom:{cd:0},
  }},
  powder_alchemist: {play:'樽を置き、次の爆風や仲間の攻撃で着火', counter:'爆薬樽を先に壊し、自分から離す', skills:{
    normal:shot(195), fire_field:shot(185,1), powder_keg:{tune(_,h){if(h.keg) h.keg={...h.keg,blastRadius:h.keg.blastRadius+12};}},
  }},
  quick_gunner: {play:'閃光で遅らせて近くから連射を重ねる', counter:'高低差で弾を散らす', skills:{
    bullet:shot(108), triple_shot:shot(149,1), flash_bomb:shot(330,1,{slow:102}),
  }},
  harmonia: {play:'花粉で敵を休ませ、直前の仲間にもう一手渡す', counter:'再行動させたい攻撃役を先に止める', skills:{
    normal:shot(64), encore:{cd:2}, sleep_pollen:shot(45,1,{radius:58}),
  }},
  marionetta: {play:'騎士の追撃は糸で狙い、使い魔が2体以上なら号令', counter:'騎士を射程外に置くか先に壊す', skills:{
    puppet_knight:turret(1), puppet_thread:shot(165,0), grand_finale:{tune(w){w.volleyMult=1.8;}},
  }},
  life_mage: {play:'余力があれば命を燃やし、追い込まれたら再燃', counter:'HPを少しだけ削って放置せず、一気に倒す', skills:{
    flame_bolt:shot(309), life_flame:{cd:1,shield:.16}, rekindle:shot(331,2,{radius:64}),
  }},
  magnet_tinker: {play:'大磁石で集め、印が重なったら磁力崩し', counter:'磁石の範囲に二人で入らない', skills:{
    magnet_shot:shot(248,0,{radius:40}), big_magnet:shot(208,1,{radius:58}), magnet_crush:shot(264,2,{radius:68}),
  }},
  firework_maker: {play:'大玉で足場を削ってから、夜空の千輪で横一列を覆う', counter:'屋根の下へ避難するか縦に分かれる', skills:{
    firework:shot(312,0,{radius:58}), starmine:shot(340,1,{radius:83}), night_fireworks:raid(185,1,43),
  }},
  flag_captain: {play:'投げ旗で加速。陽光の旗印で1人、号令で2人が再行動', counter:'旗のそばから仲間を押し出す', skills:{
    flag_throw:shot(222,0,{radius:36,tune(w,h){w.flagHaste=65; h.craterRadius=24;}}), sun_banner:area(119,1), banner_call:{},
  }},
  gambler: {play:'サイコロで勝負し、壁際は跳弾、開けた所は狙撃', counter:'壁に背を付けず射線を切る', skills:{
    dice_shot:shot(254), bouncer:shot(241,1), rail:shot(352,2),
  }},
  porter: {play:'味方を鼓舞し、接近したい仲間を敵のそばへ運ぶ', counter:'着地先に炎や氷の場を置く', skills:{
    normal:shot(249), rally:area(115,1), ally_throw:{cd:1,shield:.12},
  }},
  clock_tinker: {play:'ぜんまい兵を先に置き、整備で兵と仲間を守る', counter:'兵が増える前に本体か兵を集中攻撃する', skills:{
    tin_soldier:turret(.56), tune_up:{},
  }},
  zakar: {play:'開幕から冥府の兵と攻め、竜群で横一列を弱らせる', counter:'天井を使い、同じ場所に留まらない', skills:{
    normal:{}, meteor:{cd:1}, airstrike:raid(171,2,36),
  }},
  drax_hunter: {play:'地面を割って敵を止め、障壁で進路を塞ぐ', counter:'段差を使い一か所に集まらない', skills:{
    normal:shot(221), terrain:shot(246,1), bulwark:shot(125,1),
  }},
  baldo: {play:'壁で味方を守り、近づく敵を押し返す', counter:'遠くから壁を越えて攻撃する', skills:{
    normal:shot(218), knock_strike:{tune(w){if(w.melee) w.melee={...w.melee,reach:58};}}, bulwark:shot(167,1),
  }},
  olga: {play:'教えで味方を強化し、連鎖雷で残った敵を仕留める', counter:'強化役と射手を分断する', skills:{
    normal:{}, thunder:lightning(214,146,162), rally:{},
  }},
  shino: {play:'居合いで切り込み、影渡りで次の一閃を強化', counter:'一直線に並ばず、分身を軽い攻撃で消す', skills:{
    iai:{shield:.16,tune(w){if(w.melee) w.melee={...w.melee,damage:Math.round(w.melee.damage*1.11)};}},
    smoke_step:{cd:1}, smoke_flash:{cd:1,shield:.17,tune(w){
      w.nextDelayMult=.7;
      if(w.smoke && 'damage' in w.smoke) w.smoke={...w.smoke, damage:Math.round(w.smoke.damage*1.1), radius:Math.round(w.smoke.radius*1.15)};
    }},
  }},
  glen: {play:'火竜の巣で変身し、早まった次の手番で扇状の咆哮', counter:'扇の横へ回るか炎から押し出す', skills:{
    normal:shot(273,undefined,{shield:.12,tune(w){w.nextDelayMult=.7;}}), fire_field:shot(268,1,{shield:.18,tune(w){w.nextDelayMult=.5;}}), flame_wave:shot(461,1),
  }},
  setsuna: {play:'氷に留まり仲間を守り、近づいた敵に雹を降らせる', counter:'氷の外に押し出し、遠くから攻める', skills:{
    normal:shot(195),
    frozen_ground:shot(150,1,{tune(w){w.nextDelayMult=.5;}}),
    blizzard:shot(260,1,{tune(_,h){if(h.zone) h.zone={...h.zone,radius:Math.round(h.zone.radius*1.25)};}}),
  }},
};

export function applyPlan(w: WeaponDef, plan: Plan, base: WeaponDef, evolved?: WeaponDef): WeaponDef {
  if (!Object.keys(plan).length) return w;
  const h = {...w.warhead};
  const out = {...w, warhead:h};
  if (plan.damage !== undefined) {
    const count = w.volley?.count ?? 1;
    const extra = evolved ? Math.max(0,(evolved.volley?.count ?? 1) - (base.volley?.count ?? 1)) : 0;
    const growth = evolved && base.warhead.damage ? evolved.warhead.damage / base.warhead.damage : 1;
    h.damage = Math.round(plan.damage * growth * (count - extra + extra * .23) / count);
  }
  if (plan.cd !== undefined) {
    const cut = base.cooldownTurns !== undefined && evolved?.cooldownTurns !== undefined
      ? Math.max(0, base.cooldownTurns - evolved.cooldownTurns) : 0;
    out.cooldownTurns = Math.max(plan.cd ? 1 : 0, plan.cd - cut);
  }
  if (plan.radius) h.blastRadius = Math.max(h.blastRadius, plan.radius);
  if (plan.slow) h.snare = {delay: Math.max(h.snare?.delay ?? 0, plan.slow)};
  if (plan.vuln) h.vuln = Math.max(h.vuln ?? 0, plan.vuln);
  if (plan.shield) out.entryShield = plan.shield;
  if (plan.speed && w.leap) out.leap = {...w.leap,speed:plan.speed};
  plan.tune?.(out,h);
  return out;
}
