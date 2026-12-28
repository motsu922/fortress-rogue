import type { ValleyMove } from './valleyKit';
import { SKILL_STEP } from './skillLevels';

/** 見下ろし戦闘の、3人で共有するエネルギー（DECISIONS 721、数値はすべて仮）。時間でたまり、技のコストに払う。 */
export const ENERGY = {
  max: 10, start: 4,
  /** 1たまるまでの秒数 */
  sec: .6,
  /** 待ち時間で使うより技の回数が減る分、1回の威力と回復を上げる */
  power: 1.5,
  /** Lv5の開幕特典1枠につき追加する量 */
  opening: 2,
  /** 星の紋章で、エネルギーのたまる速さに掛ける倍率 */
  star: 1.25,
  /** 弓使いの「頭に当てると即死」が効く、敵の残りHPの割合 */
  finish: .35,
  /** 技の段階（DECISIONS 725）。溜め（費用が big 未満・以上）→発射→着弾まで（距離÷速さを lo〜hi に収める）。
   * 溜めの間は、仲間の通常攻撃も止める */
  cast: { big: 4, windup: [.42, .62], speed: 640, lo: .34, hi: .62, meteor: .78, swing: .56 },
  /** 通常攻撃は英雄ごとの間隔で撃つ。減った回数の分、1回を重くする割合（1で前と同じ量）と、甲殻に入る数 */
  basic: { keep: .7, shell: 2 },
  /** 吹き飛ばし：技の強さ×reach を min〜max の距離に収め、time 秒で弧を描いて飛び、着地後 down 秒は動けない（DECISIONS 729） */
  fling: { reach: .85, min: 130, max: 260, time: .42, height: .3, down: .5 },
  /** コンボ：前の技を放ってからこの秒数以内に、別の仲間の技を使うと、前の仲間の効果が乗る（DECISIONS 727）。
   * 重ねるのは直前の2人まで */
  combo: { window: 2, helpers: 2 },
  /** おまかせは、ここまでためてから使う（仲間が危ない時の回復はすぐ） */
  autoSave: 7, autoTurn: 5,
} as const;

/** 技の型。cost：コストの倍率、gain：1エネルギーあたりの強さ、
 * hits：甲殻の敵に1回当てたときに削れる数（手数）。 */
export type Rhythm = 'quick' | 'steady' | 'heavy';
export const RHYTHMS: Record<Rhythm, { name: string; info: string; cost: number; gain: number; hits: number }> = {
  // 威力がコストに比例するので、1エネルギーあたりはどの型もほぼ同じ。違いは手数・一撃・出しやすさ。
  quick: { name: '軽技', info: '安い技を続けて出せる', cost: .6, gain: 1.08, hits: 3 },
  steady: { name: '標準', info: '扱いやすい', cost: 1, gain: 1, hits: 2 },
  heavy: { name: '大技', info: 'ためて大きな一撃', cost: 1.55, gain: 1, hits: 1 },
};
const QUICK = ['storm', 'phantom', 'shadow_hunter', 'cat_blades', 'hood_sword', 'quick_gunner', 'acrobat', 'shadow_assassin',
  'frost_witch', 'marionetta', 'moon_huntress', 'crimson_sword', 'harmonia', 'smoke_alchemist', 'baldo', 'sakura_miko', 'setsuna'];
const HEAVY = ['vulcan', 'phantom_mirage', 'iron_gunner', 'magic_marksman', 'cannon_princess', 'moon_witch', 'commander', 'abyss_knight',
  'dragonblood', 'star_princess', 'firework_maker', 'glen', 'zakar', 'storm_dragoon', 'life_mage', 'apprentice_mage', 'powder_alchemist',
  'shino', 'seraph_knight'];
const TYPE = new Map<string, Rhythm>([...QUICK.map(id => [id, 'quick'] as const), ...HEAVY.map(id => [id, 'heavy'] as const)]);
export const rhythmOf = (hero: string): Rhythm => TYPE.get(hero) ?? 'steady';

