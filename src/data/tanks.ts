import { isArtisan } from './workshop';
import { skillText } from './skillText';
import { heroTypeOf } from './heroTypes';
import type { WeaponId } from './weapons';
import { HEAD_FIT } from './heads';
import type { BossKitId } from './storyBosses';

/**
 * ステータスで効くわざの種類（DECISIONS 439）。どこで効くかも種類で決まる。
 *  missingHp：狙わずに押すわざの威力に、減ったHP × mult を足す（逆鱗解放）
 *  maxHp：影の爆発に、最大HP × mult を足す（深淵の号令）
 *  defense：突撃の威力に、防御力 × mult を足す
 *  targetHp：当てたときの威力に、相手の今のHP × mult を足す
 *  speed：相手より素早いと、当てたときの威力 × mult
 *  moveSpeed：跳び掛かり・突撃の威力に、移動の速さ × mult を足す
 *  targetMaxHp：回復に、回復する仲間の最大HP × mult を足す
 *  allyShield：投げた・鼓舞した仲間に、自分の最大HP × mult の盾
 *  summonHp：使い魔のHPに、自分の最大HP × mult を足す
 */
export type StatSkillKind = 'missingHp' | 'maxHp' | 'defense' | 'targetHp' | 'speed' | 'moveSpeed' | 'targetMaxHp' | 'allyShield' | 'summonHp';
export interface StatSkill { weapon: WeaponId; kind: StatSkillKind; mult: number }
import { defenseFromMult, defenseMult } from './balance';

export type ChassisId = 'storm' | 'vulcan' | 'phantom' | 'guardian' | 'medic' | 'commander' | 'striker';
export type TankId =
  | ChassisId
  | 'rookie_guard' | 'gambler' | 'apprentice_mage' | 'porter'
  | 'moon_huntress' | 'powder_alchemist' | 'time_alchemist' | 'gold_alchemist' | 'quick_gunner' | 'magic_marksman' | 'cannon_princess' | 'acrobat' | 'saint'
  | 'storm_blaze'
  | 'vulcan_titan'
  | 'phantom_mirage'
  | 'storm_zenith'
  | 'vulcan_meteor'
  | 'phantom_nocturne'
  | 'guardian'
  | 'medic'
  | 'commander'
  | 'striker'
  | LimitedId
  | MonsterId;
/** ガチャ限定キャラ（SSR・SR） */
export type LimitedId =
  | 'seraph_knight'
  | 'moon_witch'
  | 'flower_fairy'
  | 'star_princess'
  | 'abyss_knight'
  | 'storm_dragoon'
  | 'crimson_sword'
  | 'cat_blades'
  | 'frost_witch'
  | 'elf_archer'
  | 'sakura_miko'
  | 'dragonblood'
  | 'hood_sword'
  | 'shino'
  | 'glen' | 'setsuna'
  | 'shadow_guard'
  | 'drax'
  | 'shadow_hunter'
  | 'dusk_mage'
  | 'smoke_alchemist'
  | 'iron_gunner'
  | 'twilight_priest'
  | 'abyss_summoner'
  | 'shadow_assassin'
  | 'anemone'
  | 'harmonia'
  | 'clock_tinker'
  | 'marionetta'
  // ストーリーの専用キャラ（DECISIONS 479）。敵として出る冥府の召喚士・ドラクスとは別のID（敵の強さは変えない）
  | 'zakar'
  | 'drax_hunter'
  | 'baldo'
  | 'olga'
  // 組み合わせで活きる新しい4人（DECISIONS 480）
  | 'life_mage'
  | 'magnet_tinker'
  | 'firework_maker'
  | 'flag_captain';
/** 敵専用のモンスター（ガチャ・編成には出ない） */
export type MonsterId = 'skeleton_warrior' | 'harpy' | 'dark_elf_sniper' | 'troll' | 'goblin_shield' | 'wisp' | 'goblin_archer' | 'goblin_bomber' | 'goblin_shaman' | 'orc_warrior' | 'orc_chief' | 'necromancer' | 'dragon' | 'cyclops' | 'golem' | 'hydra' | 'wolf' | 'slime' | 'king_slime' | 'mimic'
  // 第四部「竜血の誓い」の新しい敵（DECISIONS 460）：強さ・わざは元の魔物と同じで、名前と見た目だけ違う
  | 'dragonblood_soldier' | 'earth_drake' | 'thunder_wyvern' | 'dragon_hunter_archer' | 'dragonbone_warrior' | 'dragonblood_shaman' | 'dragonblood_chief'
  | 'dragonblood_giant' | 'dragonblood_hydra' | 'dragon_soulfire'
  // レア敵（DECISIONS 478）：まれに出て、倒すと経験の書がどっさり。絵は紫晶竜の色違いを小さく
  | 'gem_lizard' | 'azure_lizard' | 'crystal_king';
/** 役割の分類（HANGARの表示・敵編成の組み立てに使う） */
export type RoleClass = 'attacker' | 'tank' | 'support' | 'air'
export type Rarity = 'R' | 'SR' | 'SSR';
export type BarrelStyle = 'bow' | 'firebow' | 'crossbow' | 'staff' | 'holy' | 'dagger' | 'sword' | 'lance' | 'lute' | 'axe' | 'club' | 'totem' | 'bomb' | 'talon' | 'musket' | 'flask' | 'darkstaff';
export type ProjectileStyle = 'arrow' | 'blade' | 'orb' | 'axe' | 'rock' | 'bomb' | 'feather' | 'bullet' | 'potion';

/** 機体固有の配色（プレイヤー機に適用）。未指定ならチーム色 */
export interface TankPaletteDef {
  dark: string;
  mid: string;
  light: string;
  hi: string;
  accent: string;
  neon: number;
}

export interface LocalRect {
  /** 機体ローカル座標。x: 前方が正（向きで反転）, y: 接地点を0とし上が負 */
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
}

export interface TankDef {
  id: TankId;
  /** 車体形状（ドット絵の元になる基本機体） */
  chassis: ChassisId;
  /** 頭（弱点）に当てると一撃必殺（ボスは除く）。弓使い */
  headshotKill?: boolean;
  /** 自分の弾の当たり判定を太くする（px）。頭の判定も上と左右に同じだけ広がる */
  shotHitPad?: number;
  /** 二つ名（例：深淵の黒騎士）。name は個人名。画面では二つ名を小さく、名を大きく */
  epithet?: string;
  // ── キャラ固有のパッシブ（docs/CHARACTER_PLAN.md） ──
  /** 特攻が当たった敵を炎上（毒と同じ：turns 回の手番の始めに damage） */
  burnOnLeap?: { turns: number; damage: number };
  /**
   * 魂喰らい（ヴァルゼス。DECISIONS 377）：特攻が当たった敵に「魂の刻印」（自分の手番 turns 回）。
   * 刻印のある敵が HP で倒れると、その場に影の兵が立つ（元の最大HPの hpRate・自分の手番 life 回・同時に max 体まで）
   */
  /** life：影が残る自分の手番の回数。書かなければ倒されるまで残る（DECISIONS 480） */
  soulReap?: { turns: number; hpRate: number; life?: number; max: number };
  /** 敵を倒すとHPが最大の killHeal 割戻り、次の手番が killHaste 早まる */
  killHeal?: number;
  killHaste?: number;
  /** 盾の肩代わりで受けたダメージのこの割合を回復 */
  interceptHeal?: number;
  /** 跳んで着地すると、radius 内の敵に damage（ターン制の「跳ぶ」のみ） */
  landShock?: { radius: number; damage: number };
  /** 月の満ち欠け：自分の手番ごとに攻撃 +step（最大 max 段）。reset のわざを撃つと0段に戻る */
  moonCycle?: { step: number; max: number; reset: string[] };
  /** 毒を受けている敵は、この陣営の仲間から受けるダメージが (1+corrode) 倍 */
  corrode?: number;
  /** 貫通弾が貫ける敵の数に足す */
  pierceMaxAdd?: number;
  /**
   * 刺突の追加効果（DECISIONS 285）：刺突は1手番に1回の一撃。当たった敵に、キャラごとの効果を足す。
   * backstab＝背後から刺したときの倍率を上げる・poison＝毒・slow＝スロウ・knockback＝吹き飛ばし・mark＝弱点の印
   */
  stabEffect?:
    | { kind: 'backstab'; mult: number }
    | { kind: 'poison'; turns: number; damage: number }
    | { kind: 'slow'; amount: number }
    | { kind: 'knockback'; power: number }
    | { kind: 'mark'; bonus: number };
  /** HPがこの割合以下の敵を背後から刺すと一撃で倒す・ボスは除く */
  assassinate?: number;
  /** 跳び掛かりを背中から当てたときの倍率（stabEffect が backstab 以外でも効く。DECISIONS 298） */
  backstab?: number;
  /** 影走り：跳び掛かりはいつも背中から当たる扱い（向きを問わない。DECISIONS 314） */
  alwaysBehind?: boolean;
  /** HPが半分以下の仲間を回復すると、回復量がこの倍率 */
  lowHpHealMult?: number;
  /** 回復した仲間に再生を付ける（turns 回の手番の始めに最大HPの pct） */
  healRegen?: { turns: number; pct: number };
  /** 狩人の集中：その手番に歩かずに放つと、頭の判定が上と左右に広がる（px） */
  focusHeadPad?: number;
  /** 強化薬の効く攻撃の回数に足す */
  buffActionsAdd?: number;
  /** 弱点の印が消えるまでの回数（既定1） */
  markUses?: number;
  /** フックで着いた直後の刺突の倍率 */
  hookStrike?: number;
  /** 強キャラ対策（DECISIONS 431）：跳び掛かりが空を飛ぶ・宙にいる敵に倍率。当たった敵は肩代わり・羽ばたきができない（自分の手番1回） */
  antiAir?: number;
  /** DECISIONS 431：跳び掛かりが敵の使い魔・召喚した兵にも当たり、倍率 */
  summonBreaker?: number;
  /** DECISIONS 431：回復した味方は、頭への一撃必殺を受けず、獲物の印・弱点の印が消える（その味方の手番1回まで） */
  headWard?: number;
  /** DECISIONS 431：吸命が当たった敵は、その敵の手番 N 回のあいだ回復を受けない */
  healCurse?: number;
  /** DECISIONS 431：いるだけで、敵の使い魔・召喚した兵の攻撃を減らす割合 */
  antiSummonAura?: number;
  /** DECISIONS 431：いるだけで、敵は羽ばたき・肩代わりができない */
  groundAura?: number;
  /** DECISIONS 431：いるだけで、味方は頭への一撃必殺を受けない */
  headWardAura?: number;
  /** DECISIONS 431：いるだけで、敵の回復が半分 */
  healCutAura?: number;
  /** DECISIONS 431：空から降りてきた敵が近く（140）に着地すると斬り返す倍率（跳び掛かり 240 が基準） */
  airAmbush?: number;
  /** 後衛狩り（ミャオ。DECISIONS 437）：近接でない敵への跳び掛かりの倍率（ターン制では手番の最初の跳び掛かりだけ。DECISIONS 687） */
  rangedHunt?: number;
  /** 隠れ身はその手番の行動（ターン制。攻撃した手番には使えず、使うと手番が終わる。ミャオ。DECISIONS 691） */
  hideEndsTurn?: boolean;
  /** わざごとの頭の倍率の上乗せ（グレイヴの狙撃など。DECISIONS 687） */
  weaponHeadAdd?: Partial<Record<WeaponId, number>>;
  /** ステータスで効くわざ（DECISIONS 439）：weapon のわざに、kind のステータス × mult が効く */
  statSkill?: StatSkill;
  /** DECISIONS 431：いるだけで、敵の回復量のこの割合がダメージになる */
  healInvertAura?: number;
  /** 猫の着地（ミャオ）：跳んだ所より低い敵に跳び掛かると、落ちた高さで威力が上がる。fullDrop の高さで max 倍 */
  catLanding?: { fullDrop: number; max: number };
  /** 獲物の印（ノクト）：当てた敵を獲物にし、基本の矢は地形とほかの敵を抜け、獲物の近くで少し寄る（威力 ×mult・頭の一撃必殺なし） */
  preyHunt?: { mult: number };
  /** 逆鱗（ガルド）：受けたダメージの rate を溜め（最大 HP の cap まで）、次に当てた攻撃に上乗せ。構え中は溜まりが guardMult 倍・肩代わりの範囲が guardIntercept 倍 */
  wrath?: { rate: number; cap: number };
  /** 捨て身の覚悟：HPで倒れると、その場でこの弾頭の大爆発 */
  selfDestruct?: { damage: number; blastRadius: number; craterRadius: number; craterShape: 'circle'; rockPower: number };
  /** 溜め魔法：攻撃せずに手番を終えるたび、次の攻撃 +step（最大 max 回） */
  chargeMagic?: { step: number; max: number };
  /** 跳ぶのに移動力を使わない（盗賊） */
  freeJump?: boolean;
  /** 近接（刺突）が当たると移動力がこれだけ戻る（盗賊の刺して離れる） */
  hitRefundMove?: number;
  /** 自分の飛び道具が当たった敵に「弱点の印」：自分以外の味方の次の一撃が (1+bonus) 倍（錬金術師） */
  markOnHit?: { bonus: number };
  /** 貫通弾で貫いた敵へのダメージ倍率に足す（装備のシナジー） */
  pierceBonus?: number;
  /** 回復した仲間の次の手番をこれだけ早める（ターン制。装備のシナジー） */
  healHaste?: number;
  /** 弾が敵へ曲がる（ホーミング）：敵の体の中心まで range px 以内に入ると、毎秒 turnDeg 度まで向きを変える（隕石は除く） */
  homing?: { range: number; turnDeg: number; head?: boolean };
  /** ガチャ限定キャラのもとの職業（アイコンなど） */
  base?: TankId;
  rarity: Rarity;
  palette?: TankPaletteDef;
  /** 自弾への風の影響倍率（パイロット補正用、既定1） */
  windScale?: number;
  /** 弱点精密命中の倍率加算（パイロット補正用、既定0） */
  weakPointBonus?: number;
  // ---- 装備品で付く、操作・性能の効果 ----
  /** フックの届く距離の倍率 */
  hookRangeMult?: number;
  /** フックの消費（ターン制は使う移動力、リアルタイムはクールタイム）の倍率。小さいほど多く使える */
  hookCostMult?: number;
  /** 狙っている間に見える予測線の長さの倍率 */
  guideMult?: number;
  /** 照準の自動補正：放つ時、この角度（度）の範囲で敵に当たる向きへ寄せる */
  aimAssistDeg?: number;
  /** 装備の条件付き・追加の効果（DECISIONS 308） */
  gearFx?: import('./pilots').GearFx;
  /** 回復・強化（バフ）の量の倍率 */
  supportMult?: number;
  /** 機体固有の特性（性能の個性） */
  trait: { name: string; text: string };
  /** からくり整備（ネジ。DECISIONS 264）：生きている間、味方全員の使い魔の攻撃をこの割合だけ上げる（重ならない。いちばん高い値） */
  turretAura?: number;
  /** 余波・かすりで受けるダメージ倍率 */
  blastTakenMult?: number;
  /** 直撃・弱点で受けるダメージ倍率 */
  directTakenMult?: number;
  /** 移動による待ち時間の倍率 */
  moveDelayMult?: number;
  /** 攻撃の待ち時間倍率（移動分は含まない） */
  weaponDelayMult?: number;
  /** HPが半分以下のときの火力倍率 */
  berserk?: number;
  /** 背水（カイエン。DECISIONS 388）：失ったHPの割合に比例して攻撃・素早さが上がる（0HPで attack/speed 倍ぶん上乗せ）。1戦に1回、倒れる一撃を HP1 で耐える */
  lastStand?: { attack: number; speed: number };
  /**
   * 飛翔（セラフィナ。DECISIONS 391）：空中でも跳べる（羽ばたき。1回の空中で flaps 回まで・移動力を使う）。
   * 空中では落ちる速さが glide(px/秒) まで・移動の入力で空中を進める。場外へ落ちても、最後に立っていた所へ舞い戻る（傷は負わない）
   */
  flight?: { glide: number; flaps: number };
  /** 二度撃ち（リリィ。DECISIONS 388）：弾を撃つと、同じ手番のうちにもう1発撃つ */
  doubleShot?: boolean;
  /** すべての弾で岩も削れる */
  rockBreaker?: boolean;
  /** 手に持つ武器の見た目（弓・杖・短剣など。照準に合わせて回転する） */
  barrelStyle: BarrelStyle;
  /** 投射物の見た目 */
  projectile?: ProjectileStyle;
  /** 職業ごとの技の名前（未指定は武器の既定名） */
  weaponNames?: Partial<Record<WeaponId, string>>;
  weaponDescriptions?: Partial<Record<WeaponId, string>>;
  /** ジャンプ力の倍率（既定1） */
  jumpMult?: number;
  /** 役割の分類（既定 attacker） */
  roleClass?: RoleClass;
  /** 飛行ユニット：地形から hoverHeight 上を浮遊し、落下しない */
  flying?: boolean;
  hoverHeight?: number;
  /** 肩代わり：範囲内の味方（自分以外）への攻撃を代わりに受ける */
  intercept?: number;
  /** 固有スキル（わざID。既定は最後のわざ） */
  signature?: WeaponId;
  /** 強化わざ（鼓舞の歌など warhead.buff を持つわざ）の倍率・早める量を、このキャラだけ変える（DECISIONS 293） */
  buffTweak?: { attack?: number; haste?: number };
  /** 子守歌（ハルモニア。DECISIONS 462）：自分が眠らせた敵を起こす一撃 ×この値 */
  lullaby?: number;
  /** 対応する場にいる間だけ変身。設置技は着弾点とは別に発射地点にも場を残す。 */
  fieldForm?: {
    element: 'fire' | 'ice'; name: string; sheet: string;
    attack: number; taken: number;
    normal: { move: 'dragon_leap' | 'iai'; name: string; description: string };
    cast: WeaponId; radius: number; turns: number; amount: number;
  };
  /** 火薬師（ボルカ。DECISIONS 462）：味方の火の海の中にいる敵への自分の攻撃 ×この値 */
  pyro?: number;
  /** 秘宝「導きの指輪」：味方の弾がこの体を通ったとみなす幅に足す（px。DECISIONS 463） */
  linkPadAdd?: number;
  /** 秘宝「錬金の秘伝」：自分が起こす反応の上乗せ（溶解・感電の倍率に足す・引火は 1+この値 倍。DECISIONS 463） */
  reactBoost?: number;
  /** 秘宝「錬金の秘伝」の見下ろし版：状態異常の敵へのダメージ ×(1+この値)（DECISIONS 716） */
  afflictedBonus?: number;
  /** 秘宝「岩砕きの鎚」の見下ろし版：ボス・大きな敵へのダメージ ×この値（DECISIONS 716） */
  giantSlayer?: number;
  /** 黄昏の祈り（エルド。DECISIONS 462）：祈りの鐘の攻撃アップが、HPが半分以下の仲間には ×この値 */
  lowHpBuff?: number;
  /** 開幕の使い魔：戦闘の始めに、このわざの使い魔を自分の前に置いた状態で始まる（DECISIONS 289） */
  openingFamiliar?: WeaponId;
  /** 守護：radius 内の味方（自分以外）が受けるダメージを mult 倍 */
  auraGuard?: { radius: number; mult: number };
  /** わざの組（DECISIONS 479）：ストーリーの重要な敵のわざの作り変え（data/storyBosses.ts）を、このキャラにはいつも当てる */
  kit?: BossKitId;
  /** 冥府の契約（ザカール。DECISIONS 479）：自分の使い魔が時間切れで消えるとき、その場で爆ぜて radius 内の敵に damage（攻撃力が掛かる） */
  familiarBurst?: { radius: number; damage: number };
  /** 竜狩り（ドラクス。DECISIONS 479）：ボス・大きな魔物への一撃 ×big、移動封じの敵への一撃 ×bound（重なると掛け合わせ） */
  hunter?: { big: number; bound: number };
  /** 十年の門番（バルド。DECISIONS 479）：HPが半分以下のとき、受けるダメージ ×この値 */
  lowHpGuard?: number;
  /** 命の灯火（イグニス。DECISIONS 480）：手番が来ると2回続けて動く（移動＋わざ ×2）。2回の組のはじめに最大HPの self を失う（HPは1より下にならない） */
  twinTurn?: { self: number };
  /** 大輪の花火（ヒバナ。DECISIONS 480）：1つの爆発で巻き込んだ敵の数で威力が上がる（[2体, 3体, 4体以上] の倍率） */
  crowdBlast?: [number, number, number];
  /** 隊長の旗（レオナ。DECISIONS 480）：旗槍で加速、支援・待機で再行動（高さは radius の6割、最低70） */
  flagBearer?: { radius: number };
  /** 自分の手番開始時にHPを最大HPの割合で回復 */
  regen?: number;
  /** 不死：1回だけ、倒れても最大HPのこの割合で起き上がる（骸骨戦士。DECISIONS 163） */
  reviveOnce?: number;
  /** HPで倒れてから起き上がるまでの全体の手番数 */
  reviveTurns?: number;
  /** 号令：自分の手番開始時、radius 内の味方に攻撃 attack 倍（1回の攻撃） */
  rallyAura?: { radius: number; attack: number };
  /** ガチャ限定キャラ */
  limited?: boolean;
  /** 敵専用のモンスター */
  monster?: boolean;
  /** 旧職業（保存データ互換のため残すが、ガチャ・編成には出さない） */
  retired?: boolean;
  /** 群れの雑魚だけに出る（魔物の一覧・図鑑・敵の編成には出ない。DECISIONS 341） */
  swarmOnly?: boolean;
  /** ストーリーの決まったステージだけに出る（同じ強さの魔物の色違い・別の絵。自由対戦などの敵の抽選には入らない。DECISIONS 460） */
  storyOnly?: boolean;
  /** 敵専用（召喚・遠征の仲間・図鑑の収集に出ない。ストーリーや対戦の相手としては出る。DECISIONS 328） */
  enemyOnly?: boolean;
  /** 練り直し中（DECISIONS 359）：手持ち・召喚・図鑑から外す。ストーリーや対戦の相手としては出る。持っていた分はセーブに残し、戻したら手持ちに戻る */
  shelved?: boolean;
  /** ボス（巨大・その場から動かない）。倒すと、ほかの敵が残っていてもその時点で勝ち（DECISIONS 255） */
  boss?: boolean;
  /** 戦闘の始めに、この魔物の頭の上に浮島を1つ置く（DECISIONS 255） */
  perchIslands?: boolean;
  name: string;
  nameEn: string;
  role: string;
  description: string;
  maxHp: number;
  firepower: number; // 与ダメージ倍率
  /** 被ダメージ倍率（1未満で軽減）。英雄は防御力から計算する（defenseMult。DECISIONS 386） */
  armor: number;
  /** 防御力（DECISIONS 386）：受けるダメージ ×500÷(500+防御力)。500 で半分 */
  defense?: number;
  craterMult: number; // 破壊力半径倍率
  moveRange: number; // 1行動あたりの移動可能距離(px)
  moveSpeed: number; // px/s
  climbMaxDeg: number; // 登坂可能角度
  delayMult: number; // 手番の間の倍率（素早さ＝100 ÷ この値。data/turns.ts）
  initiative: number; // 最初の手番までの間
  weapons: WeaponId[];
  hitbox: { w: number; h: number };
  weakPoints: LocalRect[];
  barrel: { pivotX: number; pivotY: number; length: number };
  /** UI表示用の評価値(1〜5) */
  ratings: { hp: number; power: number; mobility: number; delay: number };
  delayTrait: string;
}

