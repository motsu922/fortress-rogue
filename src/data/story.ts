/**
 * ストーリーモード：章とステージ、戦闘の前後の会話（データ駆動。本文はここを書き換えるだけで差し替えられる）。DECISIONS 176。
 * 第一部（1〜3章）・第二部（4〜6章）・第三部（7〜9章）・第四部（10〜12章、主人公はカイエン）。主人公の一行は はじめの3人（弓使い・騎士・聖職者）。魔法使いは 1-2 の後で仲間に加わる（DECISIONS 244）。会話の話し手は キャラID（一枚絵があれば出す）か 'narr'（語り）。
 */
import type { Difficulty } from '../core/types';
import type { StoryFace } from './portraits';
import type { TankId } from './tanks';
import { STORY_INTERLUDES } from './storyInterludes';
import { STAGE_DESIGN, STORY_GOAL_MULT, STORY_GOALS, type StageDesign } from './storyDesign';
import { TANKS } from './tanks';

export type Speaker = TankId | 'narr';
export interface StoryLine {
  who: Speaker;
  text: string;
  /** 一枚絵を右に出す（敵・相手側） */
  right?: boolean;
  /** 名前の表示を変える（「？？？」など） */
  name?: string;
  /** 会話用の立ち絵をキャラの絵より優先する（DECISIONS 432・613） */
  face?: StoryFace;
  /** この行から後ろに一枚絵の背景を出す（'none' で消す）。public/story/<id>.webp。DECISIONS 178 */
  cg?: StoryArt | 'none';
}

/** ストーリーの一枚絵（章の扉絵・出来事の絵） */
export type StoryArt = 'ch1' | 'ch2' | 'ch3' | 'ev_shatter' | 'ev_hydra' | 'ev_skyway' | 'ev_ending' | 'ch4' | 'ch5' | 'ch6' | 'ev_starspring' | 'ev_shadowdragon' | 'ev_ending2' | 'ch7' | 'ch8' | 'ch9' | 'ev_gate' | 'ev_flowers' | 'ev_ending3' | 'ch10' | 'ch11' | 'ev_ending4' | 'ch12';
export const STORY_ART: readonly StoryArt[] = ['ch1', 'ch2', 'ch3', 'ev_shatter', 'ev_hydra', 'ev_skyway', 'ev_ending', 'ch4', 'ch5', 'ch6', 'ev_starspring', 'ev_shadowdragon', 'ev_ending2', 'ch7', 'ch8', 'ch9', 'ev_gate', 'ev_flowers', 'ev_ending3', 'ch10', 'ch11', 'ev_ending4', 'ch12'];
export interface StoryEnemy {
  id: TankId;
  /** 英雄（ライバル）のときのレベルと星 */
  level?: number;
  stars?: number;
}
export interface StoryStage {
  id: string;
  /** 章の中の番号（1〜） */
  no: number;
  name: string;
  /** 戦場（stages.ts の id） */
  stageId: string;
  difficulty: Difficulty;
  enemies: StoryEnemy[];
  /** ★3：このターン数以内に勝つ */
  turnGoal: number;
  /** 章のボス（報酬が多い） */
  boss?: boolean;
  /** 初めてクリアしたときに仲間に加わるキャラ（まだ持っていなければ1体もらえる。DECISIONS 244） */
  joins?: TankId;
  /** 攻略のかぎ・地形・敵の並び（DECISIONS 426、storyDesign.ts） */
  design?: StageDesign;
  before: StoryLine[];
  after: StoryLine[];
}
export interface StoryChapter {
  id: number;
  /** 第何部か（1 から。3章ずつ） */
  part?: number;
  title: string;
  subtitle: string;
  /** 章の扉絵（無ければふつうの背景） */
  art?: StoryArt;
  stages: StoryStage[];
}

/** 報酬（ダイヤは初めてのクリアと初めての★3で1回ずつ） */
export const STORY_REWARD = {
  firstClear: 150,
  firstClearBoss: 500,
  threeStars: 100,
};

const A: TankId = 'storm'; // 弓使い
const K: TankId = 'guardian'; // 騎士
const M: TankId = 'vulcan'; // 魔法使い（1-2 の後で仲間に）
const C: TankId = 'medic'; // 聖職者
// 第四部（10〜12章）の一行（DECISIONS 459）
const KA: TankId = 'crimson_sword'; // カイエン（主人公）
const LI: TankId = 'elf_archer'; // リーフェ
const GA: TankId = 'dragonblood'; // ガルド
const FR: TankId = 'frost_witch'; // フリージア（10-3 の後で仲間に）
const DX: TankId = 'drax'; // 竜狩り ドラクス（敵）
const DRAGON_VOICE = '老竜の声'; // 竜の墓場の古い竜の魂。声だけ（絵なし）

