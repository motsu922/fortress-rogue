import { CONTROL } from './control';
import { TEAM_PLAY } from './synergies';
import type { DelayKey } from './delays';
import type { LinkKind } from './links';

export type WeaponId = 'normal' | 'split' | 'terrain' | 'iai' | 'smoke_step' | 'smoke_flash' | 'howitzer' | 'piercer' | 'bouncer' | 'quake' | 'rail' | 'thunder' | 'meteor' | 'double' | 'bulwark' | 'repair' | 'rally' | 'airstrike' | 'poison' | 'snare' | 'leap' | 'slash' | 'stab' | 'guard' | 'bullet' | 'bullet_pierce' | 'island' | 'ambush' | 'holy'
  // キャラ固有のわざ（docs/CHARACTER_PLAN.md）
  | 'dragon_leap' | 'seraph_leap' | 'root_arrow' | 'thunder_spear' | 'frost_bolt' | 'moon_thunder' | 'decoy' | 'crimson_dash' | 'sakura_bless' | 'sleep_pollen' | 'bloom' | 'purge_return' | 'frozen_ground' | 'miasma_cloud' | 'drill_shot' | 'abyss_call'
  // 構えの代わり（DECISIONS 378）
  | 'knock_strike' | 'wrath_burst' | 'soul_chain' | 'wing_rescue' | 'crimson_slash'
  // アストレア（DECISIONS 380）
  | 'star_gate'
  // マリオネッタの攻撃（DECISIONS 385）
  | 'puppet_thread'
  | 'moon_triple' | 'powder_keg' | 'time_sand' | 'gold_flask' | 'triple_shot' | 'ricochet' | 'cannon' | 'revive'
  | 'dice_shot' | 'ally_throw' | 'flash_bomb' | 'hex_bullet'
  // 新しい仕組みのわざ（DECISIONS 134）
  | 'wind_arrow' | 'vine_wall' | 'vine_bridge' | 'leaf_arrow' | 'vine_bind' | 'mod_scatter' | 'mod_homing' | 'duel_shot' | 'flame_wave' | 'dark_vortex' | 'swap_blade' | 'shadow_step' | 'counter_stance' | 'gold_shield' | 'fire_field' | 'sakura_field' | 'blizzard' | 'life_drain'
  // 押すだけで発動する、2ターン続く SSR の固有スキル（DECISIONS 161）
  | 'moon_night' | 'storm_cloud' | 'sanctuary'
  // アネモネ・ハルモニア（DECISIONS 195）
  | 'puppet_turret' | 'puppet_volley' | 'encore'
  // からくり系（R ネジ・SSR マリオネッタ。DECISIONS 264）
  | 'tin_soldier' | 'tune_up' | 'puppet_knight' | 'grand_finale' | 'puppet_guard'
  // アルト（DECISIONS 438）
  | 'oath_shield'
  // 組み合わせで活きる新しい4人（DECISIONS 480）：イグニス・マグナ・ヒバナ・レオナ
  | 'flame_bolt' | 'life_flame' | 'magnet_shot' | 'big_magnet' | 'firework' | 'starmine' | 'night_fireworks' | 'flag_throw' | 'banner_call'
  // 3つ目のわざ（DECISIONS 497）：マグナの磁力崩し・レオナの陽光の旗印
  | 'magnet_crush' | 'sun_banner' | 'rekindle';
/** 使い魔の種類（見た目と既定の強さ）：アネモネの砲台・ネジのぜんまい兵・マリオネッタのからくり騎士 */
export type TurretKind = 'cannon' | 'soldier' | 'knight' | 'shadow';
/** 押すだけのわざ：volley＝自分の使い魔が撃つ、grandVolley＝味方全員の使い魔が撃つ、tune＝味方全員の使い魔を整備、encore＝アンコール */
export const HAIL = { waves: 3, interval: .23, radius: 210, damage: 225 } as const;
export type CastKind = 'hail' | 'bloom' | 'volley' | 'grandVolley' | 'tune' | 'encore' | 'selfShield' | 'teamShield' | 'familiarBoost' | 'abyss' | 'wrathBurst' | 'soulChain' | 'rescue' | 'lifeFlame' | 'banner';
/** 破壊力形状。新しい形状は terrain/terrain.ts の carve に追加する。 */
export type CraterShape = 'circle' | 'drill' | 'wide';
/** 弾の振る舞い。新武器（貫通・跳弾・重力弾など）は combat/weaponBehaviors.ts に登録して追加する。 */
export type BehaviorId = 'standard' | 'split' | 'bounce' | 'pierce' | 'meteor' | 'airstrike' | 'apex';

export interface WarheadDef {
  /** 放射は接触した体にだけ1回。頭・かすり・爆風の判定を重ねない。 */
  directOnly?: boolean;
  damage: number;
  /** 操り糸（DECISIONS 385）：当たった敵へ、撃った本人のからくり騎士がすぐ追撃する（騎士の攻撃の倍率） */
  puppetChase?: number;
  blastRadius: number; // ダメージ半径
  craterRadius: number; // 破壊力半径
  craterShape: CraterShape;
  /** 岩盤を掘る力（0〜1）。1で岩も土と同様に削る */
  rockPower: number;
  /** 雷撃：着弾点から range 内で最も近い敵へ連鎖ダメージ */
  chain?: { range: number; damage: number; count?: number };
  /** 移動封じ：当たった敵は次の手番で歩けない（跳ぶ・フックも不可） */
  root?: boolean;
  /** 脆弱：当たった敵が次に受ける一撃（誰からでも）が (1+vuln) 倍 */
  vuln?: number;
  /** 眠り：当たった敵は次の手番を飛ばす（攻撃を受けると起きる） */
  sleep?: boolean;
  /** 凍結：当たった敵に凍結を付ける（スロウと一緒。DECISIONS 362） */
  freeze?: boolean;
  /** 開花の基本威力と弱体1つあたりの加算。 */
  bloom?: { damage: number; perDebuff: number };
  /** 祓い返し（サクヤ。DECISIONS 364）：撃った人から radius 内の仲間の毒・スロウ・凍結・移動封じ・眠りを祓い、着弾点にいちばん近い敵へ移す */
  purgeReturn?: { radius: number; heal?: number };
  /** 浄化：回復した仲間の毒・スロウ・移動封じ・眠りを消す */
  cleanse?: boolean;
  /** 爆薬樽：着弾点に樽を置く（爆発しない）。後で爆風に巻き込まれると、この弾頭で大爆発する */
  keg?: WarheadDef;
  /** からくりの使い魔（砲台）：落ちた所に使い魔を置く（爆発しない）。turns 回、味方の手番の終わりに近くの敵を撃つ（残りは置いた本人の手番で減る） */
  turret?: { hp: number; turns: number; damage: number; range: number; kind?: TurretKind };
  /** 星門（DECISIONS 380）：着いた所に門を開く（爆発しない） */
  gate?: boolean;
  /** 時の砂：半径内の仲間の次の手番を haste 早め、敵を slow 遅らせる */
  timeWarp?: { radius: number; haste: number; slow: number };
  /** 修理：着弾点から radius 内の味方のHPを回復 */
  heal?: { radius: number; amount: number };
  /** 鼓舞：着弾点から radius 内の味方の攻撃力を actions 回の攻撃の間 attack 倍 */
  /** 強化：半径内の味方の攻撃を attack 倍（actions 回）。haste があれば、まだ行動していない味方の次の手番がその分早まる（ターン制） */
  /** cdCut（オルガ。DECISIONS 479）：鼓舞した仲間（本人以外）のわざの待ちを、手番 cdCut 回ぶん縮める */
  /** shield（レオナ。DECISIONS 497）：鼓舞した仲間に、その仲間の最大HPの shield 倍の盾（自分の手番2回） */
  buff?: { radius: number; attack: number; actions: number; haste?: number; cdCut?: number; blast?: number; shield?: number };
  /** 防壁：着弾点に幅 w・高さ h の壁を建てる */
  wall?: { w: number; h: number };
  /** 毒：当たった敵は turns 回の手番の開始時に damage を受ける（毒ではHP1未満にならない） */
  poison?: { turns: number; damage: number };
  /** 浮島：その場（空中）に幅 w・厚み h の足場を作る */
  island?: { w: number; h: number };
  /** 蔓の壁（リーフェ。DECISIONS 391）：着弾点から上へ蔓の柱が伸びる（幅・高さ px） */
  vineWall?: { w: number; h: number };
  /** 蔓の橋（リーフェ。DECISIONS 391）：矢が通った道の、着弾前 len px が厚さ thick の足場になる */
  vineBridge?: { len: number; thick: number };
  /** 弾の改造（テオ。DECISIONS 396）：着弾点から radius 以内の仲間（本人以外）の、次に撃つ弾に連鎖の効果 parts を乗せる */
  ammoMod?: { radius: number; parts: { kind: LinkKind; value: number }[] };
  /** 決闘（ロッテ。DECISIONS 396）：当てた敵を決闘の相手にする。本人から相手へ ×mult、互いにそれ以外へは ×others。本人の手番 turns 回ぶん */
  duel?: { mult: number; others: number; turns: number };
  /** 銃弾（狙撃・銃撃など）：頭（弱点）に当たると一撃で倒す（ボスには効かない） */
  executeOnWeak?: boolean;
  /** スロウ：当たった敵の行動ゲージの溜まりを遅くする。delay が強さ（slowOf で割合と長さに直す。DECISIONS 261） */
  snare?: { delay: number };
  /** 吹き飛ばし：当たった敵を着弾点から外へ、横の速さ knockback で跳ね飛ばす（崖から落ちることも） */
  knockback?: number;
  /** 引き寄せ：着弾点から radius 内の敵を、着弾点の方へ跳ねるように寄せる（横の速さの上限 strength） */
  pull?: { radius: number; strength: number };
  /** 盾：半径内の仲間に、ダメージを amount まで肩代わりする盾を張る（自分の手番2回で消える） */
  shield?: { radius: number; amount: number };
  /** 残る場：着弾点に半径 radius の場を turns 回（置いた本人の手番で数える）残す。
   *  fire：敵が中で手番を始めると amount のダメージ／heal：仲間が中で手番を始めると amount 回復／frost：敵が中で手番を始めると amount のダメージと、歩ける距離が半分 */
  zone?: { kind: 'fire' | 'heal' | 'frost' | 'ice' | 'miasma' | 'magnet'; radius: number; turns: number; amount: number };
  /** 磁力の印（マグナ。DECISIONS 480）：当たった・引き寄せた敵に、その敵の手番 N 回のあいだ。印の敵は引き寄せが2倍の距離から届き、2体以上を巻き込む爆発で ×MAGNET.blastMult */
  magnetize?: number;
  /** 小花火（ヒバナ。DECISIONS 480）：着いたあと、まわり（左右 spread px）の地面に小さな爆発を count 発 */
  cluster?: { count: number; spread: number; damage: number; blastRadius: number; craterRadius: number };
  /** 大磁石の真（マグナ。DECISIONS 480）：引き寄せた敵を移動封じにする */
  pullRoot?: boolean;
  /** 大輪の真（ヒバナ。DECISIONS 480）：この爆発で敵を4体以上巻き込むと、撃った本人の次の手番がこれだけ早まる */
  crowdHaste?: number;
  /** 磁力崩し（マグナ。DECISIONS 497）：爆発に巻き込んだ「磁力の印」の敵1体ごとに、この爆発の威力 +perMark（max 体まで）。印は消える */
  magnetCrush?: { perMark: number; max: number };
  /** 再燃（イグニス。DECISIONS 506）：撃った本人が失ったHPの割合 × この値だけ、敵へのダメージが上がる（HPが半分なら 1 + 値×0.5 倍） */
  rekindle?: number;
  /** 吸命：敵に与えたダメージの drain 倍だけ、撃った本人が回復する */
  drain?: number;
  /** 吸命時にHP割合が最低の仲間1人にも分ける、敵への与ダメージの割合 */
  allyDrain?: number;
}

export interface SplitDef {
  count: number;
  spreadDeg: number; // 全体の拡散角
  /** 'apex' = 最高点で分裂, 'time' = 発射からtriggerTime秒後に分裂 */
  trigger: 'apex' | 'time';
  triggerTime: number;
  speedScale: number;
  child: WarheadDef;
}

export interface WeaponFx {
  color: number; // 弾の発光色
  trailColor: number;
  explosionScale: number;
  shake: number;
}