const BASE: Record<ChassisId, TankDef> = {
  storm: {
    id: 'storm',
    chassis: 'storm',
    rarity: 'R',
    name: '弓使い',
    nameEn: 'ARCHER',
    role: 'バランス型',
    description: '弓の名手。3種の矢を使い分ける扱いやすい万能型。初心者向け。',
    maxHp: 1160,
    firepower: 1.1,
    armor: 1,
    craterMult: 1,
    moveRange: 120,
    moveSpeed: 48,
    climbMaxDeg: 50,
    delayMult: 1,
    initiative: 20,
    weapons: ['normal', 'split', 'terrain'],
    trait: { name: '万能', text: '素早さが高い・自弾が受ける風の影響 -15%' },
    windScale: 0.85,
    weaponDelayMult: 0.92,
    barrelStyle: 'bow',
    hitbox: { w: 12, h: 23 },
    weakPoints: [{ x: -3, y: -22, w: 6, h: 6, label: '頭' }],
    barrel: { pivotX: 4, pivotY: -12, length: 12 },
    ratings: { hp: 3, power: 3, mobility: 3, delay: 3 },
    delayTrait: '標準 ×1.00',
    projectile: 'arrow',
    weaponNames: { normal: '矢', split: '拡散矢', terrain: '爆裂矢' }
  },
  vulcan: {
    id: 'vulcan',
    chassis: 'vulcan',
    rarity: 'R',
    name: '魔法使い',
    nameEn: 'WIZARD',
    role: '大魔法型',
    description: '大きな火球を操る魔法使い。高威力・高耐久だが、詠唱が長く足も遅い。',
    maxHp: 1000,
    firepower: 1.12,
    armor: 1,
    craterMult: 1.3,
    moveRange: 60,
    moveSpeed: 26,
    climbMaxDeg: 40,
    delayMult: 1.3,
    initiative: 45,
    weapons: ['normal', 'howitzer', 'terrain'],
    jumpMult: 0.75,
    trait: { name: '魔力障壁', text: '余波・かすりで受けるダメージ -12%' },
    blastTakenMult: 0.88,
    barrelStyle: 'staff',
    hitbox: { w: 14, h: 23 },
    weakPoints: [{ x: -3, y: -22, w: 6, h: 6, label: '頭' }],
    barrel: { pivotX: 4, pivotY: -12, length: 14 },
    ratings: { hp: 5, power: 5, mobility: 1, delay: 1 },
    delayTrait: '鈍重 ×1.30',
    projectile: 'orb',
    weaponNames: { normal: '魔弾', howitzer: '火球', terrain: '地裂' }
  },
  phantom: {
    id: 'phantom',
    chassis: 'phantom',
    rarity: 'R',
    name: '忍者',
    nameEn: 'NINJA',
    role: '軽量型',
    description: '身軽な忍者。打たれ弱いが、素早い移動と短い手番で翻弄する。',
    maxHp: 800,
    firepower: 1,
    armor: 1,
    craterMult: 0.9,
    moveRange: 230,
    moveSpeed: 84,
    climbMaxDeg: 62,
    delayMult: 0.68,
    initiative: 0,
    weapons: ['normal', 'piercer', 'split'],
    jumpMult: 1.35,
    trait: { name: '疾風', text: '素早さが高い' },
    moveDelayMult: 0.5,
    barrelStyle: 'dagger',
    hitbox: { w: 10, h: 22 },
    weakPoints: [{ x: -3, y: -22, w: 6, h: 6, label: '頭' }],
    barrel: { pivotX: 4, pivotY: -12, length: 9 },
    ratings: { hp: 1, power: 2, mobility: 5, delay: 5 },
    delayTrait: '俊敏 ×0.68',
    projectile: 'blade',
    weaponNames: { normal: '手裏剣', piercer: '貫通クナイ', split: '散り手裏剣' }
  },

  guardian: {
    id: 'guardian',
    chassis: 'guardian',
    rarity: 'R',
    roleClass: 'tank',
    name: '盾騎士',
    nameEn: 'KNIGHT',
    role: '壁役',
    description: '大盾の騎士。聖なる障壁で味方を守り、そばの仲間への攻撃を和らげる。攻撃力は低い。',
    maxHp: 1700,
    firepower: 0.75,
    armor: 0.85,
    craterMult: 0.9,
    moveRange: 70,
    moveSpeed: 30,
    climbMaxDeg: 42,
    delayMult: 1.15,
    initiative: 40,
    weapons: ['normal', 'bulwark', 'terrain'],
    trait: { name: '守護', text: '近くにいるほかの仲間が受けるダメージ -25%' },
    auraGuard: { radius: 90, mult: 0.75 },
    jumpMult: 0.8,
    barrelStyle: 'lance',
    hitbox: { w: 16, h: 24 },
    weakPoints: [{ x: -3, y: -22, w: 6, h: 6, label: '頭' }],
    barrel: { pivotX: 5, pivotY: -12, length: 16 },
    ratings: { hp: 5, power: 1, mobility: 1, delay: 2 },
    delayTrait: '重い ×1.15',
    projectile: 'arrow',
    weaponNames: { normal: '投げ槍', bulwark: '聖なる障壁', terrain: '大地割り' }
  },
  medic: {
    id: 'medic',
    chassis: 'medic',
    rarity: 'R',
    roleClass: 'support',
    name: '僧侶',
    nameEn: 'CLERIC',
    role: '回復役',
    description: '癒しの光で仲間を回復する僧侶。足が速く、前線と後方を行き来できる。',
    maxHp: 900,
    firepower: 0.75,
    armor: 1,
    craterMult: 0.9,
    moveRange: 160,
    moveSpeed: 60,
    climbMaxDeg: 55,
    delayMult: 0.9,
    initiative: 15,
    weapons: ['normal', 'repair', 'split'],
    trait: { name: '祈り', text: '自分の手番開始時、自分のHPを5%回復' },
    regen: 0.05,
    jumpMult: 1.1,
    barrelStyle: 'holy',
    hitbox: { w: 12, h: 23 },
    weakPoints: [{ x: -3, y: -22, w: 6, h: 6, label: '頭' }],
    barrel: { pivotX: 4, pivotY: -12, length: 13 },
    ratings: { hp: 2, power: 1, mobility: 4, delay: 4 },
    delayTrait: '軽快 ×0.90',
    projectile: 'orb',
    weaponNames: { normal: '光弾', repair: '癒しの光', split: '光の雨' }
  },
  commander: {
    id: 'commander',
    chassis: 'commander',
    rarity: 'SR',
    roleClass: 'support',
    name: '吟遊詩人',
    nameEn: 'BARD',
    role: 'バフ役',
    description: '鼓舞の歌で仲間の力を引き出す吟遊詩人。',
    maxHp: 1000,
    firepower: 0.85,
    armor: 1,
    craterMult: 1,
    moveRange: 130,
    moveSpeed: 50,
    climbMaxDeg: 50,
    delayMult: 0.85,
    initiative: 10,
    weapons: ['normal', 'rally', 'split'],
    trait: { name: '号令', text: '自分の手番開始時、近くの味方の攻撃力を次の攻撃まで1.1倍' },
    rallyAura: { radius: 100, attack: 1.1 },
    barrelStyle: 'lute',
    hitbox: { w: 12, h: 23 },
    weakPoints: [{ x: -3, y: -22, w: 6, h: 6, label: '頭' }],
    barrel: { pivotX: 4, pivotY: -12, length: 12 },
    ratings: { hp: 3, power: 2, mobility: 3, delay: 4 },
    delayTrait: '指揮 ×0.85',
    projectile: 'orb',
    weaponNames: { normal: '音撃', rally: '鼓舞の歌', split: '和音' }
  },
  striker: {
    id: 'striker',
    chassis: 'striker',
    rarity: 'SSR',
    roleClass: 'air',
    name: '竜騎士',
    nameEn: 'DRAGON KNIGHT',
    role: '飛行',
    description: '飛竜を駆る騎士。奈落の上も飛び、竜の群れを呼んで急襲する。打たれ弱い。',
    maxHp: 680,
    firepower: 1,
    armor: 1.05,
    craterMult: 0.9,
    moveRange: 260,
    moveSpeed: 92,
    climbMaxDeg: 90,
    delayMult: 0.8,
    initiative: 5,
    weapons: ['normal', 'airstrike', 'double'],
    trait: { name: '飛竜', text: '飛竜に乗って地表から浮いて移動し、奈落にも落ちない・ジャンプはできない' },
    flying: true,
    hoverHeight: 64,
    barrelStyle: 'lance',
    hitbox: { w: 28, h: 30 },
    weakPoints: [{ x: -3, y: -30, w: 6, h: 6, label: '騎士の頭' }],
    barrel: { pivotX: 4, pivotY: -21, length: 16 },
    ratings: { hp: 1, power: 3, mobility: 5, delay: 4 },
    delayTrait: '高速 ×0.80',
    projectile: 'orb',
    weaponNames: { normal: '竜の息', airstrike: '竜群の急襲', double: '二連ブレス' }
  },
};

function variant(base: ChassisId, d: Partial<TankDef> & Pick<TankDef, 'id' | 'name' | 'nameEn' | 'rarity' | 'description'>): TankDef {
  const b = BASE[base];
  return { ...b, ...d, chassis: base, ratings: { ...b.ratings, ...d.ratings } };
}