/** 測った1エネルギーあたりの強さが外れていた技だけ、威力に掛ける補正（DECISIONS 721 の測定） */
const TUNE: Record<string, number> = {
  // 敵が固まると全弾が当たる範囲技
  'firework_maker:starmine': .62, 'firework_maker:night_fireworks': .7, 'star_princess:airstrike': .75, 'zakar:airstrike': .95,
  'glen:fire_field': .6, 'glen:flame_wave': .62, 'iron_gunner:drill_shot': .85, 'crimson_sword:crimson_slash': .85, 'marionetta:puppet_thread': .85,
  // 弾が散る・効果が控えめで、コストに見合わなかった技
  'storm:split': 2.5, 'storm:bouncer': 1.2, 'gambler:rail': 1.5, 'gambler:bouncer': 1.15, 'vulcan:thunder': 1.7, 'vulcan:meteor': 1.4, 'medic:holy': 1.2,
  'quick_gunner:triple_shot': 1.35, 'quick_gunner:flash_bomb': 1.2, 'olga:thunder': 2.2, 'abyss_knight:abyss_call': 1.25,
  'life_mage:rekindle': .8, 'elf_archer:leaf_arrow': 1.5, 'shadow_hunter:root_arrow': 1.2, 'drax_hunter:terrain': 1.4, 'cat_blades:swap_blade': 1.15, 'baldo:knock_strike': 1.15,
  // 火力2人と組むと沈んでいた支援の技（DECISIONS 765）
  'frost_witch:frost_bolt': 1.4, 'frost_witch:frozen_ground': 1.4, 'smoke_alchemist:poison': 1.4, 'smoke_alchemist:miasma_cloud': 1.3,
  'storm_dragoon:storm_cloud': 1.6, 'storm_dragoon:thunder_spear': 1.6,
};
/** 威力が型で変わらない技のうち、標準のコストでは安すぎた技 */
const COST: Record<string, number> = { 'powder_alchemist:powder_keg': 4 };

/** 効果が威力で決まる技か。守り・補助・設置は効果の大きさが変わらないので、型に関係なく標準のコストにする。 */
export const scales = (m: ValleyMove) => m.art !== 'shield' && m.art !== 'rally' && (m.power > 0 || !!m.w.warhead.heal);