export interface WeaponDef {
  /** ターン制で発動者に与える進出時の盾（最大HPに対する割合）。 */
  entryShield?: number;
  /** ターン制で実際に放った後、次の手番までの待ち時間に掛ける倍率。 */
  nextDelayMult?: number;
  /** 旗槍で隣の味方の手番を早める量。 */
  flagHaste?: number;
  mastery?: { label: string; effect?: 'opening' | 'discount' | 'power' | 'recover' | 'extraShot' | 'shield' | 'inspire'; power?: number; radius?: number };
  /** 見下ろし用の進化。付随する回復を、対象選択を決める主効果から分ける。 */
  energyOff?: number;
  extraHeal?: { radius:number; amount:number };
  impactRadius?: number;
  followUp?: number;
  landingShock?: number;
  wallRadius?: number;
  healBarrier?: number;
  petPower?: number;
  petLife?: number;
  tossBoost?: boolean;
  id: WeaponId;
  name: string;
  short: string;
  description: string;
  delayKey: DelayKey;
  behavior: BehaviorId;
  muzzleSpeed: number; // パワー100時の初速 px/s
  mass: number; // 風の影響を質量で割る
  gravityScale: number;
  windFactor: number;
  warhead: WarheadDef;
  split?: SplitDef;
  /** 跳弾：地形で跳ね返る回数と反発係数 */
  bounce?: { count: number; restitution: number };
  /** 貫通：地形を貫いて進める距離(px) */
  pierce?: number;
  /** 掘削弾（グレイヴ・DECISIONS 373）：地形の中を進むあいだ、通った所を半径 radius で掘ってトンネルを残す */
  drill?: { radius: number };
  /** 敵の体も貫く：最大 max 体まで、当たった敵に (直撃ダメージ×damageMult) を与えて飛び続ける */
  pierceUnits?: { max: number; damageMult: number };
  /** 風で曲がらず、指定した時間で扇の端まで広がる放射攻撃。 */
  breath?: { minRange: number; maxRange: number; halfDeg: number; duration: number };
  /** ターン制のクールダウン（自分の手番の回数）。無ければわざの重さから決める（data/turns.ts） */
  cooldownTurns?: number;
  /** 1回に使うスタミナ（DECISIONS 407）。無ければ通常攻撃 STAMINA.attack・スキル STAMINA.skill */
  stamina?: number;
  /** メテオ：最高点で真下へ急降下 */
  /** 隕石：最高点で、近くの敵（lockRange 以内）へ向けて一直線に落ちる。いなければ真下 */
  meteor?: { dropSpeed: number; lockRange: number };
  /** 弾そのものの大きさ（px）：敵の体に当たる判定を太くする（隕石など） */
  hitPad?: number;
  /** 空爆：着弾点（信号弾）の上空から爆弾を投下する */
  airstrike?: { bombs: number; spacing: number; bomb: WarheadDef };
  /** 跳躍（剣士）：弾の代わりに自分が飛ぶ。強さ100で初速 speed px/s。ターン制では攻撃なので1手番に1回（DECISIONS 400） */
  /** fireTrail：駆け抜けた地面を燃やす（step ごとに火の場。紅蓮の剣閃。DECISIONS 378） */
  leap?: { speed: number; cooldown: number; passThrough?: boolean; damage?: number; hide?: boolean; landCrater?: number; ward?: number; once?: boolean; backstab?: number; fireTrail?: { radius: number; amount: number; turns: number; step: number } };
  /** 隠れ身（押すだけ）：次の自分の手番まで攻撃を受けない（攻撃すると姿を現す）。手番は終わらない */
  hideSelf?: boolean;
  /** 隠れ身の進化：隠れると歩ける距離が全部戻る */
  hideRefund?: boolean;
  /** 影分身：構えと同じく弾を撃たず、次に受ける攻撃を1回だけ分身が引き受ける */
  decoy?: boolean;
  /** 大砲の反動：撃つと自分が後ろへ跳ねる（横の速さ） */
  recoil?: number;
  /** 復活の祈り：倒れた仲間をこの割合のHPで起こす（1戦に1回、構えと同じく弾を撃たない） */
  revive?: number;
  /** 運命のサイコロ：撃つたびにダメージが ×0〜×3.5（1〜6の目）。6なら次の手番が早まる */
  dice?: boolean;
  /** 仲間投げ：すぐそばの仲間を弾の代わりに投げ、着弾点へ運ぶ */
  carry?: boolean;
  /** 入れ替わり：直撃した敵と自分の場所を入れ替える（ボスは不可） */
  swap?: boolean;
  /** 影渡り：撃った本人が着弾点へ移る */
  blink?: boolean;
  /** 一瞬で斬り抜ける距離（自身の身長単位） */
  iaiBodies?: number;
  /** 煙玉は着弾自体では爆発しない。着地後に強化か単体斬撃を行う */
  smoke?: { boost: number } | { radius: number; damage: number };
  /** 盾を構える（騎士）：次の自分の手番まで受けるダメージを mult 倍 */
  guard?: { mult: number; cooldown: number; seconds: number; counter?: number };
  /** 押すだけで発動（狙わない）。戦場に2ターン続く場を作る（DECISIONS 161） */
  instant?: { kind: 'night' | 'storm' | 'sanctuary'; turns: number };
  /** 押すだけで発動（狙わない）。volley＝置いた砲台が今すぐ撃つ、encore＝直前に動いた仲間にもう一度手番（DECISIONS 195） */
  cast?: CastKind;
  /** 大一斉射撃：使い魔の弾の倍率 */
  volleyMult?: number;
  /** 糸の守り（selfShield）：自分に張る盾の量（自分の手番2回で消える。DECISIONS 286） */
  selfShield?: number;
  /** 誓いの盾（アルト。DECISIONS 438）：味方全員に、使った人の防御力 × mult の盾 */
  teamShield?: { mult: number };
  /** 千の糸の号令（familiarBoost）：味方全員の使い魔の攻撃 mult 倍が、自分の手番 turns 回のあいだ続く（DECISIONS 286） */
  familiarBoost?: { mult: number; turns: number };
  /** アンコール（真）：もう一度動く仲間の次の1回の攻撃をこの倍率に */
  encoreBuff?: number;
  /** わざの1回に数えない（使ったあとも、この手番のわざを使える。DECISIONS 480） */
  freeAction?: boolean;
  /** 燃え上がる命（イグニス。DECISIONS 480）：最大HPの self を失い、次の2回の攻撃が attack 倍。drain があれば、その間に与えたダメージのこの割合を回復 */
  lifeFlame?: { self: number; attack: number; drain?: number };
  /** 軍旗の号令（レオナ。DECISIONS 480）：この手番の終わりの「もう1回」を、隣の仲間 count 人に広げ、その仲間の次の1回の攻撃を attack 倍 */
  bannerCall?: { count: number; attack: number };
  /** 近接（剣士）：目の前（reach px）の敵を斬る。ターン制では1手番に1回、リアルタイムでは cooldown 秒おきに振れる（DECISIONS 400） */
  /** knock：当てた敵を横へ吹き飛ばす強さ（突き飛ばし。DECISIONS 378）。stun：見下ろしで動けなくする秒数。ボスにも効き、構えを止める（DECISIONS 731） */
  melee?: { damage: number; reach: number; cooldown: number; backstab?: number; once?: boolean; knock?: number; stun?: number };
  /** 一斉射：同時に撃つ弾数と、2発目以降の角度・パワーのずれ */
  volley?: {
    count: number;
    angleStep: number;
    powerStep: number;
    /** 連射：2発目以降を何秒ずつ遅らせて撃つか（無ければ同時） */
    gap?: number;
    /** 角度のずれを基準の角度の左右に振り分ける（散弾の扇） */
    centered?: boolean;
    /** 散弾：粒ごとに強さを ±この幅で決まった順にずらす */
    powerJitter?: number;
  };
  fx: WeaponFx;
  /** 星門（DECISIONS 380）：門を通った流星の威力の倍率に足す（真化） */
  gateBoost?: number;
}

const CORE: Record<'normal' | 'split' | 'terrain', WeaponDef> = {
  normal: {
    id: 'normal',
    name: '通常攻撃',
    short: 'NORMAL',
    description: '標準的な放物線の攻撃。安定した威力と破壊力。',
    delayKey: 'normalShot',
    behavior: 'standard',
    muzzleSpeed: 520,
    mass: 1,
    gravityScale: 1,
    windFactor: 1,
    warhead: { damage: 260, blastRadius: 34, craterRadius: 22, craterShape: 'circle', rockPower: 0.55 },
    fx: { color: 0xffd36b, trailColor: 0xffa040, explosionScale: 1, shake: 6 },
  },
  split: {
    id: 'split',
    name: '拡散',
    short: 'SPLIT',
    description: '最高点で5つに分かれて広範囲を攻撃。風の影響を受けやすい。',
    delayKey: 'splitShot',
    behavior: 'split',
    muzzleSpeed: 520,
    mass: 0.8,
    gravityScale: 1,
    windFactor: 1.15,
    warhead: { damage: 90, blastRadius: 22, craterRadius: 12, craterShape: 'circle', rockPower: 0.4 },
    split: {
      count: 5,
      spreadDeg: 34,
      trigger: 'apex',
      triggerTime: 1.2,
      speedScale: 1,
      child: { damage: 105, blastRadius: 24, craterRadius: 13, craterShape: 'circle', rockPower: 0.4 },
    },
    fx: { color: 0xfff0c0, trailColor: 0xffd080, explosionScale: 0.7, shake: 4 },
  },
  terrain: {
    id: 'terrain',
    name: '地裂',
    short: 'DRILL',
    description: '大きく深く地面を抉る。敵の足場を崩して落下させる戦術向け。',
    delayKey: 'terrainShot',
    behavior: 'standard',
    muzzleSpeed: 500,
    mass: 1.4,
    gravityScale: 1.05,
    windFactor: 0.7,
    warhead: { damage: 110, blastRadius: 30, craterRadius: 40, craterShape: 'drill', rockPower: 1 },
    fx: { color: 0xffa860, trailColor: 0xd8703a, explosionScale: 1.35, shake: 9 },
  },
};