/** ガチャで入手できる派生機体（性能差は控えめ。腕前で覆せる範囲に留める） */
const VARIANTS: TankDef[] = [
  variant('storm', {
    id: 'storm_blaze',
    name: '炎の射手',
    nameEn: 'FLAME ARCHER',
    rarity: 'SR',
    role: '攻撃型',
    description: '炎をまとった矢を放つ射手。跳ね火矢で物陰の敵を狙う。',
    firepower: 1.05,
    maxHp: 980,
    ratings: { hp: 3, power: 4, mobility: 3, delay: 3 },
    weapons: ['normal', 'bouncer', 'split'],
    trait: { name: '闘志', text: 'HPが半分以下になると攻撃力 +15%' },
    berserk: 1.15,
    windScale: 1,
    weaponDelayMult: 1,
    barrel: { pivotX: 4, pivotY: -12, length: 12 },
    barrelStyle: 'firebow',
    palette: { dark: '#7a2a10', mid: '#c4501f', light: '#f08a3a', hi: '#ffd0a0', accent: '#ffe14d', neon: 0xff9a3d },
    hitbox: { w: 12, h: 23 },
    weakPoints: [{ x: -3, y: -22, w: 6, h: 6, label: '頭' }],
    projectile: 'arrow',
    weaponNames: { normal: '火矢', bouncer: '跳ね火矢', split: '拡散火矢' }
  }),
  variant('vulcan', {
    id: 'vulcan_titan',
    name: '大地の魔導士',
    nameEn: 'EARTH MAGE',
    rarity: 'SR',
    role: '要塞型',
    description: '大地を操る魔導士。大地震で地面ごと敵の足場を崩す。',
    maxHp: 1110,
    delayMult: 1.25,
    ratings: { hp: 5, power: 5, mobility: 1, delay: 1 },
    delayTrait: '鈍重 ×1.25',
    weapons: ['normal', 'quake', 'terrain'],
    trait: { name: '鉄壁', text: '直撃・弱点で受けるダメージ -20%・余波は -15%' },
    directTakenMult: 0.8,
    blastTakenMult: 0.85,
    barrel: { pivotX: 5, pivotY: -12, length: 15 },
    barrelStyle: 'staff',
    palette: { dark: '#2a3a2a', mid: '#4a6a3a', light: '#7a9a4a', hi: '#c8e08a', accent: '#ffd24d', neon: 0xb8f060 },
    hitbox: { w: 15, h: 23 },
    weakPoints: [{ x: -3, y: -22, w: 6, h: 6, label: '頭' }],
    projectile: 'orb',
    weaponNames: { normal: '岩弾', quake: '大地震', terrain: '地裂' }
  }),
  variant('phantom', {
    id: 'phantom_mirage',
    name: '狙撃手',
    nameEn: 'SNIPER',
    rarity: 'SR',
    role: '狙撃型',
    description: '遠距離狙撃の名手。風を貫く狙撃矢で頭を射抜く。',
    moveRange: 220,
    moveSpeed: 80,
    maxHp: 870,
    ratings: { hp: 1, power: 2, mobility: 5, delay: 5 },
    weapons: ['normal', 'rail', 'split'],
    trait: { name: '鷹の目', text: '頭への精密命中の倍率 +0.25' },
    weakPointBonus: 0.25,
    moveDelayMult: 1,
    barrel: { pivotX: 4, pivotY: -12, length: 16 },
    barrelStyle: 'crossbow',
    palette: { dark: '#14505a', mid: '#1f8a8a', light: '#3ac8c0', hi: '#b0fff0', accent: '#ffffff', neon: 0x5affe0 },
    hitbox: { w: 11, h: 23 },
    weakPoints: [{ x: -3, y: -22, w: 6, h: 6, label: '頭' }],
    projectile: 'arrow',
    weaponNames: { normal: '矢', rail: '狙撃矢', split: '拡散矢' }
  }),
  variant('storm', {
    id: 'storm_zenith',
    name: '雷の勇者',
    nameEn: 'BRAVE',
    rarity: 'SSR',
    role: '勇者',
    description: '雷の加護を受けた勇者。雷鳴剣は近くの敵へ雷が連鎖する。',
    maxHp: 1040,
    firepower: 1.03,
    delayMult: 0.97,
    moveRange: 130,
    ratings: { hp: 4, power: 4, mobility: 3, delay: 4 },
    delayTrait: '軽快 ×0.97',
    weapons: ['normal', 'thunder', 'split'],
    trait: { name: '指揮官', text: '素早さが高い' },
    weaponDelayMult: 0.9,
    windScale: 1,
    barrel: { pivotX: 4, pivotY: -12, length: 14 },
    barrelStyle: 'sword',
    palette: { dark: '#6a4a10', mid: '#b88a20', light: '#f0c840', hi: '#fff4b0', accent: '#ffffff', neon: 0xffd84d },
    hitbox: { w: 12, h: 23 },
    weakPoints: [{ x: -3, y: -22, w: 6, h: 6, label: '頭' }],
    projectile: 'orb',
    weaponNames: { normal: '剣閃', thunder: '雷鳴剣', split: '光刃' }
  }),
  variant('vulcan', {
    id: 'vulcan_meteor',
    name: '星の大魔導士',
    nameEn: 'ARCHMAGE',
    rarity: 'SSR',
    role: '殲滅型',
    description: '星を呼ぶ大魔導士。流星で屋根も大地もまとめて砕く。',
    craterMult: 1.55,
    firepower: 1.12,
    maxHp: 1000,
    ratings: { hp: 4, power: 5, mobility: 1, delay: 1 },
    weapons: ['normal', 'meteor', 'terrain'],
    trait: { name: '地殻破砕', text: 'すべての弾で岩盤も削れる' },
    rockBreaker: true,
    blastTakenMult: 1,
    barrel: { pivotX: 4, pivotY: -12, length: 15 },
    barrelStyle: 'staff',
    palette: { dark: '#2a1040', mid: '#5a2080', light: '#9a40c0', hi: '#e0a0ff', accent: '#ff5a3d', neon: 0xd060ff },
    hitbox: { w: 14, h: 23 },
    weakPoints: [{ x: -3, y: -22, w: 6, h: 6, label: '頭' }],
    projectile: 'orb',
    weaponNames: { normal: '魔弾', meteor: '流星', terrain: '地裂' }
  }),
  variant('phantom', {
    id: 'phantom_nocturne',
    name: '影の暗殺者',
    nameEn: 'ASSASSIN',
    rarity: 'SSR',
    role: '強襲型',
    description: '影に潜む暗殺者。二連投げで畳みかける。',
    delayMult: 0.72,
    maxHp: 800,
    moveRange: 200,
    ratings: { hp: 1, power: 2, mobility: 5, delay: 5 },
    delayTrait: '迅速 ×0.72',
    weapons: ['normal', 'double', 'piercer'],
    trait: { name: '残像', text: '余波・かすりで受けるダメージ -25%' },
    blastTakenMult: 0.75,
    moveDelayMult: 1,
    barrel: { pivotX: 4, pivotY: -12, length: 9 },
    barrelStyle: 'dagger',
    palette: { dark: '#101020', mid: '#24243a', light: '#3a3a5a', hi: '#8a8ab0', accent: '#ff3d6a', neon: 0xff4d8a },
    hitbox: { w: 10, h: 22 },
    weakPoints: [{ x: -3, y: -22, w: 6, h: 6, label: '頭' }],
    projectile: 'blade',
    weaponNames: { normal: '短剣', double: '二連投げ', piercer: '影貫き' }
  }),
];


/**
 * 仲間にできる8職業。内部IDは保存データ互換のため旧名を使う
 * （guardian=騎士, storm=弓使い, vulcan=魔法使い, vulcan_titan=錬金術師, phantom_mirage=銃士, phantom=盗賊, medic=聖職者, commander=召喚士）。
 */
const HUMAN_HITBOX = { w: 12, h: 23 };
const HEAD: LocalRect[] = [{ x: -3, y: -22, w: 6, h: 6, label: '頭' }];
const HEROES: TankDef[] = [
  {
    id: 'guardian',
    chassis: 'guardian',
    rarity: 'R',
    roleClass: 'tank',
    name: 'アルト',
    epithet: '銀鎧の騎士',
    nameEn: 'ALT',
    role: '突撃・崩し',
    description: '鎧と盾の騎士。味方の前に立ち、近くの仲間への攻撃を肩代わりする。特攻で敵陣に切り込み、盾ごとの体当たりで敵を突き飛ばす。鎧が厚く、防御力が高い。',
    maxHp: 1860,
    firepower: 1,
    defense: 200,
    armor: 1, // 防御力から計算し直す（TANKS の最後）
    craterMult: 1,
    moveRange: 130,
    moveSpeed: 52,
    climbMaxDeg: 50,
    delayMult: 1,
    initiative: 25,
    weapons: ['leap', 'knock_strike', 'oath_shield'],
    trait: { name: '守護騎士', text: '防御力が高い・近くの仲間への攻撃を肩代わり・誓いの盾で味方全員に防御力分の盾' },
    barrelStyle: 'sword',
    palette: { dark: '#4a1218', mid: '#8a2028', light: '#c43a3a', hi: '#ffb0a0', accent: '#f0c040', neon: 0xe05a4a },
    intercept: 100,
    signature: 'knock_strike',
    hitbox: { w: 16, h: 24 },
    weakPoints: HEAD,
    barrel: { pivotX: 5, pivotY: -12, length: 14 },
    ratings: { hp: 4, power: 4, mobility: 4, delay: 3 },
    delayTrait: '標準 ×1.00',
    projectile: 'blade',
    weaponNames: { knock_strike: '突き飛ばし', leap: '特攻' },
  },
  {
    id: 'storm',
    chassis: 'storm',
    rarity: 'R',
    name: 'ミント',
    epithet: '緑風の弓使い',
    nameEn: 'MINT',
    role: '放物線・多段ヒット',
    description: '森の射手。放物線を描く矢で障害物の向こうを狙う。頭を射抜けば一撃で倒す。拡散矢は何本も当たり、大きなボスに特に効く。身軽。',
    maxHp: 1100,
    firepower: 0.88, // 0.98 → 0.88（DECISIONS 418）
    defense: 40,
    armor: 1, // 防御力から計算し直す（TANKS の最後）
    craterMult: 1,
    moveRange: 150,
    moveSpeed: 56,
    climbMaxDeg: 52,
    delayMult: 1,
    initiative: 20,
    weapons: ['normal', 'bouncer', 'split'],
    trait: { name: '狩人', text: 'ボス以外は頭に当てると一撃必殺・予測線が長い・矢の当たり判定が太い・歩ける距離が長い・矢が受ける風 -15%' },
    windScale: 0.85,
    headshotKill: true,
    shotHitPad: 2,
    guideMult: 1.8,
    barrelStyle: 'bow',
    palette: { dark: '#1a3018', mid: '#345a28', light: '#56883a', hi: '#b8e08a', accent: '#e0b850', neon: 0x8ad860 },
    jumpMult: 1.2,
    signature: 'split',
    hitbox: HUMAN_HITBOX,
    weakPoints: HEAD,
    barrel: { pivotX: 4, pivotY: -12, length: 12 },
    ratings: { hp: 3, power: 3, mobility: 3, delay: 3 },
    delayTrait: '標準 ×1.00',
    projectile: 'arrow',
    weaponNames: { normal: '矢', bouncer: '跳ね矢', split: '拡散矢' },
  },
  {
    id: 'vulcan',
    chassis: 'vulcan',
    rarity: 'R',
    name: 'ルミナ',
    epithet: '紫紺の魔法使い',
    nameEn: 'LUMINA',
    role: '地形破壊・高火力の範囲攻撃',
    description: '炎と星の魔法使い。魔法の弾は敵を追いかけて曲がるので当てやすい。敵の頭上へ放った隕石は、その敵めがけて一直線に落ちる。足は遅い。',
    maxHp: 1300,
    firepower: 1.15,
    defense: 25,
    armor: 1, // 防御力から計算し直す（TANKS の最後）
    craterMult: 1.45,
    moveRange: 60,
    moveSpeed: 34,
    climbMaxDeg: 40,
    delayMult: 1,
    initiative: 45,
    weapons: ['normal', 'thunder', 'meteor'],
    trait: { name: '追尾魔法', text: '魔弾・火球は敵の近くで敵へ曲がる・頭への一撃必殺は無い・隕石は頭上の敵へまっすぐ落ちる・攻撃 ×1.15・地形を壊す力 ×1.45。歩ける距離が短い' },
    homing: { range: 90, turnDeg: 110 },
    jumpMult: 0.7,
    barrelStyle: 'staff',
    palette: { dark: '#24103a', mid: '#4a2270', light: '#7a40a8', hi: '#e0b0ff', accent: '#c060ff', neon: 0xb070ff },
    signature: 'meteor',
    hitbox: { w: 13, h: 23 },
    weakPoints: HEAD,
    barrel: { pivotX: 4, pivotY: -12, length: 14 },
    ratings: { hp: 3, power: 5, mobility: 1, delay: 1 },
    delayTrait: '詠唱 ×1.00',
    projectile: 'orb',
    weaponNames: { normal: '魔弾', thunder: '雷撃', meteor: '隕石' },
  },
  {
    id: 'vulcan_titan',
    chassis: 'vulcan',
    rarity: 'SR',
    name: 'テオ',
    epithet: '発明好きの錬金術師',
    nameEn: 'THEO',
    role: '支援・浮島生成',
    description: '仲間を活かす錬金術師。薬瓶を当てた敵には「弱点の印」が付き、仲間の次の一撃が1.3倍に。強化薬は仲間の攻撃を高め、次の手番も早める。浮島で足場や壁を作る。',
    maxHp: 1400,
    firepower: 1.08,
    defense: 75,
    armor: 1, // 防御力から計算し直す（TANKS の最後）
    craterMult: 1.25,
    moveRange: 100,
    moveSpeed: 40,
    climbMaxDeg: 48,
    delayMult: 0.95,
    initiative: 30,
    weapons: ['normal', 'rally', 'island'],
    trait: { name: '調合', text: '薬瓶を当てた敵に「弱点の印」・印の敵へは仲間の次の一撃 ×1.3・強化薬で周りの仲間の攻撃 ×1.3＋次の手番が早まる・浮島で足場を作る' },
    markOnHit: { bonus: 0.3 },
    barrelStyle: 'flask',
    palette: { dark: '#3a2414', mid: '#6a4424', light: '#9a6a3a', hi: '#e0c090', accent: '#8aff5a', neon: 0x8aff5a },
    signature: 'island',
    hitbox: HUMAN_HITBOX,
    weakPoints: HEAD,
    barrel: { pivotX: 4, pivotY: -12, length: 8 },
    ratings: { hp: 3, power: 4, mobility: 3, delay: 3 },
    delayTrait: '×0.95',
    projectile: 'potion',
    weaponNames: { normal: '薬瓶', rally: '強化薬', island: '浮島生成' },
  },
  {
    id: 'phantom_mirage',
    chassis: 'phantom',
    rarity: 'SR',
    name: 'ロッテ',
    epithet: '羽帽子の銃士',
    nameEn: 'LOTTE',
    role: '直線射撃',
    description: '長銃の名手。銃弾は相手に向かってほぼ真っ直ぐ飛び、風の影響を受けない。頭を撃ち抜けば一撃で倒す。見晴らしの良い場所で強い。',
    maxHp: 1000,
    firepower: 1.15,
    defense: 50,
    armor: 1, // 防御力から計算し直す（TANKS の最後）
    craterMult: 0.9,
    moveRange: 120,
    moveSpeed: 46,
    climbMaxDeg: 52,
    delayMult: 0.95,
    initiative: 25,
    weapons: ['bullet', 'rail', 'flash_bomb'],
    trait: { name: '直進弾', text: '銃弾は真っ直ぐ飛び、風を受けない・ボス以外は頭に当てると一撃必殺・素早さが高い' },
    weaponDelayMult: 0.9,
    barrelStyle: 'musket',
    palette: { dark: '#3a1a14', mid: '#6a2a20', light: '#9a4a30', hi: '#e0a080', accent: '#e8c060', neon: 0xffb040 },
    signature: 'rail',
    hitbox: HUMAN_HITBOX,
    weakPoints: HEAD,
    barrel: { pivotX: 4, pivotY: -12, length: 17 },
    ratings: { hp: 2, power: 4, mobility: 3, delay: 4 },
    delayTrait: '×0.95',
    projectile: 'bullet',
    weaponNames: { bullet: '銃撃', rail: '狙撃', flash_bomb: '閃光弾' },
  },
  {
    id: 'phantom',
    statSkill: { weapon: 'stab', kind: 'moveSpeed', mult: 2 },
    chassis: 'phantom',
    rarity: 'R',
    name: 'レン',
    epithet: '赤襟巻の盗賊',
    nameEn: 'REN',
    role: '闇討ち',
    description: '影に紛れる盗賊。6体分を一瞬で斬り抜け、背中から斬ると威力が2倍になる。スロウの罠と隠れ身で敵を翻弄する。',
    maxHp: 980,
    summonBreaker: 3,
    antiSummonAura: 0.5,
    firepower: 1.1,
    defense: 25,
    armor: 1, // 防御力から計算し直す（TANKS の最後）
    craterMult: 0.9,
    moveRange: 230,
    moveSpeed: 84,
    climbMaxDeg: 62,
    delayMult: 0.9,
    initiative: 0,
    weapons: ['stab', 'snare', 'ambush'],
    trait: { name: '影走り', text: '背後から斬ると威力2倍・跳ぶときの移動力消費なし・フックの消費半分・命中で移動力が40戻る・使い魔と召喚兵には威力3倍、受ける攻撃は半分' },
    stabEffect: { kind: 'backstab', mult: 2 },
    freeJump: true,
    hookCostMult: 0.5,
    hitRefundMove: 40,
    moveDelayMult: 0.5,
    jumpMult: 1.35,
    barrelStyle: 'dagger',
    palette: { dark: '#121220', mid: '#262636', light: '#404058', hi: '#9a9ab0', accent: '#d03040', neon: 0xd03040 },
    signature: 'ambush',
    hitbox: { w: 10, h: 22 },
    weakPoints: HEAD,
    barrel: { pivotX: 4, pivotY: -12, length: 9 },
    ratings: { hp: 1, power: 3, mobility: 5, delay: 5 },
    delayTrait: '俊敏 ×0.90',
    projectile: 'blade',
    weaponNames: { stab: '影斬り', snare: 'スロウの罠', ambush: '隠れ身' },
  },
  {
    id: 'medic',
    statSkill: { weapon: 'repair', kind: 'targetMaxHp', mult: 0.12 },
    chassis: 'medic',
    rarity: 'R',
    roleClass: 'support',
    name: 'ノエル',
    epithet: '祈りの聖職者',
    nameEn: 'NOEL',
    role: '回復・範囲攻撃',
    description: '祈りを捧げる聖職者。仲間を癒し、聖なる光で広い範囲を焼く。',
    maxHp: 950,
    headWard: 1,
    headWardAura: 1,
    firepower: 0.9, // 1 → 0.9（DECISIONS 418）
    defense: 40,
    armor: 1, // 防御力から計算し直す（TANKS の最後）
    craterMult: 0.9,
    moveRange: 150,
    moveSpeed: 56,
    climbMaxDeg: 55,
    delayMult: 0.9,
    initiative: 15,
    weapons: ['normal', 'repair', 'holy'],
    trait: { name: '癒し手', text: '癒しの光で仲間を回復・聖光は広い範囲を焼く・自分は自然回復しない・いるだけで仲間は頭への一撃必殺を受けない・回復した仲間の獲物の印・弱点の印を消す' },
    jumpMult: 1.1,
    barrelStyle: 'holy',
    palette: { dark: '#8a7a5a', mid: '#e0d8c8', light: '#fff8ea', hi: '#ffffff', accent: '#f0c040', neon: 0xffe080 },
    signature: 'holy',
    hitbox: HUMAN_HITBOX,
    weakPoints: HEAD,
    barrel: { pivotX: 4, pivotY: -12, length: 13 },
    ratings: { hp: 2, power: 1, mobility: 4, delay: 4 },
    delayTrait: '軽快 ×0.90',
    projectile: 'orb',
    weaponNames: { normal: '光弾', repair: '癒しの光', holy: '聖光' },
  },
  {
    id: 'commander',
    chassis: 'commander',
    rarity: 'SSR',
    name: '召喚士',
    nameEn: 'SUMMONER',
    role: '召喚・持続戦',
    description: '角飾りの召喚士。契約した幻竜の群れを呼び出して空から焼き払う。契約の加護で少しずつ傷が癒える。',
    maxHp: 980,
    firepower: 1.05,
    defense: 40,
    armor: 1, // 防御力から計算し直す（TANKS の最後）
    craterMult: 1,
    moveRange: 110,
    moveSpeed: 44,
    climbMaxDeg: 50,
    delayMult: 1,
    initiative: 25,
    weapons: ['normal', 'airstrike', 'split'],
    trait: { name: '契約の加護', text: '自分の手番の開始時にHP +6%' },
    regen: 0.06,
    barrelStyle: 'darkstaff',
    palette: { dark: '#1e0a28', mid: '#441a56', light: '#702a86', hi: '#e090ff', accent: '#b040ff', neon: 0xb040ff },
    hitbox: HUMAN_HITBOX,
    weakPoints: HEAD,
    barrel: { pivotX: 4, pivotY: -12, length: 14 },
    ratings: { hp: 2, power: 4, mobility: 3, delay: 3 },
    delayTrait: '×1.00',
    projectile: 'orb',
    weaponNames: { normal: '闇の弾', airstrike: '幻竜の群れ', split: '魔の雨' },
  },
];

