import type { AwakenKind, LinkKind } from '../data/links';
import type { HitType } from '../combat/damage';
import type { BlessingId } from '../data/blessings';
import type { RelicId } from '../data/relics';
import type { DelayTable } from '../data/delays';
import type { HitTable } from '../data/hit';
import type { PilotId, PilotMods } from '../data/pilots';
import type { TankId } from '../data/tanks';
import type { WeaponId } from '../data/weapons';
import type { MobKind } from '../data/swarm';
import type { BossKitId } from '../data/storyBosses';
import type { TankBody } from '../physics/tankBody';

export type Difficulty = 'easy' | 'normal' | 'hard';
export type Controller = 'human' | 'ai' | 'dummy';
export type BattleMode = 'vsAi' | 'practice';

/** 弱めた魔物の連鎖（DECISIONS 436） */
export type MobLinkLevel = 'none' | 'easy' | 'normal';

export interface UnitSetup {
  tankId: TankId;
  team: number;
  controller: Controller;
  /** 与えるダメージの倍率（難易度による敵の手加減。既定1） */
  firepowerMult?: number;
  /** 最大HPの倍率（対戦の釣り合いの表。既定1。DECISIONS 352） */
  hpMult?: number;
  /** 頭に当てても一撃必殺にしない（ストーリーの敵の英雄。頭のダメージ倍率はそのまま。DECISIONS 346） */
  noExecute?: boolean;
  /** ストーリーの重要な敵のわざ（DECISIONS 476）：数値は変えず、わざを作り変える */
  bossKit?: BossKitId;
  bossStage?: string;
  /** 連鎖を弱める（ストーリーの雑魚の魔物。英雄とボスはそのまま。DECISIONS 434・436）：none＝連鎖なし、easy・normal＝その難しさの魔物の連鎖 */
  mobLink?: MobLinkLevel;
  /** 遠征：開始時のHP（最大HPに対する割合。省略時は満タン） */
  startHp?: number;
  /** 遠征：祝福（全員に効く強化） */
  blessings?: BlessingId[];
  /** 遠征：この仲間が持つ秘宝（DECISIONS 463） */
  relics?: RelicId[];
  /** 英雄レベル（最大HP +1%/Lv）とスキルレベル（わざごと 1〜5） */
  level?: number;
  skillLevels?: Partial<Record<WeaponId | 'passive', number>>;
  /** 英雄の星（1〜12。7以上は赤星。赤★2/4/6 でわざの性能が大きく上がる） */
  stars?: number;
  difficulty?: Difficulty;
  name: string;
  pilotId?: PilotId;
  tankLimitBreak?: number;
  pilotLimitBreak?: number;
  /** 装備の個体の効果（数値・追加効果込み） */
  gearMods?: PilotMods;
  /** 群れの雑魚（手番を持たない。DECISIONS 337） */
  mob?: MobKind;
  /** 雑魚の強さ（HP・攻撃の倍率。ストーリーの章で上がる） */
  mobScale?: number;
  /** 何番目の波で出てくるか（0＝始めから。前の波の敵が全滅したら次の波が出る） */
  wave?: number;
  /** 分かれて出てくる雑魚（キングスライムの子。DECISIONS 349）：親はこの並びの i + splitFrom 番目。親が倒れるまで出てこない */
  splitFrom?: number;
  /** 出撃位置のx（ストーリーのステージの作り。DECISIONS 426）。省略は自動 */
  x?: number;
  /** その場から動かない（砦・屋根の下・浮島にこもる敵。DECISIONS 426） */
  hold?: boolean;
  /** このyより下の地面に立つ（屋根や砦の中に置く。省略は一番上の地面） */
  dropFrom?: number;
}