// ---------- 機体ごとの専用武器 ----------
const SIGNATURE: Record<Exclude<WeaponId, 'normal' | 'split' | 'terrain' | 'iai' | 'smoke_step' | 'smoke_flash' | 'poison' | 'snare' | 'leap' | 'slash' | 'stab' | 'guard' | 'bullet' | 'bullet_pierce' | 'island' | 'ambush' | 'holy' | 'dragon_leap' | 'seraph_leap' | 'root_arrow' | 'thunder_spear' | 'frost_bolt' | 'moon_thunder' | 'decoy' | 'crimson_dash' | 'sakura_bless' | 'sleep_pollen' | 'bloom' | 'purge_return' | 'frozen_ground' | 'miasma_cloud' | 'drill_shot' | 'abyss_call' | 'knock_strike' | 'wrath_burst' | 'soul_chain' | 'wing_rescue' | 'crimson_slash' | 'star_gate' | 'puppet_thread' | 'moon_triple' | 'powder_keg' | 'time_sand' | 'gold_flask' | 'triple_shot' | 'ricochet' | 'cannon' | 'revive' | 'dice_shot' | 'ally_throw' | 'flash_bomb' | 'hex_bullet' | MechanicId | 'puppet_turret' | 'puppet_volley' | 'encore' | 'tin_soldier' | 'tune_up' | 'puppet_knight' | 'grand_finale' | 'puppet_guard' | 'oath_shield' | ComboWeaponId>, WeaponDef> = {
  howitzer: {
    id: 'howitzer',
    name: '火球',
    short: 'HOWITZER',
    description: '重く山なりに飛ぶ大きな火球。爆発が広く、風の影響を受けにくい。',
    delayKey: 'howitzerShot',
    behavior: 'standard',
    muzzleSpeed: 570,
    mass: 2.4,
    gravityScale: 1.1,
    windFactor: 0.8,
    warhead: { damage: 280, blastRadius: 50, craterRadius: 26, craterShape: 'circle', rockPower: 0.7 },
    fx: { color: 0xff8a3d, trailColor: 0xff5a20, explosionScale: 1.5, shake: 11 },
  },
  piercer: {
    id: 'piercer',
    name: '貫通',
    short: 'PIERCER',
    description: '地形を少し貫いて進む高速の一撃。物陰の敵を直撃できる。',
    delayKey: 'pierceShot',
    behavior: 'pierce',
    muzzleSpeed: 600,
    mass: 0.9,
    gravityScale: 0.9,
    windFactor: 0.6,
    pierce: 45,
    warhead: { damage: 200, blastRadius: 22, craterRadius: 12, craterShape: 'circle', rockPower: 0.8 },
    fx: { color: 0x9affea, trailColor: 0x40e0c0, explosionScale: 0.8, shake: 5 },
  },
  bouncer: {
    id: 'bouncer',
    name: '跳弾',
    short: 'BOUNCER',
    description: '壁・地面・敵の体で3回まで跳ね返り、最後に炸裂。敵に当たると跳ね返りながらダメージ。固まった敵へは跳ね移り、穴や壁際の敵には何度も当たる。',
    delayKey: 'bounceShot',
    behavior: 'bounce',
    muzzleSpeed: 520,
    mass: 1,
    gravityScale: 1,
    windFactor: 1,
    bounce: { count: 3, restitution: 0.72 },
    warhead: { damage: 250, blastRadius: 32, craterRadius: 18, craterShape: 'circle', rockPower: 0.5 },
    fx: { color: 0xffe14d, trailColor: 0xffb020, explosionScale: 1, shake: 6 },
  },
  quake: {
    id: 'quake',
    name: '大地震',
    short: 'QUAKE',
    description: '着弾点の地面を横に広く平らに削る。敵の足場を下げ、斜面を崩す。',
    delayKey: 'quakeShot',
    behavior: 'standard',
    muzzleSpeed: 540,
    mass: 1.6,
    gravityScale: 1,
    windFactor: 0.8,
    warhead: { damage: 210, blastRadius: 50, craterRadius: 30, craterShape: 'wide', rockPower: 0.9 },
    fx: { color: 0xc8a060, trailColor: 0xa07a40, explosionScale: 1.4, shake: 14 },
  },
  rail: {
    id: 'rail',
    name: '狙撃',
    short: 'RAIL',
    description: '超高速でほぼ一直線に飛ぶ。風の影響を受けない精密狙撃。ボス以外は頭に当てると一撃で倒す。',
    delayKey: 'railShot',
    behavior: 'standard',
    muzzleSpeed: 980,
    mass: 1,
    gravityScale: 0.32,
    windFactor: 0,
    warhead: { damage: 325, blastRadius: 18, craterRadius: 9, craterShape: 'circle', rockPower: 0.6, executeOnWeak: true },
    fx: { color: 0x7ad8ff, trailColor: 0xffffff, explosionScale: 0.7, shake: 6 },
  },
  thunder: {
    id: 'thunder',
    name: '雷撃',
    short: 'THUNDER',
    description: '着弾点から110以内で最も近い敵に雷が連鎖する。物陰にも届く。',
    delayKey: 'thunderShot',
    behavior: 'standard',
    muzzleSpeed: 520,
    mass: 1,
    gravityScale: 1,
    windFactor: 1,
    warhead: { damage: 170, blastRadius: 28, craterRadius: 14, craterShape: 'circle', rockPower: 0.5, chain: { range: 110, damage: 120 } },
    fx: { color: 0xb0a0ff, trailColor: 0x7a6aff, explosionScale: 1, shake: 7 },
  },
  meteor: {
    id: 'meteor',
    name: '流星',
    short: 'METEOR',
    description: '最高点で、近くの敵へ向けて一直線に落ちる巨大な隕石。敵の頭上へ放てば狙った相手を直撃する。屋根も地面もまとめて砕く。',
    delayKey: 'meteorShot',
    behavior: 'meteor',
    muzzleSpeed: 720,
    mass: 2,
    gravityScale: 1,
    windFactor: 0.9,
    meteor: { dropSpeed: 560, lockRange: 220 },
    hitPad: 12,
    // 当たりの範囲を広く（複数の敵を巻き込みやすく。58→100。DECISIONS 246）。見た目の大きさは前とほぼ同じ（範囲×倍率）
    warhead: { damage: 280, blastRadius: 100, craterRadius: 30, craterShape: 'drill', rockPower: 1 },
    fx: { color: 0xff6a2a, trailColor: 0xff3000, explosionScale: 1.6, shake: 22 },
  },
  double: {
    id: 'double',
    name: '二連撃',
    short: 'DOUBLE',
    description: '少しずつ角度と力を変えた2発を同時に放つ。',
    delayKey: 'doubleShot',
    behavior: 'standard',
    muzzleSpeed: 520,
    mass: 1,
    gravityScale: 1,
    windFactor: 1,
    volley: { count: 2, angleStep: 1.5, powerStep: -2 },
    warhead: { damage: 230, blastRadius: 28, craterRadius: 16, craterShape: 'circle', rockPower: 0.5 },
    fx: { color: 0xff4d8a, trailColor: 0xff2a6a, explosionScale: 0.9, shake: 6 },
  },
  bulwark: {
    id: 'bulwark',
    name: '障壁',
    short: 'BULWARK',
    description: '着弾点に背丈ほどの光の障壁を建てる。味方の盾にも、敵の射線封じにも。',
    delayKey: 'wallShot',
    behavior: 'standard',
    muzzleSpeed: 500,
    mass: 1.4,
    gravityScale: 1,
    windFactor: 0.7,
    warhead: { damage: 70, blastRadius: 18, craterRadius: 0, craterShape: 'circle', rockPower: 0, wall: { w: 9, h: 44 } },
    fx: { color: 0x7af0ff, trailColor: 0x40c0ff, explosionScale: 0.6, shake: 4 },
  },
  repair: {
    id: 'repair',
    name: '癒しの光',
    short: 'REPAIR',
    description: '着弾点から60以内の味方のHPを回復する。敵には効かない。',
    delayKey: 'supportShot',
    behavior: 'standard',
    muzzleSpeed: 500,
    mass: 1,
    gravityScale: 1,
    windFactor: 0.9,
    warhead: { damage: 0, blastRadius: 0, craterRadius: 0, craterShape: 'circle', rockPower: 0, heal: { radius: 60, amount: 200 } },
    fx: { color: 0x6dff8a, trailColor: 0x30d060, explosionScale: 0.5, shake: 0 },
  },
  rally: {
    id: 'rally',
    name: '鼓舞の歌',
    short: 'RALLY',
    description: '着弾点から80以内の味方の攻撃力を、次の2回の攻撃まで1.3倍にする。その味方の次の手番も早まる。',
    delayKey: 'supportShot',
    behavior: 'standard',
    muzzleSpeed: 500,
    mass: 1,
    gravityScale: 1,
    windFactor: 0.9,
    warhead: { damage: 0, blastRadius: 0, craterRadius: 0, craterShape: 'circle', rockPower: 0, buff: { radius: 80, attack: 1.3, actions: 2, haste: 40 } },
    fx: { color: 0xffb030, trailColor: 0xff8a20, explosionScale: 0.5, shake: 0 },
  },
  airstrike: {
    id: 'airstrike',
    name: '竜群の急襲',
    short: 'AIRSTRIKE',
    description: '合図の着弾点に竜の群れを呼び、上空から火の玉を5つ一列に落とす。屋根の下には届きにくい。',
    delayKey: 'airstrikeShot',
    behavior: 'airstrike',
    muzzleSpeed: 520,
    mass: 0.8,
    gravityScale: 1,
    windFactor: 1,
    warhead: { damage: 0, blastRadius: 0, craterRadius: 0, craterShape: 'circle', rockPower: 0 },
    airstrike: { bombs: 5, spacing: 24, bomb: { damage: 150, blastRadius: 30, craterRadius: 17, craterShape: 'circle', rockPower: 0.6 } },
    fx: { color: 0xff5a3d, trailColor: 0xffffff, explosionScale: 1.1, shake: 9 },
  },
};

/** 状態異常のわざ（錬金術師の毒・盗賊のスロウ） */
const STATUS: Record<'poison' | 'snare', WeaponDef> = {
  poison: {
    id: 'poison',
    name: '毒霧の瓶',
    short: 'POISON',
    description: '割れると毒の霧が広がる薬瓶。当たった敵は3回の手番のあいだ毒を受ける。',
    delayKey: 'splitShot',
    behavior: 'standard',
    muzzleSpeed: 500,
    mass: 1,
    gravityScale: 1,
    windFactor: 1,
    warhead: { damage: 120, blastRadius: 52, craterRadius: 12, craterShape: 'circle', rockPower: 0.3, poison: { turns: 3, damage: 70 } },
    fx: { color: 0x8aff5a, trailColor: 0x40c030, explosionScale: 1.1, shake: 3 },
  },
  snare: {
    id: 'snare',
    name: 'スロウの罠',
    short: 'SNARE',
    description: '鎖つきの短剣。当たった敵をスロウにする。',
    delayKey: 'pierceShot',
    behavior: 'standard',
    muzzleSpeed: 560,
    mass: 1,
    gravityScale: 1,
    windFactor: 0.9,
    warhead: { damage: 140, blastRadius: 30, craterRadius: 12, craterShape: 'circle', rockPower: 0.4, snare: { delay: 110 } },
    fx: { color: 0xc080ff, trailColor: 0x8040d0, explosionScale: 0.8, shake: 4 },
  },
};

/** 剣士のわざ（弾を撃たない）。弾の項目は使わないが型をそろえるために持つ */
const NO_WARHEAD: WarheadDef = { damage: 0, blastRadius: 0, craterRadius: 0, craterShape: 'circle', rockPower: 0 };
const SWORD: Record<'leap' | 'slash' | 'stab' | 'guard' | 'iai' | 'smoke_step' | 'smoke_flash', WeaponDef> = {
  iai: {
    id: 'iai', name: '居合い斬り', short: 'IAI',
    description: '狙った方向に自分の身長6体分だけ瞬間移動し、通り道の敵全員を斬る。強さの調整は不要。',
    delayKey: 'normalShot', behavior: 'standard', muzzleSpeed: 0, mass: 1, gravityScale: 1, windFactor: 0,
    cooldownTurns: 0, iaiBodies: 6, melee: { reach: 0, damage: 255, cooldown: 1.1 }, warhead: NO_WARHEAD,
    fx: { color: 0xff3355, trailColor: 0xffc4d2, explosionScale: 0, shake: 4 },
  },
  smoke_step: {
    id: 'smoke_step', name: '煙幕・影渡り', short: 'VEIL',
    description: '煙玉の着弾点に瞬間移動。分身が次の一撃を防ぎ、次の手番までの待ち時間が半分。次の居合い斬りか紅月一閃を強化する。',
    delayKey: 'normalShot', behavior: 'standard', muzzleSpeed: 520, mass: 1, gravityScale: 1, windFactor: 1,
    cooldownTurns: 2, smoke: { boost: 1.5 }, warhead: NO_WARHEAD,
    fx: { color: 0x65ffdf, trailColor: 0x27adac, explosionScale: 0, shake: 1 },
  },
  smoke_flash: {
    id: 'smoke_flash', name: '煙幕・紅月一閃', short: 'FLASH',
    description: '煙玉の着弾点に瞬間移動。最も近い敵1体を一閃で斬り、一拍おいて大ダメージ。',
    delayKey: 'pierceShot', behavior: 'standard', muzzleSpeed: 520, mass: 1, gravityScale: 1, windFactor: 1,
    cooldownTurns: 3, smoke: { radius: 104, damage: 530 }, warhead: NO_WARHEAD,
    fx: { color: 0xffc65c, trailColor: 0xa264dc, explosionScale: 0, shake: 7 },
  },
  leap: {
    id: 'leap',
    name: '特攻',
    short: 'CHARGE',
    description: '投げる代わりに自分を飛ばして体当たりする。飛んでいる途中で敵に触れるとダメージ。1回の特攻で同じ敵には1回だけ当たる。当たるとその場に落ちる。',
    delayKey: 'bounceShot',
    behavior: 'standard',
    muzzleSpeed: 0,
    mass: 1,
    gravityScale: 1,
    windFactor: 0,
    warhead: NO_WARHEAD,
    leap: { speed: 440, cooldown: 1.6, damage: 300 },
    fx: { color: 0xd8e8ff, trailColor: 0xa0c0ff, explosionScale: 0, shake: 2 },
  },
  slash: {
    id: 'slash',
    name: '斬撃',
    short: 'SLASH',
    description: '剣を振って目の前の敵を斬る。',
    delayKey: 'normalShot',
    behavior: 'standard',
    muzzleSpeed: 0,
    mass: 1,
    gravityScale: 1,
    windFactor: 0,
    warhead: NO_WARHEAD,
    melee: { damage: 260, reach: 40, cooldown: 0.9 },
    fx: { color: 0xe8f0ff, trailColor: 0xffffff, explosionScale: 0, shake: 5 },
  },
  guard: {
    id: 'guard',
    name: '盾を構える',
    short: 'GUARD',
    description: '盾を構えて守りを固める。次の自分の手番まで、受けるダメージがさらに半分。手番は終わらない。',
    delayKey: 'moveOnly',
    behavior: 'standard',
    muzzleSpeed: 0,
    mass: 1,
    gravityScale: 1,
    windFactor: 0,
    warhead: NO_WARHEAD,
    guard: { mult: 0.5, cooldown: 0.5, seconds: 4 },
    fx: { color: 0x8ab8ff, trailColor: 0xffffff, explosionScale: 0, shake: 0 },
  },
  stab: {
    id: 'stab',
    name: '跳び掛かり',
    short: 'POUNCE',
    description: '自分を飛ばして敵に跳び掛かる。1手番に1回の一撃。飛ぶ途中で触れた敵にダメージ。背中から当てると1.5倍。キャラごとに追加の効果がある。跳び掛かったあとは、その手番は移動・隠れ身・影分身だけ。',
    delayKey: 'bounceShot',
    behavior: 'standard',
    muzzleSpeed: 0,
    mass: 1,
    gravityScale: 1,
    windFactor: 0,
    warhead: NO_WARHEAD,
    leap: { speed: 440, cooldown: 1.4, damage: 240, once: true, backstab: 1.5 },
    fx: { color: 0xff8080, trailColor: 0xffffff, explosionScale: 0, shake: 3 },
  },
};