/**
 * ガチャ限定キャラ（召喚でだけ手に入る）。性能は下敷きの職業を少しだけ強めたもの（腕前で覆せる範囲）。
 * chassis は下敷きの職業（コード描画の絵・手持ち武器の形に使う）。絵は public/sprites の一覧シート（gacha_sheet.png）から。
 */
const COUNTER_KEYS = ['antiAir', 'summonBreaker', 'headWard', 'healCurse', 'antiSummonAura', 'groundAura', 'headWardAura', 'healCutAura', 'airAmbush', 'healInvertAura', 'rangedHunt', 'statSkill'] as const;
function limited(baseId: TankId, d: Partial<TankDef> & Pick<TankDef, 'id' | 'name' | 'nameEn' | 'rarity' | 'description' | 'weapons'>): TankDef {
  const b = { ...HEROES.find((h) => h.id === baseId)! };
  // 強キャラ対策の力（DECISIONS 431）はそのキャラだけのもの：元にしたキャラから引き継がない
  for (const k of COUNTER_KEYS) delete b[k];
  return { ...b, ...d, chassis: b.chassis, base: baseId, limited: true, ratings: { ...b.ratings, ...d.ratings } };
}
/** ガチャのハズレ枠：限定キャラと同じ作り方だが、限定ではない */
function filler(baseId: TankId, d: Partial<TankDef> & Pick<TankDef, 'id' | 'name' | 'nameEn' | 'rarity' | 'description'>): TankDef {
  return { ...limited(baseId, { weapons: HEROES.find((h) => h.id === baseId)!.weapons, ...d }), limited: false };
}
const LIMITED: TankDef[] = [
  // 限定キャラ：職業ごとに SR 2体・SSR 2体（docs/CHARACTER_PLAN.md）。name は個人名、epithet は二つ名
  // ── 騎士 ──
  limited('guardian', { id: 'crimson_sword', statSkill: { weapon: 'leap', kind: 'defense', mult: 0.5 }, rarity: 'SR', name: 'カイエン', epithet: '紅蓮の剣士', nameEn: 'KAIEN', role: '近接・突撃',
    description: '熱血の突撃隊長。考えるより先に剣が出る。傷つくほど燃え上がり、倒れそうになっても一度は踏みとどまる。',
    maxHp: 1790, firepower: 1.08, moveRange: 150, weapons: ['leap', 'crimson_slash', 'flame_wave'], weaponNames: { crimson_slash: '紅蓮の剣閃', leap: '紅蓮突撃', flame_wave: '紅蓮の薙ぎ払い' },
    trait: { name: '背水', text: '減ったHPが多いほど攻撃と素早さが上がる（HPが0に近いほど攻撃 最大×1.3・素早さ 最大×1.3）・1戦に1回、倒れる一撃をHP1で耐える' },
    lastStand: { attack: 0.3, speed: 0.3 } }),
  limited('guardian', { id: 'dragonblood', statSkill: { weapon: 'wrath_burst', kind: 'missingHp', mult: 0.1 }, rarity: 'SR', name: 'ガルド', epithet: '竜血の戦士', nameEn: 'GARD', role: '近接・破壊',
    description: '竜の血を浴びた無口な大男。殴られるほど竜の血が騒ぎ、溜めた怒りを次の一撃に乗せて叩きつける。',
    trait: { name: '逆鱗', text: '受けたダメージの80%を溜め（最大HPの80%まで）、次に当てた攻撃に上乗せ・逆鱗解放で、溜めたぶんを周りへの衝撃波にして放てる' },
    wrath: { rate: 0.8, cap: 0.8 },
    maxHp: 2070, firepower: 1.08, weapons: ['dragon_leap', 'wrath_burst', 'bulwark'], weaponNames: { wrath_burst: '逆鱗解放', dragon_leap: '竜爪の大地割り', bulwark: '竜鱗の壁' } }),
  limited('guardian', { id: 'abyss_knight', statSkill: { weapon: 'abyss_call', kind: 'maxHp', mult: 0.1 }, rarity: 'SSR', name: 'ヴァルゼス', epithet: '深淵の黒騎士', nameEn: 'VALZES', role: '近接・召喚',
    description: '魔剣に魂を喰われかけた堕ちた騎士。勝利だけを渇望する。斬った敵の魂に刻印を刻み、倒れた敵を影の兵として従える。',
    maxHp: 2000, firepower: 1.12, initiative: 10, delayMult: 0.9, weapons: ['leap', 'soul_chain', 'abyss_call'], signature: 'abyss_call', weaponNames: { soul_chain: '魂の鎖', leap: '魔剣突撃' },
    trait: { name: '魂喰らい', text: '特攻・魂の鎖が当たった敵に「魂の刻印」（自分の手番3回）・刻印のある敵が倒れると、その場に影の兵が立ち上がる（元の最大HPの80%・元の敵の通常攻撃を自分の手番ごとに撃つ・倒されるまで残る・3体まで（4体目で古い影が消える）・敵に狙われにくい。ボスと、落ちて倒れた敵はならない）・刻印へ自身と影は威力1.25倍。味方の攻撃に影が追撃。味方の召喚物が倒されるとHP10%回復。号令の爆発で倒した敵も影になる' },
    // 深淵の軍勢（DECISIONS 480、仮の数値）：影の兵は倒されるまで残る（2 → 4 → 6 → 無期限。有輝さん「すぐ消えちゃうから」「ずっと残しちゃえばいい」）、HP 30% → 60%、刻印 2 → 3、同時に 2 → 3 体
    soulReap: { turns: 3, hpRate: 0.8, max: 3 } }),
  limited('guardian', { id: 'seraph_knight', rarity: 'SSR', name: 'セラフィナ', epithet: '天翼の聖騎士', nameEn: 'SERAPHINA', role: '近接・守護',
    description: '天から降りた守り手。ただ一人、空を飛べる。羽ばたいて高所へ舞い上がり、そこから仲間の盾になる。崖から落ちても翼で舞い戻る。',
    maxHp: 1500, firepower: 1.2, initiative: 17, delayMult: 0.9, weapons: ['seraph_leap', 'wing_rescue', 'sanctuary'], jumpMult: 1.2, intercept: 110, interceptHeal: 0.08,
    flight: { glide: 70, flaps: 2 },
    trait: { name: '飛翔', text: '空中でもあと2回跳べる（羽ばたき）・空中はゆっくり降り、歩く入力で空を進める・場外へ落ちても最後に立っていた所へ舞い戻る・肩代わりの範囲が広い。肩代わりで受けたダメージの40%を返し、守りの羽を持つ仲間の攻撃に光で追撃' },
    weaponNames: { wing_rescue: '天翼の救援', seraph_leap: '天翔の加護', sanctuary: '天翼の聖域' } }),
  // ── 弓使い ──
  limited('storm', { id: 'elf_archer', rarity: 'SR', name: 'リーフェ', epithet: '森の射手', nameEn: 'LIEFE', role: '精密射撃',
    description: '森の声を聴く少女。蔓で魔物の群れを縛り、動きの止まった所を一矢で射抜く。',
    windScale: 0.7, firepower: 1.0, weapons: ['normal', 'leaf_arrow', 'vine_bind'], signature: 'leaf_arrow',
    trait: { name: '蔓の矢', text: '蔓縛りで敵の群れをまとめて縛る・葉風の矢は直線上の敵を貫く' },
    weaponNames: { normal: '矢' } }),
  limited('storm', { id: 'shadow_hunter', rarity: 'SR', name: 'ノクト', epithet: '影弓の狩人', nameEn: 'NOCT', role: '精密射撃・スロウ',
    description: '夜にだけ狩りをする寡黙な狩人。一度狙った獲物は、壁の向こうへ隠れても逃がさない。',
    trait: { name: '獲物の印', text: '矢を当てた敵が獲物になる（1体だけ）・獲物がいる間、影矢は地形とほかの敵を抜けて飛び、獲物へ少し寄る（威力×0.8・頭の一撃必殺なし）' },
    preyHunt: { mult: 0.8 },
    firepower: 1.1, weapons: ['normal', 'shadow_step', 'root_arrow'], weaponNames: { normal: '影矢', shadow_step: '影渡りの矢', root_arrow: '影縫いの矢' } }),
  limited('storm', { id: 'storm_dragoon', rarity: 'SSR', name: 'ジーク', epithet: '蒼雷の竜騎士', nameEn: 'SIEG', role: '投げ槍・雷',
    description: '雷竜と心を通わせた若き竜騎士。真っ直ぐで負けず嫌い。雷をまとった槍を投げ、身をかわした先で衝撃波を放つ。',
    maxHp: 1500, firepower: 1.10, initiative: 11, weapons: ['normal', 'storm_cloud', 'thunder_spear'], jumpMult: 1.5, landShock: { radius: 44, damage: 80 },
    trait: { name: '竜騎の跳躍', text: 'ボス以外は頭に当てると一撃必殺・跳ぶ高さ1.5倍・跳んで着地すると周りの敵に衝撃ダメージ' },
    weaponNames: { normal: '投げ槍', storm_cloud: '蒼雷の雲', thunder_spear: '雷槍' } }),
  // ── 魔法使い ──
  limited('vulcan', { id: 'dusk_mage', rarity: 'SR', name: 'ヴェスパー', epithet: '宵闇の魔導士', nameEn: 'VESPER', role: '追尾・範囲魔法',
    description: '黄昏時にだけ笑う皮肉屋の魔導士。魔弾は広い範囲から獲物を追う。',
    firepower: 1.0, weapons: ['normal', 'thunder', 'dark_vortex'], homing: { range: 135, turnDeg: 110 },
    trait: { name: '宵闇の追尾', text: '追尾が効く範囲 +50%・魔弾・火球は敵へ曲がる・頭への一撃必殺は無い' },
    weaponNames: { normal: '闇弾', thunder: '黒雷', dark_vortex: '宵闇の渦' } }),
  limited('vulcan', { id: 'frost_witch', rarity: 'SR', name: 'フリージア', epithet: '氷雪の魔女', nameEn: 'FREESIA', role: '氷・スロウ',
    description: '雪山に住む人見知りの魔女。怒ると何もかも凍らせる。凍った敵はスロウになり、次の一撃に弱くなる。',
    maxHp: 1350, weapons: ['normal', 'frost_bolt', 'frozen_ground'], signature: 'frozen_ground', trait: { name: '氷結', text: '凍った敵はスロウになり、次の手番は動けず、次に受ける一撃が1.3倍・魔弾は敵へ曲がる・凍る大地は敵を凍結させ、凍った坂では敵が滑り落ちる' },
    weaponNames: { normal: '氷弾', frost_bolt: '氷結の魔弾', frozen_ground: '凍る大地' } }),
  limited('vulcan', { id: 'moon_witch', rarity: 'SSR', name: 'セレネ', epithet: '月影の魔女', nameEn: 'SELENE', role: '連鎖雷・隕石',
    description: '月の満ち欠けとともに力を増す気まぐれな魔女。手番ごとに魔力が満ち、大技を放つと新月に戻る。',
    firepower: 1.25, weapons: ['normal', 'moon_thunder', 'moon_night'], moonCycle: { step: 0.15, max: 2, reset: ['moon_thunder'] },
    trait: { name: '月の満ち欠け', text: '手番ごとに攻撃 +15%、最大 +30%。月雷・隕石を撃つと元に戻る・月雷は3回まで連鎖' },
    weaponNames: { normal: '月光弾', moon_thunder: '月雷', moon_night: '満月の夜' } }),
  limited('vulcan', { id: 'star_princess', rarity: 'SSR', name: 'アストレア', epithet: '星詠みの皇女', nameEn: 'ASTRAEA', role: '空間・流星',
    description: '星の門を開く亡国の皇女。安全な場所から撃ち、敵の背後に開いた門から流星を落とす。',
    maxHp: 1450, initiative: 23, firepower: 1.45, weapons: ['normal', 'star_gate', 'airstrike'], signature: 'star_gate', homing: { range: 90, turnDeg: 110, head: true },
    trait: { name: '流星', text: '星弾は敵の頭へ曲がる・自分の門を通った弾は流星になり、威力 +50%・爆発が広い' },
    weaponNames: { normal: '星弾', star_gate: '星門', airstrike: '流星群' } }),
  // ── 錬金術師 ──
  limited('vulcan_titan', { id: 'smoke_alchemist', rarity: 'SR', name: 'ミアズマ', epithet: '毒煙の錬金術師', nameEn: 'MIASMA', role: '毒・弱体',
    description: '毒の研究に取り憑かれたマスクの男。悪気はない。風を読んで瘴気の雲を敵陣へ流し込む。',
    weapons: ['normal', 'poison', 'miasma_cloud'], signature: 'miasma_cloud', firepower: 1.35, corrode: 0.15,
    trait: { name: '腐食の毒', text: '毒を受けている敵は、仲間から受けるダメージ +15%・薬瓶を当てた敵に弱点の印・瘴気の雲は風に流されて動く' },
    weaponNames: { normal: '薬瓶', poison: '毒煙の瓶', miasma_cloud: '瘴気の雲' } }),
  limited('vulcan_titan', { id: 'anemone', statSkill: { weapon: 'puppet_turret', kind: 'summonHp', mult: 0.2 }, rarity: 'SR', name: 'アネモネ', epithet: 'からくり人形使い', nameEn: 'ANEMONE', role: '設置・使い魔',
    description: '糸の指輪で木の人形を操る少女。自分では戦わず、からくりの使い魔を戦場に置いて戦わせる。危なくなったら糸の盾で身を守る。',
    maxHp: 1210, firepower: 1.08, initiative: 16, weapons: ['puppet_turret', 'puppet_guard'], signature: 'puppet_turret',
    trait: { name: '人形使い', text: '攻撃は使い魔だけ。通常攻撃のたびに使い魔が1体増え、5体まで並ぶ（覚醒すると6体）・使い魔は敵の攻撃を受け止める' } }),
  // ── 銃士 ──
  limited('phantom_mirage', { id: 'iron_gunner', rarity: 'SR', name: 'グレイヴ', epithet: '黒鉄の銃士', nameEn: 'GRAVE', role: '貫通・狙撃',
    description: '黒い鎧の傭兵。どんな鎧も関係ない。黒鉄の弾で守りを砕き、その後ろの敵まで撃ち抜く。',
    weapons: ['bullet_pierce', 'drill_shot', 'rail'], signature: 'drill_shot', pierceMaxAdd: 2, weaponHeadAdd: { rail: 0.5 },
    trait: { name: '徹甲', text: '貫通弾が貫ける敵 3→5・破甲弾は直線上の敵を貫き、当たった敵の防御を5秒壊す・狙撃弾は頭に当てると2倍・銃弾は真っ直ぐ飛び、風を受けない・素早さが高い' },
    weaponNames: { bullet_pierce: '徹甲弾', drill_shot: '破甲弾', rail: '狙撃弾' } }),
  // ── 盗賊 ──
  limited('phantom', { id: 'cat_blades', rarity: 'SR', name: 'ミャオ', epithet: '猫耳の双剣士', nameEn: 'MYAO', role: '近接・奇襲',
    description: '気まぐれな猫族の双剣使い。弧を描いて跳び、触れた敵を次々と斬り抜ける。猫の爪で斬られた敵はしばらく動きが鈍る。',
    maxHp: 1140, antiAir: 3, groundAura: 1, airAmbush: 3, rangedHunt: 1.8, hideEndsTurn: true, weapons: ['stab', 'swap_blade', 'ambush'], stabEffect: { kind: 'slow', amount: 90 }, signature: 'swap_blade', catLanding: { fullDrop: 200, max: 2 },
    trait: { name: '猫の着地', text: '高い所から跳び掛かるほど強い（跳んだ所から200下で最大×2）・当たった敵にスロウ・跳ぶのに移動力不要・当てると移動力が戻る・手番の最初の跳び掛かりは近接でない敵（後衛）に1.8倍・空を飛ぶ・宙にいる敵への跳び掛かりは3倍・いるだけで敵は羽ばたき・肩代わりができない・空から近くに降りてきた敵を斬り返す' },
    weaponNames: { stab: '猫跳び', swap_blade: '猫だまし', ambush: '猫隠れ' },
    weaponDescriptions: { ambush: '狙わずに押すだけ。その場で身を隠し、次の自分の手番まで攻撃を受けない。攻撃すると姿を現す。攻撃した手番には使えず、使うとその手番は終わる。2手番に1回使える。' } }),
  limited('phantom', { id: 'shadow_assassin', rarity: 'SSR', name: 'シェイド', epithet: '影走りの暗殺者', nameEn: 'SHADE', role: '近接・暗殺',
    description: '名も顔も捨てた暗殺者。毒を塗った刃で刺し、影に分身を残して攻撃をかわし、弱った敵を背後から一撃で仕留める。',
    maxHp: 1300, firepower: 1.5, delayMult: 0.75, weapons: ['stab', 'snare', 'decoy'], assassinate: 0.3, backstab: 1.25, alwaysBehind: true, stabEffect: { kind: 'poison', turns: 3, damage: 100 },
    trait: { name: '暗殺', text: '跳び掛かりは影を渡って必ず背中から当たり1.25倍・当たった敵に毒・HPが30%以下の敵は一撃で倒す・ボスは除く・跳び掛かって離れる' },
    weaponNames: { stab: '影刺し', snare: '影縫い', decoy: '影分身' } }),
  limited('phantom', { id: 'hood_sword', rarity: 'SSR', name: 'ルージュ', epithet: '紅頭巾の剣士', nameEn: 'ROUGE', role: '近接・連斬',
    description: '赤い頭巾の少女剣士。重い一太刀で敵を吹き飛ばす。通り道の敵をまとめて斬り抜ける。',
    maxHp: 900, firepower: 1.2, weapons: ['stab', 'crimson_dash', 'snare'], stabEffect: { kind: 'knockback', power: 90 },
    trait: { name: '赤い頭巾', text: '跳び掛かりが当たった敵を吹き飛ばし、崖の近くなら落とせる・跳び掛かって離れる' },
    weaponNames: { stab: '紅の跳び斬り', crimson_dash: '紅の連斬', snare: '紅い鎖' } }),
  // ── 聖職者 ──
  limited('medic', { id: 'sakura_miko', rarity: 'SR', name: 'サクヤ', epithet: '桜花の巫女', nameEn: 'SAKUYA', role: '浄化・反転',
    description: '桜の社の巫女。仲間にかかった穢れを祓い、札にのせて敵へ返す。',
    weapons: ['normal', 'sakura_field', 'purge_return'], signature: 'purge_return',
    trait: { name: '祓い返し', text: '自分の近くの仲間の毒・スロウ・凍結・移動封じ・眠りを祓い、着弾点にいちばん近い敵へそのまま移す' },
    weaponNames: { normal: '桜弾', sakura_field: '桜の結界', purge_return: '祓い返し' } }),
  limited('medic', { id: 'twilight_priest', statSkill: { weapon: 'life_drain', kind: 'targetHp', mult: 0.15 }, rarity: 'SR', name: 'エルド', epithet: '黄昏の司祭', nameEn: 'ELD', role: '回復・鼓舞',
    description: '黄昏の光で敵の命を吸い、いちばん弱った仲間にも分け与える。',
    maxHp: 1230, healCurse: 2, healCutAura: 1, healInvertAura: 0.5, weapons: ['life_drain', 'repair', 'rally'], lowHpHealMult: 1.15, delayMult: 1.0, buffTweak: { attack: 1.2, haste: 20 }, lowHpBuff: 1.5,
    trait: { name: '黄昏の祈り', text: '吸命で自分と仲間1人を癒し、敵の回復を2手番封じる・HP半分以下の仲間には回復×1.15・祈りの鐘は攻撃×1.2、HP半分以下なら×1.3・敵の回復量を半減し、半分をダメージに変える' },
    weaponNames: { life_drain: '黄昏の吸命', repair: '黄昏の癒し', rally: '祈りの鐘' } }),
  limited('medic', { id: 'flower_fairy', rarity: 'SSR', name: 'フローラ', epithet: '花舞の妖精姫', nameEn: 'FLORA', role: '眠り・開花',
    description: '花畑の妖精の姫。花粉で毒と眠りを与え、開花で敵全員を攻撃する。弱体を重ねるほど花が強く咲く。',
    maxHp: 1550, firepower: 1.28, initiative: 8, delayMult: 0.8,
    weapons: ['sleep_pollen', 'repair', 'bloom'], signature: 'bloom', regen: undefined, healRegen: { turns: 3, pct: 0.05 },
    trait: { name: '花の加護', text: '開花は敵ごとに弱体の数で威力が上がる。花粉で種を最低2個まく。味方の状態異常でも増える（敵ごとに3個まで）。開花で種を使い、1個につき自分のHPを5%回復（最大15%）。種が多いほど癒しの花も強まり、癒した仲間に毎手番5%の再生' },
    weaponNames: { sleep_pollen: '眠りの花粉', repair: '癒しの花', bloom: '開花' } }),
  // ── 新キャラ（第7版の絵） ──
  limited('storm', { id: 'moon_huntress', rarity: 'SSR', name: 'ルナリア', epithet: '月光の狩姫', nameEn: 'LUNARIA', role: '三連矢・精密',
    description: '月夜の狩猟祭で無敗の王女。三本の矢で獲物を射抜く。歩かずに構えると、狙いがさらに冴える。',
    maxHp: 1150, firepower: 1.1, weapons: ['normal', 'moon_triple', 'rail'], focusHeadPad: 2,
    trait: { name: '狩人の集中', text: 'ボス以外は頭に当てると一撃必殺・その手番に歩かずに放つと頭の判定が大きくなる' },
    weaponNames: { normal: '月の矢', moon_triple: '月光の三連矢', rail: '月影の狙撃' } }),
  limited('vulcan_titan', { id: 'powder_alchemist', rarity: 'SR', name: 'ボルカ', epithet: '火薬師', nameEn: 'VOLKA', role: '罠・破壊',
    description: '爆発こそ芸術と言い張る陽気な火薬職人。爆薬樽を仕掛け、爆風で起爆して大爆発させる。',
    maxHp: 1150, firepower: 1.08, weapons: ['normal', 'fire_field', 'powder_keg'], pyro: 1.3,
    trait: { name: '火薬師', text: '攻撃はすべて火（毒の敵は引火・凍った敵は溶解）・味方の火の海の中にいる敵への攻撃 1.3倍・火薬瓶を当てた敵に弱点の印' },
    weaponNames: { normal: '火薬瓶', fire_field: '火の海', powder_keg: '爆薬樽' } }),
  limited('vulcan_titan', { id: 'time_alchemist', rarity: 'SSR', name: 'クロノア', epithet: '時の錬金術師', nameEn: 'CHRONOA', role: '時間操作・支援',
    description: '時の砂を調合する少女。いつも少しだけ未来を見ている。仲間の手番を早め、敵の動きを遅くする。',
    maxHp: 1150, firepower: 1.15, weapons: ['normal', 'rally', 'time_sand'], buffActionsAdd: 1,
    trait: { name: '加速触媒', text: '強化薬が3回の攻撃まで続く・薬瓶を当てた敵に弱点の印・強化薬で仲間の手番が早まる' },
    weaponNames: { normal: '時の薬瓶', rally: '加速薬', time_sand: '時の砂薬' } }),
  limited('vulcan_titan', { id: 'gold_alchemist', rarity: 'SSR', name: 'アウレリア', epithet: '黄金の錬成師', nameEn: 'AURELIA', role: '黄金化・弱体',
    description: '万物を黄金に変える貴婦人。高飛車だが面倒見がいい。黄金にした敵は動けず、印は2回まで効く。',
    maxHp: 1150, firepower: 1.25, weapons: ['normal', 'gold_shield', 'gold_flask'], markUses: 2,
    trait: { name: '錬成の印', text: '弱点の印が仲間の2回の攻撃まで効く・×1.3・強化薬で仲間の手番が早まる' },
    weaponNames: { normal: '金の薬瓶', gold_shield: '黄金の盾', gold_flask: '黄金錬成' } }),
  limited('phantom_mirage', { id: 'quick_gunner', statSkill: { weapon: 'triple_shot', kind: 'speed', mult: 1.5 }, rarity: 'SR', name: 'リリィ', epithet: '早撃ちの少女', nameEn: 'LILY', role: '連射',
    description: '酒場で育った早撃ち娘。抜くのも撃つのも誰より速い。2発続けて撃ち、手数で押し切る。',
    maxHp: 1000, firepower: 0.62, weapons: ['bullet', 'triple_shot', 'flash_bomb'], doubleShot: true,
    trait: { name: '二度撃ち', text: '弾を撃つと、同じ手番のうちにもう1発撃つ（2発目は必ず撃つ・あいだに歩ける）・1発ずつは軽い' },
    weaponNames: { bullet: '早撃ち', triple_shot: '連射', flash_bomb: '目くらまし' } }),
  limited('phantom_mirage', { id: 'magic_marksman', rarity: 'SSR', name: 'ザミエル', epithet: '魔弾の射手', nameEn: 'SAMIEL', role: '跳弾・狙撃',
    description: '跳ね返る魔弾を操る謎の射手。物陰に逃げ場はない。狙いは自然と敵へ吸い寄せられる。',
    maxHp: 1250, firepower: 1.75, delayMult: 0.8, weapons: ['hex_bullet', 'ricochet', 'rail'], aimAssistDeg: 3,
    trait: { name: '鷹の目', text: '照準の自動補正 ±3°・銃弾は真っ直ぐ飛び、風を受けない・素早さが高い' },
    weaponNames: { hex_bullet: '呪いの魔弾', ricochet: '跳弾', rail: '魔弾の狙撃' } }),
  limited('phantom_mirage', { id: 'cannon_princess', rarity: 'SSR', name: 'カノン', epithet: '砲術姫', nameEn: 'CANON', role: '大砲・重装',
    description: '大砲を背負う小柄な姫君。反動で毎回ちょっと転ぶ。大砲は大爆発し、重装なので爆風に強い。',
    maxHp: 1150, firepower: 1.35, weapons: ['bullet', 'cannon', 'howitzer'], blastTakenMult: 0.7,
    trait: { name: '重装', text: '受ける爆風のダメージ -30%・大砲は撃つと反動で後ろへ跳ねる・銃弾は風を受けない' },
    weaponNames: { bullet: '小銃', cannon: '大砲', howitzer: '臼砲' } }),
  limited('phantom', { id: 'acrobat', rarity: 'SR', name: 'ピコ', epithet: '軽業師', nameEn: 'PICO', role: 'フック・奇襲',
    description: 'サーカス出身の綱渡り名人。フックで宙を舞い、着いた勢いのまま跳び掛かる。',
    maxHp: 1400, firepower: 1.7, weapons: ['stab', 'snare', 'ambush'], hookCostMult: 0.25, hookStrike: 1.3,
    stabEffect: { kind: 'mark', bonus: 0.5 },
    trait: { name: '軽業', text: '跳び掛かりが当たった敵に弱点の印・印の敵へは仲間の次の攻撃 ×1.5・フックの消費がさらに半分・フックで着いた直後の跳び掛かりは1.3倍・跳び掛かって離れる' },
    weaponNames: { stab: '宙返り斬り', snare: '投げ鈴', ambush: '煙玉' } }),
  limited('medic', { id: 'saint', rarity: 'SSR', name: 'エルシア', epithet: '聖女', nameEn: 'ELSIA', role: '復活・守護',
    description: '奇跡を一度だけ起こせると伝わる聖女。静かに祈る。倒れた仲間を起こし、そばの仲間を守る。',
    maxHp: 1500, firepower: 1.8, weapons: ['normal', 'repair', 'revive'], auraGuard: { radius: 120, mult: 0.7 },
    trait: { name: '聖域', text: '近くにいるほかの仲間が受けるダメージ -30%・復活の祈りは1戦に1回' },
    weaponNames: { normal: '光弾', repair: '癒しの祈り', revive: '復活の祈り' } }),
  limited('medic', { id: 'harmonia', rarity: 'SSR', name: 'ハルモニア', epithet: '星詠みの歌姫', nameEn: 'HARMONIA', role: '手番・支援',
    description: '星の竪琴を奏でる歌姫。歌声で仲間をもう一度舞台に立たせ、子守歌で敵を眠らせる。',
    maxHp: 1200, firepower: 1.32, weapons: ['normal', 'encore', 'sleep_pollen'], signature: 'encore', lullaby: 1.7,
    trait: { name: '星の子守歌', text: 'アンコールで仲間の手番をすぐもう一度・子守歌で眠らせた敵を起こす一撃は、誰が当てても1.7倍' },
    weaponNames: { normal: '音符の弾', sleep_pollen: '子守歌' } }),
  limited('vulcan_titan', { id: 'marionetta', rarity: 'SSR', name: 'マリオネッタ', epithet: '人形劇の女王', nameEn: 'MARIONETTA', role: '使い魔・号令',
    description: '千の糸を操る人形劇団の座長。幕が上がるときにはもう、からくり騎士が舞台に立っている。糸で絡め取った敵へ、騎士がすかさず斬りかかる。号令ひとつで、味方の使い魔すべてが勢いづく。',
    maxHp: 1150, initiative: 21, firepower: 1.08, weapons: ['puppet_knight', 'puppet_thread', 'grand_finale'], signature: 'grand_finale', openingFamiliar: 'puppet_knight',
    trait: { name: '千の糸', text: '通常攻撃と操り糸のたびにからくり騎士が1体増え、5体まで並ぶ（覚醒すると6体）・戦いの始めから1体前に立つ・操り糸で当てた敵へ、騎士全員が追撃する・千の糸の号令で、誰が置いたものでも味方全員の使い魔の攻撃が上がる' } }),
  // ── 組み合わせで活きる新しい4人（DECISIONS 480。数値は仮・絵は仮：職業の基本の絵） ──
  limited('vulcan', { id: 'life_mage', rarity: 'SSR', name: 'イグニス', epithet: '命燃やしの魔導士', nameEn: 'IGNIS', role: '2回行動・火力',
    description: '自分の命を炎に変えて戦う魔導士。命の炎で自分の身を焦がし、立て続けに攻撃する。',
    maxHp: 1270, initiative: 26, firepower: 0.8, weapons: ['flame_bolt', 'life_flame', 'rekindle'], signature: 'life_flame', twinTurn: { self: 0.05 },
    barrelStyle: 'firebow', projectile: 'orb',
    palette: { dark: '#3a0a06', mid: '#7a1a10', light: '#c03a1a', hi: '#ffb070', accent: '#ff5a2a', neon: 0xff5a2a },
    trait: { name: '命の灯火', text: '手番が来ると2回続けて動ける（移動＋わざ ×2）・そのたびに最大HPの5%を失う（HPは1より下にならない）・隊長の旗でもらう「もう1回」はHPを失わない' } }),
  limited('vulcan_titan', { id: 'magnet_tinker', rarity: 'SR', name: 'マグナ', epithet: '磁石使い', nameEn: 'MAGNA', role: '引き寄せ・まとめ',
    description: '歯車じかけの磁石を操るからくり技師の少女。置いた磁石で敵を引き寄せる。集めた敵を花火で吹き飛ばすのが夢。',
    maxHp: 1350, firepower: 1.25, weapons: ['magnet_shot', 'big_magnet', 'magnet_crush'], signature: 'big_magnet',
    barrelStyle: 'flask', projectile: 'potion',
    palette: { dark: '#1a1030', mid: '#3a2a6a', light: '#d04060', hi: '#ffd0e0', accent: '#5080ff', neon: 0xff5070 },
    trait: { name: 'くっつき', text: '大磁石は自分の次の手番まで残り、そばで手番を始めた敵をもう一度引き寄せる・磁力の印の敵は引き寄せが2倍の距離から届き、2体以上を巻き込む爆発で受けるダメージが1.2倍' } }),
  limited('vulcan', { id: 'firework_maker', rarity: 'SSR', name: 'ヒバナ', epithet: '花火職人', nameEn: 'HIBANA', role: '範囲・爆発',
    description: '大きな花火筒を担いだ花火職人の娘。巻き込む敵が多いほど、花火は大きく咲く。磁石使いと組めば、戦場に大輪が咲く。',
    maxHp: 1380, initiative: 14, firepower: 1.24, weapons: ['firework', 'starmine', 'night_fireworks'], signature: 'starmine', crowdBlast: [1.25, 1.5, 1.75],
    barrelStyle: 'bomb', projectile: 'bomb',
    palette: { dark: '#2a0a20', mid: '#6a1a4a', light: '#ff7040', hi: '#fff0a0', accent: '#ff60c0', neon: 0xffb040 },
    trait: { name: '大輪の花火', text: '1つの爆発で巻き込んだ敵の数で威力が上がる：2体 ×1.25・3体 ×1.5・4体以上 ×1.75' } }),
  limited('guardian', { id: 'flag_captain', rarity: 'SSR', name: 'レオナ', epithet: '旗持ちの隊長', nameEn: 'LEONA', role: '手番・支援',
    description: '大きな軍旗を掲げる若き女騎士の隊長。隣に立つ仲間を奮い立たせ、すぐにもう一度動かせる。命燃やしの魔導士とは古い戦友。',
    maxHp: 1800, firepower: 1, weapons: ['flag_throw', 'sun_banner', 'banner_call'], signature: 'banner_call', flagBearer: { radius: 150 },
    barrelStyle: 'lance', projectile: 'arrow',
    palette: { dark: '#14203a', mid: '#2a4a7a', light: '#e0c050', hi: '#fff4c0', accent: '#ffd040', neon: 0xffd040 },
    trait: { name: '隊長の旗', text: '近く（足元の金の輪の中）の仲間1人が旗槍で加速・技で立てた軍旗は8秒残り、輪の中の仲間の攻撃が上がる' } }),
  // ── ガチャのハズレ枠（R）：弱いが使い方で化ける。限定ではない（R の枠に混ざる） ──
  filler('guardian', { id: 'rookie_guard', rarity: 'R', name: 'トト', epithet: '見習い兵', nameEn: 'TOTO', role: '捨て身',
    description: '村の自警団の新入り。勇気だけは人一倍。打たれ弱いが、倒れるとその場で大爆発する。',
    maxHp: 1000, defense: 0, firepower: 1.1, weapons: ['leap'], selfDestruct: { damage: 900, blastRadius: 70, craterRadius: 32, craterShape: 'circle', rockPower: 0.8 },
    trait: { name: '捨て身の覚悟', text: '倒れると、その場で全キャラ最大の大爆発・ダメージ900、半径70・騎士だが防御力は0' },
    weaponNames: { leap: '捨て身の突撃' } }),
  filler('phantom_mirage', { id: 'gambler', rarity: 'R', name: 'ラッキ', epithet: '賭博師', nameEn: 'LUCKY', role: '博打',
    description: '全財産を賭けるのが生きがい。たいてい負ける。運命のサイコロは、6の目なら大物も落とす。',
    maxHp: 900, firepower: 1, weapons: ['dice_shot', 'bouncer', 'rail'],
    trait: { name: '一か八か', text: '運命のサイコロ：ダメージ ×0〜×3.5、6の目なら次の手番がすぐ来る' },
    weaponNames: { dice_shot: '運命のサイコロ', bouncer: '気まぐれ弾', rail: '大穴狙い' } }),
  filler('vulcan', { id: 'apprentice_mage', rarity: 'R', name: 'ポム', epithet: '見習い魔法使い', nameEn: 'POM', role: '溜め魔法',
    description: '呪文をよく噛む。でも魔力の量だけは底なし。攻撃せずに待つほど、次の魔法が大きくなる。',
    maxHp: 950, firepower: 0.7, chargeMagic: { step: 1, max: 2 },
    trait: { name: '溜め魔法', text: '攻撃せずに手番を終えるたびに次の攻撃 +100%、2回まで重ねて ×3・撃つと元に戻る' },
    weaponNames: { normal: 'へなちょこ魔弾', howitzer: 'ふくらむ火球', meteor: 'おっきな隕石' } }),
  filler('vulcan_titan', { id: 'porter', statSkill: { weapon: 'rally', kind: 'allyShield', mult: 0.15 }, rarity: 'R', name: 'ゴンザ', epithet: '荷物持ち', nameEn: 'GONZA', role: '運搬',
    description: 'パーティの荷物を全部背負う力持ち。戦いは苦手だが、仲間を担いで好きな所へ投げ込める。',
    maxHp: 1650, firepower: 0.85, moveRange: 70, weapons: ['normal', 'rally', 'ally_throw'],
    trait: { name: '力持ち', text: '仲間投げ：すぐそばの仲間を狙った所へ運ぶ・攻撃は苦手で ×0.5' },
    weaponNames: { normal: '石ころ', rally: '弁当', ally_throw: '仲間投げ' } }),
  // ── からくり系（DECISIONS 264）：R のネジは味方全員の使い魔を強くし、SSR のマリオネッタは味方全員の使い魔に一斉に撃たせる ──
  filler('vulcan_titan', { id: 'clock_tinker', rarity: 'R', name: 'ネジ', epithet: '見習いからくり技師', nameEn: 'NEJI', role: '使い魔強化',
    description: '工具箱を背負った見習いのからくり技師。自分のぜんまい兵だけでなく、仲間の使い魔もねじを巻いて強くする。',
    maxHp: 1400, firepower: 1.1, initiative: 15, delayMult: 0.95, weapons: ['tin_soldier', 'tune_up'], signature: 'tin_soldier', turretAura: 0.35,
    trait: { name: 'からくり整備', text: '味方全員の使い魔の攻撃 +35%。整備で傷ついた仲間を盾で守る' } }),
  // ── ストーリーの専用キャラ（DECISIONS 479）：絵は敵の冥府の召喚士・ドラクスと同じ。わざは storyBosses の組を下敷きにした仲間用 ──
  limited('vulcan', { id: 'zakar', rarity: 'SSR', name: 'ザカール', epithet: '冥府の召喚士', nameEn: 'ZAKAR', role: '召喚・魔法',
    description: '娘を取り戻すため冥府の門を開き続けた、紋章を守る一族の元の長。門を自ら閉じたいまは、冥府の兵と竜を呼んで一行に力を貸す。',
    maxHp: 1350, firepower: 1.1, weapons: ['normal', 'meteor', 'airstrike'], signature: 'meteor', kit: 'hero_zakar', openingFamiliar: 'meteor',
    familiarBurst: { radius: 80, damage: 140 },
    trait: { name: '冥府の契約', text: '開幕から冥府の兵を1体召喚。兵は自分の手番終了時に近くの敵を撃つ（3回）・兵が時間切れで消えるとき、その場で爆ぜて周りの敵にダメージ・魔弾は敵の近くで敵へ曲がる' },
    barrelStyle: 'staff', projectile: 'orb',
    weaponNames: { normal: '冥弾', meteor: '冥府の門', airstrike: '冥竜の群れ' } }),
  limited('guardian', { id: 'drax_hunter', rarity: 'SR', name: 'ドラクス', epithet: '竜狩り', nameEn: 'DRAX', role: '足止め・ボス狩り',
    description: '竜を狩り、その血を集めていた男。竜の亡骸の手綱を失ったいまは、銛と網の腕を一行のために振るう。大物ほど燃える。',
    maxHp: 1700, firepower: 0.85, armor: 0.85, moveRange: 80, weapons: ['normal', 'terrain', 'bulwark'], signature: 'terrain', kit: 'hero_drax',
    hunter: { big: 1.3, bound: 1.3 },
    trait: { name: '竜狩り', text: 'ボス・大きな魔物への一撃 ×1.3・網などで移動を封じた敵への一撃 ×1.3（重なると ×1.69）・竜血の壁は近くの仲間に盾を張る' },
    barrelStyle: 'lance', projectile: 'arrow',
    weaponNames: { normal: '竜狩りの銛', terrain: '竜狩りの網', bulwark: '竜血の壁' } }),
  // バルド・オルガ（DECISIONS 479）：戦闘のドット絵は ElevenLabs で作った（art/source/baldo_v1・olga_v1）。一枚絵はストーリーの立ち絵と同じ
  limited('guardian', { id: 'baldo', rarity: 'SR', name: 'バルド', epithet: '門番の騎士', nameEn: 'BALDO', role: '守護・門番',
    description: '十年のあいだ、冥府の門をひとりで押さえ続けた騎士。アルトの父。門を閉じた今は、仲間の前に立つ大盾となる。',
    maxHp: 1850, firepower: 1.0, armor: 0.85, moveRange: 75, weapons: ['normal', 'knock_strike', 'bulwark'], signature: 'bulwark', kit: 'hero_baldo',
    auraGuard: { radius: 90, mult: 0.8 }, lowHpGuard: 0.8,
    trait: { name: '十年の門番', text: '近くの仲間への攻撃を肩代わり・自分のHPが半分以下のとき受けるダメージ -20%・門の大盾は近くの仲間に盾を張る・門前払いで近くの敵を斬って突き飛ばす' },
    barrelStyle: 'sword', projectile: 'blade',
    weaponNames: { normal: '門番の剣', knock_strike: '門前払い', bulwark: '門の大盾' } }),
  limited('vulcan', { id: 'olga', rarity: 'SSR', name: 'オルガ', epithet: '門の研究者', nameEn: 'OLGA', role: '支援・魔法',
    description: 'ルミナの魔法の師匠。冥府の門の研究をさせられていたが、一行に救われた。教え子たちの魔法を、そばで磨き上げる。',
    maxHp: 1350, initiative: 30, firepower: 1.4, weapons: ['normal', 'thunder', 'rally'], signature: 'rally', kit: 'hero_olga', homing: { range: 135, turnDeg: 145 },
    trait: { name: '師の教え', text: '師の教えを受けた仲間は、次の攻撃が1.5倍・爆発半径1.25倍・わざの待ちが自分の手番2回ぶん縮む・魔弾は敵の近くで敵へ曲がる' },
    barrelStyle: 'staff', projectile: 'orb',
    weaponNames: { normal: '魔弾', thunder: '雷の教え', rally: '師の教え' } }),
  limited('phantom', { id: 'shino', rarity: 'SSR', name: 'シノ', epithet: '紅月のくノ一', nameEn: 'SHINO', role: '居合い・瞬間移動',
    description: '抜いた刃が見える頃には、もう敵の背後。煙幕で間合いを詰め、並んだ敵を居合いで斬り抜ける。強敵には渾身の一閃を放つ。',
    maxHp: 1100, firepower: 1.4, defense: 22, delayMult: 0.85, delayTrait: '俊敏 ×0.85',
    projectile: 'bomb', weapons: ['iai', 'smoke_step', 'smoke_flash'], signature: 'smoke_flash',
    weaponNames: { iai: '居合い斬り', smoke_step: '煙幕・影渡り', smoke_flash: '煙幕・紅月一閃' },
    ratings: { hp: 1, power: 5, mobility: 5, delay: 5 },
    statSkill: undefined, stabEffect: undefined, hitRefundMove: undefined,
    trait: { name: '忍び足', text: '跳ぶときの移動力消費がなく、フックの消費は半分。影渡りで次の手番まで分身が一撃を防ぎ、次の手番までの待ち時間が半分。' } }),
  limited('vulcan', { id: 'glen', rarity: 'SSR', name: 'グレン', epithet: '火竜の拳士', nameEn: 'GLEN', role: '変身・火力',
    description: '火山の火口で竜の拳を授かった戦士。火の海に踏み込むと黒い鱗が全身を覆い、火竜の姿で豪炎を吐く。',
    maxHp: 1550, firepower: 1.36, defense: 52, initiative: 9, moveRange: 115, moveSpeed: 48, jumpMult: 1, craterMult: 1,
    weapons: ['normal', 'fire_field', 'flame_wave'], signature: 'flame_wave', homing: undefined,
    weaponNames: { normal: '火拳', fire_field: '火竜の巣', flame_wave: '竜炎の咆哮' },
    weaponDescriptions: {
      normal: '炎の拳から火球を放つ。毒に引火、氷に溶解。火竜の姿では跳び込んで体当たりし、着地で地面を割る。',
      fire_field: '発射時に足元の半径110に火の海を作って火竜化。着いた所にも火の海が残る。どちらも自分の手番3回ぶん。炎を出ると元に戻る。',
      flame_wave: '火の海にいる間だけ使用可能。狙った方向に炎を扇状に吐き、範囲内の敵全員を吹き飛ばす。力が強いほど遠くまで届く。',
    },
    fieldForm: { element: 'fire', name: '火竜', sheet: 'form:glen_drake', attack: 1.65, taken: 1,
      normal: { move: 'dragon_leap', name: '火竜の爪', description: '跳び込んで敵に体当たりし、着地で地面を割る。着地までは火竜の姿を保つ。' },
      cast: 'fire_field', radius: 110, turns: 3, amount: 60 },
    ratings: { hp: 3, power: 5, mobility: 4, delay: 3 },
    trait: { name: '火竜化', text: '火竜の巣で足元にも火の海。敵味方の火の海にいる間は火竜に変身し攻撃1.65倍。火の海の害を受けず、全攻撃が火属性' } }),
  limited('guardian', { id: 'setsuna', rarity: 'SSR', name: 'セツナ', epithet: '白狼の守り手', nameEn: 'SETSUNA', role: '変身・守護',
    description: '雪原の道を守る盾の騎士。氷の上で白狼に変わり、吹雪の中でも迷わず仲間の前に立つ。',
    maxHp: 1700, firepower: 1.06, defense: 145, initiative: 17, moveRange: 120, intercept: 100, projectile: 'orb', barrelStyle: 'staff',
    weapons: ['normal', 'frozen_ground', 'blizzard'], signature: 'blizzard',
    weaponNames: { normal: '氷牙', frozen_ground: '白狼の庭', blizzard: '雪嵐の遠吠え' },
    weaponDescriptions: {
      normal: '氷の牙を放物線で飛ばす。白狼の姿では狙った方向に6体分瞬間移動し、通り道の敵をすべて斬る。',
      frozen_ground: '発射時に足元を凍らせて白狼化。着いた所にも凍る大地を残す。自分の手番3回ぶん。敵は凍結し、仲間も氷の坂では滑る。',
      blizzard: '凍る大地か吹雪の中でのみ使用可能。自分の周りに無数のひょうを降らせ、範囲内の敵全員を3回攻撃。吹雪が2手番残る。中で手番を迎えた敵にダメージを与え、歩ける距離を半分にする。',
    },
    fieldForm: { element: 'ice', name: '白狼', sheet: 'form:setsuna_wolf', attack: 1.2, taken: 0.65,
      normal: { move: 'iai', name: '白狼一閃', description: '狙った方向に6体分瞬間移動し、通り道の敵をすべて斬る。強さの調整は不要。' },
      cast: 'frozen_ground', radius: 80, turns: 3, amount: 0 },
    ratings: { hp: 5, power: 3, mobility: 4, delay: 3 },
    trait: { name: '白狼化', text: '白狼の庭で足元も凍る。敵味方の凍る大地・吹雪で白狼に変身し攻撃1.2倍、被ダメージ35%減。氷で滑らず場の害を受けない。近くの仲間をかばう' } }),
  // ── 計画の枠の外（残しているキャラ） ──
  limited('guardian', { id: 'shadow_guard', enemyOnly: true, rarity: 'SR', name: '影盾の騎士', nameEn: 'SHADOW GUARD', role: '防御・壁役',
    description: '影の大盾を構える騎士。守りの壁を築き、そばの仲間への攻撃を和らげる。',
    maxHp: 1700, firepower: 0.85, armor: 0.85, moveRange: 80, weapons: ['normal', 'bulwark', 'terrain'],
    trait: { name: '守護', text: '近くにいるほかの仲間が受けるダメージ -25%' }, auraGuard: { radius: 90, mult: 0.75 }, barrelStyle: 'lance', projectile: 'arrow',
    weaponNames: { normal: '投げ槍', bulwark: '影の壁', terrain: '大地割り' } }),
  // 第四部の敵「竜狩り ドラクス」（DECISIONS 459）。性能は影盾の騎士と同じ（数値は変えていない）。絵と名前・技の名前だけ別
  limited('guardian', { id: 'drax', enemyOnly: true, rarity: 'SR', name: 'ドラクス', epithet: '竜狩り', nameEn: 'DRAX', role: '防御・壁役',
    description: '竜を狩り、その血を集める男。銛を投げ、守りの壁で仲間をかばう。',
    maxHp: 1700, firepower: 0.85, armor: 0.85, moveRange: 80, weapons: ['normal', 'bulwark', 'terrain'],
    trait: { name: '守護', text: '近くにいるほかの仲間が受けるダメージ -25%' }, auraGuard: { radius: 90, mult: 0.75 }, barrelStyle: 'lance', projectile: 'arrow',
    weaponNames: { normal: '竜狩りの銛', bulwark: '竜血の壁', terrain: '大地割り' } }),
  // 召喚士の職業は廃止したので、描き直し（2026-12-02）に合わせて魔法使いとして復活
  limited('vulcan', { id: 'abyss_summoner', enemyOnly: true, rarity: 'SSR', name: '冥府の召喚士', nameEn: 'ABYSS SUMMONER', role: '魔法・天体',
    description: '冥府の竜を呼ぶ召喚士。竜の群れで空から襲い、星を落とす。',
    firepower: 1.15, weapons: ['normal', 'airstrike', 'meteor'], weaponNames: { normal: '冥弾', airstrike: '冥竜の群れ', meteor: '冥星落とし' } }),
];