/** 技の役割（docs/wip/skill-roles.md）。hits：甲殻に1回当てたときに削れる数 */
export type Role = 'rush' | 'pierce' | 'sweep' | 'bind' | 'guard' | 'aid';
export const ROLES: Record<Role, { name: string; info: string; hits: number }> = {
  rush: { name: '手数', info: '安く、何度も当てる', hits: 4 },
  pierce: { name: '一撃', info: 'ためて、重い一撃で貫く', hits: 1 },
  sweep: { name: '範囲', info: 'まとめて当てる', hits: 2 },
  bind: { name: '足止め', info: '敵の動きを止める', hits: 2 },
  guard: { name: '守り', info: '仲間を守る', hits: 1 },
  aid: { name: '強化', info: '仲間を強くする', hits: 1 },
};
/** 役割とコストを決めた技。まず4人で試作し、残りは型からの仮の値を使う。 */
const SKILLS: Record<string, { role: Role; cost: number }> = {
  'guardian:knock_strike': { role: 'bind', cost: 2 }, 'guardian:oath_shield': { role: 'guard', cost: 4 },
  'storm:bouncer': { role: 'rush', cost: 2 }, 'storm:split': { role: 'sweep', cost: 4 },
  'vulcan:thunder': { role: 'sweep', cost: 5 }, 'vulcan:meteor': { role: 'pierce', cost: 9 },
  'medic:repair': { role: 'guard', cost: 4 }, 'medic:holy': { role: 'sweep', cost: 5 },
  // 2組目の6人（DECISIONS 734）
  'crimson_sword:crimson_slash': { role: 'rush', cost: 3 }, 'crimson_sword:flame_wave': { role: 'sweep', cost: 4 },
  'phantom:snare': { role: 'bind', cost: 2 }, 'phantom:ambush': { role: 'guard', cost: 3 },
  'phantom_mirage:duel_shot': { role: 'bind', cost: 4 }, 'phantom_mirage:rail': { role: 'pierce', cost: 8 },
  'vulcan_titan:mod_scatter': { role: 'aid', cost: 4 }, 'vulcan_titan:mod_homing': { role: 'aid', cost: 3 },
  'gambler:bouncer': { role: 'rush', cost: 3 }, 'gambler:rail': { role: 'pierce', cost: 5 },
  'porter:rally': { role: 'aid', cost: 2 }, 'porter:ally_throw': { role: 'bind', cost: 3 },
  // 3組目の6人（DECISIONS 736）
  'iron_gunner:drill_shot': { role: 'sweep', cost: 5 }, 'iron_gunner:rail': { role: 'pierce', cost: 9 },
  'quick_gunner:triple_shot': { role: 'rush', cost: 2 }, 'quick_gunner:flash_bomb': { role: 'bind', cost: 3 },
  'smoke_alchemist:poison': { role: 'bind', cost: 2 }, 'smoke_alchemist:miasma_cloud': { role: 'bind', cost: 5 },
  'olga:thunder': { role: 'sweep', cost: 4 }, 'olga:rally': { role: 'aid', cost: 4 },
  'glen:fire_field': { role: 'sweep', cost: 4 }, 'glen:flame_wave': { role: 'pierce', cost: 7 },
  'marionetta:puppet_thread': { role: 'rush', cost: 2 }, 'marionetta:grand_finale': { role: 'aid', cost: 6 },
  // 4組目の6人（DECISIONS 739）
  'dragonblood:wrath_burst': { role: 'pierce', cost: 2 }, 'dragonblood:bulwark': { role: 'guard', cost: 4 },
  'abyss_knight:soul_chain': { role: 'bind', cost: 4 }, 'abyss_knight:abyss_call': { role: 'sweep', cost: 8 },
  'seraph_knight:wing_rescue': { role: 'guard', cost: 5 }, 'seraph_knight:sanctuary': { role: 'guard', cost: 7 },
  'baldo:knock_strike': { role: 'bind', cost: 2 }, 'baldo:bulwark': { role: 'guard', cost: 5 },
  'drax_hunter:terrain': { role: 'bind', cost: 4 }, 'drax_hunter:bulwark': { role: 'guard', cost: 5 },
  'setsuna:frozen_ground': { role: 'bind', cost: 4 }, 'setsuna:blizzard': { role: 'bind', cost: 5 },
  'saint:revive': { role: 'aid', cost: 6 },
  // 5組目の6人（DECISIONS 740）
  'elf_archer:leaf_arrow': { role: 'sweep', cost: 5 }, 'elf_archer:vine_bind': { role: 'bind', cost: 3 },
  'shadow_hunter:shadow_step': { role: 'rush', cost: 2 }, 'shadow_hunter:root_arrow': { role: 'bind', cost: 4 },
  'storm_dragoon:storm_cloud': { role: 'sweep', cost: 5 }, 'storm_dragoon:thunder_spear': { role: 'pierce', cost: 7 },
  'frost_witch:frost_bolt': { role: 'bind', cost: 2 }, 'frost_witch:frozen_ground': { role: 'bind', cost: 5 },
  'star_princess:star_gate': { role: 'aid', cost: 5 }, 'star_princess:airstrike': { role: 'sweep', cost: 8 },
  'firework_maker:starmine': { role: 'sweep', cost: 6 }, 'firework_maker:night_fireworks': { role: 'sweep', cost: 8 },
  // 6組目の6人（DECISIONS 741）
  'cat_blades:swap_blade': { role: 'bind', cost: 2 }, 'cat_blades:ambush': { role: 'guard', cost: 3 },
  'shino:smoke_step': { role: 'aid', cost: 2 }, 'shino:smoke_flash': { role: 'pierce', cost: 6 },
  'life_mage:life_flame': { role: 'aid', cost: 0 }, 'life_mage:rekindle': { role: 'pierce', cost: 8 },
  'zakar:meteor': { role: 'aid', cost: 4 }, 'zakar:airstrike': { role: 'sweep', cost: 9 },
  'powder_alchemist:fire_field': { role: 'sweep', cost: 5 }, 'powder_alchemist:powder_keg': { role: 'pierce', cost: 4 },
  'magnet_tinker:big_magnet': { role: 'bind', cost: 4 }, 'magnet_tinker:magnet_crush': { role: 'sweep', cost: 6 },
  // 7組目の6人（DECISIONS 749）
  'anemone:puppet_guard': { role: 'guard', cost: 3 },
  'sakura_miko:sakura_field': { role: 'guard', cost: 4 }, 'sakura_miko:purge_return': { role: 'bind', cost: 2 },
  'twilight_priest:repair': { role: 'guard', cost: 4 }, 'twilight_priest:rally': { role: 'aid', cost: 4 },
  'flower_fairy:repair': { role: 'guard', cost: 3 }, 'flower_fairy:bloom': { role: 'sweep', cost: 5 },
  'harmonia:encore': { role: 'aid', cost: 5 }, 'harmonia:sleep_pollen': { role: 'bind', cost: 3 },
  'flag_captain:sun_banner': { role: 'aid', cost: 4 }, 'flag_captain:banner_call': { role: 'aid', cost: 7 },
};
/** 役割を決めた技だけ、その役割 */
export const roleOf = (hero: string, m: ValleyMove): Role | undefined => SKILLS[hero + ':' + m.w.id]?.role;
/** 英雄ごとのエネルギーの癖。数値は仮 */
export const QUIRKS: Record<string, string> = {
  guardian: '仲間をダメージから守るほど、エネルギーが増える',
  storm: 'とどめを刺すと、エネルギー＋1',
  vulcan: '満タンから撃つ隕石は、威力1.3倍',
  medic: 'HP半分以下の仲間を技で癒すと、エネルギー＋1',
  crimson_sword: '自分のHPが半分以下の間、技のコスト−1',
  phantom: '背後から斬ると、エネルギー＋1（3秒に1回）。隠れ身の後の一撃は必ず背後から',
  phantom_mirage: '決闘の相手が倒れると、エネルギー＋1',
  vulcan_titan: '改造した技でとどめを刺すと、エネルギー＋1',
  gambler: 'サイコロを振るたびに「大穴狙い」のコストが変わる。大きい目ほど安く、6の目ならエネルギー＋2',
  porter: '弁当を食べた仲間は、次の技のコスト−3',
  iron_gunner: '1発の技を2体以上に当てると、エネルギー＋1',
  quick_gunner: '「連射」を3回使うと、次の「連射」はコスト0',
  smoke_alchemist: '毒を受けている敵が倒れると、エネルギー＋1',
  olga: '「師の教え」を受けた仲間は、次の技のコスト−1',
  glen: '火竜の姿でいる間、3秒ごとにエネルギー＋1',
  marionetta: '味方の使い魔1体につき、「千の糸の号令」のコスト−1（3体まで）',
  dragonblood: 'ダメージを受けて逆鱗をためるほど「逆鱗解放」が強くなる',
  abyss_knight: '自分の影の兵1体につき、「深淵の号令」のコスト−1',
  seraph_knight: 'HPが3割以下の仲間がいる間、「天翼の救援」のコストは2',
  baldo: '自分のHPが半分以下の間、「門の大盾」のコスト−2',
  drax_hunter: '網にかかった敵が倒れると、エネルギー＋2（網1回につき1度）',
  setsuna: '「白狼の庭」の後、最初の「雪嵐の遠吠え」はコスト−2',
  elf_archer: '縛られた敵に「葉風の矢」を当てると、1体につきエネルギー＋1（1回2体まで）',
  shadow_hunter: '「影縫いの矢」を当てた敵が獲物になり、倒れるとエネルギー＋2（獲物は1体だけ）',
  storm_dragoon: '雷雲が出ている間、「雷槍」のコスト−2',
  frost_witch: '自分が凍らせた敵を仲間が倒すと、エネルギー＋1',
  star_princess: '星の門が開いている間、「流星群」のコスト−2',
  firework_maker: '1回の技で4体以上を巻き込むと、エネルギー＋2',
  cat_blades: '弓や魔法で遠くから攻撃する敵を倒すと、エネルギー＋1',
  shino: '「煙幕・影渡り」の後4秒以内の「紅月一閃」で敵を倒すと、エネルギー＋2',
  life_mage: '「燃え上がる命」はコスト0。自分のHPを燃やして、エネルギー＋2',
  zakar: '自分の冥府の兵が消えると、エネルギー＋1',
  powder_alchemist: '「爆薬樽」が仲間の爆発で起爆すると、エネルギー＋2',
  magnet_tinker: '「大磁石」が3体以上を引き寄せると、エネルギー＋2',
  anemone: '使い魔が敵を倒すと、エネルギー＋1',
  sakura_miko: '「祓い返し」で仲間の傷を祓うと、1人につきエネルギー＋1（1回2人まで）',
  twilight_priest: 'HP半分以下の仲間には、「黄昏の癒し」と「祈りの鐘」が強く効く',
  flower_fairy: '敵全員の状態異常が合わせて3つ以上あるときに「開花」を使うと、エネルギー＋2',
  harmonia: '「アンコール」は、仲間が最後に使った技を無料でもう一度出させる。高い技のあとほど得',
  flag_captain: '旗槍の突きを4回当てるごとに、エネルギー＋1',
};
/** 防御のある敵にも、技の威力に関係なくダメージを通せる英雄 */
export const BREAKERS = ['iron_gunner', 'smoke_alchemist', 'vulcan_titan'];
export const QUIRK = {
  /** アルト：最大HPのこの割合ぶん、仲間へのダメージを受け止めるごとに＋1 */
  guard: { per: .08 },
  kill: 1, meteor: 1.3, rescue: 1,
  /** カイエン：HPがこの割合以下で技が安くなる */
  rage: { hp: .5, off: 1 },
  /** レン：背後からの一撃。続けて数えない秒数 */
  back: { gain: 1, wait: 3 },
  duel: 1,
  /** テオ：改造した技の威力（弾の技／ほかの技に分裂／ほかの技に追尾）、甲殻への手数の倍率、とどめで得る量 */
  mod: { shot: 1.8, split: 3, aim: 2.4, hits: 3, gain: 1 },
  /** ラッキ：出目（1〜6）ごとの大穴狙いのコスト、6の目で得る量、おまかせが使うコストの上限 */
  dice: { cost: [9, 8, 6, 5, 3, 1], six: 2, auto: 5 },
  /** ゴンザ：弁当で引くコスト。仲間投げの着地の威力（通常攻撃の倍率）・スタンの秒数・範囲 */
  /** グレイヴ：狙撃弾が貫く数／リリィ：無料になるまでの回数／グレン：＋1までの秒数／マリオネッタ：引くコストの上限 */
  line: { gain: 1, foes: 2, pierce: 2 }, rapid: 3, venom: 1, lesson: 1, drake: 3, strings: 3,
  /** グレイヴ：破甲弾が防御を壊す秒数と、その間に甲殻を削る倍率 */
  crack: { sec: 5, hits: 3 },
  /** ガルド：竜鱗の壁で仲間をかばう秒数・受けるダメージの倍率。おまかせが逆鱗解放を使う、たまった量（最大HPの割合） */
  scales: { sec: 5, taken: .5, auto: .2 },
  /** セラフィナ／バルド：安くなるHPの割合と、コスト・引く量。ドラクス：網で得る量。セツナ：引く量 */
  wing: { hp: .3, cost: 2 }, gate: { hp: .5, off: 2 }, net: 2, howl: 2,
  /** リーフェ：縛られた敵を射抜いて得る量の、技1回での上限。ノクト：獲物で得る量。
   * ジーク・アストレア：雷雲・星門の間に引く量。フリージア：得る量。ヒバナ：巻き込む数と得る量 */
  leaf: 2, vine: .22, hunt: 2, field: 2, ice: 1, bloom: { foes: 4, gain: 2 },
  /** ミャオ：遠くから攻撃する敵を倒して得る量。シノ：影渡りの力が残る秒数と、一閃で倒して得る量。
   * イグニス：命で買う量、次の2回の攻撃に足す倍率、使えなくなるHPの割合（おまかせは auto まで）。ザカール：兵が消えて得る量。ボルカ：仲間に起爆してもらって得る量。マグナ：引き寄せる数と得る量 */
  prowl: 1, veil: { sec: 4, gain: 2 }, life: { gain: 2, boost: .3, hp: .2, auto: .6 }, legion: 1, spark: 2, pull: { foes: 3, gain: 2 },
  /** サクヤ：傷を祓える秒数・得る数の上限・縛る秒数（基本＋1人ごと）、結界の中で受けるダメージの倍率。
   * アネモネ：いちばん弱った仲間に張る盾の割合。エルド：鐘の攻撃の倍率に足す量。フローラ：要る種と戻る量。ハルモニア：おまかせがくり返させる技のコスト。
   * レオナ：＋1までに当てる突きの数、号令でエネルギーが速くたまる秒数と倍率（DECISIONS 749） */
  purge: { sec: 3, max: 2, bind: .8, each: .6 }, ward: .75, web: .65, bell: .3, seed: { need: 3, gain: 2 }, echo: 5, lance: 4, surge: { sec: 8, mult: 2 },
  /** 復活の技（1戦に1回）：起こす人数、起きたときのHP、咲くまでの秒数。使える間は、技のコストに cost を足す */
  raise: { cost: 2, of: {
    'flower_fairy:repair': { count: 1, hp: .4, wait: 3 },
    'twilight_priest:rally': { count: 2, hp: .2, wait: 0 },
    'harmonia:encore': { count: 1, hp: .25, wait: 0 },
  } as Record<string, { count: number; hp: number; wait: number }> },
  /** からくり（マリオネッタ・アネモネ）：同時に出せる数（覚醒した英雄は awakened）、1体が残る秒数、1体の攻撃とHPの割合。
   * 通常攻撃と call の技のたびに1体ずつ増え、そろうほど火力が上がる（DECISIONS 769） */
  troupe: { max: 5, awakened: 6, life: 22, power: .5, hp: .6, call: ['puppet_thread', 'puppet_guard'] as readonly string[],
    /** 主人のまわりに並ぶ位置（前方・奥行き） */
    post: [[92, 0], [62, 62], [62, -62], [138, 38], [138, -38], [8, -88]] as const },
  /** レオナの軍旗：立っている間、範囲の中の仲間の攻撃が上がる。旗印は技の範囲に掛ける倍率、号令は範囲・倍率（DECISIONS 770） */
  flag: { sec: 8, wide: 1.45, call: { radius: 190, attack: 1.2 } },
  lunch: 3, toss: { power: 6, stun: 1, radius: 115 },
} as const;