/** 職業の個性を出すわざ（2026-11 の職業再定義） */
const CLASS_KIT: Record<'bullet' | 'bullet_pierce' | 'island' | 'ambush' | 'holy', WeaponDef> = {
  bullet: {
    id: 'bullet',
    name: '銃撃',
    short: 'SHOT',
    description: '相手に向かってほぼ真っ直ぐ飛ぶ銃弾。風の影響を受けない。ボス以外は頭に当てると一撃で倒す。見晴らしの良い場所で強い。',
    delayKey: 'normalShot',
    behavior: 'standard',
    muzzleSpeed: 1150,
    mass: 1,
    gravityScale: 0.06,
    windFactor: 0,
    warhead: { damage: 250, blastRadius: 22, craterRadius: 12, craterShape: 'circle', rockPower: 0.4, executeOnWeak: true },
    fx: { color: 0xffd36b, trailColor: 0xffffff, explosionScale: 0.6, shake: 4 },
  },
  bullet_pierce: {
    id: 'bullet_pierce',
    name: '貫通弾',
    short: 'PIERCE',
    description: '真っ直ぐ飛び、壁を深く撃ち抜く銃弾。敵の体も貫いて、一直線に並んだ敵3体までに当たる。最後は地面で炸裂。風の影響を受けない。',
    delayKey: 'pierceShot',
    behavior: 'pierce',
    muzzleSpeed: 1150,
    mass: 1,
    gravityScale: 0.06,
    windFactor: 0,
    pierce: 140,
    pierceUnits: { max: 3, damageMult: 0.85 },
    warhead: { damage: 280, blastRadius: 26, craterRadius: 14, craterShape: 'drill', rockPower: 0.8, executeOnWeak: true },
    fx: { color: 0xffb040, trailColor: 0xffffff, explosionScale: 0.7, shake: 5 },
  },
  island: {
    id: 'island',
    name: '浮島生成',
    short: 'ISLAND',
    description: '錬金の瓶を投げると、放物線のいちばん高い所で弾けて空中に足場の浮島ができる。高所を取ったり、壁にしたりできる。',
    delayKey: 'wallShot',
    behavior: 'apex',
    muzzleSpeed: 480,
    mass: 1,
    gravityScale: 1,
    windFactor: 0.6,
    warhead: { damage: 0, blastRadius: 0, craterRadius: 0, craterShape: 'circle', rockPower: 0, island: { w: 64, h: 10 } },
    fx: { color: 0x8aff5a, trailColor: 0xc8ffa0, explosionScale: 0.6, shake: 2 },
  },
  ambush: {
    id: 'ambush',
    name: '隠れ身',
    short: 'HIDE',
    description: '狙わずに押すだけ。その場で身を隠し、次の自分の手番まで攻撃を受けない。攻撃すると姿を現す。手番は終わらない。2手番に1回使える。',
    delayKey: 'moveOnly',
    behavior: 'standard',
    muzzleSpeed: 0,
    mass: 1,
    gravityScale: 1,
    windFactor: 0,
    warhead: NO_WARHEAD,
    guard: { mult: 1, cooldown: 8, seconds: 6 },
    hideSelf: true,
    cooldownTurns: 2,
    fx: { color: 0x9a70d0, trailColor: 0x4a2a70, explosionScale: 0, shake: 2 },
  },
  holy: {
    id: 'holy',
    name: '聖光',
    short: 'HOLY',
    description: '聖なる光の玉。中くらいの威力で広い範囲を焼く。地形はほとんど壊さない。',
    delayKey: 'splitShot',
    behavior: 'standard',
    muzzleSpeed: 520,
    mass: 1,
    gravityScale: 1,
    windFactor: 0.8,
    warhead: { damage: 190, blastRadius: 78, craterRadius: 8, craterShape: 'circle', rockPower: 0.1 },
    fx: { color: 0xfff0a0, trailColor: 0xffe080, explosionScale: 1.4, shake: 4 },
  },
};