const head = (x: number, y: number, label = '頭'): LocalRect[] => [{ x, y, w: 8, h: 7, label }];

/** 敵として現れるモンスター（性能は対応する職業を下敷きに、見た目と技を変えたもの） */
const MONSTERS: TankDef[] = [
  {
    id: 'dragon',
    chassis: 'vulcan',
    monster: true,
    boss: true,
    rarity: 'SSR',
    roleClass: 'tank',
    name: '紫晶竜',
    nameEn: 'AMETHYST DRAGON',
    role: 'ボス',
    description: '紫水晶の鱗をまとう巨竜。動かずに巣を守り、紫の炎の息と竜星で一行を焼き払う。頭が弱点。',
    maxHp: 5000,
    firepower: 1.1,
    armor: 0.9,
    craterMult: 1.3,
    moveRange: 0,
    moveSpeed: 0,
    climbMaxDeg: 0,
    delayMult: 0.9,
    initiative: 35,
    weapons: ['normal', 'split', 'meteor'],
    trait: { name: '竜鱗', text: '余波・かすりで受けるダメージ -30%。動かない' },
    blastTakenMult: 0.7,
    jumpMult: 0,
    barrelStyle: 'talon',
    hitbox: { w: 107, h: 107 }, // 大きく描き直した絵に合わせた（DECISIONS 605）。頭は data/heads.ts
    weakPoints: [{ x: 20, y: -97, w: 37, h: 30, label: '竜の頭' }],
    barrel: { pivotX: 54, pivotY: -21, length: 8 },
    ratings: { hp: 5, power: 5, mobility: 1, delay: 3 },
    delayTrait: '×0.90',
    projectile: 'orb',
    weaponNames: { normal: '炎の息', split: '火の雨', meteor: '竜星落とし' },
  },
  {
    id: 'cyclops',
    chassis: 'vulcan',
    monster: true,
    boss: true,
    rarity: 'SSR',
    roleClass: 'tank',
    name: '単眼の巨人',
    nameEn: 'CYCLOPS',
    role: 'ボス',
    description: '棘の棍棒を振るう一つ目の巨人。大岩を投げ、地面を叩き割り、雄叫びで手下を奮い立たせる。目が弱点。',
    maxHp: 5800,
    firepower: 1.3,
    armor: 0.9,
    craterMult: 1.3,
    moveRange: 0,
    moveSpeed: 0,
    climbMaxDeg: 0,
    delayMult: 0.9,
    initiative: 35,
    weapons: ['normal', 'quake', 'rally'],
    trait: { name: '剛腕', text: '直撃で受けるダメージ -15%。動かない' },
    directTakenMult: 0.85,
    jumpMult: 0,
    barrelStyle: 'club',
    hitbox: { w: 80, h: 93 }, // 大きく描き直した絵に合わせた（DECISIONS 605）。目は data/heads.ts
    weakPoints: [{ x: 0, y: -59, w: 12, h: 11, label: '目' }],
    barrel: { pivotX: 20, pivotY: -45, length: 8 },
    ratings: { hp: 5, power: 5, mobility: 1, delay: 3 },
    delayTrait: '×0.90',
    projectile: 'rock',
    weaponNames: { normal: '大岩投げ', quake: '大地叩き', rally: '雄叫び' },
  },
  {
    id: 'golem',
    chassis: 'vulcan',
    monster: true,
    boss: true,
    rarity: 'SSR',
    roleClass: 'tank',
    name: '水晶ゴーレム',
    nameEn: 'CRYSTAL GOLEM',
    role: 'ボス',
    description: '水晶が生えた岩の巨人。とても硬く、水晶の槍で地形ごと貫き、水晶の壁で身を守る。頭が弱点。',
    maxHp: 6200,
    firepower: 1.15,
    armor: 0.75,
    craterMult: 1.3,
    moveRange: 0,
    moveSpeed: 0,
    climbMaxDeg: 0,
    delayMult: 0.9,
    initiative: 35,
    weapons: ['normal', 'piercer', 'bulwark'],
    trait: { name: '岩の体', text: '受けるダメージ -25%・余波 -30%。動かない' },
    blastTakenMult: 0.7,
    jumpMult: 0,
    barrelStyle: 'club',
    hitbox: { w: 80, h: 87 }, // 大きく描き直した絵に合わせた（DECISIONS 605）。頭は data/heads.ts
    weakPoints: [{ x: -3, y: -53, w: 18, h: 13, label: '頭' }],
    barrel: { pivotX: 22, pivotY: -40, length: 8 },
    ratings: { hp: 5, power: 5, mobility: 1, delay: 3 },
    delayTrait: '×0.90',
    projectile: 'rock',
    weaponNames: { normal: '水晶弾', piercer: '水晶の槍', bulwark: '水晶の壁' },
  },
  {
    id: 'hydra',
    chassis: 'vulcan',
    monster: true,
    boss: true,
    perchIslands: true,
    rarity: 'SSR',
    roleClass: 'tank',
    name: 'ヒュドラ',
    nameEn: 'HYDRA',
    role: 'ボス',
    description: '三つ首の毒竜。毒の息と三方向に吐く毒液で一行を蝕み、傷はみるみる塞がる。首が弱点。',
    maxHp: 5000,
    firepower: 1.05,
    armor: 0.9,
    craterMult: 1.3,
    moveRange: 0,
    moveSpeed: 0,
    climbMaxDeg: 0,
    delayMult: 0.9,
    initiative: 35,
    weapons: ['normal', 'poison', 'split'],
    trait: { name: '再生', text: '自分の手番の始めに最大HPの3%回復。動かない' },
    regen: 0.03,
    
    jumpMult: 0,
    barrelStyle: 'talon',
    hitbox: { w: 147, h: 147 }, // 大きく描き直した絵に合わせた（DECISIONS 605）。首は data/heads.ts
    weakPoints: [
      { x: 13, y: -117, w: 27, h: 23, label: '首' },
      { x: 27, y: -93, w: 37, h: 20, label: '首' },
      { x: 23, y: -70, w: 37, h: 20, label: '首' },
    ],
    barrel: { pivotX: 55, pivotY: -70, length: 8 },
    ratings: { hp: 5, power: 5, mobility: 1, delay: 3 },
    delayTrait: '×0.90',
    projectile: 'orb',
    weaponNames: { normal: '毒牙', poison: '毒の息', split: '三首の毒液' },
  },
  variant('storm', {
    id: 'goblin_archer',
    monster: true,
    name: 'ゴブリン弓兵',
    nameEn: 'GOBLIN ARCHER',
    rarity: 'R',
    role: '射手',
    description: '小柄ですばしこいゴブリンの射手。粗末な矢をばら撒く。',
    maxHp: 1000,
    moveRange: 140,
    trait: { name: 'ずる賢い', text: '素早さが高い' },
    windScale: 1,
    barrelStyle: 'bow',
    hitbox: { w: 11, h: 18 },
    weakPoints: head(-3, -18),
    barrel: { pivotX: 4, pivotY: -9, length: 11 },
    projectile: 'arrow',
    weaponNames: { normal: '粗末な矢', split: '矢の雨', terrain: '爆薬矢' },
  }),
  variant('vulcan', {
    id: 'goblin_bomber',
    monster: true,
    name: 'ゴブリン爆弾兵',
    nameEn: 'GOBLIN BOMBER',
    rarity: 'R',
    role: '投てき',
    description: '火薬が大好きなゴブリン。大樽爆弾で地形ごと吹き飛ばす。',
    maxHp: 980,
    craterMult: 1.25,
    trait: { name: '火薬狂い', text: '破壊力 +25%・余波で受けるダメージ -12%' },
    barrelStyle: 'bomb',
    hitbox: { w: 12, h: 18 },
    weakPoints: head(-3, -18),
    barrel: { pivotX: 4, pivotY: -9, length: 10 },
    projectile: 'bomb',
    weaponNames: { normal: '火薬玉', howitzer: '大樽爆弾', terrain: '発破' },
  }),
  variant('vulcan', {
    id: 'orc_warrior',
    monster: true,
    name: 'オーク戦士',
    nameEn: 'ORC WARRIOR',
    rarity: 'R',
    role: '重戦士',
    description: '筋骨隆々のオーク。重い斧を投げつけ、大地を割る。打たれ強い。',
    maxHp: 1250,
    firepower: 1.05,
    blastTakenMult: 1,
    directTakenMult: 0.9,
    moveRange: 80,
    weapons: ['normal', 'quake', 'double'],
    trait: { name: 'タフネス', text: '直撃・弱点で受けるダメージ -10%' },
    barrelStyle: 'axe',
    hitbox: { w: 18, h: 27 },
    weakPoints: head(-2, -28),
    barrel: { pivotX: 6, pivotY: -14, length: 14 },
    projectile: 'axe',
    weaponNames: { normal: '投げ斧', quake: '大地割り', double: '二連斧' },
  }),
  variant('vulcan', {
    id: 'necromancer',
    monster: true,
    name: 'ネクロマンサー',
    nameEn: 'NECROMANCER',
    rarity: 'SR',
    role: '呪術・魔法',
    description: '髑髏の杖を携えたフードの死霊術師。呪いの髑髏を飛ばし、死霊の雷で近くの者を次々に打つ。瘴気は毒になる。',
    maxHp: 1050,
    firepower: 1.05,
    moveRange: 90,
    weapons: ['normal', 'thunder', 'poison'],
    trait: { name: '死霊術', text: '雷が近くの敵へ連鎖・瘴気で毒' },
    barrelStyle: 'darkstaff',
    hitbox: { w: 12, h: 24 },
    weakPoints: head(-3, -24),
    barrel: { pivotX: 5, pivotY: -13, length: 13 },
    projectile: 'orb',
    weaponNames: { normal: '呪いの髑髏', thunder: '死霊の雷', poison: '瘴気' },
  }),
  variant('medic', {
    id: 'goblin_shaman',
    monster: true,
    name: 'ゴブリン呪術師',
    nameEn: 'GOBLIN SHAMAN',
    rarity: 'R',
    description: '骨の杖を振るう呪術師。怪しい呪文で仲間の傷を癒す。',
    barrelStyle: 'totem',
    hitbox: { w: 11, h: 18 },
    weakPoints: head(-3, -18),
    barrel: { pivotX: 4, pivotY: -9, length: 12 },
    projectile: 'orb',
    weaponNames: { normal: '呪いの火', repair: '癒しの呪文', split: '呪弾' },
  }),
  variant('commander', {
    id: 'orc_chief',
    monster: true,
    name: 'オーク族長',
    nameEn: 'ORC CHIEF',
    rarity: 'SR',
    description: '角兜をかぶったオークの族長。雄叫びで群れを奮い立たせる。',
    maxHp: 1200,
    trait: { name: '族長の威厳', text: '手番開始時、周囲の仲間の攻撃 ×1.1' },
    barrelStyle: 'axe',
    hitbox: { w: 18, h: 28 },
    weakPoints: head(-2, -29),
    barrel: { pivotX: 6, pivotY: -14, length: 13 },
    projectile: 'axe',
    weaponNames: { normal: '投げ斧', rally: '雄叫び', split: '斧の雨' },
  }),
  // ── 新しい魔物（DECISIONS 163）：絵が届くまでは既存の魔物の絵を色違いで使う（manifest.json の tint） ──
  variant('vulcan', {
    // 有輝さん「骸骨戦士は復活させないでほしい」「起き上がりは基本廃止で」：不死（reviveOnce）をやめた（DECISIONS 656・670）
    id: 'skeleton_warrior', monster: true, name: '骸骨戦士', nameEn: 'SKELETON WARRIOR', rarity: 'R', role: '投擲・足止め',
    description: '古戦場から起き上がった骸骨の戦士。錆びた剣を投げつけ、骨の鎖で足を止める。',
    maxHp: 900, moveRange: 90, weapons: ['normal', 'double', 'snare'],
    trait: { name: '骨の戦士', text: '錆びた剣を投げ、骨の鎖で足を止める' },
    barrelStyle: 'axe', hitbox: { w: 12, h: 24 }, weakPoints: head(-3, -24), barrel: { pivotX: 5, pivotY: -12, length: 12 }, projectile: 'blade',
    weaponNames: { normal: '錆びた剣', double: '二連投げ', snare: '骨の鎖' },
  }),
  variant('storm', {
    id: 'harpy', monster: true, name: 'ハーピー', nameEn: 'HARPY', rarity: 'R', role: '飛行',
    description: '翼をもつ鳥の魔物。空を舞いながら鋭い羽根を降らせる。地形に関係なく飛び回る。',
    maxHp: 820, moveRange: 170, flying: true, hoverHeight: 36, weapons: ['normal', 'split', 'snare'],
    trait: { name: '飛行', text: '地形の上を飛び、落ちない' },
    barrelStyle: 'bow', hitbox: { w: 14, h: 18 }, weakPoints: head(-3, -18), barrel: { pivotX: 4, pivotY: -9, length: 10 }, projectile: 'feather',
    weaponNames: { normal: '羽根の矢', split: '羽根の雨', snare: '絡みつく羽根' },
  }),
  variant('phantom', {
    id: 'dark_elf_sniper', monster: true, name: '闇エルフの狙撃手', nameEn: 'DARK ELF SNIPER', rarity: 'SR', role: '狙撃',
    description: '闇に生きるエルフの射手。遠くからまっすぐな魔弾で狙い撃つ。高い所が好き。',
    maxHp: 900, firepower: 1.08, moveRange: 110, weapons: ['bullet', 'rail', 'hex_bullet'],
    trait: { name: '狙撃', text: '遠くからまっすぐな弾で狙う' },
    hitbox: { w: 11, h: 22 }, weakPoints: head(-3, -22), barrel: { pivotX: 4, pivotY: -11, length: 13 }, projectile: 'bullet',
    weaponNames: { bullet: '闇の魔弾', rail: '貫く闇', hex_bullet: '呪いの魔弾' },
  }),
  variant('vulcan', {
    id: 'troll', monster: true, name: 'トロル', nameEn: 'TROLL', rarity: 'R', role: '巨体・再生', roleClass: 'tank',
    description: '岩のような肌の大きなトロル。岩を投げつけ、傷はみるみる塞がる。のろいが打たれ強い。',
    maxHp: 1550, firepower: 1.0, moveRange: 60, regen: 0.08, directTakenMult: 0.9, weapons: ['normal', 'quake', 'howitzer'],
    trait: { name: '再生', text: '手番の始めに HP 8% 回復・直撃に強い' },
    barrelStyle: 'axe', hitbox: { w: 20, h: 30 }, weakPoints: head(-2, -31), barrel: { pivotX: 7, pivotY: -15, length: 14 }, projectile: 'rock',
    weaponNames: { normal: '投げ岩', quake: '地響き', howitzer: '大岩' },
  }),
  variant('guardian', {
    id: 'goblin_shield', monster: true, name: 'ゴブリン盾兵', nameEn: 'GOBLIN SHIELDBEARER', rarity: 'R', role: '盾', roleClass: 'tank',
    description: '大きな木の盾を背負ったゴブリン。そばの仲間をかばい、盾の陰から石を投げる。',
    maxHp: 1150, moveRange: 90, intercept: 120, auraGuard: { radius: 110, mult: 0.85 }, weapons: ['normal', 'split'],
    trait: { name: 'かばう', text: 'そばの仲間への攻撃を代わりに受ける・そばの仲間のダメージ -15%' },
    barrelStyle: 'axe', hitbox: { w: 13, h: 19 }, weakPoints: head(-3, -19), barrel: { pivotX: 4, pivotY: -9, length: 10 }, projectile: 'rock',
    weaponNames: { normal: '石つぶて', split: '石の雨' },
  }),
  // 群れの雑魚（DECISIONS 341）：速く走って噛みつく狼。絵は 2026-12-09 に届いた（DECISIONS 343）
  variant('vulcan', {
    id: 'wolf', monster: true, swarmOnly: true, name: '灰色狼', nameEn: 'GREY WOLF', rarity: 'R', role: '俊足',
    description: '群れで狩りをする灰色の狼。足が速く、すきを見て噛みついてくる。',
    maxHp: 600, moveRange: 200, weapons: ['normal'],
    trait: { name: '俊足', text: '走るのがとても速い' },
    barrelStyle: 'talon', hitbox: { w: 18, h: 14 }, weakPoints: head(-6, -14), barrel: { pivotX: 6, pivotY: -8, length: 8 }, projectile: 'blade',
    weaponNames: { normal: '噛みつき' },
  }),
  // 群れの雑魚（DECISIONS 345）：序盤のスライム。跳ねて進む。絵が届くまでは鬼火の精の絵を緑にして使う
  variant('vulcan', {
    id: 'slime', monster: true, swarmOnly: true, name: 'スライム', nameEn: 'SLIME', rarity: 'R', role: '雑魚',
    description: 'ぷるぷるした緑のかたまり。ぴょんぴょん跳ねて近づき、体当たりしてくる。',
    maxHp: 400, moveRange: 80, weapons: ['normal'],
    trait: { name: 'ぷるぷる', text: '跳ねて進む' },
    barrelStyle: 'club', hitbox: { w: 14, h: 12 }, weakPoints: head(-3, -12), barrel: { pivotX: 4, pivotY: -6, length: 6 }, projectile: 'orb',
    weaponNames: { normal: '体当たり' },
  }),
  // 群れの雑魚（DECISIONS 349）：大きなスライム。倒すと小さなスライム2匹に分かれる。絵はスライムを大きくして使う
  variant('vulcan', {
    id: 'king_slime', monster: true, swarmOnly: true, name: 'キングスライム', nameEn: 'KING SLIME', rarity: 'R', role: '分裂',
    description: 'スライムがたくさん集まった大きなかたまり。倒すと小さなスライムに分かれる。',
    maxHp: 900, moveRange: 80, weapons: ['normal'],
    trait: { name: '分裂', text: '倒すと小さなスライム2匹に分かれる' },
    barrelStyle: 'club', hitbox: { w: 24, h: 20 }, weakPoints: head(-5, -20), barrel: { pivotX: 6, pivotY: -10, length: 8 }, projectile: 'orb',
    weaponNames: { normal: 'のしかかり' },
  }),
  // 群れの雑魚（DECISIONS 349）：宝箱に化けた魔物。動かず攻撃もしないが、倒すと必ず良い装備を落とす。絵は DECISIONS 350
  variant('vulcan', {
    id: 'mimic', monster: true, swarmOnly: true, name: 'ミミック', nameEn: 'MIMIC', rarity: 'R', role: '宝箱',
    description: '宝箱に化けた魔物。じっとしているが、倒すと中から装備がこぼれ出る。',
    maxHp: 900, moveRange: 0, weapons: ['normal'],
    trait: { name: 'お宝', text: '倒すと必ず SR 以上の装備を落とす' },
    barrelStyle: 'club', hitbox: { w: 18, h: 16 }, weakPoints: head(-4, -16), barrel: { pivotX: 4, pivotY: -8, length: 6 }, projectile: 'orb',
    weaponNames: { normal: 'かみつき' },
  }),
  variant('medic', {
    id: 'wisp', monster: true, name: '鬼火の精', nameEn: 'WILL-O-WISP', rarity: 'SR', role: '呪い・支援', roleClass: 'support',
    description: '青白い炎の精。ふわふわ飛びながら呪いの火を放ち、そばの魔物を奮い立たせる。',
    maxHp: 760, moveRange: 150, flying: true, hoverHeight: 30, rallyAura: { radius: 150, attack: 1.15 }, weapons: ['normal', 'poison', 'repair'],
    trait: { name: '鬼火の励まし', text: '手番の始めに、そばの仲間の攻撃 ×1.15' },
    barrelStyle: 'totem', hitbox: { w: 12, h: 16 }, weakPoints: head(-3, -16), barrel: { pivotX: 4, pivotY: -8, length: 10 }, projectile: 'orb',
    weaponNames: { normal: '鬼火', poison: '呪いの炎', repair: '魂の灯' },
  }),
];