export interface BattleSetup {
  seed: number;
  stageId: string;
  mode: BattleMode;
  units: UnitSetup[];
  delays?: Partial<DelayTable>;
  hit?: Partial<HitTable>;
  /** ステージの横幅倍率（チーム戦・混戦で広くする）。既定1 */
  stageScale?: number;
  /** リアルタイム戦闘（全員が同時に動く。わざはクールタイム制） */
  realtime?: boolean;
  /** セミリアルタイム（ATB）：ターン制の手番を、時間で溜まる行動ゲージで回す。味方の手番中は時間が止まる（DECISIONS 228） */
  atb?: boolean;
  /** 最初の手番は必ず味方（ストーリー。DECISIONS 324）：敵の最初の手番を、いちばん早い味方より後ろへずらす */
  playerFirst?: boolean;
  /** ストーリーのステージの作り（DECISIONS 426）：戦場に足す屋根・壁・砦・浮島。足すと配置は毎回同じ（左右反転もしない） */
  field?: FieldPiece[];
  /** 風を固定する（強い風が吹きっぱなし。DECISIONS 426） */
  wind?: number;
  /** 戦場の仕掛け（樽・崩れる岩棚・結晶の壁・突風の帯・回復の泉・動く浮島・落雷の塔。DECISIONS 477） */
  props?: PropSetup[];
  /** 混戦（DECISIONS 495）：陣営ごとの生き残り戦。全滅した順に順位を付け、自分の陣営が全滅するか最後の1陣営になったら終わる */
  ffa?: boolean;
  /** 混戦の手番の上限：この手番数に達したら、残った陣営を残りHPの割合で順位付けして終わる */
  ffaTurns?: number;
  /** 混戦の陣取り（DECISIONS 496）：拠点の奪い合い。ffa と一緒に使う。倒れても戻り、手番の上限で点の多い順 */
  conquest?: boolean;
}

/** 戦場の仕掛けの種類（DECISIONS 477） */
export type PropKind = 'barrel' | 'ledge' | 'mirror' | 'gust' | 'spring' | 'drift' | 'tower';
/** 戦場の仕掛けを置く所：at は戦場の横幅に対する割合（0〜1）。高さは地面から決める。dir は突風の向き */
export interface PropSetup {
  kind: PropKind;
  at: number;
  dir?: 1 | -1;
}

/** ストーリーのステージに足す地形（DECISIONS 426）。y は field を組み立てるときに地面の高さから決める */
export type FieldPiece = { kind: 'slab'; x: number; y: number; w: number; h: number; material: 'rock' | 'dirt' | 'wood' } | { kind: 'island'; x: number; y: number; w: number; h: number };

export interface UnitStats {
  damageDealt: number;
  /** 連鎖させた回数（自分の弾が味方を通り抜けて効果が乗った） */
  links: number;
  damageTaken: number;
  shots: number;
  hits: number;
  perfectHits: number;
  terrainDestroyed: number;
  kills: number;
}