/** キャラ固有のわざ（docs/CHARACTER_PLAN.md。限定キャラだけが持つ） */
const UNIQUE: Record<'flash_bomb' | 'hex_bullet' | 'dragon_leap' | 'seraph_leap' | 'root_arrow' | 'thunder_spear' | 'frost_bolt' | 'moon_thunder' | 'decoy' | 'crimson_dash' | 'sakura_bless' | 'sleep_pollen' | 'bloom' | 'purge_return' | 'frozen_ground' | 'miasma_cloud' | 'drill_shot' | 'abyss_call' | 'knock_strike' | 'wrath_burst' | 'soul_chain' | 'wing_rescue' | 'crimson_slash' | 'star_gate' | 'puppet_thread' | 'moon_triple' | 'powder_keg' | 'time_sand' | 'gold_flask' | 'triple_shot' | 'ricochet' | 'cannon' | 'revive' | 'dice_shot' | 'ally_throw', WeaponDef> = {
  flash_bomb: {
    id: 'flash_bomb', name: '閃光弾', short: 'FLASH',
    description: '山なりに投げる閃光弾。弾けた光で範囲の敵の目をくらませ、スロウにする。威力は低い。',
    delayKey: 'supportShot', behavior: 'standard', muzzleSpeed: 500, mass: 1, gravityScale: 1, windFactor: 0.8,
    warhead: { damage: 110, blastRadius: 46, craterRadius: 8, craterShape: 'circle', rockPower: 0.2, snare: { delay: 70 } },
    fx: { color: 0xfff6c0, trailColor: 0xffffff, explosionScale: 1.1, shake: 3 },
  },
  hex_bullet: {
    id: 'hex_bullet', name: '呪いの魔弾', short: 'HEX',
    description: '真っ直ぐ飛ぶ呪いの弾。当たった敵に呪いをかけ、次に受ける一撃を1.4倍にする。風の影響を受けない。',
    delayKey: 'normalShot', behavior: 'standard', muzzleSpeed: 1150, mass: 1, gravityScale: 0.06, windFactor: 0,
    warhead: { damage: 230, blastRadius: 20, craterRadius: 10, craterShape: 'circle', rockPower: 0.4, vuln: 0.4, executeOnWeak: true },
    fx: { color: 0xb060ff, trailColor: 0xe0b0ff, explosionScale: 0.7, shake: 4 },
  },
  dragon_leap: {
    id: 'dragon_leap', name: '竜爪の大地割り', short: 'DRAGON CLAW',
    description: '特攻と同じく体当たりし、着地の衝撃で足元の地面を大きく割る。乗っていた敵は落ちる。',
    delayKey: 'quakeShot', behavior: 'standard', muzzleSpeed: 0, mass: 1, gravityScale: 1, windFactor: 0,
    warhead: NO_WARHEAD,
    leap: { speed: 440, cooldown: 2, damage: 200, landCrater: 34 },
    fx: { color: 0xff6a3a, trailColor: 0xc03020, explosionScale: 1.2, shake: 12 },
  },
  seraph_leap: {
    id: 'seraph_leap', name: '天翔の加護', short: 'SERAPH WING',
    description: '光の翼で跳び込んで体当たりする。飛んだ道の上にいる仲間に「守りの羽」を授け、次に受けるダメージを半分にする。',
    delayKey: 'bounceShot', behavior: 'standard', muzzleSpeed: 0, mass: 1, gravityScale: 1, windFactor: 0,
    warhead: NO_WARHEAD,
    leap: { speed: 480, cooldown: 2, damage: 300, ward: 0.5 },
    fx: { color: 0xfff0b0, trailColor: 0xffe080, explosionScale: 0, shake: 3 },
  },
  root_arrow: {
    id: 'root_arrow', name: '影縫いの矢', short: 'SHADOW STITCH',
    description: '影を縫い止める矢。当たった敵は次の手番に歩けず、跳ぶこともフックもできない。少しスロウにもなる。',
    delayKey: 'splitShot', behavior: 'standard', muzzleSpeed: 540, mass: 1, gravityScale: 1, windFactor: 1,
    warhead: { damage: 180, blastRadius: 24, craterRadius: 12, craterShape: 'circle', rockPower: 0.4, root: true, snare: { delay: 40 } },
    fx: { color: 0x8a60d0, trailColor: 0x50308a, explosionScale: 0.8, shake: 4 },
  },
  thunder_spear: {
    id: 'thunder_spear', name: '雷槍', short: 'THUNDER SPEAR',
    description: '雷をまとった投げ槍。着弾すると近くの敵2体へ雷が連鎖する。',
    delayKey: 'thunderShot', behavior: 'standard', muzzleSpeed: 560, mass: 1.2, gravityScale: 1, windFactor: 0.8,
    warhead: { damage: 230, blastRadius: 28, craterRadius: 14, craterShape: 'circle', rockPower: 0.5, chain: { range: 120, damage: 110, count: 2 } },
    fx: { color: 0x80c0ff, trailColor: 0x4080ff, explosionScale: 1, shake: 7 },
  },
  frost_bolt: {
    id: 'frost_bolt', name: '氷結の魔弾', short: 'FROST BOLT',
    description: '凍てつく魔弾。当たった敵を凍らせる。凍った敵はスロウになり、次の手番は動けず（攻撃はできる）、次に受ける一撃が1.3倍。',
    delayKey: 'normalShot', behavior: 'standard', muzzleSpeed: 520, mass: 1, gravityScale: 1, windFactor: 0.9,
    warhead: { damage: 210, blastRadius: 30, craterRadius: 12, craterShape: 'circle', rockPower: 0.4, snare: { delay: 90 }, vuln: 0.3, freeze: true },
    fx: { color: 0x9ae0ff, trailColor: 0x5ab0ff, explosionScale: 0.9, shake: 4 },
  },
  moon_thunder: {
    id: 'moon_thunder', name: '月雷', short: 'MOON BOLT',
    description: '月の雷。着弾点から敵から敵へ、3回まで連鎖する。',
    delayKey: 'thunderShot', behavior: 'standard', muzzleSpeed: 540, mass: 1, gravityScale: 1, windFactor: 1,
    warhead: { damage: 170, blastRadius: 28, craterRadius: 14, craterShape: 'circle', rockPower: 0.5, chain: { range: 120, damage: 140, count: 3 } },
    fx: { color: 0xc0a0ff, trailColor: 0x8060ff, explosionScale: 1, shake: 7 },
  },
  decoy: {
    id: 'decoy', name: '影分身', short: 'DECOY',
    description: '狙わずに押すだけ。今いる場所に影の分身を残す。次に受ける攻撃を1回だけ分身が引き受けて消える。手番は終わらない。毎手番使える。',
    delayKey: 'moveOnly', behavior: 'standard', muzzleSpeed: 0, mass: 1, gravityScale: 1, windFactor: 0,
    warhead: NO_WARHEAD,
    guard: { mult: 1, cooldown: 8, seconds: 6 },
    decoy: true,
    fx: { color: 0xa060e0, trailColor: 0x6030a0, explosionScale: 0, shake: 0 },
  },
  crimson_dash: {
    id: 'crimson_dash', name: '紅の連斬', short: 'CRIMSON DASH',
    description: '低く速く駆け抜けて、通り道の敵すべてを1回ずつ斬る。',
    delayKey: 'bounceShot', behavior: 'standard', muzzleSpeed: 0, mass: 1, gravityScale: 1, windFactor: 0,
    warhead: NO_WARHEAD,
    leap: { speed: 560, cooldown: 2.3, damage: 170 },
    fx: { color: 0xff4040, trailColor: 0xc01010, explosionScale: 0, shake: 3 },
  },
  sakura_bless: {
    id: 'sakura_bless', name: '桜吹雪の祝福', short: 'SAKURA BLESS',
    description: '桜吹雪で周りの仲間を癒し、毒・スロウ・移動封じ・眠りを祓う。',
    delayKey: 'supportShot', behavior: 'standard', muzzleSpeed: 520, mass: 1, gravityScale: 1, windFactor: 0.6,
    warhead: { damage: 0, blastRadius: 0, craterRadius: 0, craterShape: 'circle', rockPower: 0, heal: { radius: 70, amount: 170 }, cleanse: true },
    fx: { color: 0xffb0d0, trailColor: 0xff80b0, explosionScale: 0.8, shake: 0 },
  },
  moon_triple: {
    id: 'moon_triple', name: '月光の三連矢', short: 'TRIPLE MOON',
    description: '3本の矢を同時に放つ。どれかが頭に当たれば、ボス以外は一撃で倒す。',
    delayKey: 'splitShot', behavior: 'standard', muzzleSpeed: 520, mass: 1, gravityScale: 1, windFactor: 1,
    volley: { count: 3, angleStep: 1.5, powerStep: -1.5 },
    warhead: { damage: 180, blastRadius: 26, craterRadius: 14, craterShape: 'circle', rockPower: 0.5 },
    fx: { color: 0xe0e8ff, trailColor: 0xa0b0ff, explosionScale: 0.8, shake: 5 },
  },
  powder_keg: {
    id: 'powder_keg', name: '爆薬樽', short: 'POWDER KEG',
    description: '着いた所に爆薬樽を置き、次の手番が早く来る。自分か味方の爆風で起爆すると威力1.5倍。敵の爆風や自分の次の手番でも爆発する。',
    delayKey: 'moveOnly', behavior: 'standard', muzzleSpeed: 500, mass: 1.6, gravityScale: 1, windFactor: 0.7,
    warhead: { damage: 0, blastRadius: 0, craterRadius: 0, craterShape: 'circle', rockPower: 0, keg: { damage: 480, blastRadius: 66, craterRadius: 30, craterShape: 'circle', rockPower: 0.8 } },
    fx: { color: 0xff9040, trailColor: 0xff6020, explosionScale: 2, shake: 16 },
  },
  time_sand: {
    id: 'time_sand', name: '時の砂薬', short: 'TIME SAND',
    description: '時の砂を撒く。範囲の仲間の次の手番を大きく早め、範囲の敵をスロウにする。',
    delayKey: 'supportShot', behavior: 'standard', muzzleSpeed: 520, mass: 1, gravityScale: 1, windFactor: 0.8,
    warhead: { damage: 0, blastRadius: 0, craterRadius: 0, craterShape: 'circle', rockPower: 0, timeWarp: { radius: 120, haste: 120, slow: 80 } },
    fx: { color: 0xffe080, trailColor: 0xd0b040, explosionScale: 0.8, shake: 0 },
  },
  gold_flask: {
    id: 'gold_flask', name: '黄金錬成', short: 'GOLDEN',
    description: '当てた敵を黄金に変える。次の手番は動けず、次に受ける一撃が1.5倍。',
    delayKey: 'pierceShot', behavior: 'standard', muzzleSpeed: 520, mass: 1, gravityScale: 1, windFactor: 0.9,
    warhead: { damage: 120, blastRadius: 28, craterRadius: 10, craterShape: 'circle', rockPower: 0.3, root: true, vuln: 0.5 },
    fx: { color: 0xffd040, trailColor: 0xffb000, explosionScale: 0.9, shake: 4 },
  },
  triple_shot: {
    id: 'triple_shot', name: '連射', short: 'TRIPLE SHOT',
    description: '同じ狙いで銃弾を3発、わずかにずらして撃つ。風の影響を受けない。',
    delayKey: 'pierceShot', behavior: 'standard', muzzleSpeed: 1150, mass: 1, gravityScale: 0.06, windFactor: 0,
    volley: { count: 3, angleStep: 1.2, powerStep: 0 },
    warhead: { damage: 150, blastRadius: 18, craterRadius: 8, craterShape: 'circle', rockPower: 0.3, executeOnWeak: true },
    fx: { color: 0xffd36b, trailColor: 0xffffff, explosionScale: 0.5, shake: 3 },
  },
  ricochet: {
    id: 'ricochet', name: '跳弾', short: 'RICOCHET',
    description: '壁・地面・敵の体で4回まで跳ね返る魔弾。敵に当たると跳ね返りながらダメージ。固まった敵へは跳ね移り、穴や壁際の敵には何度も当たる。物陰の敵も狙える。風の影響を受けない。',
    delayKey: 'bounceShot', behavior: 'bounce', muzzleSpeed: 950, mass: 1, gravityScale: 0.06, windFactor: 0,
    bounce: { count: 4, restitution: 0.92 },
    warhead: { damage: 330, blastRadius: 24, craterRadius: 12, craterShape: 'circle', rockPower: 0.4, executeOnWeak: true },
    fx: { color: 0xff5050, trailColor: 0xffffff, explosionScale: 0.7, shake: 5 },
  },
  cannon: {
    id: 'cannon', name: '大砲', short: 'CANNON',
    description: '真っ直ぐ飛ぶ砲弾。着弾で大爆発する。撃った反動で自分が後ろへ跳ねる。',
    delayKey: 'howitzerShot', behavior: 'standard', muzzleSpeed: 900, mass: 2, gravityScale: 0.15, windFactor: 0,
    recoil: 150,
    warhead: { damage: 320, blastRadius: 56, craterRadius: 30, craterShape: 'circle', rockPower: 0.8 },
    fx: { color: 0xffa040, trailColor: 0xffffff, explosionScale: 1.8, shake: 14 },
  },
  revive: {
    id: 'revive', name: '復活の祈り', short: 'REVIVE',
    description: '倒れた仲間を起こす。1戦に1回。落下で倒れた仲間は起こせない。手番は終わらない。',
    delayKey: 'supportShot', behavior: 'standard', muzzleSpeed: 0, mass: 1, gravityScale: 1, windFactor: 0,
    warhead: NO_WARHEAD,
    guard: { mult: 1, cooldown: 0.5, seconds: 1 },
    revive: 0.3,
    fx: { color: 0xfff0c0, trailColor: 0xffe080, explosionScale: 0, shake: 0 },
  },
  dice_shot: {
    id: 'dice_shot', name: '運命のサイコロ', short: 'DICE SHOT',
    description: '撃つたびにサイコロを振る。大きい目ほどダメージが大きく、1の目は外れ。6の目なら次の手番がすぐ来る。',
    delayKey: 'normalShot', behavior: 'standard', muzzleSpeed: 1150, mass: 1, gravityScale: 0.06, windFactor: 0,
    dice: true,
    warhead: { damage: 240, blastRadius: 22, craterRadius: 12, craterShape: 'circle', rockPower: 0.4, executeOnWeak: true },
    fx: { color: 0x80ff80, trailColor: 0xffffff, explosionScale: 0.7, shake: 5 },
  },
  ally_throw: {
    id: 'ally_throw', name: '仲間投げ', short: 'ALLY THROW',
    description: 'すぐそばの仲間を担いで投げる。仲間は着いた所へ移り、着地のダメージは無い。投げられた仲間は次の一撃が強くなる。そばに仲間がいないと使えない。',
    delayKey: 'supportShot', behavior: 'standard', muzzleSpeed: 520, mass: 1.5, gravityScale: 1, windFactor: 0.5,
    carry: true,
    warhead: { damage: 0, blastRadius: 0, craterRadius: 0, craterShape: 'circle', rockPower: 0 },
    fx: { color: 0xd8b080, trailColor: 0xffffff, explosionScale: 0, shake: 2 },
  },
  sleep_pollen: {
    id: 'sleep_pollen', name: '眠りの花粉', short: 'SLEEP POLLEN',
    description: '眠りの花粉を撒く。範囲の敵は眠って次の手番を飛ばす。攻撃を受けると起きる。',
    delayKey: 'splitShot', behavior: 'standard', muzzleSpeed: 500, mass: 0.8, gravityScale: 1, windFactor: 1.1,
    warhead: { damage: 40, blastRadius: 46, craterRadius: 6, craterShape: 'circle', rockPower: 0.1, sleep: true },
    fx: { color: 0xf0b0ff, trailColor: 0xd080ff, explosionScale: 1, shake: 2 },
  },
  bloom: {
    id: 'bloom', name: '開花', short: 'BLOOM',
    description: '狙わず敵全員を攻撃。敵ごとに弱体の数で威力が上がり、2個目と3個目で大きく伸びる。弱体や眠りは残る。種1個につき自分のHPを5%回復（最大15%）。',
    delayKey: 'supportShot', behavior: 'standard', muzzleSpeed: 0, mass: 1, gravityScale: 0, windFactor: 0,
    warhead: { ...NO_WARHEAD, bloom: { damage: 72, perDebuff: 178 } },
    cast: 'bloom', cooldownTurns: 0,
    fx: { color: 0xff9fd0, trailColor: 0xff70b8, explosionScale: 0.8, shake: 0 },
  },
  purge_return: {
    id: 'purge_return', name: '祓い返し', short: 'PURGE',
    description: '祓いの札を放つ。自分から160以内の仲間の毒・スロウ・凍結・移動封じ・眠りを祓い、着弾点にいちばん近い敵へそのまま移す。',
    delayKey: 'supportShot', behavior: 'standard', muzzleSpeed: 520, mass: 1, gravityScale: 1, windFactor: 0.6,
    warhead: { damage: 110, blastRadius: 30, craterRadius: 8, craterShape: 'circle', rockPower: 0.2, purgeReturn: { radius: 160 } },
    cooldownTurns: 2,
    fx: { color: 0xffc0e0, trailColor: 0xff80b0, explosionScale: 0.9, shake: 2 },
  },
  frozen_ground: {
    id: 'frozen_ground', name: '凍る大地', short: 'ICE FIELD',
    description: '冷気の塊を放つ。当たった敵は凍結（スロウ・次の手番は動けない・次の一撃 ×1.3）。着いた所から110以内の地面が3手番のあいだ凍り、そこで手番を始めた敵も凍結する。凍った坂の上では敵も味方も下へ滑り、崖の縁から落ちることもある（ボスは滑らず、凍結もしない）。',
    delayKey: 'bounceShot', behavior: 'standard', muzzleSpeed: 500, mass: 1, gravityScale: 1, windFactor: 0.8,
    warhead: { damage: 90, blastRadius: 36, craterRadius: 4, craterShape: 'circle', rockPower: 0.1, snare: { delay: 90 }, freeze: true, zone: { kind: 'ice', radius: 110, turns: 3, amount: 0 } },
    cooldownTurns: 2,
    fx: { color: 0xd0f4ff, trailColor: 0x90d8ff, explosionScale: 1, shake: 3 },
  },
  miasma_cloud: {
    id: 'miasma_cloud', name: '瘴気の雲', short: 'MIASMA',
    description: '瘴気の瓶を割る。着いた所に毒の雲が3手番のあいだ残り、風に流されて動く。雲の中で手番を始めた敵は毒（70×2回）を受け、毒の間は仲間から受けるダメージ +15%。',
    delayKey: 'splitShot', behavior: 'standard', muzzleSpeed: 500, mass: 1, gravityScale: 1, windFactor: 0.8,
    warhead: { damage: 70, blastRadius: 36, craterRadius: 4, craterShape: 'circle', rockPower: 0.1, zone: { kind: 'miasma', radius: 90, turns: 3, amount: 70 } },
    cooldownTurns: 2,
    fx: { color: 0xa0e060, trailColor: 0x70b040, explosionScale: 1, shake: 2 },
  },
  // 掘削弾をやめ、直線を貫いて防御を壊す弾にした（DECISIONS 739）。ID は、育てたわざのLvを引き継ぐため変えない。
  drill_shot: {
    id: 'drill_shot', name: '破甲弾', short: 'BREAKER',
    description: '黒鉄の重い銃弾。まっすぐ飛んで直線上の敵を貫き、当たった敵の防御を5秒壊す。',
    delayKey: 'pierceShot', behavior: 'standard', muzzleSpeed: 1000, mass: 1, gravityScale: 0.06, windFactor: 0,
    pierceUnits: { max: 5, damageMult: 1 },
    warhead: { damage: 300, blastRadius: 18, craterRadius: 8, craterShape: 'circle', rockPower: 0.4 },
    cooldownTurns: 2,
    fx: { color: 0xffa040, trailColor: 0xc08040, explosionScale: 0.9, shake: 7 },
  },
  // ── 構えの代わり（DECISIONS 378） ──
  knock_strike: {
    id: 'knock_strike', name: '突き飛ばし', short: 'BASH',
    description: '目の前の敵を盾ごと体当たりで突き飛ばす。当たった敵は大きく後ろへ吹き飛ぶ。崖の近くなら落とせる。',
    delayKey: 'normalShot', behavior: 'standard', muzzleSpeed: 0, mass: 1, gravityScale: 1, windFactor: 0,
    warhead: NO_WARHEAD,
    melee: { damage: 180, reach: 42, cooldown: 1.8, knock: 240 },
    fx: { color: 0xb0d0ff, trailColor: 0xffffff, explosionScale: 0, shake: 6 },
  },
  wrath_burst: {
    id: 'wrath_burst', name: '逆鱗解放', short: 'WRATH',
    description: '狙わずに押すだけ。溜めた逆鱗をすべて使い、自分の周りに衝撃波を放つ。威力は溜めた量の1.5倍。逆鱗が溜まっていないと使えない。',
    delayKey: 'supportShot', behavior: 'standard', muzzleSpeed: 0, mass: 1, gravityScale: 1, windFactor: 0,
    warhead: { damage: 0, blastRadius: 110, craterRadius: 10, craterShape: 'circle', rockPower: 0.4 },
    cast: 'wrathBurst', cooldownTurns: 2,
    fx: { color: 0xff5a3a, trailColor: 0xff8040, explosionScale: 1.3, shake: 7 },
  },
  soul_chain: {
    id: 'soul_chain', name: '魂の鎖', short: 'CHAIN',
    description: '狙わずに押すだけ。魔剣から鎖を放ち、範囲内の敵すべてに魂の刻印を付け、ダメージを与える（刻印はボスを除く）。近くに敵がいないと使えない。',
    delayKey: 'supportShot', behavior: 'standard', muzzleSpeed: 0, mass: 1, gravityScale: 1, windFactor: 0,
    warhead: { ...NO_WARHEAD, damage: 60, blastRadius: 220 },
    cast: 'soulChain', cooldownTurns: 2,
    fx: { color: 0xb060ff, trailColor: 0x601090, explosionScale: 0, shake: 2 },
  },
  wing_rescue: {
    id: 'wing_rescue', name: '天翼の救援', short: 'RESCUE',
    description: '狙わずに押すだけ。HPの割合がいちばん低い仲間のそばへ飛んで降り、その仲間のHPを20%回復。着地で周りの敵にダメージを与えて押し返す。仲間がいないと使えない。',
    delayKey: 'supportShot', behavior: 'standard', muzzleSpeed: 0, mass: 1, gravityScale: 1, windFactor: 0,
    warhead: { damage: 120, blastRadius: 90, craterRadius: 0, craterShape: 'circle', rockPower: 0, knockback: 160 },
    cast: 'rescue', cooldownTurns: 2,
    fx: { color: 0xfff0b0, trailColor: 0xffffff, explosionScale: 0.8, shake: 3 },
  },
  crimson_slash: {
    id: 'crimson_slash', name: '紅蓮の剣閃', short: 'BLAZE',
    description: '炎の剣で敵をすり抜け、途中の敵全員を1回ずつ斬る。駆け抜けた地面を2手番燃やす（上に立った敵は手番の始めに焼ける）。',
    delayKey: 'bounceShot', behavior: 'standard', muzzleSpeed: 0, mass: 1, gravityScale: 1, windFactor: 0,
    warhead: NO_WARHEAD,
    leap: { speed: 600, cooldown: 1.8, damage: 295, passThrough: true, fireTrail: { radius: 34, amount: 50, turns: 2, step: 56 } },
    cooldownTurns: 2,
    fx: { color: 0xff6030, trailColor: 0xffa040, explosionScale: 0, shake: 4 },
  },
  // マリオネッタ（DECISIONS 385）：当たった敵へ、自分のからくり騎士が追撃する
  puppet_thread: {
    id: 'puppet_thread', name: '操り糸', short: 'THREAD',
    description: '真っ直ぐ伸びる糸の一撃。当たった敵へ、自分のからくり騎士がすぐに追撃する（騎士の攻撃 ×2。騎士が2体なら2回）。騎士がいなければ糸の一撃だけ。風の影響を受けない。',
    delayKey: 'normalShot', behavior: 'standard', muzzleSpeed: 640, mass: 0.6, gravityScale: 0.35, windFactor: 0,
    warhead: { damage: 150, blastRadius: 18, craterRadius: 6, craterShape: 'circle', rockPower: 0.1, puppetChase: 2 },
    cooldownTurns: 0,
    fx: { color: 0xe0c8ff, trailColor: 0xf4e8ff, explosionScale: 0.5, shake: 2 },
  },
  // アストレア（DECISIONS 380）：着いた所に1つ目の門、次に撃った弾の着いた所に2つ目の門
  star_gate: {
    id: 'star_gate', name: '星門', short: 'GATE',
    description: '星の門を開く。この弾が着いた所に1つ目の門が開き、同じ手番で必ずもう1発撃つ（手番を終えることはできない）。その弾が着いた所に2つ目の門が開き、1ターンでつながる。門に入った弾とユニット（敵も）は、もう一方の門から同じ向き・速さで出る。自分の手番3回のあいだ続く。門は1組だけ。ボスは通れない。',
    delayKey: 'normalShot', behavior: 'standard', muzzleSpeed: 520, mass: 1, gravityScale: 1, windFactor: 1,
    warhead: { damage: 0, blastRadius: 0, craterRadius: 0, craterShape: 'circle', rockPower: 0, gate: true },
    cooldownTurns: 2,
    fx: { color: 0xb8a0ff, trailColor: 0xffffff, explosionScale: 0, shake: 0 },
  },
  // ヴァルゼス（DECISIONS 377）：影の兵が今すぐ一斉に撃ち、撃ち終えた影は爆ぜる。warhead は影1体の爆発
  abyss_call: {
    id: 'abyss_call', name: '深淵の号令', short: 'ABYSS',
    description: '狙わずに押すだけ。影の兵がいれば、今すぐ一斉に1発ずつ撃ち、撃ち終えた影は爆ぜて周りの敵に闇のダメージを与える。爆発で倒れた敵も影の兵になる。影の兵がいなければ、深淵から影の騎士を2体呼ぶ。呼んだとき、近くの敵1体に魂の刻印を付ける（ボスを除く）。',
    delayKey: 'supportShot', behavior: 'standard', muzzleSpeed: 0, mass: 1, gravityScale: 1, windFactor: 0,
    warhead: { damage: 170, blastRadius: 80, craterRadius: 10, craterShape: 'circle', rockPower: 0.3 },
    cast: 'abyss', cooldownTurns: 3,
    fx: { color: 0x9040d0, trailColor: 0x401060, explosionScale: 1.1, shake: 5 },
  },
};