/**
 * 第四部「竜血の誓い」の新しい敵（DECISIONS 460）。強さ・わざ・当たり判定・特性は元の魔物をそのまま写し、
 * 名前・説明・わざの名前と見た目（manifest.json）だけを変える。ステージの難しさは置き換える前と同じ。
 */
function reskin(base: MonsterId, d: Pick<TankDef, 'name' | 'nameEn' | 'description'> & { id: MonsterId; weaponNames?: Record<string, string> }): TankDef {
  const b = MONSTERS.find((m) => m.id === base);
  if (!b) throw new Error(`reskin: ${base} がない`);
  return { ...b, ...d, storyOnly: true, weaponNames: { ...b.weaponNames, ...d.weaponNames } };
}
/** レア敵（DECISIONS 478）：紫晶竜の絵を小さく色違いにし、体と頭の当たりもその大きさに合わせる */
function rareLook(id: 'gem_lizard' | 'azure_lizard' | 'crystal_king', k: number, name: string, nameEn: string, description: string): TankDef {
  const base = reskin('dragon', { id, name, nameEn, description });
  return {
    ...base,
    boss: undefined,
    rarity: 'SR',
    role: 'レア',
    moveRange: 90,
    moveSpeed: 70,
    climbMaxDeg: 55,
    hitbox: { w: Math.round(113 * k), h: Math.round(99 * k) },
    weakPoints: [{ x: Math.round(20 * k), y: Math.round(-97 * k), w: Math.max(8, Math.round(37 * k)), h: Math.max(7, Math.round(30 * k)), label: '頭' }],
    barrel: { pivotX: Math.round(54 * k), pivotY: Math.round(-21 * k), length: 6 },
  };
}
MONSTERS.push(
  reskin('orc_warrior', {
    id: 'dragonblood_soldier', name: '竜血兵', nameEn: 'DRAGONBLOOD SOLDIER',
    description: '竜の血を飲まされた兵。腕や頬に紫の鱗が生え、赤い目で重い大剣を振るう。打たれ強い。',
    weaponNames: { normal: '大剣投げ', quake: '大地割り', double: '二連斬り' },
  }),
  reskin('troll', {
    id: 'earth_drake', name: '地竜', nameEn: 'EARTH DRAKE',
    description: '翼のない岩肌の竜。岩をくわえて投げつけ、傷はみるみる塞がる。のろいが打たれ強い。',
    weaponNames: { normal: '岩投げ', quake: '地響き', howitzer: '大岩' },
  }),
  reskin('harpy', {
    id: 'thunder_wyvern', name: '雷の子竜', nameEn: 'THUNDER WYVERN',
    description: '竜の谷に棲む青い子竜。空を舞いながら、鋭い鱗を吐きつける。地形に関係なく飛び回る。',
    weaponNames: { normal: '鱗の礫', split: '鱗の雨', snare: '絡みつく尾' },
  }),
  reskin('dark_elf_sniper', {
    id: 'dragon_hunter_archer', name: '竜狩りの射手', nameEn: 'DRAGON HUNTER ARCHER',
    description: 'ドラクスに雇われた竜狩り。重い弩で、返しのついた銛矢を遠くからまっすぐ撃ち込む。',
    weaponNames: { bullet: '銛矢', rail: '貫く銛', hex_bullet: '竜殺しの毒矢' },
  }),
  // 竜骨兵も起き上がらない（有輝さん「起き上がりは基本廃止で」。DECISIONS 670）
  reskin('skeleton_warrior', {
    id: 'dragonbone_warrior', name: '竜骨兵', nameEn: 'DRAGONBONE WARRIOR',
    description: '竜の墓場で起き上がった、竜の骨の戦士。牙の剣を投げつけ、骨の鎖で足を止める。',
    weaponNames: { normal: '牙の剣', double: '二連投げ', snare: '骨の鎖' },
  }),
  reskin('goblin_shaman', {
    id: 'dragonblood_shaman', name: '竜血の呪術師', nameEn: 'DRAGONBLOOD SHAMAN',
    description: '竜の血の薬を作る老いた呪術師。竜の頭骨の杖で呪いをかけ、仲間の傷を癒す。',
    weaponNames: { normal: '呪いの火', repair: '竜血の薬', split: '呪弾' },
  }),
  reskin('orc_chief', {
    id: 'dragonblood_chief', name: '竜血の族長', nameEn: 'DRAGONBLOOD CHIEF',
    description: '竜の血で全身が鱗に覆われた群れの長。雄叫びで竜血兵を奮い立たせる。',
    weaponNames: { normal: '大剣投げ', rally: '雄叫び', split: '刃の雨' },
  }),
  // 絵は元の魔物の色違い（manifest.json の tint）
  reskin('cyclops', {
    id: 'dragonblood_giant', name: '竜血の巨人', nameEn: 'DRAGONBLOOD GIANT',
    description: '竜の血を飲まされた一つ目の巨人。大岩を投げ、地面を叩き割り、雄叫びで手下を奮い立たせる。目が弱点。',
  }),
  reskin('hydra', {
    id: 'dragonblood_hydra', name: '竜血のヒュドラ', nameEn: 'DRAGONBLOOD HYDRA',
    description: '竜の血を飲まされた三つ首の毒竜。毒の息と三方向に吐く毒液で一行を蝕み、傷はみるみる塞がる。首が弱点。',
  }),
  reskin('wisp', {
    id: 'dragon_soulfire', name: '竜の魂火', nameEn: 'DRAGON SOULFIRE',
    description: '竜の墓場をさまよう赤紫の魂の火。呪いの火を放ち、そばの魔物を奮い立たせる。',
    weaponNames: { normal: '魂火', poison: '呪いの炎', repair: '竜の灯' },
  }),
);
MONSTERS.push(
  rareLook('gem_lizard', 0.33, '宝晶トカゲ', 'GEM LIZARD', '金色の宝晶の鱗をもつ小さな竜。硬い殻でほとんどの攻撃をはじき、すぐ逃げる。頭を射抜けば倒せる。倒すと経験の書がどっさり。'),
  rareLook('azure_lizard', 0.37, '蒼晶トカゲ', 'AZURE LIZARD', '青い宝晶の竜。宝晶トカゲより硬く、跳ね回ってすぐ逃げる。倒すと経験の書と強化石がどっさり。'),
  rareLook('crystal_king', 0.62, '晶王竜', 'CRYSTAL KING', '虹色に輝く宝晶の王。めったに姿を見せず、子分のトカゲを呼ぶ。倒すと英雄の書と輝石がどっさり。'),
);