export interface TankState extends TankBody {
  /** 群れの雑魚（DECISIONS 337）：殴りの残り秒・歩けていない秒 */
  mob?: { kind: MobKind; cd: number; stuck: number; hop?: number; /** 飛ぶ雑魚：ふさがれて抜け出す向き（DECISIONS 354） */ esc?: -1 | 1 };
  /** 骸骨戦士・骸骨兵：このターン（battle.turn）になったら起き上がる（倒れている間） */
  reviveTurn?: number;
  /** 陣取り：この手番になったら出撃位置へ戻る（DECISIONS 496） */
  backTurn?: number;
  /** 連鎖を弱める（DECISIONS 434・436） */
  mobLink?: MobLinkLevel;
  /** まだ出てきていない波の敵（alive=false のまま待つ） */
  wave?: number;
  dormant?: boolean;
  /** 分かれて出てくる雑魚の親（tanks の番号。DECISIONS 349）。親が倒れるまで dormant のまま */
  splitParent?: number;
  /** 不死（reviveOnce）を使った */
  revivedOnce?: boolean;
  /** その場から動かない（ストーリーのこもる敵。DECISIONS 426） */
  hold?: boolean;
  /** 背水（lastStand）で HP1 で耐えた */
  enduredOnce?: boolean;
  /** 不死の聖域（DECISIONS 480）：聖域の中で倒れる一撃を耐えた（1戦に1回） */
  sanctuarySaved?: boolean;
  /** 不死の加護（DECISIONS 480）：かけたセラフィナのID。倒れる一撃を1回耐えるまで残る */
  undyingBy?: number;
  /** 飛翔（DECISIONS 391）：今の空中で羽ばたいた回数・最後に立っていた所 */
  flaps?: number;
  lastGroundX?: number;
  /** 弾の改造（テオ。DECISIONS 396）：次に撃つ弾に乗る連鎖の効果 */
  ammoMod?: { parts: { kind: import('../data/links').LinkKind; value: number }[]; sourceId: number };
  /** レア敵（DECISIONS 478）：逃げるまでの味方の手番の残り。逃げたら fled */
  rareLeft?: number;
  fled?: boolean;
  /** 命の灯火（イグニス。DECISIONS 480）：2回の組の2回目を待っている */
  twinSecond?: boolean;
  /** 隊長の旗（DECISIONS 480）：もらった「もう1回」の手番の最中。終わったら本来の順番（この時刻）に戻す */
  flagRestore?: number;
  /** 軍旗の号令（DECISIONS 480）：この手番の終わりの「もう1回」を広げる（人数・攻撃の倍率） */
  bannerCall?: { count: number; attack: number };
  /** 燃え上がる命（DECISIONS 480）：残りの攻撃の回数のあいだ、与えたダメージのこの割合を回復 */
  flameDrain?: number;
  /** 燃え上がる命の最中（見た目の炎のオーラ用。強化が切れたら消える。DECISIONS 480） */
  flameAura?: boolean;
  /** 磁力の印（マグナ。DECISIONS 480）：自分の手番 N 回のあいだ */
  magnet?: number;
  /** 大輪の真（DECISIONS 480）：この手番の終わりに、次の手番をこれだけ早める */
  selfHaste?: number;
  /** 決闘（ロッテ。DECISIONS 396）：相手・本人か（lead）・残りの手番・倍率 */
  duel?: { withId: number; lead: boolean; turns: number; mult: number; others: number };
  id: number;
  defId: TankId;
  pilotId?: PilotId;
  team: number;
  name: string;
  controller: Controller;
  difficulty?: Difficulty;
  facing: 1 | -1;
  angle: number;
  power: number;
  weaponId: WeaponId;
  hp: number;
  maxHp: number;
  alive: boolean;
  deathCause?: 'hp' | 'fall';
  /** リアルタイム：落ちてから戻ってくるまでの残り秒数（0 より大きい間は戻ってくる途中） */
  respawnIn?: number;
  /** ATB：落ちたキャラの手番1回ぶんの時間（戻るまでの残りを「あと何ターン」で見せる。DECISIONS 381） */
  respawnTurnSec?: number;
  /** 出撃位置 x（落ちた後に戻ってくる所） */
  homeX?: number;
  /** ATB：いまの行動ゲージが溜まり始めた時刻（ゲージ＝(時計−これ)/(nextTime−これ)） */
  gaugeFrom?: number;
  nextTime: number;
  lastActSeq: number;
  moveUsed: number;
  /** この手番に攻撃・スキルで使ったスタミナ（DECISIONS 407。歩いた分は moveUsed から計算） */
  actSpent?: number;
  stats: UnitStats;
  /** 攻撃力の一時強化（鼓舞・号令）：残り actions 回の射撃まで attack 倍 */
  buff?: { attack: number; actions: number };
  /** 師の教えの半径拡大は次の1回だけ。ほかの攻撃力上昇の持続とは別。 */
  taughtBlast?: number;
  rekindleLoss?: number;
  /** 敵についた花の種の数（混戦では陣営ごとに管理） */
  flowerSeeds?: Record<number, number>;
  wingBy?: number;
  wakeSeed?: boolean;
  /** 毒（残り手番数・1回のダメージ） */
  poison?: { turns: number; damage: number; sourceId: number; burn?: boolean };
  // ── キャラ固有スキルの状態（docs/CHARACTER_PLAN.md） ──
  /** 移動封じ：次の自分の手番で歩けない（その手番の間は rootedTurn） */
  rooted?: boolean;
  rootedTurn?: boolean;
  /** 守りの羽：次に受ける一撃の倍率（0.5 で半分） */
  ward?: number;
  /** 脆弱：次に受ける一撃（誰からでも）が (1+vuln) 倍 */
  vuln?: number;
  /** 影分身：次に受ける一撃を無効にする */
  decoy?: boolean;
  /** 眠り：次の自分の手番を飛ばす（攻撃を受けると起きる） */
  asleep?: boolean;
  /** 眠らせた人（子守歌の倍率用。DECISIONS 462） */
  sleptBy?: number;
  /** スロウと一緒に付く凍結。 */
  frozen?: boolean;
  sleepSkip?: boolean;
  /** 花の再生：turns 回の手番の始めに最大HPの pct 回復 */
  regenBuff?: { turns: number; pct: number };
  /** 月の満ち欠けの段（0〜max）と、大技を撃ったので次の手番で戻す印 */
  moon?: number;
  moonReset?: boolean;
  /** 竜騎の跳躍：跳んだので、着地で衝撃を出す */
  shockArmed?: boolean;
  /** 弱点の印（錬金術師）：印を付けた本人以外の味方の次の一撃が (1+bonus) 倍。付けた本人の次の手番で消える */
  mark?: { bonus: number; sourceId: number; team: number; uses?: number };
  /** 魂の刻印（ヴァルゼス。DECISIONS 377）：刻んだ本人の手番 turnsLeft 回のあいだ。倒れると影の兵になる */
  soulMark?: { sourceId: number; turnsLeft: number };
  /** 星門（DECISIONS 380）：1つ目の門を開いて、2つ目を待っている門の番号 */
  gatePending?: number;
  /** 星門：いま出てきた門（"番号:a|b"）。その門から離れるまで入り直さない */
  gateLock?: string;
  /** 溜め魔法の段 */
  charge?: number;
  /** 復活の祈りを使った（1戦に1回） */
  reviveUsed?: boolean;
  /** 軽業：フックで着いた直後（次の刺突が強い） */
  hookStrikeReady?: boolean;
  /** その手番に跳び掛かった回数（ミャオの後衛狩りは手番の最初だけ。DECISIONS 687） */
  leapsThisTurn?: number;
  /** 影渡りで蓄えた次の斬撃の倍率。移動や待機では消費しない */
  smokeBoost?: number;
  /** 直前の射撃（HUDの前回マーカー用） */
  lastShot?: { angle: number; power: number };
  /** リアルタイム：移動入力（-1/0/1） */
  moveDir?: -1 | 0 | 1;
  /** リアルタイム：わざごとの残りクールタイム（秒） */
  cooldowns?: Partial<Record<WeaponId, number>>;
  /** ターン制：わざのクールダウン（あと何回の自分の手番で使えるようになるか） */
  turnCd?: Partial<Record<WeaponId, number>>;
  /** 伝説の装備：続けて頭に当てた数（連続ヘッドショット）と、撃ったがまだ当たっていないか（DECISIONS 316） */
  headStreak?: number;
  streakPending?: boolean;
  /** 最後に撃ったわざ（AI が同じわざばかり使わないため。DECISIONS 258） */
  lastWeaponId?: WeaponId;
  /** フックの残りクールタイム（秒、リアルタイム） */
  hookCd?: number;
  /** フックで引き寄せられている先 */
  /** フック：刺さった点（ax, ay）。path があれば、刺さったあと縁を回って上の面へよじ登る途中（足の位置の通り道。DECISIONS 672） */
  hook?: { ax: number; ay: number; dir?: -1 | 1; down?: boolean; path?: { x: number; y: number }[] } | null;
  /** 動けない残り時間（秒、リアルタイム） */
  stun?: number;
  /** スロウ：行動ゲージの溜まり（リアルタイムはクールタイムの戻りと歩く速さ）が rate だけ遅い。ターン制は残り turns 回の待ち時間、リアルタイムは残り sec 秒（DECISIONS 261） */
  slow?: { rate: number; turns: number; sec: number };
  /** 毒・祈り・号令の間隔タイマー（秒、リアルタイム） */
  pulse?: number;
  /** 特攻で飛んでいる間：もう当てた敵のID（null は特攻中でない） */
  charging?: number[] | null;
  /** 盾を構えている（ターン制：次の自分の手番まで＝1、リアルタイム：残り秒） */
  guarding?: number;
  /** 反撃の構え：構えている間に攻撃してきた敵へ、受けたダメージのこの割合を返す */
  counter?: number;
  /** 盾（黄金の盾）：残りの肩代わり量と、消えるまでの自分の手番数 */
  shield?: number;
  shieldTurns?: number;
  /** 特攻に使ったわざ・着地後に身を隠すか */
  chargeWeapon?: WeaponId;
  chargeHide?: boolean;
  /** 身を隠している（闇討ちの後。攻撃を受けない。ターン制：次の自分の手番まで＝1、リアルタイム：残り秒） */
  hidden?: number;
  /** ターン制：この手番で闇討ちを使った */
  hiddenUsed?: boolean;
  /** DECISIONS 431：羽を斬られた（肩代わり・羽ばたき不可） */
  wingCut?: number;
  /** DECISIONS 431：回復を受けない */
  healBlock?: number;
  /** DECISIONS 431：頭の守り（一撃必殺を受けない） */
  headWard?: number;
  /** この手番にもう刺突を使った（刺突は1手番に1回。DECISIONS 285） */
  stabUsed?: boolean;
  /** 跳び掛かりを始めた高さ（猫の着地） */
  leapFromY?: number;
  /** 特攻を始めた位置（紅蓮の剣閃の火の道。DECISIONS 378） */
  leapFromX?: number;
  /** 逆鱗で溜めたダメージ（次に当てた攻撃に上乗せ） */
  wrath?: number;
  /** 獲物の印（ノクト）：獲物にした敵 */
  preyId?: number;
  /** 使い切った攻撃強化を消すティック（リアルタイム） */
  buffUntil?: number;
  /** リアルタイム：手番で数える状態の残り秒（DECISIONS 211） */
  rtLeft?: Partial<Record<'root' | 'sleep' | 'vuln' | 'ward' | 'mark' | 'decoy' | 'shield', number>>;
  /** リアルタイム：押している間だけ続く構え（わざと構え始めた tick） */
  guardHold?: { weaponId: WeaponId; since: number } | null;
  /** リアルタイム：最後に撃った tick（溜め魔法）・最後に歩いた tick と、集中して放ったか（狩人） */
  lastFireTick?: number;
  lastMoveTick?: number;
  focusShot?: boolean;
}