export const STORY: StoryChapter[] = [
  {
    id: 1,
    part: 1,
    art: 'ch1',
    title: '第1章 砕けた紋章',
    subtitle: 'はじまりの草原から、魔物があふれ出す',
    stages: [
      {
        id: '1-1', no: 1, name: '草原のゴブリン', stageId: 'meadow', difficulty: 'easy', turnGoal: 6,
        enemies: [{ id: 'goblin_archer' }, { id: 'goblin_archer' }],
        before: [
          { who: 'narr', text: '空の果てに浮かぶ「アーチの紋章」。千年のあいだ魔物を封じてきたその紋章が、ある夜、音もなく砕けた。', cg: 'ev_shatter' },
          { who: 'narr', text: '夜が明けた草原。見習いの冒険者たちは、空から降る光のかけらを見上げていた。', cg: 'ch1' },
          { who: A, text: '見て、草原にゴブリンが！ 村のほうへ向かってる！' },
          { who: K, text: '村には一歩も近づけさせない。前は俺が引き受ける！' },
          { who: C, text: '無茶はしないでくださいね。けがをしたら、すぐに癒やしますから。' },
        ],
        after: [
          { who: A, text: 'ふう……追い払えた。でも、どうして急に魔物が？' },
          { who: C, text: '昨夜、空が紫に光りました。紋章に何かあったのかもしれません。' },
        ],
      },
      {
        id: '1-2', no: 2, name: '土手の待ち伏せ', stageId: 'riverside', difficulty: 'easy', turnGoal: 7, joins: M,
        enemies: [{ id: 'goblin_archer' }, { id: 'goblin_bomber' }, { id: 'goblin_shield' }],
        before: [
          { who: K, text: '川沿いの土手……いかにも待ち伏せされそうな場所だな。' },
          { who: 'goblin_bomber', face: 'goblin_bomber', text: 'ギギッ！ ニンゲン、ドカンするー！', right: true },
          { who: A, text: '爆弾持ちがいる！ 盾の後ろから投げてくるよ、高く撃って越えよう！' },
        ],
        after: [
          { who: C, text: 'ゴブリンが落としていったこれは……紫に光る石のかけら？' },
          { who: M, name: '？？？', text: '素手で触らないで！ それは紋章のかけら。魔物を呼び寄せる力がまだ残ってる。' },
          { who: K, text: '誰だ！' },
          { who: M, text: '通りすがりの魔法使い、ルミナよ。砕けた紋章を追ってきたの。あなたたち、見習いにしてはやるじゃない。' },
          { who: A, text: 'かけらのことに詳しいんだね。……ねえ、一緒に来てくれない？' },
          { who: M, text: 'いいわ。かけらを集めるなら、私の魔法がきっと要るもの。' },
          { who: 'narr', text: '魔法使いのルミナが仲間に加わった！ 編成で一行に入れられる。' },
        ],
      },
      {
        id: '1-3', no: 3, name: '丘の呪術師', stageId: 'hills', difficulty: 'easy', turnGoal: 7,
        enemies: [{ id: 'goblin_shaman' }, { id: 'goblin_archer' }, { id: 'goblin_bomber' }],
        before: [
          { who: 'goblin_shaman', face: 'goblin_shaman', text: 'カケラ、カエセ……カケラ、ワレラノ チカラ……', right: true },
          { who: A, text: '呪術師が仲間を強くしてる。先にあいつを狙おう！' },
          { who: K, text: '突っ込んで道を開く。援護は頼んだ！' },
        ],
        after: [
          { who: M, text: '魔物たちは、かけらを集めようとしている……？' },
          { who: C, text: 'だとしたら、全部集めた者は大変な力を手にしてしまいます。' },
          { who: A, text: '先回りしよう。残りのかけらは渓谷の向こうだ！' },
        ],
      },
      {
        id: '1-4', no: 4, name: '夕焼けの渓谷', stageId: 'canyon', difficulty: 'easy', turnGoal: 8,
        enemies: [{ id: 'orc_warrior' }, { id: 'orc_warrior' }, { id: 'goblin_shaman' }],
        before: [
          { who: 'narr', text: '赤く染まる渓谷。崖の上から、重い足音が近づいてくる。' },
          { who: 'orc_warrior', face: 'orc_warrior', text: 'グオオ！ 小さき者ども、ここは通さん！', right: true },
          { who: M, text: 'オーク……！ 足場ごと吹き飛ばしてやるわ。' },
        ],
        after: [
          { who: C, text: 'オークがゴブリンと手を組むなんて、聞いたことがありません。' },
          { who: A, text: '誰かがまとめているんだ。きっと、もっと強い何かが。' },
        ],
      },
      {
        id: '1-5', no: 5, name: 'つり橋の攻防', stageId: 'bridge', difficulty: 'easy', turnGoal: 9,
        enemies: [{ id: 'orc_warrior' }, { id: 'goblin_bomber' }, { id: 'harpy' }, { id: 'goblin_shield' }],
        before: [
          { who: A, text: '橋の向こうに砦が見える！ でも、空からも来るよ！' },
          { who: 'harpy', face: 'harpy', text: 'キィィ！ 落ちろ、落ちろ！', right: true },
          { who: C, text: '足もとに気をつけて。橋が崩れたら谷底です！' },
        ],
        after: [
          { who: M, text: '砦の旗……オークの族長のものね。かけらはきっとあそこよ。' },
        ],
      },
      {
        id: '1-6', no: 6, name: '断崖の族長', stageId: 'fortress', difficulty: 'normal', turnGoal: 10, boss: true,
        enemies: [{ id: 'orc_chief' }, { id: 'troll' }, { id: 'orc_warrior' }],
        before: [
          { who: 'orc_chief', face: 'orc_chief', text: 'かけらは俺のものだ。この力で、草原も村も、ぜんぶ俺の国にしてやる！', right: true },
          { who: A, text: 'そんなこと、させない！' },
          { who: M, text: 'トロルまで連れてるなんて……でも、負ける気はしないわ。' },
          { who: C, text: '三人なら、大丈夫です。行きましょう！' },
        ],
        after: [
          { who: 'orc_chief', face: 'orc_chief', text: 'ぐ……かけらは、まだ……空の、上に……', right: true },
          { who: A, text: '空の上？ かけらが、まだたくさんあるってこと？' },
          { who: C, text: '黄昏の高原を越えた先に、浮遊島への道があると聞いたことがあります。' },
          { who: 'narr', text: '一行は、かけらの残りを求めて高原へ向かう。第1章 完。' },
        ],
      },
    ],
  },
  {
    id: 2,
    part: 1,
    art: 'ch2',
    title: '第2章 黄昏の誓い',
    subtitle: '高原でめぐり会う、もうひとつの冒険者たち',
    stages: [
      {
        id: '2-1', no: 1, name: '黄昏の出会い', stageId: 'highland', difficulty: 'easy', turnGoal: 9,
        enemies: [{ id: 'crimson_sword', level: 8, stars: 3 }, { id: 'elf_archer', level: 8, stars: 3 }],
        before: [
          { who: 'narr', text: '黄昏の高原。崩れた砦跡を見下ろす崖の上で、二つの人影が待っていた。', cg: 'ch2' },
          { who: 'crimson_sword', text: 'そのかけら、渡してもらおうか。魔物に奪われる前に、俺たちが守る。', right: true },
          { who: 'elf_archer', text: 'カイエン、話も聞かずに……でも、腕は確かめさせてもらいます。', right: true },
          { who: A, text: 'あなたたちも、かけらを追ってるの？' },
          { who: M, text: '話し合いは、勝ってからにしましょ。' },
        ],
        after: [
          { who: 'crimson_sword', text: '……強いな。疑って悪かった。俺はカイエン、紅蓮の剣士だ。', right: true },
          { who: 'elf_archer', text: 'リーフェです。高原の奥で、死者がよみがえっているのを見ました。', right: true },
          { who: C, text: '死者が……？ かけらの力でしょうか。' },
        ],
      },
      {
        id: '2-2', no: 2, name: '骸骨の行進', stageId: 'terraces', difficulty: 'normal', turnGoal: 8,
        enemies: [{ id: 'skeleton_warrior' }, { id: 'skeleton_warrior' }, { id: 'wisp' }],
        before: [
          { who: 'narr', text: '崩れた段々の砦跡。カタカタと骨の鳴る音が響く。' },
          { who: C, text: '骸骨は骨の鎖で足を止めてきます。光でしっかり眠らせてあげないと。' },
          { who: A, text: '鬼火が骸骨を支えてる。あの火を先に消そう！' },
        ],
        after: [
          { who: M, text: '骨に、黒い魔力の糸がからみついてた。誰かが操ってるのね。' },
        ],
      },
      {
        id: '2-3', no: 3, name: '鬼火の谷', stageId: 'canyon', difficulty: 'normal', turnGoal: 9,
        enemies: [{ id: 'wisp' }, { id: 'skeleton_warrior' }, { id: 'dark_elf_sniper' }],
        before: [
          { who: 'dark_elf_sniper', face: 'dark_elf_sniper', text: '光の側の者か。主の邪魔はさせない。', right: true },
          { who: A, text: '闇エルフの狙撃手……遠くから狙ってくる。撃ち合いなら負けないよ！' },
        ],
        after: [
          { who: 'dark_elf_sniper', face: 'dark_elf_sniper', text: '……主は、冥府の門を開く。お前たちは、もう間に合わない。', right: true },
          { who: C, text: '冥府の門……！ 急ぎましょう。' },
        ],
      },
      {
        id: '2-4', no: 4, name: '死霊の砦', stageId: 'fortress', difficulty: 'normal', turnGoal: 10,
        enemies: [{ id: 'necromancer' }, { id: 'skeleton_warrior' }, { id: 'goblin_shaman' }],
        before: [
          { who: 'necromancer', face: 'necromancer', text: 'くくく……かけらの力で、死者の軍勢はいくらでも増える。', right: true },
          { who: M, text: 'あなたが骸骨を操っていたのね。まとめて燃やしてあげる！' },
        ],
        after: [
          { who: 'necromancer', face: 'necromancer', text: 'わしは……ただの……下僕……真の主は、空に……', right: true },
          { who: A, text: 'また「空」……やっぱり、浮遊島に何かあるんだ。' },
        ],
      },
      {
        id: '2-5', no: 5, name: 'つり橋の共闘', stageId: 'bridge', difficulty: 'normal', turnGoal: 10,
        enemies: [{ id: 'troll' }, { id: 'orc_warrior' }, { id: 'dark_elf_sniper' }],
        before: [
          { who: 'crimson_sword', text: '橋の先は沼地だ。俺たちが後ろを守る。前は任せた！', right: true },
          { who: 'elf_archer', text: '数が多い……でも、あなたたちなら抜けられます！', right: true },
          { who: C, text: 'ありがとうございます。必ず、追いつきます！' },
        ],
        after: [
          { who: 'narr', text: '沼地の奥から、いくつもの首を持つ影が立ち上がった。', cg: 'ev_hydra' },
        ],
      },
      {
        id: '2-6', no: 6, name: 'ヒュドラの沼', stageId: 'lair', difficulty: 'normal', turnGoal: 12, boss: true,
        enemies: [{ id: 'hydra' }, { id: 'skeleton_warrior' }, { id: 'wisp' }],
        before: [
          { who: 'hydra', face: 'hydra', text: 'シャアアア……！', right: true, name: 'ヒュドラ' },
          { who: A, text: '首が……いくつもある！' },
          { who: M, text: '胴体に大きいのを叩き込めば、全部まとめて止まるはずよ！' },
          { who: C, text: '毒に気をつけて。すぐに癒やします！' },
        ],
        after: [
          { who: 'narr', text: 'ヒュドラが沈んだ沼の底から、ひときわ大きなかけらが浮かび上がる。', cg: 'ev_skyway' },
          { who: 'crimson_sword', text: 'やったな！ ……空を見ろ。島が、こっちへ降りてくる。', right: true },
          { who: A, text: 'あそこに、すべての始まりがあるんだ。' },
          { who: 'narr', text: '浮遊島への道が開かれた。第2章 完。' },
        ],
      },
    ],
  },
  {
    id: 3,
    part: 1,
    art: 'ch3',
    title: '第3章 浮遊島の深淵',
    subtitle: '砕けた紋章の真実と、空に眠る竜',
    stages: [
      {
        id: '3-1', no: 1, name: '空の門番', stageId: 'sky', difficulty: 'hard', turnGoal: 9,
        enemies: [{ id: 'harpy' }, { id: 'harpy' }, { id: 'dark_elf_sniper' }],
        before: [
          { who: 'narr', text: '雲の上の遺跡。風が強く、矢も魔法も流される。', cg: 'ch3' },
          { who: A, text: '風を読んで撃たないと……ハーピーが来る！' },
        ],
        after: [
          { who: M, text: '遺跡の奥から、すごい魔力を感じる。気を引き締めて。' },
        ],
      },
      {
        id: '3-2', no: 2, name: '影の刺客', stageId: 'sky', difficulty: 'hard', turnGoal: 10,
        enemies: [{ id: 'shadow_assassin', level: 20, stars: 5 }, { id: 'shadow_hunter', level: 18, stars: 4 }, { id: 'dusk_mage', level: 18, stars: 4 }],
        before: [
          { who: 'shadow_assassin', text: 'ここから先へは行かせない。それが雇い主との約束でね。', right: true },
          { who: 'dusk_mage', text: '宵闇の魔法、とくと味わうがいい。', right: true },
          { who: C, text: '冒険者が、魔物の側に……？' },
          { who: A, text: '理由はあとで聞く。今は、押し通る！' },
        ],
        after: [
          { who: 'shadow_assassin', text: '……負けだ。雇い主は「冥府の召喚士」。紋章を砕いたのも、あいつさ。', right: true },
          { who: M, text: '紋章を砕いた張本人……！' },
        ],
      },
      {
        id: '3-3', no: 3, name: '水晶の回廊', stageId: 'terraces', difficulty: 'hard', turnGoal: 10,
        enemies: [{ id: 'troll' }, { id: 'goblin_shield' }, { id: 'wisp' }, { id: 'dark_elf_sniper' }],
        before: [
          { who: 'narr', text: '水晶が並ぶ回廊。かけらの光に引かれ、魔物が群れている。' },
          { who: C, text: '壁役の後ろに回復役がいます。崩すなら、足場からです！' },
        ],
        after: [
          { who: A, text: '回廊の先に祭壇がある。誰か……いる。' },
        ],
      },
      {
        id: '3-4', no: 4, name: '冥府の召喚士', stageId: 'fortress', difficulty: 'hard', turnGoal: 11,
        enemies: [{ id: 'abyss_summoner', level: 24, stars: 5 }, { id: 'skeleton_warrior' }, { id: 'skeleton_warrior' }],
        before: [
          { who: 'abyss_summoner', face: 'zakar', text: 'よく来たな。紋章を砕いたのは私だ。眠る竜を目覚めさせ、この世界を作り直すために。', right: true },
          { who: M, text: '世界を作り直す？ そのために、どれだけの村が襲われたと思ってるの！' },
          { who: 'abyss_summoner', face: 'zakar', text: '小さな犠牲だ。冥府の者たちよ、来たれ！', right: true },
        ],
        after: [
          { who: 'abyss_summoner', face: 'zakar', text: '……もう遅い。竜は、すでに目覚めた……深淵の騎士が、最後の門を守っている……', right: true },
          { who: C, text: '最後の門……行きましょう、まだ間に合います！' },
        ],
      },
      {
        id: '3-5', no: 5, name: '深淵の門', stageId: 'highland', difficulty: 'hard', turnGoal: 11,
        enemies: [{ id: 'abyss_knight', level: 28, stars: 5 }, { id: 'necromancer' }, { id: 'dark_elf_sniper' }],
        before: [
          { who: 'abyss_knight', text: '我はヴァルゼス。竜の眠りを守ってきた者。……だが、もはや止められぬ。', right: true },
          { who: A, text: 'それなら、どいて。私たちが止める！' },
          { who: 'abyss_knight', text: 'ならば剣で示せ。その覚悟を。', right: true },
        ],
        after: [
          { who: 'abyss_knight', text: '見事だ……竜の胸に、紋章の最後のかけらがある。それを射抜け。', right: true },
          { who: M, text: '最後のかけら……全部そろえば、紋章を元に戻せるかもしれない！' },
        ],
      },
      {
        id: '3-6', no: 6, name: '紫晶竜', stageId: 'lair', difficulty: 'hard', turnGoal: 14, boss: true,
        enemies: [{ id: 'dragon' }, { id: 'harpy' }, { id: 'wisp' }],
        before: [
          { who: 'dragon', face: 'dragon', text: 'グォォォォ……！', right: true, name: '紫晶竜' },
          { who: 'narr', text: '紫の水晶をまとった巨竜が、天を裂いて咆哮する。' },
          { who: C, text: 'みなさん、最後まで、私が支えます！' },
          { who: M, text: 'ありったけの魔力、ぶつけてあげる！' },
          { who: A, text: '狙うは胸のかけら……行くよ！' },
        ],
        after: [
          { who: 'narr', text: '竜の胸から最後のかけらがこぼれ落ち、集めたかけらとひとつに重なる。' },
          { who: 'narr', text: '空に、再び「アーチの紋章」が輝いた。魔物たちは静かに眠りへと帰っていく。', cg: 'ev_ending' },
          { who: C, text: '終わった……んですね。' },
          { who: A, text: 'うん。でも、冒険はまだまだこれから！' },
          { who: 'narr', text: 'ウィンクルクロニクル 第一部 完。' },
        ],
      },
    ],
  },
  // ───────── 第二部 星喰いの影（DECISIONS 187） ─────────
  {
    id: 4,
    part: 2,
    art: 'ch4',
    title: '第4章 消えゆく星',
    subtitle: '紋章は戻った。けれど、夜空から星が消えていく',
    stages: [
      {
        id: '4-1', no: 1, name: '星の消えた夜', stageId: 'meadow', difficulty: 'hard', turnGoal: 9,
        enemies: [{ id: 'wisp' }, { id: 'goblin_shaman' }, { id: 'harpy' }, { id: 'goblin_bomber' }],
        before: [
          { who: 'narr', text: '紋章がよみがえって三月。はじまりの草原に、ふたたび夜が来た。', cg: 'ch4' },
          { who: C, text: '……おかしいです。昨日より、星がずっと少ない。' },
          { who: M, text: '星が消えてる？ そんなこと、あるはずないわ。' },
          { who: A, text: '見て、鬼火が草原をうろついてる。眠ったはずの魔物が、また！' },
        ],
        after: [
          { who: 'narr', text: '倒れた鬼火から、黒い靄が空へ昇っていく。その先で、星がひとつ、ふっと消えた。' },
          { who: M, text: '魔物が星を……食べてる？' },
          { who: C, text: '誰かが、魔物を使って星を集めているのかもしれません。' },
        ],
      },
      {
        id: '4-2', no: 2, name: '星の姫', stageId: 'sky', difficulty: 'hard', turnGoal: 10,
        enemies: [{ id: 'star_princess', level: 30, stars: 5 }, { id: 'moon_witch', level: 28, stars: 5 }],
        before: [
          { who: 'star_princess', text: 'その手の紋章の光……あなたたちが「紋章の英雄」ね。', right: true },
          { who: 'moon_witch', text: '姫さま、本当に信じていいのかしら。星を盗んだのが、この人たちかもしれないのに。', right: true },
          { who: A, text: '盗んでなんかいない！ 私たちも、星が消える理由を探してるの。' },
          { who: 'star_princess', text: 'ならば、その力で証して。星の国の姫アストレア、参ります！', right: true },
        ],
        after: [
          { who: 'star_princess', text: '……疑ってごめんなさい。あなたたちの光は、まっすぐだった。', right: true },
          { who: 'moon_witch', text: '月の魔女セレネよ。星は、空の上の「星の泉」から少しずつ抜き取られているの。', right: true },
          { who: 'star_princess', text: '泉を守る月の狩人が、連絡を絶ちました。どうか、一緒に。', right: true },
        ],
      },
      {
        id: '4-3', no: 3, name: '月夜の狩人', stageId: 'hills', difficulty: 'hard', turnGoal: 10,
        enemies: [{ id: 'moon_huntress', level: 32, stars: 5 }, { id: 'harpy' }, { id: 'harpy' }],
        before: [
          { who: 'moon_huntress', text: '…………', right: true, name: '月の狩人' },
          { who: C, text: 'あの人の目……黒い靄がかかっています！' },
          { who: M, text: '操られてる。手加減はしてあげるけど、正気に戻ってもらうわよ！' },
        ],
        after: [
          { who: 'moon_huntress', text: 'う……私は、ルナリア。泉で、影の剣士に……斬られて……', right: true },
          { who: 'moon_huntress', text: 'あの剣士は言っていた。「影の紋章を満たすには、まだ星が足りぬ」と。', right: true },
          { who: A, text: '影の紋章……アーチの紋章の、裏側？' },
        ],
      },
      {
        id: '4-4', no: 4, name: '影の行列', stageId: 'terraces', difficulty: 'hard', turnGoal: 10,
        enemies: [{ id: 'shadow_guard', level: 32, stars: 4 }, { id: 'skeleton_warrior' }, { id: 'skeleton_warrior' }, { id: 'wisp' }],
        before: [
          { who: 'narr', text: '段々の砦跡を、黒い盾を掲げた騎士と骸骨の列が、黙々と進んでいく。' },
          { who: 'shadow_guard', text: '星を運ぶ道を、邪魔させはせぬ。', right: true },
          { who: A, text: 'あの列の先に、星が運ばれていくんだ。止めよう！' },
        ],
        after: [
          { who: 'shadow_guard', text: '我らは……影の紋章に従うのみ……', right: true },
          { who: 'narr', text: '騎士の盾が砕け、閉じこめられていた小さな星が、空へ帰っていった。' },
          { who: C, text: 'よかった……少しだけ、空が明るくなりました。' },
        ],
      },
      {
        id: '4-5', no: 5, name: '黒い霧', stageId: 'canyon', difficulty: 'hard', turnGoal: 11,
        enemies: [{ id: 'smoke_alchemist', level: 34, stars: 4 }, { id: 'necromancer' }, { id: 'goblin_shaman' }],
        before: [
          { who: 'smoke_alchemist', text: 'ククク……星を溶かした霧の味はどうだい？ 吸えば吸うほど、心が影に染まるのさ。', right: true },
          { who: M, text: 'あの霧、あなたの仕業ね。錬金術を悪いことに使うなんて！' },
          { who: 'smoke_alchemist', text: '善いも悪いも、金と力しだい。影の紋章の主は、たっぷり払ってくれるんでね。', right: true },
        ],
        after: [
          { who: 'smoke_alchemist', text: 'ちっ……覚えときな。星の泉の番人は、あたしなんかよりずっと強いよ。', right: true },
          { who: A, text: '星の泉の番人……そこに、星が集められてるんだね。' },
        ],
      },
      {
        id: '4-6', no: 6, name: '星の泉の番人', stageId: 'lair', difficulty: 'hard', turnGoal: 13, boss: true,
        enemies: [{ id: 'golem' }, { id: 'dark_elf_sniper' }, { id: 'troll' }],
        before: [
          { who: 'narr', text: '星の泉。かつて光があふれていた湖は干上がり、底で水晶の巨人が目を覚ました。' },
          { who: 'golem', face: 'golem', text: 'ゴゴゴゴ……', right: true, name: '水晶ゴーレム' },
          { who: 'star_princess', text: 'あの胸の水晶……集められた星の光です！', right: true },
          { who: A, text: '星を返してもらうよ！' },
        ],
        after: [
          { who: 'narr', text: '水晶が砕け、閉じこめられていた星たちが、いっせいに夜空へ駆けのぼった。', cg: 'ev_starspring' },
          { who: 'star_princess', text: 'ありがとう……でも、泉の底に残っていた紋様。あれは「影の紋章」の一片です。', right: true },
          { who: M, text: 'また、かけら集めってわけね。今度は、壊すために。' },
        ],
      },
    ],
  },
  {
    id: 5,
    part: 2,
    art: 'ch5',
    title: '第5章 錬金の都',
    subtitle: '時の砂と黄金の誓い。影に手を貸すのは誰だ',
    stages: [
      {
        id: '5-1', no: 1, name: '時の砂の門', stageId: 'canyon', difficulty: 'hard', turnGoal: 10,
        enemies: [{ id: 'time_alchemist', level: 34, stars: 5 }, { id: 'powder_alchemist', level: 32, stars: 4 }],
        before: [
          { who: 'narr', text: '錬金の都。影の紋章の一片を追って、一行は砂の門をくぐった。', cg: 'ch5' },
          { who: 'time_alchemist', text: '止まりなさい。この都は今、影の手の者を通さない。', right: true },
          { who: 'powder_alchemist', text: 'クロノア姉さん、こいつら紋章の光を持ってる！ 怪しいって！', right: true },
          { who: C, text: '話を聞いてください……と言っても、無理みたいですね。' },
        ],
        after: [
          { who: 'time_alchemist', text: '……あなたたちの時の流れは、まっすぐだった。疑ってごめんなさい。', right: true },
          { who: 'powder_alchemist', text: 'あたしはボルカ！ 都の黄金の蔵から、影の紋章の一片が盗まれたんだ。', right: true },
          { who: 'time_alchemist', text: '盗んだのは、黄金の錬金術師アウレリア。都いちばんの富豪よ。', right: true },
        ],
      },
      {
        id: '5-2', no: 2, name: '黄金の取引', stageId: 'bridge', difficulty: 'hard', turnGoal: 10,
        enemies: [{ id: 'gold_alchemist', level: 36, stars: 5 }, { id: 'gambler', level: 34, stars: 5 }, { id: 'goblin_shield' }],
        before: [
          { who: 'gold_alchemist', text: 'あら、紋章の英雄さま。影の紋章の一片なら、とっくに売れてしまったわ。', right: true },
          { who: 'gambler', text: 'お嬢、買ったのは黒いフードの剣士だ。代金は……星の光でな。', right: true },
          { who: M, text: '星で取引してたのね。ぜんぶ白状してもらうわ！' },
          { who: 'gold_alchemist', text: '黄金は裏切らないの。賭けてみる？', right: true },
        ],
        after: [
          { who: 'gold_alchemist', text: '……負けは負け。フードの剣士は、狙撃手の谷を通って北へ向かったわ。', right: true },
          { who: 'gambler', text: '谷にはザミエルってのがいる。外さない魔弾の男さ。気をつけな。', right: true },
        ],
      },
      {
        id: '5-3', no: 3, name: '魔弾の谷', stageId: 'highland', difficulty: 'hard', turnGoal: 11,
        enemies: [{ id: 'magic_marksman', level: 36, stars: 5 }, { id: 'dark_elf_sniper' }, { id: 'dark_elf_sniper' }],
        before: [
          { who: 'magic_marksman', text: '七発目の魔弾は、悪魔の望む的に当たる。……さて、今日の的は誰かな。', right: true },
          { who: A, text: '弓と魔弾、どっちが先に当てるか勝負だね。' },
          { who: C, text: '谷の上に狙撃手が何人も……高いところに気をつけて！' },
        ],
        after: [
          { who: 'magic_marksman', text: '見事。……フードの剣士は鋼の砦へ入った。砲声の姫が、まだ門を守っているはずだ。', right: true },
          { who: M, text: '砲声の姫？ どうして影の味方なんか。' },
          { who: 'magic_marksman', text: '味方ではない。……あの姫は、弟を人質に取られている。', right: true },
        ],
      },
      {
        id: '5-4', no: 4, name: '鋼の砲声', stageId: 'fortress', difficulty: 'hard', turnGoal: 11,
        enemies: [{ id: 'cannon_princess', level: 38, stars: 5 }, { id: 'iron_gunner', level: 36, stars: 4 }, { id: 'goblin_shield' }],
        before: [
          { who: 'cannon_princess', text: 'ごめんなさい。ここは通せない……通したら、弟が！', right: true },
          { who: 'iron_gunner', text: '姫、迷うな。撃て。', right: true },
          { who: A, text: '弟さんは、私たちが助ける。だから、少しだけ付き合って！' },
        ],
        after: [
          { who: 'cannon_princess', text: '……本当に、助けてくれるの？', right: true },
          { who: C, text: '約束します。影の紋章を壊せば、きっと。' },
          { who: 'iron_gunner', text: '砦の奥に、影の将が二人いる。剣士の手下だ。……頼んだ。', right: true },
        ],
      },
      {
        id: '5-5', no: 5, name: '影の将', stageId: 'terraces', difficulty: 'hard', turnGoal: 12,
        enemies: [{ id: 'shadow_assassin', level: 40, stars: 5 }, { id: 'shadow_hunter', level: 38, stars: 5 }, { id: 'wisp' }],
        before: [
          { who: 'shadow_assassin', text: 'また会ったな、紋章の英雄。浮遊島の借り、返させてもらう。', right: true },
          { who: 'shadow_hunter', text: '主はもう、最後の一片を手に入れた。お前たちは間に合わない。', right: true },
          { who: M, text: 'まだよ。最後まであきらめないのが、私たちのやり方なんだから！' },
        ],
        after: [
          { who: 'shadow_assassin', text: '……強くなったな。主の名はルージュ。紅いフードの剣士だ。', right: true },
          { who: 'shadow_hunter', text: '人質の少年は、砦の地下だ。……行け。', right: true },
          { who: 'narr', text: '地下牢で、カノンの弟は無事に見つかった。だがその奥で、巨大な何かが鎖を引きちぎった。' },
        ],
      },
      {
        id: '5-6', no: 6, name: '鎖を断つ巨人', stageId: 'lair', difficulty: 'hard', turnGoal: 14, boss: true,
        enemies: [{ id: 'cyclops' }, { id: 'orc_chief' }, { id: 'troll' }],
        before: [
          { who: 'cyclops', face: 'cyclops', text: 'オオオオ……！', right: true, name: '単眼の巨人' },
          { who: 'cannon_princess', text: '砦の地下に、こんなものが……！ 弟は私が連れて逃げる！', right: true },
          { who: C, text: 'カノンさんたちが逃げるまで、ここで食い止めます！' },
          { who: A, text: '大きな目……あそこを狙えば！' },
        ],
        after: [
          { who: 'narr', text: '巨人が崩れ落ち、その額から黒い紋様の一片がこぼれた。' },
          { who: 'cannon_princess', text: 'ありがとう。この恩は、砲声で返すわ。北の空へ行くなら、竜騎士を頼って。', right: true },
          { who: M, text: '二つ目の一片。ルージュは、もう最後の一片を持ってる……急がなきゃ。' },
        ],
      },
    ],
  },
  {
    id: 6,
    part: 2,
    art: 'ch6',
    title: '第6章 影の紋章',
    subtitle: '光と影、ふたつの紋章が空でぶつかる',
    stages: [
      {
        id: '6-1', no: 1, name: '聖女の祈り', stageId: 'highland', difficulty: 'hard', turnGoal: 11,
        enemies: [{ id: 'saint', level: 40, stars: 5 }, { id: 'twilight_priest', level: 38, stars: 5 }, { id: 'skeleton_warrior' }],
        before: [
          { who: 'narr', text: '雲の上へ続く空の道。その先の空で、光と影、ふたつの紋章がにらみ合っていた。', cg: 'ch6' },
          { who: 'saint', text: '影もまた、光が生んだもの。紋章をひとつにすれば、争いは終わるのです。', right: true },
          { who: 'twilight_priest', text: '聖女さまの祈りを、邪魔はさせない。', right: true },
          { who: C, text: '聖女エルシアさま……！ その祈りは、ルージュに言わされているのですね。' },
        ],
        after: [
          { who: 'saint', text: '……私は、何を。黒い霧が晴れていきます。', right: true },
          { who: 'twilight_priest', text: 'ルージュは天空の道で、紋章をひとつに重ねる儀式を始めるつもりだ。', right: true },
          { who: 'saint', text: '光と影が重なれば、どちらも砕けます。止めてください。', right: true },
        ],
      },
      {
        id: '6-2', no: 2, name: '天翔ける竜騎士', stageId: 'sky', difficulty: 'hard', turnGoal: 11,
        enemies: [{ id: 'storm_dragoon', level: 42, stars: 5 }, { id: 'skeleton_warrior' }],
        before: [
          { who: 'storm_dragoon', text: '天空の道は、竜騎士の許しなく通れない。俺はジーク。', right: true },
          { who: 'seraph_knight', text: 'セラフィナと申します。私は見届け役です。……ジークに力を見せてください。私たちの翼を預けるに足るか。', right: true },
          { who: A, text: 'カノンさんの紹介で来たの。でも、試すって言うなら、受けて立つ！' },
        ],
        after: [
          { who: 'storm_dragoon', text: '合格だ。乗れ、紋章の英雄。風が強いぞ。', right: true },
          { who: 'seraph_knight', text: '天空の道の先、冥府の門がふたたび開いています。気をつけて。', right: true },
        ],
      },
      {
        id: '6-3', no: 3, name: '冥府ふたたび', stageId: 'fortress', difficulty: 'hard', turnGoal: 12,
        enemies: [{ id: 'abyss_summoner', level: 42, stars: 5 }, { id: 'necromancer' }, { id: 'skeleton_warrior' }, { id: 'skeleton_warrior' }],
        before: [
          { who: 'abyss_summoner', face: 'zakar', text: '影の紋章が満ちれば、冥府はこの世と重なる。待ちわびたぞ、この日を。', right: true },
          { who: M, text: 'また会ったわね。今度こそ、門ごと閉じてあげる！' },
        ],
        after: [
          { who: 'abyss_summoner', face: 'zakar', text: 'ぐ……だが遅い。ルージュはもう、天の頂にいる。', right: true },
          { who: 'abyss_knight', text: '……その先は、俺が道を開こう。', name: 'ヴァルゼス' },
          { who: A, text: 'ヴァルゼス！ 来てくれたんだ！' },
        ],
      },
      {
        id: '6-4', no: 4, name: '竜血の門番', stageId: 'bridge', difficulty: 'hard', turnGoal: 12,
        enemies: [{ id: 'dragonblood', level: 44, stars: 5 }, { id: 'shadow_guard', level: 42, stars: 5 }, { id: 'dark_elf_sniper' }],
        before: [
          { who: 'dragonblood', text: '竜の血を引く者として、主ルージュの門を守る。退け。', right: true },
          { who: 'crimson_sword', text: 'ガルド！ お前まで影に……！', name: 'カイエン' },
          { who: 'elf_archer', text: 'カイエン、私たちも一緒に戦います！', name: 'リーフェ' },
          { who: C, text: 'カイエンさん、リーフェさん！ 心強いです！' },
        ],
        after: [
          { who: 'dragonblood', text: '……目が覚めた。俺は、星を喰う手伝いをしていたのか。', right: true },
          { who: 'crimson_sword', text: '償いは後だ。今は、頂へ。', name: 'カイエン' },
        ],
      },
      {
        id: '6-5', no: 5, name: '紅いフードの剣士', stageId: 'sky', difficulty: 'hard', turnGoal: 12,
        enemies: [{ id: 'hood_sword', level: 46, stars: 5 }, { id: 'shadow_assassin', level: 42, stars: 5 }, { id: 'moon_witch', level: 42, stars: 5 }],
        before: [
          { who: 'hood_sword', text: 'ようこそ、天の頂へ。光の紋章の英雄。', right: true },
          { who: 'hood_sword', text: '紋章が魔物を封じるたび、その影は空の裏で育ってきた。誰も知らずにね。', right: true },
          { who: 'hood_sword', text: 'だから私は、影を満たして紋章ごと終わらせる。封じる世界は、もういらない。', right: true },
          { who: A, text: '星を奪って、みんなを苦しめて……それで終わらせるなんて、間違ってる！' },
          { who: M, text: 'セレネまで操って……許さないわよ、ルージュ！' },
        ],
        after: [
          { who: 'hood_sword', text: '……強いのね。でも、もう遅い。儀式は、完成した。', right: true },
          { who: 'narr', text: '天の頂で、影の紋章が黒く脈打つ。その中から、紫の水晶をまとった竜が、影に染まって現れた。', cg: 'ev_shadowdragon' },
          { who: C, text: 'あれは……紫晶竜！ 影の紋章が、竜を呼び戻したのです！' },
        ],
      },
      {
        id: '6-6', no: 6, name: '影の紫晶竜', stageId: 'lair', difficulty: 'hard', turnGoal: 15, boss: true,
        enemies: [{ id: 'dragon' }, { id: 'necromancer' }, { id: 'dark_elf_sniper' }, { id: 'wisp' }],
        before: [
          { who: 'dragon', face: 'shadow_dragon', text: 'グォォォォ……！', right: true, name: '影の紫晶竜' },
          { who: 'star_princess', text: '竜の胸に、影の紋章の核があります！ そこを射抜けば！', right: true },
          { who: 'hood_sword', text: '……行きなさい。私の影は、もう私にも止められない。', right: true },
          { who: A, text: 'みんな、これが最後だよ。行こう！' },
        ],
        after: [
          { who: 'narr', text: '光の矢が竜の胸を貫き、影の紋章が音もなく砕けた。' },
          { who: 'narr', text: '空の裏にたまっていた影は、ほどけて夜になり、消えた星たちがひとつ、またひとつと戻ってくる。', cg: 'ev_ending2' },
          { who: 'hood_sword', text: '影のない紋章……そんなもの、あるはずがないと思っていた。', right: true },
          { who: C, text: '影はなくなりません。だから、私たちが見守ります。何度でも。' },
          { who: 'star_princess', text: '星の国から、心からの感謝を。紋章の英雄たちに。', right: true },
          { who: A, text: '星がいっぱい……うん、冒険はまだまだ続くよ！' },
          { who: 'narr', text: 'ウィンクルクロニクル 第二部 完。' },
        ],
      },
    ],
  },
  // 第三部「冥府の門」（DECISIONS 413）。下書き：arch-chronicle/story_part3_draft.md。バルド・オルガ・リナは一枚絵がまだ無いので名前だけ（語りの枠）、9-5 のバルドは仮に影盾の騎士の姿
  {
    id: 7,
    part: 3,
    title: '第7章 迷い出る死者',
    subtitle: '閉じきらなかった門から、死者が帰ってくる',
    art: 'ch7',
    stages: [
      {
        id: '7-1', no: 1, name: '帰ってきた人たち', stageId: 'meadow', difficulty: 'hard', turnGoal: 11,
        enemies: [{ id: 'wisp' }, { id: 'skeleton_warrior' }, { id: 'skeleton_warrior' }],
        before: [
          { who: 'narr', text: '影の紋章が砕けて半年。夜空には星が戻り、村には静かな日々が続いていた。', cg: 'ch7' },
          { who: 'narr', text: 'けれどある晩から、亡くなったはずの人が村の外れに立っている、という噂が流れはじめた。' },
          { who: A, text: '見て、草原に青い火が……それに、骸骨まで！' },
          { who: K, text: '村には近づけさせない。前は俺だ。' },
          { who: C, text: '待ってください。あの火の中から、声が聞こえるんです。' },
        ],
        after: [
          { who: M, text: '声？ 私には、風の音しか聞こえなかったけど。' },
          { who: C, text: '「さむい」「かえりたい」って……。死者の声、だと思います。' },
          { who: A, text: 'ノエルにだけ聞こえるの？' },
        ],
      },
      {
        id: '7-2', no: 2, name: '教会の鐘', stageId: 'hills', difficulty: 'hard', turnGoal: 11,
        enemies: [{ id: 'necromancer' }, { id: 'wisp' }, { id: 'goblin_shaman' }],
        before: [
          { who: 'narr', text: '真夜中、誰もいない教会の鐘が鳴った。' },
          { who: 'necromancer', face: 'necromancer', text: '門のすき間から、死者はいくらでも湧いてくる。主の帰りを待つまでもないわ。', right: true },
          { who: M, text: 'また死者を操る気？ 今度は村の中で好きにはさせない！' },
        ],
        after: [
          { who: 'narr', name: '？？？', text: '……おねえちゃん、わたしの声、聞こえる？' },
          { who: C, text: '聞こえます。あなたは、誰？' },
          { who: 'narr', name: '？？？', text: 'リナ。お父さんをさがしてるの。お父さん、ずっと泣いてるから。' },
          { who: 'narr', text: '小さな声は、それきり消えた。' },
        ],
      },
      {
        id: '7-3', no: 3, name: '紅いフード', stageId: 'highland', difficulty: 'hard', turnGoal: 12,
        enemies: [{ id: 'hood_sword', level: 47, stars: 5 }, { id: 'shadow_assassin', level: 46, stars: 5 }],
        before: [
          { who: 'hood_sword', text: '久しぶりね、光の紋章の英雄。腕がなまっていないか、確かめさせて。', right: true },
          { who: K, text: '……ルージュ。' },
          { who: A, text: 'また何かたくらんでるの？' },
          { who: 'hood_sword', text: 'たくらんでいたら、こんなに正直に名乗らないわ。', right: true },
        ],
        after: [
          { who: 'hood_sword', text: '合格。……冥府の門が、まだ閉じきっていないの。死者はそこから迷い出ている。', right: true },
          { who: 'hood_sword', text: '影を見守ると決めたのは、私も同じ。しばらく手を貸すわ。それが私の償い。', right: true },
          { who: M, text: '信じていいのかしら。' },
          { who: C, text: '……信じてみましょう。影を知っている人の力が、きっと要ります。' },
        ],
      },
      {
        id: '7-4', no: 4, name: '死者の行列', stageId: 'terraces', difficulty: 'hard', turnGoal: 12,
        enemies: [{ id: 'shadow_guard', level: 46, stars: 5 }, { id: 'skeleton_warrior' }, { id: 'skeleton_warrior' }, { id: 'wisp' }],
        before: [
          { who: 'narr', text: '段々の砦跡を、死者の列が北へ進んでいく。先頭には、古い鎧の騎士がいた。' },
          { who: 'shadow_guard', name: '亡霊の騎士', text: '生者は、ここで引き返せ。', right: true },
          { who: K, text: 'その鎧の紋……父の隊の紋だ。' },
        ],
        after: [
          { who: 'shadow_guard', name: '亡霊の騎士', text: 'その剣筋……バルド隊長の息子か。', right: true },
          { who: 'shadow_guard', name: '亡霊の騎士', text: '隊長は生きている。十年前から、門の向こうで、ひとり門を押さえておられる。', right: true },
          { who: K, text: '父が……生きている？' },
          { who: A, text: 'アルト！ 行こう、門まで！' },
        ],
      },
      {
        id: '7-5', no: 5, name: '門へ続く橋', stageId: 'bridge', difficulty: 'hard', turnGoal: 12,
        enemies: [{ id: 'dark_elf_sniper' }, { id: 'shadow_hunter', level: 46, stars: 5 }, { id: 'skeleton_warrior' }, { id: 'troll' }],
        before: [
          { who: 'hood_sword', text: 'この橋の先が、冥府の門。死者も魔物も、門に引き寄せられているわ。', right: true },
          { who: C, text: '声がたくさん……みんな、門の向こうへ帰りたがっています。' },
          { who: K, text: '……前は俺が引き受ける。誰も欠けさせない。' },
        ],
        after: [
          { who: M, text: 'アルト、さっきから一人で前に出すぎよ。' },
          { who: C, text: '約束しましたよね。一人で突っ込みそうになったら、私が止めるって。' },
          { who: K, text: '……すまない。父のことを聞いて、焦っていた。' },
        ],
      },
      {
        id: '7-6', no: 6, name: '冥府の門番', stageId: 'fortress', difficulty: 'hard', turnGoal: 14, boss: true,
        enemies: [{ id: 'hydra' }, { id: 'necromancer' }, { id: 'wisp' }],
        before: [
          { who: 'narr', text: '崖の上に、黒い門が口を開けていた。その前で、いくつもの首を持つ番犬が吠える。', cg: 'ev_gate' },
          { who: 'hood_sword', text: '冥府の番犬よ。門に近づく者は、生者も死者もかみ砕く。', right: true },
          { who: 'hydra', face: 'hydra', name: '冥府の番犬', text: 'グルルル……ガウッ！', right: true },
          { who: A, text: '門の向こうにアルトのお父さんがいるなら、ここで止まれない！' },
        ],
        after: [
          { who: 'narr', text: '番犬が倒れると、門の奥から、低い声が響いた。' },
          { who: 'narr', name: 'バルド（声）', text: '……来るな、アルト。ここは、生きた者の来る場所ではない。' },
          { who: K, text: '父さん！' },
          { who: 'narr', text: '声はそれきり途切れた。一行は、冥府へ降りると決めた。第7章 完。' },
        ],
      },
    ],
  },
  {
    id: 8,
    part: 3,
    title: '第8章 冥府の都',
    subtitle: '死者の国で、囚われた師匠と召喚士の過去にめぐり会う',
    art: 'ch8',
    stages: [
      {
        id: '8-1', no: 1, name: '死者の国', stageId: 'canyon', difficulty: 'hard', turnGoal: 12,
        enemies: [{ id: 'skeleton_warrior' }, { id: 'skeleton_warrior' }, { id: 'wisp' }, { id: 'necromancer' }],
        before: [
          { who: 'narr', text: '門をくぐると、色のない谷が広がっていた。空には、紫の月がひとつ浮かんでいる。', cg: 'ch8' },
          { who: 'abyss_knight', text: 'ここが冥府だ。竜の眠りの、さらに底にある国。案内しよう。', right: true },
          { who: A, text: 'ヴァルゼス！ 来てくれたんだ。' },
          { who: 'abyss_knight', text: '十年前、我はあの騎士を門の奥へ通した。今度は、その息子を通す番だ。', right: true },
        ],
        after: [
          { who: M, text: '魔力が重い……長くいたら、生きた者は影に染まりそうね。' },
          { who: 'abyss_knight', text: 'だから急げ。冥府の都は、谷の先だ。', right: true },
        ],
      },
      {
        id: '8-2', no: 2, name: '宵闇の番人', stageId: 'terraces', difficulty: 'hard', turnGoal: 12,
        enemies: [{ id: 'dusk_mage', level: 47, stars: 5 }, { id: 'skeleton_warrior' }, { id: 'goblin_shield' }],
        before: [
          { who: 'dusk_mage', text: 'また会ったわね。今の雇い主は、冥府の召喚士。都の牢の鍵は、私が預かっているの。', right: true },
          { who: M, text: '牢……？ そこに誰がいるの？' },
          { who: 'dusk_mage', text: '知りたければ、宵闇の魔法に勝ってからね。', right: true },
        ],
        after: [
          { who: 'dusk_mage', text: '……負けよ。牢の塔には、外から連れてこられた魔導士がひとり。召喚士は「オルガ」と呼んでいたわ。', right: true },
          { who: M, text: 'オルガ……師匠！' },
        ],
      },
      {
        id: '8-3', no: 3, name: '嘆きの川', stageId: 'riverside', difficulty: 'hard', turnGoal: 12,
        enemies: [{ id: 'wisp' }, { id: 'wisp' }, { id: 'harpy' }, { id: 'dark_elf_sniper' }],
        before: [
          { who: 'narr', text: '灰色の川が、ゆっくりと流れている。川の上を、たくさんの魂が漂っていた。' },
          { who: C, text: '声が多すぎて……頭が割れそうです。' },
          { who: A, text: 'ノエル、私の手につかまって。大丈夫、そばにいるよ。' },
        ],
        after: [
          { who: 'narr', name: 'リナ（声）', text: 'おねえちゃん、また会えた。' },
          { who: 'narr', name: 'リナ（声）', text: 'わたしのお父さん、ザカールっていうの。むかしは紋章を守る人だった。' },
          { who: C, text: 'ザカール……。リナちゃん、お父さんは今、どこに？' },
          { who: 'narr', name: 'リナ（声）', text: 'いちばん奥の門。わたしに会うために、門をこわそうとしてるの。' },
        ],
      },
      {
        id: '8-4', no: 4, name: '牢獄の塔', stageId: 'fortress', difficulty: 'hard', turnGoal: 13,
        enemies: [{ id: 'necromancer' }, { id: 'skeleton_warrior' }, { id: 'shadow_guard', level: 47, stars: 5 }, { id: 'goblin_shield' }],
        before: [
          { who: 'narr', text: '都の外れに、黒い塔がそびえていた。' },
          { who: M, text: '師匠は、あの塔の上にいる。……もう、待たせない。' },
          { who: K, text: '道は俺が開く。ルミナは前だけ見ていろ。' },
        ],
        after: [
          { who: 'narr', name: 'オルガ', face: 'olga', right: true, text: '……来てしまったのね、ルミナ。帰りなさい。ここは、あなたの来る場所じゃない。' },
          { who: M, text: 'いやよ！ 何年探したと思ってるの！' },
          { who: 'narr', name: 'オルガ', face: 'olga', right: true, text: '私は、門を広げる研究をさせられているの。逃げれば、門ごと地上があふれる。' },
          { who: 'hood_sword', text: '鎖に、召喚士の魔力が結びつけてあるわ。番人を倒さない限り、外れない。', right: true },
        ],
      },
      {
        id: '8-5', no: 5, name: 'オルガの話', stageId: 'highland', difficulty: 'hard', turnGoal: 13,
        enemies: [{ id: 'shadow_assassin', level: 48, stars: 5 }, { id: 'shadow_hunter', level: 48, stars: 5 }, { id: 'wisp' }],
        before: [
          { who: 'narr', text: '塔を囲む影の追手を食い止めながら、オルガは召喚士の過去を語った。' },
          { who: 'narr', name: 'オルガ', face: 'olga', right: true, text: 'ザカールは、昔、紋章を守る一族の長だった。' },
          { who: 'narr', name: 'オルガ', face: 'olga', right: true, text: '紋章の封印を強める儀式の夜、門のそばにいた娘のリナが、向こうへ引き込まれたの。' },
          { who: C, text: 'だから、門を開いて……リナちゃんを取り戻そうと。' },
          { who: 'narr', name: 'オルガ', face: 'olga', right: true, text: '十年前、彼は最初に門をこじ開けようとした。それを命がけで止めたのが、バルドよ。' },
        ],
        after: [
          { who: K, text: '父は……止めたあと、どうなった。' },
          { who: 'narr', name: 'オルガ', face: 'olga', right: true, text: '門の内側に残って、今も押さえているわ。でも十年の影で、半分のまれかけている。' },
          { who: A, text: '急がなきゃ。アルトのお父さんも、リナちゃんも。' },
        ],
      },
      {
        id: '8-6', no: 6, name: '冥府の召喚士', stageId: 'lair', difficulty: 'hard', turnGoal: 15, boss: true,
        enemies: [{ id: 'abyss_summoner', level: 48, stars: 5 }, { id: 'necromancer' }, { id: 'skeleton_warrior' }, { id: 'skeleton_warrior' }],
        before: [
          { who: 'abyss_summoner', face: 'zakar', text: 'オルガを連れ出すつもりか。紋章の英雄。', right: true },
          { who: M, text: '師匠は返してもらうわ、ザカール！' },
          { who: 'abyss_summoner', face: 'zakar', text: '……その名を、どこで聞いた。', right: true },
          { who: C, text: 'リナちゃんからです。あなたが泣いているって、ずっと心配しています。' },
          { who: 'abyss_summoner', face: 'zakar', text: '黙れ！ 娘の名を、軽々しく口にするな！', right: true },
        ],
        after: [
          { who: 'narr', text: '鎖が砕け、オルガは自由になった。' },
          { who: 'abyss_summoner', face: 'zakar', text: '娘に会うためなら、私は何度でも門を開く。……最奥の門で待っている。', right: true },
          { who: 'narr', text: '召喚士は影に溶け、消えた。第8章 完。' },
        ],
      },
    ],
  },
  {
    id: 9,
    part: 3,
    title: '第9章 十年の門',
    subtitle: '門の最奥で、十年待ち続けた者たちがいる',
    art: 'ch9',
    stages: [
      {
        id: '9-1', no: 1, name: '門の回廊', stageId: 'canyon', difficulty: 'hard', turnGoal: 13,
        enemies: [{ id: 'shadow_guard', level: 48, stars: 5 }, { id: 'shadow_guard', level: 48, stars: 5 }, { id: 'wisp' }],
        before: [
          { who: 'narr', text: '冥府の最奥へ続く回廊。両側の壁に、黒い鎧の騎士たちが並んでいた。', cg: 'ch9' },
          { who: 'shadow_guard', name: '亡霊の騎士', text: 'ここから先は、隊長が十年守ってきた場所。生半可な覚悟では通せぬ。', right: true },
          { who: K, text: '父さんに会いに来た。覚悟なら、ある。' },
        ],
        after: [
          { who: 'shadow_guard', name: '亡霊の騎士', text: '……隊長と同じ目だ。行け。そして、隊長を連れて帰ってくれ。', right: true },
        ],
      },
      {
        id: '9-2', no: 2, name: 'リナの花畑', stageId: 'hills', difficulty: 'hard', turnGoal: 13,
        enemies: [{ id: 'skeleton_warrior' }, { id: 'necromancer' }, { id: 'shadow_hunter', level: 49, stars: 5 }],
        before: [
          { who: 'narr', text: '冥府の中に、ひとつだけ色のある場所があった。白い花が、一面に咲いている。', cg: 'ev_flowers' },
          { who: 'narr', name: 'リナ（声）', text: 'ここ、お父さんがむかし植えてくれた花なの。' },
          { who: C, text: 'リナちゃん。お父さんに、伝えたいことはありますか。' },
        ],
        after: [
          { who: 'narr', name: 'リナ（声）', text: '「もう泣かないで。わたしはずっと、そばにいるよ」って。' },
          { who: C, text: '……必ず届けます。約束です。' },
          { who: A, text: 'ノエル、かっこいい顔してる。' },
        ],
      },
      {
        id: '9-3', no: 3, name: '師弟の魔法', stageId: 'sky', difficulty: 'hard', turnGoal: 13,
        enemies: [{ id: 'harpy' }, { id: 'harpy' }, { id: 'dark_elf_sniper' }, { id: 'wisp' }],
        before: [
          { who: 'narr', name: 'オルガ', face: 'olga', right: true, text: 'ルミナ。あの夜、何も言わずにいなくなって、ごめんなさい。' },
          { who: M, text: '謝るのは、帰ってからにして。……今は、一緒に戦ってくれるんでしょ。' },
          { who: 'narr', name: 'オルガ', face: 'olga', right: true, text: 'ええ。あなたの魔法がどこまで育ったか、見せてちょうだい。' },
        ],
        after: [
          { who: 'narr', name: 'オルガ', face: 'olga', right: true, text: '……強くなったわね。もう、私の弟子じゃなくて、立派な魔法使い。' },
          { who: M, text: 'それは……仲間がいたからよ。' },
        ],
      },
      {
        id: '9-4', no: 4, name: '冥府の大軍', stageId: 'bridge', difficulty: 'hard', turnGoal: 13,
        enemies: [{ id: 'troll' }, { id: 'orc_chief' }, { id: 'skeleton_warrior' }, { id: 'skeleton_warrior' }],
        before: [
          { who: 'narr', text: '最奥の門の手前。冥府の軍勢が、地鳴りのように押し寄せてくる。' },
          { who: 'crimson_sword', text: '間に合ったな！ 後ろは俺たちが守る。前は任せた！', right: true },
          { who: 'elf_archer', text: 'あのときの橋と同じです。今度も、きっと抜けられます！', right: true },
          { who: 'hood_sword', text: '私も残るわ。影の扱いなら、慣れているもの。', right: true },
        ],
        after: [
          { who: C, text: 'カイエンさん、リーフェさん、ルージュさん……必ず、追いつきます！' },
          { who: 'narr', text: '一行は、最奥の門へ駆けこんだ。' },
        ],
      },
      {
        id: '9-5', no: 5, name: '十年の門', stageId: 'fortress', difficulty: 'hard', turnGoal: 14,
        enemies: [{ id: 'shadow_guard', level: 50, stars: 5 }, { id: 'skeleton_warrior' }, { id: 'skeleton_warrior' }],
        before: [
          { who: 'narr', text: '門の前に、黒い影をまとった騎士が立っていた。盾には、アルトと同じ紋。' },
          { who: 'shadow_guard', name: 'バルド', face: 'baldo', text: '……誰であろうと、この門は通さぬ。', right: true },
          { who: K, text: '父さん、俺だ。アルトだ！' },
          { who: 'shadow_guard', name: 'バルド', face: 'baldo', text: '……門を、守らねば……。', right: true },
          { who: C, text: '影に心をのまれています。アルトさん、呼び続けてください。私が光で支えます！' },
        ],
        after: [
          { who: 'narr', name: 'バルド', face: 'baldo', right: true, text: '……アルト、か。大きくなったな。' },
          { who: K, text: '……十年、ずっと、ここに。' },
          { who: 'narr', name: 'バルド', face: 'baldo', right: true, text: '門を押さえるのは、騎士の務めだ。だがもう、ひとりでは限界だった。' },
          { who: A, text: 'アルト、泣いてもいいんだよ。' },
          { who: K, text: '……今は、少しだけ。' },
        ],
      },
      {
        id: '9-6', no: 6, name: '冥府の召喚士ザカール', stageId: 'lair', difficulty: 'hard', turnGoal: 16, boss: true,
        enemies: [{ id: 'abyss_summoner', level: 50, stars: 5 }, { id: 'dragon' }],
        before: [
          { who: 'abyss_summoner', face: 'zakar', text: 'バルドが倒れた今、門を止める者はいない。リナ、もうすぐ会えるぞ。', right: true },
          { who: 'narr', text: '召喚士の背後で門が開き、影に染まった紫晶竜が姿を現した。' },
          { who: M, text: '門を開けば、冥府も地上もあふれる。リナちゃんがそれを望んでると思うの！？' },
          { who: K, text: 'みんな、行くぞ。誰も欠けずに、帰る！' },
        ],
        after: [
          { who: 'abyss_summoner', face: 'zakar', text: '……まだだ。娘に、もう一度……。', right: true },
          { who: C, text: 'ザカールさん。リナちゃんからの言葉です。「もう泣かないで。わたしはずっと、そばにいるよ」。' },
          { who: 'abyss_summoner', face: 'zakar', text: '……リナ……。', right: true },
          { who: 'narr', name: 'リナ（声）', text: 'お父さん。お花、ずっと咲いてるよ。' },
          { who: 'abyss_summoner', face: 'zakar', text: '……私は、娘を泣かせていたのか。', right: true },
          { who: 'abyss_summoner', face: 'zakar', text: '門は、私が内側から閉じる。バルドの十年は、今日から私が引き受けよう。リナと、ここで。', right: true },
          { who: 'narr', text: '門が静かに閉じていく。最後のすき間から、白い花びらがひとつ、地上の風に舞った。', cg: 'none' },
          { who: 'narr', text: '数日後。村の教会の鐘が、今度は朝に鳴った。', cg: 'ev_ending3' },
          { who: 'narr', name: 'バルド', face: 'baldo', right: true, text: 'ただいま、アルト。' },
          { who: K, text: '……おかえり、父さん。' },
          { who: 'narr', name: 'オルガ', face: 'olga', right: true, text: 'さて、ルミナ。研究の続きは、あなたたちの旅を見ながらにしようかしら。' },
          { who: A, text: 'うん、冒険はまだまだ続くよ！' },
          { who: 'narr', text: 'ウィンクルクロニクル 第三部 完。' },
        ],
      },
    ],
  },
  // ======== 第四部「竜血の誓い」（10〜12章）：主人公はカイエン。DECISIONS 459 ========
  {
    id: 10,
    part: 4,
    title: '第10章 竜血のうずき',
    subtitle: '星が戻った空の下で、竜の血が騒ぎ出す',
    art: 'ch10',
    stages: [
      {
        id: '10-1', no: 1, name: '赤い目の魔物', stageId: 'meadow', difficulty: 'hard', turnGoal: 13,
        enemies: [{ id: 'dragonblood_soldier' }, { id: 'dragonblood_soldier' }, { id: 'goblin_archer' }, { id: 'earth_drake' }, { id: 'dragonblood_shaman' }],
        before: [
          { who: 'narr', text: '冥府の門が閉じて、ひと月。アルトたちが村で穏やかな日々を送っていたころ。', cg: 'ch10' },
          { who: 'narr', text: '遠く離れた街道で、もうひとつの冒険者たちが剣を抜いていた。' },
          { who: KA, text: 'またか！ 今週だけで三つめの村だぞ。' },
          { who: LI, text: '魔物の目が、赤く光っています。普通の魔物ではありません。' },
          { who: GA, text: '……下がっていろ。こいつらは、俺が引き受ける。' },
        ],
        after: [
          { who: LI, text: '倒れた魔物の腕に、鱗が……竜の鱗です。' },
          { who: KA, text: '魔物に竜の鱗？ どういうことだ。' },
          { who: GA, text: '…………。' },
          { who: LI, text: 'ガルド？ 顔色が悪いですよ。' },
          { who: GA, text: '……なんでもない。血が、少し騒いだだけだ。' },
        ],
      },
      {
        id: '10-2', no: 2, name: '竜鱗の行商', stageId: 'riverside', difficulty: 'hard', turnGoal: 13,
        enemies: [{ id: 'dragonblood_shaman' }, { id: 'goblin_bomber' }, { id: 'dragon_hunter_archer' }, { id: 'dragonblood_soldier' }, { id: 'earth_drake' }],
        before: [
          { who: 'narr', text: '川辺の市場で、竜血の呪術師とゴブリンたちが、赤い薬を売りさばいていた。' },
          { who: 'dragonblood_shaman', face: 'dragonblood_shaman', text: '竜の血の薬だよ！ ひと口で、竜みたいに強くなれる！', right: true },
          { who: KA, text: 'さっきの魔物も、これを飲まされたんだな。' },
          { who: LI, text: '飲んだ人は、正気を失っていました。売らせるわけにはいきません！' },
        ],
        after: [
          { who: LI, text: '薬の箱に、焼き印があります。竜の頭を貫く槍……。' },
          { who: GA, text: '……竜狩りの印だ。' },
          { who: KA, text: '知ってるのか、ガルド。' },
          { who: GA, text: '……北だ。薬は、北の雪山の向こうから来ている。' },
        ],
      },
      {
        id: '10-3', no: 3, name: '雪山の魔女', stageId: 'highland', difficulty: 'hard', turnGoal: 13, joins: FR,
        enemies: [{ id: FR, level: 50, stars: 5 }, { id: 'thunder_wyvern' }, { id: 'thunder_wyvern' }, { id: 'dragon_hunter_archer' }],
        before: [
          { who: 'narr', text: '北へ向かう峠は、吹雪に閉ざされていた。' },
          { who: FR, text: '……来ないで。あなたたちも、竜の薬を運ぶ人たちでしょう。', right: true },
          { who: KA, text: '違う！ 俺たちはそれを止めに来たんだ。' },
          { who: FR, text: '……信じない。みんな、そう言って山を荒らしていくから。', right: true },
          { who: LI, text: 'カイエン、話は後です。吹雪がもっと強くなります！' },
        ],
        after: [
          { who: FR, text: '……ほんとうに、違ったのね。ごめんなさい。', right: true },
          { who: FR, text: '薬を運ぶ人たちは、峠の先の古い砦へ入っていったわ。', right: true },
          { who: FR, text: 'そこから先は、竜の谷。', right: true },
          { who: KA, text: '道案内を頼めるか？ 雪山のことは、俺たちじゃわからない。' },
          { who: FR, text: '……少しだけなら。ひとりで凍らせて回るのにも、疲れたから。', right: true },
        ],
      },
      {
        id: '10-4', no: 4, name: 'ガルドの昔話', stageId: 'terraces', difficulty: 'hard', turnGoal: 13,
        enemies: [{ id: 'dragonblood_soldier' }, { id: 'earth_drake' }, { id: 'goblin_shield' }, { id: 'dragonblood_soldier' }],
        before: [
          { who: 'narr', text: '峠の砦跡で、一行は火を囲んだ。' },
          { who: 'narr', text: 'ガルドが、自分から口を開いたのは初めてだった。' },
          { who: GA, text: '……俺は、親の顔を知らない。拾ってくれたのは、竜狩りの男だった。' },
          { who: GA, text: '名はドラクス。俺が八つのとき、倒した竜の血を、頭から浴びせた。' },
          { who: LI, text: '子どもに、そんなことを……。' },
          { who: GA, text: 'それから俺は、殴られても倒れなくなった。' },
          { who: GA, text: 'あいつは喜んで、俺を「竜の血を引く戦士」と呼んだ。' },
          { who: KA, text: '……天の頂でルージュの門を守ってたときも、そう名乗ってたな。' },
          { who: GA, text: 'あいつから逃げたあとも、俺は誰かに使われる生き方しか知らなかった。' },
          { who: 'narr', text: 'そのとき、砦の奥で、赤い目が光った。' },
        ],
        after: [
          { who: KA, text: 'ガルド。お前が何者に作られたかなんて、関係ない。' },
          { who: KA, text: 'お前は俺たちの仲間だ。' },
          { who: GA, text: '……償いは、まだ終わっていない。' },
          { who: KA, text: 'だから一緒にやるんだろ。「償いは後だ」って言ったのは、俺だからな。' },
        ],
      },
      {
        id: '10-5', no: 5, name: '暴れる血', stageId: 'bridge', difficulty: 'hard', turnGoal: 13,
        enemies: [{ id: GA, level: 51, stars: 5 }, { id: 'dragonblood_soldier' }, { id: 'earth_drake' }, { id: 'dragonblood_soldier' }],
        before: [
          { who: 'narr', text: '竜の谷へ続くつり橋。その途中で、ガルドが急に膝をついた。' },
          { who: GA, text: 'ぐ……血が……谷の奥から、呼ばれている……！', right: true },
          { who: FR, text: '目が、赤く……！ 下がって！' },
          { who: KA, text: 'ガルド！ しっかりしろ！' },
          { who: GA, text: '……離れろ、カイエン……でないと、お前を……！', right: true },
        ],
        after: [
          { who: 'narr', text: 'ガルドは膝をついたまま、荒い息をしていた。赤い光が、少しずつ引いていく。' },
          { who: GA, text: '……俺に、近づくな。', right: true },
          { who: 'narr', text: 'ガルドは橋の向こうへ走り去った。' },
          { who: LI, text: 'ガルド！' },
          { who: KA, text: '……追うぞ。あいつを一人にはさせない。' },
        ],
      },
      {
        id: '10-6', no: 6, name: '竜血の巨人', stageId: 'lair', difficulty: 'hard', turnGoal: 15, boss: true,
        enemies: [{ id: 'dragonblood_giant' }, { id: 'goblin_bomber' }, { id: 'dragonblood_soldier' }, { id: 'earth_drake' }],
        before: [
          { who: 'narr', text: '谷の入口の洞窟に、竜の血を飲まされた巨人がうずくまっていた。' },
          { who: 'dragonblood_giant', face: 'cyclops', name: '竜血の巨人', text: 'グ、ガァァッ……！', right: true },
          { who: FR, text: '体じゅうに、鱗が生えてる……。' },
          { who: KA, text: 'ガルドの足跡は、この奥へ続いてる。押し通る！' },
        ],
        after: [
          { who: 'narr', text: '巨人が倒れると、洞窟の奥から、乾いた拍手が響いた。' },
          { who: DX, face: 'drax', text: '見事だ。竜の血を与えた巨人を、ただの剣士が倒すとはな。', right: true },
          { who: KA, text: 'お前がドラクスか。ガルドはどこだ！' },
          { who: DX, face: 'drax', text: 'あれは私の作品だ。', right: true },
          { who: DX, face: 'drax', text: '紫晶竜の亡骸が目を覚ませば、竜の血を引く者はみな、主のもとへ帰る。', right: true },
          { who: DX, face: 'drax', text: '竜の墓場で会おう、紅蓮の剣士。それまで、あの子が持てばいいがな。', right: true },
          { who: 'narr', text: '竜狩りは、赤い霧とともに消えた。第10章 完。' },
        ],
      },
    ],
  },
  {
    id: 11,
    part: 4,
    title: '第11章 竜の谷',
    subtitle: '雷竜の谷で、竜を狩る者の影を追う',
    art: 'ch11',
    stages: [
      {
        id: '11-1', no: 1, name: '雷鳴の谷', stageId: 'canyon', difficulty: 'hard', turnGoal: 14,
        enemies: [{ id: 'thunder_wyvern' }, { id: 'thunder_wyvern' }, { id: 'dragon_hunter_archer' }, { id: 'goblin_archer' }, { id: 'dragonblood_shaman' }],
        before: [
          { who: 'narr', text: '竜の谷には、絶えず雷が落ちていた。', cg: 'ch11' },
          { who: 'storm_dragoon', text: '止まれ！ ……なんだ、カノンの言ってた紋章の英雄じゃないのか。', right: true },
          { who: KA, text: 'そっちの仲間だ。俺はカイエン。竜狩りを追って来た。' },
          { who: 'storm_dragoon', text: '竜狩り？ ちょうどいい。谷の上に、狩人どもの見張りがいる。', right: true },
          { who: 'storm_dragoon', text: '手を貸せ！', right: true },
        ],
        after: [
          { who: 'storm_dragoon', text: '腕は悪くないな。俺はジーク。この谷の竜騎士だ。', right: true },
          { who: 'storm_dragoon', text: 'ここ十日で、谷の竜が三頭さらわれた。竜騎士の詰め所も襲われてる。', right: true },
        ],
      },
      {
        id: '11-2', no: 2, name: '竜騎士の詰め所', stageId: 'sky', difficulty: 'hard', turnGoal: 14,
        enemies: [{ id: 'earth_drake' }, { id: 'earth_drake' }, { id: 'goblin_shield' }, { id: 'dragonblood_soldier' }, { id: 'dragon_hunter_archer' }],
        before: [
          { who: 'narr', text: '崖の上の詰め所に、赤い目の地竜たちが押し寄せていた。' },
          { who: 'seraph_knight', text: 'ジーク、遅いです。……そちらの方々は？', right: true },
          { who: 'storm_dragoon', text: '紋章の英雄の仲間だ。手を貸してくれるってさ。', right: true },
          { who: 'seraph_knight', text: 'セラフィナです。竜血の兵は痛みを感じません。', right: true },
          { who: 'seraph_knight', text: '倒れるまで止まらないと思ってください。', right: true },
        ],
        after: [
          { who: 'seraph_knight', text: '竜血の兵は、みな同じことを言っていました。「墓場が呼んでいる」と。', right: true },
          { who: FR, text: 'ガルドさんも、谷の奥から呼ばれてるって……。' },
          { who: 'seraph_knight', text: '竜の墓場。紫晶竜の亡骸が運ばれた場所です。', right: true },
          { who: 'seraph_knight', text: 'ドラクスは、亡骸から血を集めているのでしょう。', right: true },
        ],
      },
      {
        id: '11-3', no: 3, name: '夜の狩人', stageId: 'highland', difficulty: 'hard', turnGoal: 14,
        enemies: [{ id: 'shadow_hunter', level: 51, stars: 5 }, { id: 'thunder_wyvern' }, { id: 'dragon_hunter_archer' }, { id: 'dragonblood_soldier' }, { id: 'thunder_wyvern' }],
        before: [
          { who: 'narr', text: '夜。竜の巣へ向かう道に、黒い影が弓を構えていた。' },
          { who: 'shadow_hunter', text: '……竜の卵は、渡してもらう。依頼だ。', right: true },
          { who: LI, text: '卵まで盗むつもりですか！' },
          { who: KA, text: '依頼主はドラクスだな。悪いが、ここは通さない！' },
        ],
        after: [
          { who: 'shadow_hunter', text: '……負けた。依頼は、ここまでだ。', right: true },
          { who: 'shadow_hunter', text: 'ドラクスは、卵の中の若い血を欲しがっていた。', right: true },
          { who: 'shadow_hunter', text: '古い竜の血だけでは、亡骸が起きないらしい。', right: true },
          { who: 'shadow_hunter', text: 'それと……途中で、大きな男に会った。', right: true },
          { who: 'shadow_hunter', text: '赤い目で、ひとりでドラクスの手下を潰して回っていた。', right: true },
          { who: KA, text: 'ガルドだ……！' },
        ],
      },
      {
        id: '11-4', no: 4, name: 'ガルドの足跡', stageId: 'hills', difficulty: 'hard', turnGoal: 14,
        enemies: [{ id: 'dragonblood_chief' }, { id: 'earth_drake' }, { id: 'dragonblood_shaman' }, { id: 'dragonblood_soldier' }, { id: 'dragon_hunter_archer' }],
        before: [
          { who: 'narr', text: '丘の上には、倒れた竜血兵が何人も転がっていた。' },
          { who: LI, text: 'みんな、一撃で……ガルドです。' },
          { who: FR, text: 'ガルドさん、ドラクスを一人で止めようとしてるのね。' },
          { who: KA, text: 'あのばか。俺たちを巻き込まないためか。' },
          { who: KA, text: '……それが一番の迷惑だってのに。' },
        ],
        after: [
          { who: LI, text: '血の跡が、墓場の方へ続いています。ガルドも、傷を負っているみたいです。' },
          { who: KA, text: '急ぐぞ。あいつが倒れる前に追いつく。' },
        ],
      },
      {
        id: '11-5', no: 5, name: '竜狩りの砦', stageId: 'fortress', difficulty: 'hard', turnGoal: 14,
        enemies: [{ id: DX, level: 52, stars: 5 }, { id: 'dragonblood_soldier' }, { id: 'dragonblood_soldier' }, { id: 'dragon_hunter_archer' }],
        before: [
          { who: 'narr', text: '谷の外れの砦に、旗がはためいていた。槍に貫かれた竜の旗だった。' },
          { who: DX, face: 'drax', text: 'また来たか、紅蓮の剣士。あの子なら、もう墓場の手前だ。', right: true },
          { who: KA, text: 'ガルドを「作品」と呼ぶのは、今日で終わりにさせてもらう！' },
          { who: DX, face: 'drax', text: '竜の血を引く者は、竜の亡骸に従う。私は、その手綱を握るだけだ。', right: true },
        ],
        after: [
          { who: DX, face: 'drax', text: '……ふん。卵が手に入らなかったのは惜しいが、まあいい。', right: true },
          { who: DX, face: 'drax', text: 'あの子の血も、若くて強い。亡骸を起こすには、十分だ。', right: true },
          { who: LI, text: 'まさか……ガルドを、亡骸を起こす贄にするつもりですか！' },
          { who: 'narr', text: 'ドラクスは砦の裏の崖から飛び降り、竜血兵に抱えられて去った。' },
        ],
      },
      {
        id: '11-6', no: 6, name: '竜血のヒュドラ', stageId: 'lair', difficulty: 'hard', turnGoal: 16, boss: true,
        enemies: [{ id: 'dragonblood_hydra' }, { id: 'goblin_bomber' }, { id: 'dragonblood_soldier' }, { id: 'thunder_wyvern' }],
        before: [
          { who: 'narr', text: '竜の墓場の入口。竜の血を飲まされたヒュドラが、道をふさいでいた。' },
          { who: 'storm_dragoon', text: '俺とセラフィナで、空の竜血兵を引きつける。お前らは首を落とせ！', right: true },
          { who: 'dragonblood_hydra', face: 'hydra', name: '竜血のヒュドラ', text: 'シュルル……シャアアッ！', right: true },
          { who: KA, text: '任せろ！' },
        ],
        after: [
          { who: 'narr', text: 'ヒュドラが倒れると、墓場の霧の向こうに、大きな影が立っていた。' },
          { who: GA, text: '……来るなと、言ったはずだ。', right: true },
          { who: KA, text: 'ガルド！ お前、腕が……！' },
          { who: 'narr', text: 'ガルドの片腕は、すでに紫の鱗におおわれていた。' },
          { who: GA, text: 'ドラクスを止めるのは、俺の償いだ。', right: true },
          { who: GA, text: '……お前たちを、巻き込むわけにはいかない。', right: true },
          { who: KA, text: '……次は、必ず連れ戻す。首に縄をつけてでもな。' },
          { who: 'narr', text: 'ガルドは霧の奥へ消えた。第11章 完。' },
        ],
      },
    ],
  },
  {
    id: 12,
    part: 4,
    title: '第12章 竜の墓場',
    subtitle: '竜の眠る地で、血と誓いに決着をつける',
    art: 'ch12',
    stages: [
      {
        id: '12-1', no: 1, name: '骨の平原', stageId: 'canyon', difficulty: 'hard', turnGoal: 14,
        enemies: [{ id: 'dragonbone_warrior' }, { id: 'dragonbone_warrior' }, { id: 'dragon_soulfire' }, { id: 'thunder_wyvern' }, { id: 'earth_drake' }],
        before: [
          { who: 'narr', text: '見渡すかぎり、竜の骨が並んでいた。', cg: 'ch12' },
          { who: 'narr', text: '風が骨の間を抜けるたび、低い声のような音がする。' },
          { who: FR, text: 'ここ……寒いのとは違う。ずっと、誰かに見られてる。' },
          { who: LI, text: '骨のあいだに、死霊が……竜の魔力に引き寄せられたのでしょう。' },
        ],
        after: [
          { who: 'narr', name: DRAGON_VOICE, text: '……生きた者よ。なぜ、竜の眠りの地へ来た。' },
          { who: KA, text: '仲間を連れ戻しに来た。それと、眠りを邪魔してるやつを止めに。' },
          { who: 'narr', name: DRAGON_VOICE, text: '……ならば、奥へ進め。紫の子の亡骸が、目を覚ましかけている。' },
        ],
      },
      {
        id: '12-2', no: 2, name: '墓守の問い', stageId: 'terraces', difficulty: 'hard', turnGoal: 14,
        enemies: [{ id: 'shadow_guard', level: 52, stars: 5 }, { id: 'dragon_soulfire' }, { id: 'dragon_soulfire' }, { id: 'dragonbone_warrior' }],
        before: [
          { who: 'narr', text: '墓場の中ほどに、竜の骨で組まれた祭壇があった。' },
          { who: 'narr', name: DRAGON_VOICE, text: '竜の血は、力であり、呪いだ。浴びた者は、いずれ竜の声に呼ばれる。' },
          { who: LI, text: 'ガルドを助ける方法は、ないのですか。' },
          { who: 'narr', name: DRAGON_VOICE, text: '血は抜けぬ。だが、帰る場所を覚えている者は、竜にはならぬ。' },
          { who: 'narr', name: DRAGON_VOICE, text: 'その者の帰る場所に、お前たちはなれるか。……力で示せ。' },
        ],
        after: [
          { who: 'narr', name: DRAGON_VOICE, text: '……よかろう。帰る場所を名乗るに足る。' },
          { who: KA, text: 'ああ。あいつの帰る場所は、俺たちだ。' },
        ],
      },
      {
        id: '12-3', no: 3, name: '帰ってきた見習いたち', stageId: 'bridge', difficulty: 'hard', turnGoal: 15,
        enemies: [{ id: 'earth_drake' }, { id: 'dragonblood_chief' }, { id: 'dragonbone_warrior' }, { id: 'dragonbone_warrior' }, { id: 'dragon_soulfire' }],
        before: [
          { who: 'narr', text: '墓場の奥へ続くつり橋に、竜血兵の大軍が押し寄せてきた。' },
          { who: KA, text: '数が多すぎる……！' },
          { who: K, text: 'カイエン！', right: true },
          { who: A, text: '間に合った！ ジークさんから知らせを聞いて、飛んできたの！', right: true },
          { who: K, text: '今度は、俺たちが後ろを守る。前は任せた。', right: true },
          { who: KA, text: '……ヒュドラの沼の手前の橋で、俺が言ったせりふだな、それ。' },
          { who: M, text: '借りは返す主義なのよ。行きなさい！', right: true },
          { who: C, text: 'ガルドさんを、必ず連れて帰ってきてください！', right: true },
        ],
        after: [
          { who: KA, text: 'アルト、恩に着る！' },
          { who: K, text: '……誰も置いていくな、カイエン。', right: true },
          { who: KA, text: 'ああ。お前の言葉、借りるぞ。' },
        ],
      },
      {
        id: '12-4', no: 4, name: '竜血の戦士', stageId: 'highland', difficulty: 'hard', turnGoal: 15,
        enemies: [{ id: GA, level: 53, stars: 5 }, { id: 'dragonblood_soldier' }, { id: 'dragonblood_soldier' }, { id: 'dragon_hunter_archer' }, { id: 'earth_drake' }],
        before: [
          { who: 'narr', text: '亡骸の手前で、ガルドが待っていた。' },
          { who: 'narr', text: '目は真っ赤に燃え、体の半分が鱗におおわれていた。' },
          { who: GA, text: '……帰れ、カイエン。もう、止まらない。', right: true },
          { who: KA, text: '止まらなくていい。ぶつかって来い。全部、受け止めてやる。' },
          { who: LI, text: 'ガルド、あなたの帰る場所は、ここにあります！' },
          { who: FR, text: '……私も、待ってる。だから、戻ってきて。' },
        ],
        after: [
          { who: 'narr', text: '剣と拳がぶつかり合い、ガルドは膝をついた。赤い光が、ゆっくりと消えていく。' },
          { who: GA, text: '……俺は、また誰かに使われるところだった。' },
          { who: KA, text: 'お前の償いは、俺も一緒に背負う。一人でやろうとするな。' },
          { who: GA, text: '……ああ。……すまない。いや、ありがとう、だな。' },
        ],
      },
      {
        id: '12-5', no: 5, name: '竜狩りドラクス', stageId: 'fortress', difficulty: 'hard', turnGoal: 15,
        enemies: [{ id: DX, level: 53, stars: 5 }, { id: 'earth_drake' }, { id: 'earth_drake' }, { id: 'dragonblood_soldier' }],
        before: [
          { who: DX, face: 'drax', text: '手綱を切ったか。だが、もう遅い。亡骸は、私の集めた血で満ちた。', right: true },
          { who: GA, text: 'ドラクス。お前に浴びせられた血で、俺は仲間を守る。' },
          { who: DX, face: 'drax', text: '作品が、作り手に逆らうか。', right: true },
          { who: KA, text: 'ガルドは作品じゃない。俺たちの仲間だ！' },
        ],
        after: [
          { who: DX, face: 'drax', text: '……ばかな。竜の血を、ここまで使いこなすとは……。', right: true },
          { who: 'narr', text: 'そのとき、背後の亡骸が、地鳴りとともに動いた。' },
          { who: DX, face: 'drax', text: '待て……私が主だ……私の言うことを……！', right: true },
          { who: 'narr', text: '竜の亡骸は、自分を呼び起こした男を一息で吹き飛ばした。' },
        ],
      },
      {
        id: '12-6', no: 6, name: '目覚めた亡骸', stageId: 'lair', difficulty: 'hard', turnGoal: 17, boss: true,
        enemies: [{ id: 'dragon' }, { id: 'dragonblood_soldier' }, { id: 'earth_drake' }, { id: 'dragonbone_warrior' }, { id: 'dragon_soulfire' }],
        before: [
          { who: 'narr', text: '紫の鱗を半分失った竜が、骨の翼を広げた。' },
          { who: 'narr', text: '影でも光でもない、ただ怒りだけの目をしていた。' },
          { who: 'narr', name: DRAGON_VOICE, text: '紫の子は、眠りを奪われて苦しんでいる。……眠らせてやってくれ。' },
          { who: 'dragon', face: 'dragon', name: '目覚めた亡骸', text: 'グォォ……ォォォ……！', right: true },
          { who: GA, text: '俺の血が、あいつの痛みを感じる。……今度は、俺が止める番だ。' },
          { who: KA, text: '行くぞ！ 誰も欠けずに、帰る！' },
        ],
        after: [
          { who: 'narr', text: '竜の亡骸は、ゆっくりと骨の平原に横たわった。紫の光が、空へほどけていく。', cg: 'ev_ending4' },
          { who: 'narr', name: DRAGON_VOICE, text: '……ありがとう、生きた者たち。紫の子は、ようやく眠れた。' },
          { who: 'narr', text: 'ガルドの腕の鱗が、静かに消えていった。' },
          { who: LI, text: 'ガルド、腕が……！' },
          { who: GA, text: '……血は、まだここにある。だが、もう呼ばれない。' },
          { who: FR, text: '帰る場所を、覚えていたからね。' },
          { who: 'narr', text: '数日後。竜の谷に、新しい竜の卵がひとつ孵った。' },
          { who: 'storm_dragoon', text: '竜騎士として礼を言う。お前らは、竜の恩人だ。', right: true },
          { who: KA, text: '礼ならガルドに言ってくれ。あいつが、一番体を張った。' },
          { who: GA, text: '……償いは、まだ続く。旅をしながら、な。' },
          { who: KA, text: 'ああ。次はどこへ行く？ 俺たちの冒険も、まだまだ続くぞ！' },
          { who: 'narr', text: 'ウィンクルクロニクル 第四部 完。' },
        ],
      },
    ],
  },
];