/** 新しい仕組みのわざ（吹き飛ばし・引き寄せ・入れ替わり・影渡り・反撃・盾・残る場・吸命。DECISIONS 134） */
type MechanicId = 'wind_arrow' | 'vine_wall' | 'vine_bridge' | 'leaf_arrow' | 'vine_bind' | 'mod_scatter' | 'mod_homing' | 'duel_shot' | 'flame_wave' | 'dark_vortex' | 'swap_blade' | 'shadow_step' | 'counter_stance' | 'gold_shield' | 'fire_field' | 'sakura_field' | 'blizzard' | 'life_drain' | 'moon_night' | 'storm_cloud' | 'sanctuary';
/**
 * 場のわざの1回ぶんの強さ（DECISIONS 284）。場は誰の手番でも手番の始めに働く（3対3なら置いた本人の1手番のあいだに約6回）ので、
 * 1回ぶんは小さめ。
 */
export const FIELD_PULSE = { stormDamage: 50, stormTargets: 2, sanctuaryHeal: 40, sanctuarySmite: 60 };
/** 不死の聖域（セラフィナ。DECISIONS 480）：聖域の中で倒れる一撃を耐えたとき、羽が爆ぜる半径と威力（聖域を張った本人の攻撃力が掛かる。仮の数値） */
export const SANCTUARY_SAVE = { radius: 90, damage: 220 };
/** 深淵の軍勢（ヴァルゼス。DECISIONS 480）：影がいない時の号令で呼ぶ影の騎士（姿と攻撃は影盾の騎士、HPは本人の最大HP×hpRate。仮の数値） */
export const ABYSS_ARMY = { src: 'shadow_guard' as const, count: 2, hpRate: 0.3, spread: 40 };

const INSTANT = (id: 'moon_night' | 'storm_cloud' | 'sanctuary', name: string, short: string, description: string, kind: 'night' | 'storm' | 'sanctuary', color: number): WeaponDef => ({
  id, name, short, description, delayKey: 'supportShot', behavior: 'standard', muzzleSpeed: 0, mass: 1, gravityScale: 1, windFactor: 0,
  warhead: NO_WARHEAD, instant: { kind, turns: 2 }, cooldownTurns: 3,
  fx: { color, trailColor: color, explosionScale: 0, shake: 0 },
});