export type BattleCommand =
  | { type: 'aim'; angle: number }
  | { type: 'power'; power: number }
  | { type: 'weapon'; weaponId: WeaponId }
  | { type: 'face'; facing: 1 | -1 }
  | { type: 'move'; dir: -1 | 0 | 1 }
  /** ジャンプ。dir・power を付けると向き（-1/0/1）と強さ（0〜100）を指定（右のパッドで狙う）。無ければ移動入力の向き・全力 */
  | { type: 'jump'; dir?: -1 | 0 | 1; power?: number }
  | { type: 'fire' }
  /** リアルタイム：押している間だけ続くわざ（構え）を離した */
  | { type: 'release' }
  | { type: 'endTurn' }
  /** フック付きロープ：(x, y) の方向へ撃つ */
  | { type: 'hook'; x: number; y: number };

export interface RecordedCommand {
  tick: number;
  unitId: number;
  cmd: BattleCommand;
}

/** charging：ATB で全員のゲージが溜まっている間（誰も動いていない。時計だけが進む） */
export type Phase = 'aiming' | 'flight' | 'settling' | 'live' | 'charging' | 'over';
export type BattleResult = 'victory' | 'defeat';

/** ターンの始めに働く効果の種類（DECISIONS 282） */
export type TurnEffectKind = 'keg' | 'sanctuary' | 'healZone' | 'fireZone' | 'frostZone' | 'poison' | 'bloom' | 'regen' | 'rally';