// 章の合間の会話（仲間4人の物語、storyInterludes.ts）を、初めて挑むときの会話の頭に入れる。DECISIONS 412
for (const c of STORY) for (const s of c.stages) {
  const pre = STORY_INTERLUDES[s.id];
  if (pre) s.before = [...pre, ...s.before];
}

// ステージの作り（DECISIONS 426）：敵は最大6体。足した敵の数だけ ★3 のターン数を延ばし、「移動＋わざ1回」（DECISIONS 427）に合わせて伸ばす。英雄の敵の星は元のまま
for (const c of STORY) for (const s of c.stages) {
  const d = STAGE_DESIGN[s.id];
  if (!d) continue;
  const orig = s.enemies;
  const before = (s.turnGoal + Math.max(0, d.foes.length - orig.length) + (d.goalAdd ?? 0)) * STORY_GOAL_MULT;
  s.turnGoal = Math.max(before, STORY_GOALS[s.id] ?? 0);
  s.enemies = d.foes.map((e) => {
    const o = orig.find((x) => x.id === e.id);
    const hero = !TANKS[e.id]?.monster;
    return hero ? { id: e.id, level: e.level ?? o?.level ?? 1, stars: o?.stars ?? 5 } : { id: e.id };
  });
  s.design = d;
}
// ラッキ（博打の銃使い）は 5-2 のあとで仲間に（まっすぐな弾のかぎ。DECISIONS 426）
const s52 = STORY.flatMap((c) => c.stages).find((s) => s.id === '5-2');
if (s52) s52.joins = 'gambler';

export const STORY_STAGES: StoryStage[] = STORY.flatMap((c) => c.stages);
export function storyStage(id: string): StoryStage | undefined {
  return STORY_STAGES.find((s) => s.id === id);
}
/** 第何部か */
export const partOf = (c: StoryChapter): number => c.part ?? 1;
export const STORY_PARTS: number[] = [...new Set(STORY.map(partOf))];
export const PART_NAME: Record<number, { title: string; shard: string }> = {
  1: { title: '第一部', shard: '紋章のかけら' },
  2: { title: '第二部', shard: '影の紋章の一片' },
  3: { title: '第三部', shard: '門の封印' },
  4: { title: '第四部', shard: '竜の鱗' },
};
export function chapterOf(id: string): StoryChapter | undefined {
  return STORY.find((c) => c.stages.some((s) => s.id === id));
}