/** キャラクターの表示・当たり判定の拡大率（ドット絵の情報量を増やすため 1.5 倍） */
export const UNIT_SIZE = 1.5;
function sized(d: TankDef): TankDef {
  const k = UNIT_SIZE;
  const r = (v: number) => Math.round(v * k);
  return {
    ...d,
    hitbox: { w: r(d.hitbox.w), h: r(d.hitbox.h) },
    weakPoints: d.weakPoints.map((w) => ({ ...w, x: r(w.x), y: r(w.y), w: r(w.w), h: r(w.h) })),
    barrel: { pivotX: r(d.barrel.pivotX), pivotY: r(d.barrel.pivotY), length: r(d.barrel.length) },
    hoverHeight: d.hoverHeight !== undefined ? Math.round(d.hoverHeight * 1.2) : undefined,
  };
}

// 並び順：基本3機体 → 派生機体 → 支援・特殊機（HANGAR・ガチャの表示順）
export const TANKS: Record<TankId, TankDef> = {
  // 7職業（騎士・弓使い・魔法使い・錬金術師・銃士・盗賊・聖職者。召喚士は廃止）
  ...Object.fromEntries(HEROES.map((h) => [h.id, h])),
  // ガチャ限定キャラ
  ...Object.fromEntries(LIMITED.map((h) => [h.id, h])),
  // 旧職業（互換のため残す）
  ...Object.fromEntries(
    [...VARIANTS.filter((v) => !HEROES.some((h) => h.id === v.id)), BASE.striker].map((v) => [v.id, { ...v, retired: true }]),
  ),
  ...Object.fromEntries(MONSTERS.map((m) => [m.id, m])),
} as Record<TankId, TankDef>;
// 防御力（DECISIONS 386）：防御力のあるものは被ダメージ倍率をそこから計算し、倍率で決めてあるもの（魔物・旧職業）は同じ硬さの防御力を持たせる
for (const id of Object.keys(TANKS) as TankId[]) {
  const d = TANKS[id];
  TANKS[id] = d.defense !== undefined ? { ...d, armor: defenseMult(d.defense) } : { ...d, defense: defenseFromMult(d.armor) };
}
// 廃止した職業（2026-11-29：召喚士。冥府の召喚士も同じ職業なので一緒に外す）。戦闘データ・絵は残す
// 2026-12-26：ネジはテオと見た目が似すぎるため廃止（DECISIONS 734）。持っていた分はテオへ
for (const id of ['commander', 'clock_tinker'] as TankId[]) TANKS[id] = { ...TANKS[id], retired: true };
// 抹消したキャラ（2026-12-02：イラストが古いタッチのもの）。召喚・編成には出ない。持っていた分は同じ職業の基本キャラへ。戦闘データ・絵は残す
// （描き直しが届いたキャラはここから外して復活。2026-12-02 に14体すべて描き直しが届き、全員復活したので今は空）
export const RETIRED_OLD_ART: TankId[] = [];
for (const id of RETIRED_OLD_ART) TANKS[id] = { ...TANKS[id], retired: true };
// 練り直し中のキャラ（2026-12-09・DECISIONS 359）：個性が薄いので一度外す。R と合格の6人（ジーク・マリオネッタ・ハルモニア・アネモネ・ボルカ・エルド）は残す。
// 練り直しが済んだキャラはここから外せば、召喚・図鑑・手持ちに戻る
// 2026-12-10（DECISIONS 388）：カイエン（背水）・リリィ（二度撃ち）を作り直して戻した
// 2026-12-11（DECISIONS 391）：セラフィナ（飛翔）・リーフェ（蔓の矢）を作り直して戻した
// 2026-12-10（DECISIONS 387）：作り直しが済んだ10体（フローラ・サクヤ・ミャオ・ガルド・フリージア・ノクト・ミアズマ・グレイヴ・ヴァルゼス・アストレア）を戻した
export const SHELVED: TankId[] = [
  'dusk_mage', 'moon_witch', 'shadow_assassin',
  'hood_sword', 'moon_huntress', 'time_alchemist', 'gold_alchemist', 'magic_marksman',
  'cannon_princess', 'acrobat', 'saint',
  // 初期26体の R は8体（DECISIONS 360）
  'rookie_guard', 'apprentice_mage',
];
/**
 * テオ・ロッテの作り直し（DECISIONS 396）。ほかの錬金術師・銃士は2人の定義を土台にしている（limited / filler）ので、
 * 土台は元のまま残し、本人だけをここで上書きする。
 */