export type BattleEvent =
  | { type: 'bossStrike'; tick: number; unitId: number; stage: string; x: number; y: number }
  | { type: 'skillUsed'; tick: number; unitId: number; weaponId: WeaponId }
  | { type: 'turnStart'; tick: number; unitId: number; wind: number; turn: number }
  | {
      type: 'fire';
      tick: number;
      unitId: number;
      weaponId: WeaponId;
      x: number;
      y: number;
      angle: number;
      power: number;
      facing: 1 | -1;
    }
  | { type: 'projectileSpawn'; tick: number; projId: number; parentId?: number; x: number; y: number; weaponId: WeaponId; generation: number }
  | { type: 'split'; tick: number; projId: number; x: number; y: number; weaponId: WeaponId }
  | {
      type: 'explosion';
      tick: number;
      projId: number;
      ownerId: number;
      x: number;
      y: number;
      weaponId: WeaponId;
      generation: number;
      blastRadius: number;
      craterRadius: number;
      removed: number;
      removedByMaterial: number[];
      directTankId?: number;
    }
  /** spent：真っ直ぐな弾が届く距離まで飛んで消えた（DECISIONS 503） */
  | { type: 'projectileLost'; tick: number; projId: number; x: number; y: number; spent?: boolean }
  /** 爆薬樽：置いた（placed）／爆発した（blown） */
  /**
   * ターンの始めに働く効果の合図（DECISIONS 282）。この後に続く出来事（ダメージ・回復など）が、その効果の結果。
   * 画面ではこれを区切りに、1つずつ「寄る → 名前 → 演出 → 数字」の順に見せる（ターン制のみ）。
   * unitId は効果を受ける者（樽・聖域・号令は使った本人）、sourceId は効果を出した者。
   */
  | { type: 'turnEffect'; tick: number; kind: TurnEffectKind; unitId: number; sourceId: number; x: number; y: number }
  | { type: 'keg'; tick: number; id: number; x: number; y: number; ownerId: number; state: 'placed' | 'blown' }
  /** 戦場の仕掛け（DECISIONS 477）：置いた・爆発・崩れた・動いた・雷の予告・落雷・回復・跳ね返した */
  | { type: 'prop'; tick: number; id: number; kind: PropKind; x: number; y: number; w: number; h: number; state: 'placed' | 'blown' | 'crumble' | 'move' | 'warn' | 'strike' | 'heal' | 'reflect'; dir?: number; value?: number }
  /** からくり砲台（DECISIONS 195）：置いた／撃った（tx,ty＝狙った所）／爆風を受けた（hp＝残り）／消えた */
  | { type: 'turret'; tick: number; id: number; ownerId: number; x: number; y: number; state: 'placed' | 'shot' | 'hit' | 'gone' | 'tuned'; tx?: number; ty?: number; hp?: number; maxHp?: number; kind?: 'cannon' | 'soldier' | 'knight' | 'shadow'; src?: string; srcUnit?: number; /** 本物の弾を撃った（飛んで当たる。DECISIONS 441） */ aimed?: boolean }
  /** 復活の祈りで倒れた仲間が起きた */
  | { type: 'revive'; tick: number; unitId: number; sourceId: number; hp: number; x: number; y: number }
  | { type: 'heal'; tick: number; unitId: number; sourceId: number; regen?: boolean; amount: number; hpAfter: number; x: number; y: number }
  | { type: 'buff'; tick: number; unitId: number; sourceId: number; attack: number; actions: number }
  | { type: 'wall'; tick: number; x: number; y: number; w: number; h: number; cells: number }
  | { type: 'jump'; tick: number; unitId: number; x: number; y: number; facing: 1 | -1 }
  /** 剣士：跳躍・斬撃（hits は斬った相手の数） */
  | { type: 'leap'; tick: number; unitId: number; x: number; y: number; facing: 1 | -1 }
  | { type: 'guard'; tick: number; unitId: number; x: number; y: number }
  | { type: 'hide'; tick: number; unitId: number; x: number; y: number; reveal?: boolean }
  | { type: 'intercept'; tick: number; fromX: number; unitId: number; guardId: number; x: number; y: number; saved?: number }
  | { type: 'island'; tick: number; x: number; y: number; w: number; cells: number }
  | { type: 'iai'; tick: number; unitId: number; weaponId: WeaponId; fromX: number; fromY: number; x: number; y: number; targets: { x: number; y: number }[] }
  | { type: 'smoke'; tick: number; unitId: number; fromX: number; fromY: number; x: number; y: number; boost?: number; target?: { x: number; y: number } }
  | { type: 'slash'; tick: number; unitId: number; weaponId: WeaponId; x: number; y: number; facing: 1 | -1; hits: number; backstabs: number }
  | { type: 'land'; tick: number; unitId: number; x: number; y: number; impact: number }
  | { type: 'bounce'; tick: number; projId: number; x: number; y: number; weaponId: WeaponId }
  | { type: 'chain'; tick: number; sourceId: number; targetId: number; x: number; y: number; tx: number; ty: number }
  | { type: 'hook'; tick: number; unitId: number; x: number; y: number; ax: number; ay: number; hit: boolean }
  | { type: 'status'; tick: number; unitId: number; sourceId: number; kind: 'poison' | 'snare' | 'mark' | 'haste' | 'dice' | 'charge' | 'thrown' | 'selfDestruct' | 'burn' | 'root' | 'vuln' | 'sleep' | 'wake' | 'ward' | 'decoy' | 'regen' | 'cleanse' | 'shield' | 'counter' | 'swap' | 'blink' | 'drain' | 'chill' | 'encore' | 'guardEnd' | 'cdCut' | 'streak' | 'split' | 'shieldBlock' | 'freeze' | 'purge' | 'purgeHit' | 'catDrop' | 'wrath' | 'prey' | 'soulMark' | 'shadowRise' | 'wrathBurst' | 'rescue' | 'endure' | 'flight' | 'ammoMod' | 'ammoUsed' | 'duel' | 'duelEnd' | 'react' | 'flee' | 'twin' | 'flag' | 'lifeFlame' | 'crowd' | 'magnet' | 'banner' | 'magnetCrush' | 'rekindle'; value: number; x: number; y: number }
  /** 残る場（火の海・桜の結界・吹雪）：置いた／消えた */
  | { type: 'gate'; tick: number; id: number; ownerId: number; state: 'opened' | 'linked' | 'gone' | 'pass'; ax: number; ay: number; bx?: number; by?: number; turns: number; unitId?: number }
  | { type: 'zone'; tick: number; id: number; ownerId: number; kind: 'fire' | 'heal' | 'frost' | 'ice' | 'miasma' | 'magnet'; x: number; y: number; radius: number; turns: number; state: 'placed' | 'gone' | 'move' }
  /** 押すだけの固有スキルの場（月夜・雷雲・聖域）。pulse＝手番の始めに効いた（points＝雷が落ちた所） */
  | { type: 'field'; tick: number; id: number; ownerId: number; kind: 'night' | 'storm' | 'sanctuary'; x: number; y: number; radius: number; turns: number; state: 'placed' | 'pulse' | 'gone'; points?: { x: number; y: number }[] }
  /** 連鎖：弾が味方（unitId）を通り抜け、その味方の効果が乗った（count＝この弾の何人目か） */
  | { type: 'link'; tick: number; projId: number; unitId: number; sourceId: number; x: number; y: number; name: string; kind: LinkKind; count: number }
  /** 覚醒（SSR の連鎖）：着弾の瞬間に戦場が変わった。unitId＝覚醒した SSR、sourceId＝撃った人、points＝効果が起きた場所 */
  | { type: 'awaken'; tick: number; unitId: number; sourceId: number; kind: AwakenKind; name: string; color: number; x: number; y: number; points: { x: number; y: number }[] }
  | { type: 'damage'; tick: number; unitId: number; sourceId: number; amount: number; hitType: HitType; x: number; y: number; hpAfter: number; range?: number; linkedBy?: readonly number[] }
  | { type: 'destroyed'; tick: number; unitId: number; cause: 'hp' | 'fall'; x: number; y: number }
  | { type: 'turnEnd'; tick: number; unitId: number; delay: number; nextTime: number; fired: boolean }
  /** 群れ：次の波が出てきた（wave は 1 から。waves は全部の波の数） */
  | { type: 'wave'; tick: number; wave: number; waves: number }
  /** 群れの雑魚が殴った */
  | { type: 'mobHit'; tick: number; unitId: number; targetId: number; amount: number; x: number; y: number }
  /** 弓兵の矢（見た目だけ。ダメージは別の damage で入る。DECISIONS 349） */
  | { type: 'mobShot'; tick: number; unitId: number; targetId: number; x: number; y: number; tx: number; ty: number }
  | { type: 'battleEnd'; tick: number; result: BattleResult; placements?: Record<number, number> }
  /** 陣取り：拠点の持ち主が変わった（DECISIONS 496） */
  | { type: 'baseCaptured'; tick: number; base: number; team: number; prev: number | null; x: number; y: number };