const MECHANICS: Record<MechanicId, WeaponDef> = {
  moon_night: INSTANT('moon_night', '月夜', 'NIGHT', '狙わずに押すだけ。2ターン、戦場を月夜にする。その間、仲間の弾の威力が上がり、コンボが乗った弾はさらに上がる。', 'night', 0xc0a0ff),
  storm_cloud: INSTANT('storm_cloud', '雷雲', 'STORM', '狙わずに押すだけ。戦場に雷雲を呼ぶ。すぐに敵2体へ雷が落ち、そのあと自分の手番2回のあいだ、誰の手番でも手番の始めに敵2体へ雷が落ちる。', 'storm', 0x6ac8ff),
  sanctuary: INSTANT('sanctuary', '聖域', 'SANCTUARY', '狙わずに押すだけ。自分のまわりに、自分の手番2回のあいだ続く聖域を作る。中の仲間は攻撃が1.2倍、受けるダメージが25%減り、誰の手番でも手番の始めに回復する。中にいる敵は聖なる光に焼かれる。張ったとき中にいた仲間には「不死の加護」がつき、聖域が消えたあとも、倒れる一撃を1回だけHP1で耐える（1戦に1回）。耐えると最大HP20%の盾が付き、光の羽が周りを焼く。術者もHP15%回復。', 'sanctuary', 0xfff0b0),
  wind_arrow: {
    id: 'wind_arrow', name: '疾風の矢', short: 'GALE',
    description: '風をまとった矢。当たった敵を大きく吹き飛ばす。崖の近くの敵は落ちることも。',
    delayKey: 'pierceShot', behavior: 'standard', muzzleSpeed: 540, mass: 1, gravityScale: 1, windFactor: 0.6,
    warhead: { damage: 190, blastRadius: 26, craterRadius: 10, craterShape: 'circle', rockPower: 0.3, knockback: 150 },
    fx: { color: 0xb0ffd8, trailColor: 0x60e0a0, explosionScale: 0.9, shake: 5 },
  },
  // 蔓の矢（リーフェ。DECISIONS 391）：地形を「足す」射手
  vine_wall: {
    id: 'vine_wall', name: '蔓の壁', short: 'VINE WALL',
    description: '刺さった所から蔓が上へ伸び、背の高い壁になる。壁は弾を止め、上に立てる。爆発で壊せる。',
    delayKey: 'pierceShot', behavior: 'standard', muzzleSpeed: 540, mass: 1, gravityScale: 1, windFactor: 0.6,
    warhead: { damage: 170, blastRadius: 24, craterRadius: 6, craterShape: 'circle', rockPower: 0.2, vineWall: { w: 16, h: 78 } },
    fx: { color: 0x7adc5a, trailColor: 0x3a9a3a, explosionScale: 0.8, shake: 4 },
  },
  vine_bridge: {
    id: 'vine_bridge', name: '蔓の橋', short: 'VINE BRIDGE',
    description: '飛んだ道に蔓が残り、刺さる前の一続きが橋になる。谷を渡る足場や、空中の足場に。',
    delayKey: 'pierceShot', behavior: 'standard', muzzleSpeed: 520, mass: 1, gravityScale: 1, windFactor: 0.6,
    warhead: { damage: 110, blastRadius: 20, craterRadius: 0, craterShape: 'circle', rockPower: 0, vineBridge: { len: 170, thick: 6 } },
    cooldownTurns: 1,
    fx: { color: 0x9aec6a, trailColor: 0x5ab84a, explosionScale: 0.6, shake: 2 },
  },
  // リーフェの森の矢（DECISIONS 740）：地形は作らず、縛って射抜く
  leaf_arrow: {
    id: 'leaf_arrow', name: '葉風の矢', short: 'LEAF ARROW',
    description: '葉をまとった矢がまっすぐ飛び、直線上の敵をまとめて貫く。',
    delayKey: 'pierceShot', behavior: 'standard', muzzleSpeed: 900, mass: 1, gravityScale: 0.06, windFactor: 0,
    pierceUnits: { max: 5, damageMult: 1 },
    warhead: { damage: 280, blastRadius: 18, craterRadius: 0, craterShape: 'circle', rockPower: 0 },
    cooldownTurns: 2,
    fx: { color: 0x9aec6a, trailColor: 0x5ab84a, explosionScale: 0.8, shake: 4 },
  },
  vine_bind: {
    id: 'vine_bind', name: '蔓縛り', short: 'VINE BIND',
    description: '狙った所から蔓が伸び、まわりの敵をまとめて縛る。縛られた敵は歩けない。',
    delayKey: 'splitShot', behavior: 'standard', muzzleSpeed: 540, mass: 1, gravityScale: 1, windFactor: 0.6,
    warhead: { damage: 120, blastRadius: 64, craterRadius: 0, craterShape: 'circle', rockPower: 0, root: true },
    cooldownTurns: 1,
    fx: { color: 0x7adc5a, trailColor: 0x3a9a3a, explosionScale: 1, shake: 3 },
  },
  // 弾の改造（テオ。DECISIONS 396）：仲間の次の一発を作り変える薬瓶。敵には当たらない
  mod_scatter: {
    id: 'mod_scatter', name: '分裂の改造薬', short: 'SCATTER MOD',
    description: '着弾点の近くの仲間の、次に撃つ弾を作り変える。弾が3つに分かれて飛び、威力も上がる。自分には効かない。',
    delayKey: 'supportShot', behavior: 'standard', muzzleSpeed: 500, mass: 1, gravityScale: 1, windFactor: 0.9,
    warhead: { damage: 0, blastRadius: 0, craterRadius: 0, craterShape: 'circle', rockPower: 0, ammoMod: { radius: 90, parts: [{ kind: 'scatter', value: 3 }, { kind: 'power', value: 0.25 }] } },
    fx: { color: 0xc080ff, trailColor: 0x9050e0, explosionScale: 0.5, shake: 0 },
  },
  mod_homing: {
    id: 'mod_homing', name: '追尾の改造薬', short: 'HOMING MOD',
    description: '着弾点の近くの仲間の、次に撃つ弾を作り変える。弾が近くの敵へ曲がって飛び、威力も上がる。自分には効かない。',
    delayKey: 'supportShot', behavior: 'standard', muzzleSpeed: 500, mass: 1, gravityScale: 1, windFactor: 0.9,
    warhead: { damage: 0, blastRadius: 0, craterRadius: 0, craterShape: 'circle', rockPower: 0, ammoMod: { radius: 90, parts: [{ kind: 'homing', value: 700 }, { kind: 'power', value: 0.25 }] } },
    cooldownTurns: 1,
    fx: { color: 0x60e0ff, trailColor: 0x30a0e0, explosionScale: 0.5, shake: 0 },
  },
  // 決闘（ロッテ。DECISIONS 396）
  duel_shot: {
    id: 'duel_shot', name: '決闘の一弾', short: 'DUEL',
    description: '薄い壁を撃ち抜き、当てた敵の移動を封じる。自分の手番3回のあいだ決闘する。相手への銃撃は2倍。相手は、ロッテ以外へのダメージが 0.35倍になる。',
    delayKey: 'normalShot', behavior: 'pierce', pierce: 85, muzzleSpeed: 1150, mass: 1, gravityScale: 0.06, windFactor: 0,
    warhead: { damage: 305, blastRadius: 28, craterRadius: 10, craterShape: 'drill', rockPower: 0.3, root: true, duel: { mult: 2, others: 0.35, turns: 3 } },
    cooldownTurns: 1,
    fx: { color: 0xff6070, trailColor: 0xffffff, explosionScale: 0.6, shake: 4 },
  },
  flame_wave: {
    id: 'flame_wave', name: '紅蓮の薙ぎ払い', short: 'FLAME WAVE',
    description: '剣を振って炎の衝撃波を飛ばす。近くの敵を焼き、まとめて吹き飛ばす。遠くへは届きにくい。',
    delayKey: 'bounceShot', behavior: 'standard', muzzleSpeed: 380, mass: 1, gravityScale: 1.3, windFactor: 0.2,
    warhead: { damage: 170, blastRadius: 44, craterRadius: 14, craterShape: 'circle', rockPower: 0.4, knockback: 190 },
    fx: { color: 0xff7040, trailColor: 0xffb060, explosionScale: 1.2, shake: 8 },
  },
  dark_vortex: {
    id: 'dark_vortex', name: '闇の渦', short: 'VORTEX',
    description: '闇の渦を生む魔弾。弾けた所へ、周りの敵を引き寄せる。敵を一か所に集めてまとめて狙える。',
    delayKey: 'bounceShot', behavior: 'standard', muzzleSpeed: 500, mass: 1, gravityScale: 1, windFactor: 0.9,
    warhead: { damage: 220, blastRadius: 40, craterRadius: 10, craterShape: 'circle', rockPower: 0.3, pull: { radius: 150, strength: 150 } },
    fx: { color: 0x8040c0, trailColor: 0x40206a, explosionScale: 1.2, shake: 6 },
  },
  swap_blade: {
    id: 'swap_blade', name: '入れ替わりの刃', short: 'SWAP',
    description: 'ほぼ真っ直ぐ飛ぶ短剣。直撃した敵と自分の居場所を入れ替える。ボスとは入れ替われない。',
    delayKey: 'pierceShot', behavior: 'standard', muzzleSpeed: 900, mass: 1, gravityScale: 0.3, windFactor: 0,
    swap: true,
    warhead: { damage: 150, blastRadius: 16, craterRadius: 8, craterShape: 'circle', rockPower: 0.3 },
    fx: { color: 0xffe0a0, trailColor: 0xffffff, explosionScale: 0.6, shake: 4 },
  },
  shadow_step: {
    id: 'shadow_step', name: '影渡りの矢', short: 'SHADOW STEP',
    description: '影に溶ける矢。着いた所へ自分が一瞬で移る。高台や敵の背後へ回り込める。',
    delayKey: 'normalShot', behavior: 'standard', muzzleSpeed: 520, mass: 1, gravityScale: 1, windFactor: 1,
    blink: true,
    warhead: { damage: 120, blastRadius: 22, craterRadius: 6, craterShape: 'circle', rockPower: 0.2 },
    fx: { color: 0x7050b0, trailColor: 0x302050, explosionScale: 0.8, shake: 3 },
  },
  counter_stance: {
    id: 'counter_stance', name: '反撃の構え', short: 'COUNTER',
    description: '受けるダメージを減らす盾の構えに加え、構えている間に攻撃してきた敵へ、受けたダメージの4割を返す。',
    delayKey: 'moveOnly', behavior: 'standard', muzzleSpeed: 0, mass: 1, gravityScale: 1, windFactor: 0,
    warhead: { damage: 0, blastRadius: 0, craterRadius: 0, craterShape: 'circle', rockPower: 0 },
    guard: { mult: 0.6, cooldown: 0.8, seconds: 4, counter: 0.4 },
    fx: { color: 0xff6040, trailColor: 0xff9060, explosionScale: 0, shake: 0 },
  },
  gold_shield: {
    id: 'gold_shield', name: '黄金の盾', short: 'GOLD SHIELD',
    description: '黄金の霧で、範囲の仲間に盾を張る。盾はダメージを肩代わりし、自分の手番2回で消える。',
    delayKey: 'supportShot', behavior: 'standard', muzzleSpeed: 520, mass: 1, gravityScale: 1, windFactor: 0.6,
    warhead: { damage: 0, blastRadius: 0, craterRadius: 0, craterShape: 'circle', rockPower: 0, shield: { radius: 110, amount: 300 } },
    fx: { color: 0xffd860, trailColor: 0xffb020, explosionScale: 0.8, shake: 0 },
  },
  fire_field: {
    id: 'fire_field', name: '火の海', short: 'FIRE FIELD',
    description: '燃える油をまく。着いた所が3手番のあいだ燃え続け、その中で手番を始めた敵は焼かれる。',
    delayKey: 'splitShot', behavior: 'standard', muzzleSpeed: 500, mass: 1.2, gravityScale: 1, windFactor: 0.7,
    warhead: { damage: 150, blastRadius: 48, craterRadius: 8, craterShape: 'circle', rockPower: 0.2, zone: { kind: 'fire', radius: 72, turns: 3, amount: 140 } },
    fx: { color: 0xff6020, trailColor: 0xffa040, explosionScale: 1.1, shake: 5 },
  },
  sakura_field: {
    id: 'sakura_field', name: '桜の結界', short: 'SAKURA FIELD',
    description: '桜の結界を張る。3手番のあいだ、その中で手番を始めた仲間はHPが少し回復し、次に受けるダメージを減らす守りの羽を得る。',
    delayKey: 'supportShot', behavior: 'standard', muzzleSpeed: 520, mass: 1, gravityScale: 1, windFactor: 0.6,
    warhead: { damage: 0, blastRadius: 0, craterRadius: 0, craterShape: 'circle', rockPower: 0, zone: { kind: 'heal', radius: 100, turns: 3, amount: 70 } },
    fx: { color: 0xffb0d0, trailColor: 0xff80b0, explosionScale: 0.8, shake: 0 },
  },
  blizzard: {
    id: 'blizzard', name: '吹雪', short: 'BLIZZARD',
    description: '吹雪を呼ぶ。2手番のあいだ吹き荒れ、その中で手番を始めた敵は凍えてダメージを受け、歩ける距離が半分になる。',
    delayKey: 'bounceShot', behavior: 'standard', muzzleSpeed: 500, mass: 1, gravityScale: 1, windFactor: 1,
    warhead: { damage: 130, blastRadius: 40, craterRadius: 6, craterShape: 'circle', rockPower: 0.1, zone: { kind: 'frost', radius: 76, turns: 2, amount: 100 } },
    fx: { color: 0xc0f0ff, trailColor: 0x80d0ff, explosionScale: 1, shake: 3 },
  },
  life_drain: {
    id: 'life_drain', name: '吸命の光', short: 'DRAIN',
    description: '黄昏の光で敵の命を吸う。与えたダメージの4割で自分を、3割でHPの割合がいちばん低い仲間1人を回復する。',
    delayKey: 'pierceShot', behavior: 'standard', muzzleSpeed: 520, mass: 1, gravityScale: 1, windFactor: 0.8,
    warhead: { damage: 230, blastRadius: 30, craterRadius: 10, craterShape: 'circle', rockPower: 0.3, drain: 0.4, allyDrain: 0.3 },
    fx: { color: 0xd080ff, trailColor: 0x8040c0, explosionScale: 0.9, shake: 4 },
  },
};

/** アネモネ（からくり砲台）とハルモニア（アンコール）のわざ（DECISIONS 195） */
const NEW_2026_12: Record<'puppet_turret' | 'puppet_volley' | 'encore' | 'tin_soldier' | 'tune_up' | 'puppet_knight' | 'grand_finale' | 'puppet_guard' | 'oath_shield', WeaponDef> = {
  // ── からくり系（DECISIONS 264）：使い魔は「からくり」。誰の使い魔でも、ネジの整備・マリオネッタの大一斉射撃が効く ──
  tin_soldier: {
    id: 'tin_soldier', name: 'ぜんまい兵', short: 'SOLDIER',
    description: '落ちた所に小さなぜんまい兵を置く。毎ターン置ける。置いたその手番の終わりから、自分の手番3回が終わるまで、味方の手番の終わりに近くの敵へ撃つ（弾には自分の連鎖が乗る）。敵は使い魔を優先して狙う。スキルLvで攻撃とHPが伸びる。置けるのは1体、覚醒すると2体まで。',
    delayKey: 'supportShot', behavior: 'standard', muzzleSpeed: 520, mass: 1.5, gravityScale: 1, windFactor: 0.5,
    warhead: { ...NO_WARHEAD, turret: { hp: 750, turns: 3, damage: 135, range: 680, kind: 'soldier' } },
    cooldownTurns: 0,
    fx: { color: 0x8ab0d8, trailColor: 0xd0e0ff, explosionScale: 0, shake: 2 },
  },
  tune_up: {
    id: 'tune_up', name: 'からくり整備', short: 'TUNE',
    description: '味方の使い魔を全回復・1ターン延長し、攻撃を強化。自分の兵はすぐに威力2倍で1発撃つ。HPの割合が最低の仲間に最大HPの' + Math.round(TEAM_PLAY.tuneShield * 100) + '%の盾を張る。仲間がいなければ自分を守る。使い魔が必要。',
    delayKey: 'supportShot', behavior: 'standard', muzzleSpeed: 0, mass: 1, gravityScale: 1, windFactor: 0,
    warhead: NO_WARHEAD, cast: 'tune', volleyMult: CONTROL.ownVolley, cooldownTurns: 2,
    fx: { color: 0xd8b050, trailColor: 0xd8b050, explosionScale: 0, shake: 0 },
  },
  puppet_knight: {
    id: 'puppet_knight', name: 'からくり騎士', short: 'KNIGHT',
    description: '落ちた所に大きなからくり騎士を置く。置いたその手番の終わりから、自分の手番3回が終わるまで、味方の手番の終わりに近くの敵へ撃つ（弾には自分の連鎖が乗る）。毎ターン置ける。敵は使い魔を優先して狙う。スキルLvで攻撃とHPが伸びる。置けるのは1体、覚醒すると2体まで。',
    delayKey: 'supportShot', behavior: 'standard', muzzleSpeed: 520, mass: 1.5, gravityScale: 1, windFactor: 0.5,
    warhead: { ...NO_WARHEAD, turret: { hp: 1000, turns: 3, damage: 75, range: 800, kind: 'knight' } },
    cooldownTurns: 0,
    fx: { color: 0xc0a0ff, trailColor: 0xe0d0ff, explosionScale: 0, shake: 2 },
  },
  grand_finale: {
    id: 'grand_finale', name: '千の糸の号令', short: 'FINALE',
    description: '狙わずに押すだけ。味方の使い魔が一斉射撃。撃てる使い魔が2体以上で初撃強化。自分の手番2回のあいだ全員の使い魔の攻撃が上がる。使い魔が必要。',
    delayKey: 'supportShot', behavior: 'standard', muzzleSpeed: 0, mass: 1, gravityScale: 1, windFactor: 0,
    warhead: NO_WARHEAD, cast: 'familiarBoost', familiarBoost: { mult: 1.5, turns: 2 }, volleyMult: 1.5, cooldownTurns: 2,
    fx: { color: 0xffc0ff, trailColor: 0xffc0ff, explosionScale: 0, shake: 0 },
  },
  puppet_turret: {
    id: 'puppet_turret', name: 'からくりの使い魔', short: 'TURRET',
    description: '落ちた所にからくりの使い魔を置く。毎ターン置ける。使い魔は置いたその手番の終わりから、自分の手番3回が終わるまで、味方の手番の終わりに、いちばん近い敵へ山なりに撃つ（弾には自分の連鎖が乗る）。敵の爆風で壊れる。敵は使い魔を優先して狙う。スキルLvで攻撃とHPが伸びる。置けるのは1体、覚醒すると2体まで。',
    delayKey: 'supportShot', behavior: 'standard', muzzleSpeed: 520, mass: 1.5, gravityScale: 1, windFactor: 0.5,
    warhead: { ...NO_WARHEAD, turret: { hp: 700, turns: 3, damage: 130, range: 650 } },
    cooldownTurns: 0,
    fx: { color: 0xe0a060, trailColor: 0xffe0b0, explosionScale: 0, shake: 2 },
  },
  puppet_guard: {
    id: 'puppet_guard', name: '糸の守り', short: 'GUARD',
    description: '狙わずに押すだけ。自分の手番2回のあいだ盾で身を守る。自分の使い魔がいれば、すぐに威力2倍で1発撃つ。',
    delayKey: 'supportShot', behavior: 'standard', muzzleSpeed: 0, mass: 1, gravityScale: 1, windFactor: 0,
    warhead: NO_WARHEAD, cast: 'selfShield', volleyMult: CONTROL.ownVolley, selfShield: 400, cooldownTurns: 2,
    fx: { color: 0xffe0c0, trailColor: 0xffe0c0, explosionScale: 0, shake: 0 },
  },
  // アルト（DECISIONS 438）：防御力がそのまま盾の厚さになる
  oath_shield: {
    id: 'oath_shield', name: '誓いの盾', short: 'OATH',
    description: '狙わずに押すだけ。味方全員（自分も）に、自分の防御力に応じた盾を張る。盾はダメージを肩代わりし、その味方の手番2回で消える。',
    delayKey: 'supportShot', behavior: 'standard', muzzleSpeed: 0, mass: 1, gravityScale: 1, windFactor: 0,
    warhead: NO_WARHEAD, cast: 'teamShield', teamShield: { mult: 1 }, cooldownTurns: 3,
    fx: { color: 0xffe8a0, trailColor: 0xffe8a0, explosionScale: 0, shake: 0 },
  },
  puppet_volley: {
    id: 'puppet_volley', name: '一斉射撃', short: 'VOLLEY',
    description: '狙わずに押すだけ。置いてある使い魔がすべて、今すぐ1発ずつ撃つ。使い魔の残りは減らない。使い魔がいないと使えない。',
    delayKey: 'supportShot', behavior: 'standard', muzzleSpeed: 0, mass: 1, gravityScale: 1, windFactor: 0,
    warhead: NO_WARHEAD, cast: 'volley', cooldownTurns: 2,
    fx: { color: 0xffc070, trailColor: 0xffc070, explosionScale: 0, shake: 0 },
  },
  encore: {
    id: 'encore', name: 'アンコール', short: 'ENCORE',
    description: '狙わずに押すだけ。自分以外で直前に動いた仲間に、今すぐもう一度手番をあげる。歌声でその仲間の次の一撃が強くなる。リアルタイムでは、その仲間のわざの待ち時間をすべて戻す。',
    delayKey: 'supportShot', behavior: 'standard', muzzleSpeed: 0, mass: 1, gravityScale: 1, windFactor: 0,
    warhead: NO_WARHEAD, cast: 'encore', encoreBuff: 1.2, cooldownTurns: 3,
    fx: { color: 0xffe0ff, trailColor: 0xffe0ff, explosionScale: 0, shake: 0 },
  },
};