/** 投げる本人の通常攻撃力に赤星倍率が入っているため、投げ技は技Lvの伸びだけを足す。 */
export function tossPower(basic:number, m:ValleyMove, paid:number) {
  return basic*QUIRK.toss.power*paid*(1+SKILL_STEP*(m.level-1))*(m.w.tossBoost?1.25:1);
}

/** 直進弾は改造時に威力が乗る。その他の攻撃にも同じ割合で薬の成長を反映する。 */
export function modPower(split:boolean, bonus:number) {
  return (split ? QUIRK.mod.split : QUIRK.mod.aim)*(1+bonus)/1.25;
}

/** 技のコスト・威力・手数。割引で威力が落ちないよう、元のコストを使う。 */
export function energyOf(hero: string, m: ValleyMove) {
  const key = hero + ':' + m.w.id, set = SKILLS[key], r = RHYTHMS[rhythmOf(hero)];
  const base = Math.min(8, Math.max(2, m.reuse / 1.8)), free = !scales(m);
  const cost = set?.cost ?? (free ? COST[key] ?? Math.round(base) : Math.min(9, Math.max(2, Math.round(base * r.cost))));
  const play = set ? ROLES[set.role] : r;
  const off = (m.w.energyOff ?? 0) + (m.w.mastery?.effect === 'discount' ? 1 : 0);
  const power = free ? ENERGY.power : ENERGY.power * (set ? 1 : r.gain) * cost / base * (TUNE[key] ?? 1);
  return { cost: cost ? Math.max(1, cost - off) : 0, power: power * (m.w.mastery?.power ?? 1),
    name: play.name, info: play.info, hits: play.hits };
}