TANKS.vulcan_titan = {
  ...TANKS.vulcan_titan,
  firepower: 1.6,
  role: '支援・弾の改造',
  description: '発明好きの錬金術師。改造薬を仲間に渡し、次の攻撃技を強化する。まっすぐ飛ぶ弾は分裂したり、敵を追いかけたりする。仲間の攻撃の「性質」を変える支援役。',
  weapons: ['normal', 'mod_scatter', 'mod_homing'],
  trait: { name: '弾の改造', text: '改造薬を浴びた仲間（自分以外）は、次に撃つ弾が作り変わる・分裂の改造薬は弾が3つに分かれる・追尾の改造薬は弾が敵へ曲がる・どちらも威力 ×1.25' },
  markOnHit: undefined,
  signature: 'mod_scatter',
  weaponNames: { normal: '薬瓶', mod_scatter: '分裂の改造薬', mod_homing: '追尾の改造薬' },
};
TANKS.phantom_mirage = {
  ...TANKS.phantom_mirage,
  firepower: 2.0,
  maxHp: 1350,
  initiative: 12,
  delayMult: 0.85,
  shotHitPad: 4,
  markOnHit: { bonus: 0.3 },
  role: '決闘',
  description: '長銃の名手。薄い壁を撃ち抜き、決闘の一弾を当てた敵の足を止める。相手への銃撃は2倍。相手は、ロッテ以外へのダメージが 0.35倍になる。強い敵を1体引き受けて仲間を守る。',
  weapons: ['bullet', 'duel_shot', 'rail'],
  trait: { name: '決闘', text: '決闘の一弾で移動を封じ、自分の手番3回のあいだ決闘・相手への一撃 ×2・相手からロッテ以外へは ×0.35・どの銃弾も命中で弱点の印を付け、仲間の次の一撃×1.3' },
  signature: 'duel_shot',
  weaponNames: { bullet: '銃撃', duel_shot: '決闘の一弾', rail: '狙撃' },
};
for (const id of SHELVED) TANKS[id] = { ...TANKS[id], shelved: true };
for (const id of Object.keys(TANKS) as TankId[]) TANKS[id] = sized(TANKS[id]);
// 頭の当たり（クリティカル）を絵の頭に合わせる。表は拡大後の座標なので sized の後（DECISIONS 474。表は data/heads.ts）
for (const id of Object.keys(TANKS) as TankId[]) {
  const head = HEAD_FIT[id];
  if (head) TANKS[id] = { ...TANKS[id], weakPoints: head.map((w) => ({ ...w })) };
}

/** 仲間にできる冒険者（ガチャ・編成） */
export const TANK_LIST: TankDef[] = Object.values(TANKS).filter((t) => !t.monster && !t.retired && !isArtisan(t.id));
/** 手に入る英雄（敵専用・練り直し中を除く。召喚・遠征の仲間・図鑑・お試しの全解放。DECISIONS 328・359） */
export const HERO_LIST: TankDef[] = TANK_LIST.filter((t) => !t.enemyOnly && !t.shelved);

// 守護タイプは近くの味方への攻撃を肩代わりする。セラフィナのみ広め。
export const GUARD_COVER_RADIUS = 85;
export const COVER_REDUCTION = 0.25;
for (const hero of HERO_LIST) {
  if (heroTypeOf(hero.id) !== 'guard') continue;
  hero.intercept = hero.id === 'seraph_knight' ? 110 : GUARD_COVER_RADIUS;
  delete hero.auraGuard;
  if (hero.trait.name === '守護') hero.trait = { ...hero.trait, text: '近くの仲間をかばう。貫通弾を止め、爆風は自分だけで受ける。' };
}
/** 敵専用のモンスター */
export const MONSTER_LIST: TankDef[] = MONSTERS.filter((m) => !m.swarmOnly).map((m) => TANKS[m.id]);
/** すべてのユニット（テクスチャ生成用） */
export const UNIT_LIST: TankDef[] = Object.values(TANKS);
/** 敵の主力（攻撃役）・支援役・飛行 */
export const ENEMY_ATTACKERS: TankDef[] = MONSTER_LIST.filter((m) => !m.boss && !m.storyOnly && (m.roleClass ?? 'attacker') === 'attacker');
export const ENEMY_SUPPORTS: TankDef[] = MONSTER_LIST.filter((m) => !m.boss && !m.storyOnly && (m.roleClass === 'support' || m.roleClass === 'tank'));
/** ボス（1体目が既定）。ボス戦ではこの中から1体 */
export const BOSSES: TankDef[] = MONSTER_LIST.filter((m) => m.boss && !m.storyOnly);
export const BOSS: TankDef = BOSSES[0];
/** 基本3機体（敵機・タイトル表示用） */
export const BASE_TANKS: TankDef[] = [TANKS.storm, TANKS.vulcan, TANKS.phantom];
/** 旧職業を引き継ぐ先（保存データの移行用） */
export const RETIRED_TO: Partial<Record<TankId, TankId>> = {
  storm_blaze: 'storm', storm_zenith: 'guardian', vulcan_meteor: 'vulcan', phantom_nocturne: 'phantom', striker: 'vulcan', commander: 'vulcan', clock_tinker: 'vulcan_titan',
  // 抹消したキャラ → もとの職業
  ...Object.fromEntries(RETIRED_OLD_ART.map((id) => [id, TANKS[id].base ?? id])),
};
/** 支援・特殊機（敵チームにも混ざる） */
export const SUPPORT_TANKS: TankDef[] = [TANKS.guardian, TANKS.medic, TANKS.commander, TANKS.striker];

/** 職業ごとの技の名前 */
export function weaponLabel(def: TankDef, id: WeaponId, fallback: string): string {
  return def.weaponNames?.[id] ?? fallback;
}

/** 共通のわざでも足元の場など英雄固有の使い方を案内する。 */
export function weaponDescription(def: TankDef, weapon: { id: WeaponId; description: string }): string {
  return skillText(def.id, weapon.id) ?? def.weaponDescriptions?.[weapon.id] ?? weapon.description;
}

/** 竜狩り（DECISIONS 479）の「大物」：ボスと、体の大きな魔物（当たり判定の面積がこの値以上。拡大後の画素） */
export const BIG_PREY_AREA = 1100;
export function isBigPrey(d: Pick<TankDef, 'boss' | 'monster' | 'hitbox'>): boolean {
  return !!d.boss || (!!d.monster && d.hitbox.w * d.hitbox.h >= BIG_PREY_AREA);
}