/** 組み合わせで活きる新しい4人のわざ（DECISIONS 480。数値は仮） */
type ComboWeaponId = 'flame_bolt' | 'life_flame' | 'magnet_shot' | 'big_magnet' | 'firework' | 'starmine' | 'night_fireworks' | 'flag_throw' | 'banner_call' | 'magnet_crush' | 'sun_banner' | 'rekindle';
const COMBO_4: Record<ComboWeaponId, WeaponDef> = {
  flame_bolt: {
    id: 'flame_bolt', name: '命の火弾', short: 'FLAME',
    description: '命の炎を込めた火の弾。山なりに飛んで弾ける。',
    delayKey: 'normalShot', behavior: 'standard', muzzleSpeed: 520, mass: 1, gravityScale: 1, windFactor: 0.9,
    warhead: { damage: 260, blastRadius: 32, craterRadius: 18, craterShape: 'circle', rockPower: 0.5 },
    cooldownTurns: 0,
    fx: { color: 0xff6a3a, trailColor: 0xff3a20, explosionScale: 1, shake: 5 },
  },
  life_flame: {
    id: 'life_flame', name: '燃え上がる命', short: 'BLAZE',
    description: '狙わずに押すだけ。わざの1回に数えない。最大HPの10%を燃やし、次の2回の攻撃が1.6倍になる（HPは1より下にならない）。',
    delayKey: 'supportShot', behavior: 'standard', muzzleSpeed: 0, mass: 1, gravityScale: 1, windFactor: 0,
    warhead: NO_WARHEAD, cast: 'lifeFlame', freeAction: true, lifeFlame: { self: 0.1, attack: 1.6 }, cooldownTurns: 5,
    fx: { color: 0xff4020, trailColor: 0xff4020, explosionScale: 0, shake: 0 },
  },
  rekindle: {
    id: 'rekindle', name: '再燃', short: 'REKINDLE',
    description: '燃え尽きかけた命から、大きな火の玉を放つ。自分の減ったHPが多いほど威力が上がる（HPが半分なら1.75倍、残り1割なら2.35倍）。仲間から回復を受けると次の再燃に回復前の威力を残す。撃破でHP15%回復。',
    delayKey: 'howitzerShot', behavior: 'standard', muzzleSpeed: 540, mass: 1.5, gravityScale: 1, windFactor: 0.8,
    warhead: { damage: 280, blastRadius: 48, craterRadius: 24, craterShape: 'circle', rockPower: 0.6, rekindle: 1.5 },
    cooldownTurns: 3,
    fx: { color: 0xff3a10, trailColor: 0xffb040, explosionScale: 1.5, shake: 8 },
  },
  magnet_shot: {
    id: 'magnet_shot', name: '磁石弾', short: 'MAGNET',
    description: '磁石の弾。当たった敵に「磁力の印」が付く（その敵の手番1回）。印の敵は引き寄せが2倍の距離から届き、2体以上を巻き込む爆発で受けるダメージが1.2倍。',
    delayKey: 'normalShot', behavior: 'standard', muzzleSpeed: 520, mass: 1, gravityScale: 1, windFactor: 0.9,
    warhead: { damage: 230, blastRadius: 30, craterRadius: 14, craterShape: 'circle', rockPower: 0.4, magnetize: 1 },
    cooldownTurns: 0,
    fx: { color: 0xff5070, trailColor: 0x5080ff, explosionScale: 0.9, shake: 4 },
  },
  big_magnet: {
    id: 'big_magnet', name: '大磁石', short: 'BIGMAG',
    description: '大きな磁石を地面に置く。置いた瞬間にまわりの敵を強く引き寄せ、自分の次の手番まで、磁石のそばで手番を始めた敵をもう一度引き寄せる。引き寄せた敵に磁力の印。',
    delayKey: 'bounceShot', behavior: 'standard', muzzleSpeed: 500, mass: 1.2, gravityScale: 1, windFactor: 0.6,
    warhead: { damage: 120, blastRadius: 40, craterRadius: 8, craterShape: 'circle', rockPower: 0.2, pull: { radius: 160, strength: 160 }, magnetize: 1, zone: { kind: 'magnet', radius: 150, turns: 1, amount: 150 } },
    cooldownTurns: 2,
    fx: { color: 0xff5070, trailColor: 0x5080ff, explosionScale: 1.2, shake: 6 },
  },
  firework: {
    id: 'firework', name: '打ち上げ玉', short: 'FIREWORK',
    description: '大きく弾ける花火玉。巻き込んだ敵が多いほど威力が上がる（大輪の花火）。',
    delayKey: 'normalShot', behavior: 'standard', muzzleSpeed: 520, mass: 1.2, gravityScale: 1, windFactor: 0.8,
    warhead: { damage: 250, blastRadius: 46, craterRadius: 22, craterShape: 'circle', rockPower: 0.55 },
    cooldownTurns: 0,
    fx: { color: 0xffb040, trailColor: 0xff70c0, explosionScale: 1.4, shake: 7 },
  },
  starmine: {
    id: 'starmine', name: '大玉スターマイン', short: 'STARMINE',
    description: '特大の花火玉。大きく弾けたあと、まわりに小さな花火が5発咲く。巻き込んだ敵が多いほど威力が上がる。',
    delayKey: 'howitzerShot', behavior: 'standard', muzzleSpeed: 560, mass: 2, gravityScale: 1.05, windFactor: 0.7,
    warhead: { damage: 260, blastRadius: 70, craterRadius: 30, craterShape: 'circle', rockPower: 0.7, cluster: { count: 5, spread: 80, damage: 110, blastRadius: 30, craterRadius: 10 } },
    cooldownTurns: 3,
    fx: { color: 0xffd040, trailColor: 0xff60a0, explosionScale: 1.8, shake: 10 },
  },
  night_fireworks: {
    id: 'night_fireworks', name: '夜空の千輪', short: 'HANABI',
    description: '合図の玉を投げ、夜空に大輪の花火を咲かせる。落ちた場所を中心に、横一列に火の星が降り注ぐ。屋根の上からでも狙えるが、屋根の下には届きにくい。',
    delayKey: 'airstrikeShot', behavior: 'airstrike', muzzleSpeed: 520, mass: 1.2, gravityScale: 1, windFactor: 0.8,
    warhead: { ...NO_WARHEAD },
    airstrike: { bombs: 7, spacing: 34, bomb: { damage: 132, blastRadius: 40, craterRadius: 8, craterShape: 'circle', rockPower: 0.3 } },
    cooldownTurns: 4,
    fx: { color: 0xffbc48, trailColor: 0xff5596, explosionScale: 1.05, shake: 3 },
  },
  flag_throw: {
    id: 'flag_throw', name: '旗槍の突き', short: 'FLAG',
    description: '旗竿を投げ、足場を崩しながら攻撃。近くの仲間1人の手番を早める。',
    delayKey: 'normalShot', behavior: 'standard', muzzleSpeed: 600, mass: 1, gravityScale: 0.8, windFactor: 0.5,
    warhead: { damage: 240, blastRadius: 24, craterRadius: 12, craterShape: 'circle', rockPower: 0.4 },
    cooldownTurns: 0,
    fx: { color: 0xffe070, trailColor: 0xff9040, explosionScale: 0.9, shake: 4 },
  },
  magnet_crush: {
    id: 'magnet_crush', name: '磁力崩し', short: 'CRUSH',
    description: '歯車の磁力爆弾。巻き込んだ「磁力の印」の敵1体ごとに威力 +50%（4体まで）。2体以上ならさらに +50%。爆ぜると印は消える。',
    delayKey: 'bounceShot', behavior: 'standard', muzzleSpeed: 500, mass: 1.1, gravityScale: 1, windFactor: 0.7,
    warhead: { damage: 260, blastRadius: 56, craterRadius: 18, craterShape: 'circle', rockPower: 0.6, magnetCrush: { perMark: 0.5, max: 4 } },
    cooldownTurns: 2,
    fx: { color: 0x8060ff, trailColor: 0xff5070, explosionScale: 1.3, shake: 7 },
  },
  sun_banner: {
    id: 'sun_banner', name: '陽光の旗印', short: 'SUN',
    description: '太陽の軍旗を仲間のそばに突き立てる。まわりの仲間の攻撃が1.25倍（2回）になり、その仲間の最大HPの15%の盾（自分の手番2回）が付く。',
    delayKey: 'supportShot', behavior: 'standard', muzzleSpeed: 520, mass: 1, gravityScale: 1, windFactor: 0.5,
    warhead: { damage: 0, blastRadius: 0, craterRadius: 0, craterShape: 'circle', rockPower: 0, buff: { radius: 100, attack: 1.25, actions: 2, shield: 0.15 } },
    cooldownTurns: 3,
    fx: { color: 0xffe070, trailColor: 0xfff4c0, explosionScale: 1, shake: 0 },
  },
  banner_call: {
    id: 'banner_call', name: '軍旗の号令', short: 'BANNER',
    description: '狙わずに押すだけ。わざの1回に数えない。この手番の終わりの「もう1回」が、隣の仲間2人に広がり、その仲間の次の1回の攻撃が1.2倍になる。',
    delayKey: 'supportShot', behavior: 'standard', muzzleSpeed: 0, mass: 1, gravityScale: 1, windFactor: 0,
    warhead: NO_WARHEAD, cast: 'banner', freeAction: true, bannerCall: { count: 2, attack: 1.2 }, cooldownTurns: 3,
    fx: { color: 0xffe070, trailColor: 0xffe070, explosionScale: 0, shake: 0 },
  },
};

export const WEAPONS: Record<WeaponId, WeaponDef> = { ...CORE, ...SIGNATURE, ...STATUS, ...SWORD, ...CLASS_KIT, ...UNIQUE, ...MECHANICS, ...NEW_2026_12, ...COMBO_4 };
/** 弾を撃たないわざ（跳躍・斬撃） */
export const isSwordMove = (w: WeaponDef) => !!(w.leap || w.melee || w.guard);

export const WEAPON_LIST: WeaponDef[] = Object.values(WEAPONS);

/**
 * 装備の爆発範囲・スキル範囲（DECISIONS 308）：わざの爆発の半径（blast）と、場・引き寄せの半径（area）を広げた物。
 * 分裂・空爆・樽の子の弾頭にも同じだけ掛ける。1 なら元のまま。
 */
export function scaleWeaponArea(w: WeaponDef, blast: number, area: number): WeaponDef {
  if (blast === 1 && area === 1) return w;
  const wh = (h: WarheadDef): WarheadDef => ({
    ...h,
    blastRadius: Math.round(h.blastRadius * blast),
    ...(h.zone ? { zone: { ...h.zone, radius: Math.round(h.zone.radius * area) } } : {}),
    ...(h.pull ? { pull: { ...h.pull, radius: Math.round(h.pull.radius * area) } } : {}),
    ...(h.keg ? { keg: wh(h.keg) } : {}),
  });
  return {
    ...w,
    warhead: wh(w.warhead),
    ...(w.breath ? { breath: { ...w.breath, halfDeg: Math.min(35, w.breath.halfDeg * blast) } } : {}),
    ...(w.split ? { split: { ...w.split, child: wh(w.split.child) } } : {}),
    ...(w.airstrike ? { airstrike: { ...w.airstrike, bomb: wh(w.airstrike.bomb) } } : {}),
  };
}
