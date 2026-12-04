/**
 * ストーリーモード：章とステージ、戦闘の前後の会話（データ駆動。本文はここを書き換えるだけで差し替えられる）。DECISIONS 176。
 * 主人公の一行は はじめの3人（弓使い・魔法使い・聖職者）。会話の話し手は キャラID（一枚絵があれば出す）か 'narr'（語り）。
 */
import type { Difficulty } from '../core/types';
import type { TankId } from './tanks';

export type Speaker = TankId | 'narr';
export interface StoryLine {
  who: Speaker;
  text: string;
  /** 一枚絵を右に出す（敵・相手側） */
  right?: boolean;
  /** 名前の表示を変える（「？？？」など） */
  name?: string;
  /** この行から後ろに一枚絵の背景を出す（'none' で消す）。public/story/<id>.webp。DECISIONS 178 */
  cg?: StoryArt | 'none';
}

/** ストーリーの一枚絵（章の扉絵・出来事の絵） */
export type StoryArt = 'ch1' | 'ch2' | 'ch3' | 'ev_shatter' | 'ev_hydra' | 'ev_skyway' | 'ev_ending';
export const STORY_ART: readonly StoryArt[] = ['ch1', 'ch2', 'ch3', 'ev_shatter', 'ev_hydra', 'ev_skyway', 'ev_ending'];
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
  before: StoryLine[];
  after: StoryLine[];
}
export interface StoryChapter {
  id: number;
  title: string;
  subtitle: string;
  stages: StoryStage[];
}

/** 報酬（ダイヤは初めてのクリアと初めての★3で1回ずつ） */
export const STORY_REWARD = {
  firstClear: 50,
  firstClearBoss: 150,
  threeStars: 30,
};

const A: TankId = 'storm'; // 弓使い
const M: TankId = 'vulcan'; // 魔法使い
const C: TankId = 'medic'; // 聖職者

export const STORY: StoryChapter[] = [
  {
    id: 1,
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
          { who: M, text: 'ちょうどいいわ。修行の成果、見せてあげる。' },
          { who: C, text: '無茶はしないでくださいね。けがをしたら、すぐに癒やしますから。' },
        ],
        after: [
          { who: A, text: 'ふう……追い払えた。でも、どうして急に魔物が？' },
          { who: C, text: '昨夜、空が紫に光りました。紋章に何かあったのかもしれません。' },
        ],
      },
      {
        id: '1-2', no: 2, name: '土手の待ち伏せ', stageId: 'riverside', difficulty: 'easy', turnGoal: 7,
        enemies: [{ id: 'goblin_archer' }, { id: 'goblin_bomber' }, { id: 'goblin_shield' }],
        before: [
          { who: M, text: '川沿いの土手……いかにも待ち伏せされそうな場所ね。' },
          { who: 'goblin_bomber', text: 'ギギッ！ ニンゲン、ドカンするー！', right: true },
          { who: A, text: '爆弾持ちがいる！ 盾の後ろから投げてくるよ、高く撃って越えよう！' },
        ],
        after: [
          { who: C, text: 'ゴブリンが落としていったこれは……紫に光る石のかけら？' },
          { who: M, text: '紋章のかけらよ。魔物を呼び寄せる力がまだ残ってる。' },
        ],
      },
      {
        id: '1-3', no: 3, name: '丘の呪術師', stageId: 'hills', difficulty: 'easy', turnGoal: 7,
        enemies: [{ id: 'goblin_shaman' }, { id: 'goblin_archer' }, { id: 'goblin_bomber' }],
        before: [
          { who: 'goblin_shaman', text: 'カケラ、カエセ……カケラ、ワレラノ チカラ……', right: true },
          { who: A, text: '呪術師が仲間を強くしてる。先にあいつを狙おう！' },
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
          { who: 'orc_warrior', text: 'グオオ！ 小さき者ども、ここは通さん！', right: true },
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
          { who: 'harpy', text: 'キィィ！ 落ちろ、落ちろ！', right: true },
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
          { who: 'orc_chief', text: 'かけらは俺のものだ。この力で、草原も村も、ぜんぶ俺の国にしてやる！', right: true },
          { who: A, text: 'そんなこと、させない！' },
          { who: M, text: 'トロルまで連れてるなんて……でも、負ける気はしないわ。' },
          { who: C, text: '三人なら、大丈夫です。行きましょう！' },
        ],
        after: [
          { who: 'orc_chief', text: 'ぐ……かけらは、まだ……空の、上に……', right: true },
          { who: A, text: '空の上？ かけらが、まだたくさんあるってこと？' },
          { who: C, text: '黄昏の高原を越えた先に、浮遊島への道があると聞いたことがあります。' },
          { who: 'narr', text: '一行は、かけらの残りを求めて高原へ向かう。第1章 完。' },
        ],
      },
    ],
  },
  {
    id: 2,
    title: '第2章 黄昏の誓い',
    subtitle: '高原でめぐり会う、もうひとつの冒険者たち',
    stages: [
      {
        id: '2-1', no: 1, name: '黄昏の出会い', stageId: 'highland', difficulty: 'normal', turnGoal: 9,
        enemies: [{ id: 'crimson_sword', level: 8, stars: 4 }, { id: 'elf_archer', level: 8, stars: 4 }],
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
          { who: C, text: '骸骨は何度でも起き上がります。光でしっかり眠らせてあげないと。' },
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
          { who: 'dark_elf_sniper', text: '光の側の者か。主の邪魔はさせない。', right: true },
          { who: A, text: '闇エルフの狙撃手……遠くから狙ってくる。撃ち合いなら負けないよ！' },
        ],
        after: [
          { who: 'dark_elf_sniper', text: '……主は、冥府の門を開く。お前たちは、もう間に合わない。', right: true },
          { who: C, text: '冥府の門……！ 急ぎましょう。' },
        ],
      },
      {
        id: '2-4', no: 4, name: '死霊の砦', stageId: 'fortress', difficulty: 'normal', turnGoal: 10,
        enemies: [{ id: 'necromancer' }, { id: 'skeleton_warrior' }, { id: 'skeleton_warrior' }, { id: 'goblin_shaman' }],
        before: [
          { who: 'necromancer', text: 'くくく……かけらの力で、死者の軍勢はいくらでも増える。', right: true },
          { who: M, text: 'あなたが骸骨を操っていたのね。まとめて燃やしてあげる！' },
        ],
        after: [
          { who: 'necromancer', text: 'わしは……ただの……下僕……真の主は、空に……', right: true },
          { who: A, text: 'また「空」……やっぱり、浮遊島に何かあるんだ。' },
        ],
      },
      {
        id: '2-5', no: 5, name: 'つり橋の共闘', stageId: 'bridge', difficulty: 'normal', turnGoal: 10,
        enemies: [{ id: 'troll' }, { id: 'orc_warrior' }, { id: 'harpy' }, { id: 'dark_elf_sniper' }],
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
          { who: 'hydra', text: 'シャアアア……！', right: true, name: 'ヒュドラ' },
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
          { who: 'abyss_summoner', text: 'よく来たな。紋章を砕いたのは私だ。眠る竜を目覚めさせ、この世界を作り直すために。', right: true },
          { who: M, text: '世界を作り直す？ そのために、どれだけの村が襲われたと思ってるの！' },
          { who: 'abyss_summoner', text: '小さな犠牲だ。冥府の者たちよ、来たれ！', right: true },
        ],
        after: [
          { who: 'abyss_summoner', text: '……もう遅い。竜は、すでに目覚めた……深淵の騎士が、最後の門を守っている……', right: true },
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
          { who: 'dragon', text: 'グォォォォ……！', right: true, name: '紫晶竜' },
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
          { who: 'narr', text: 'アーチクロニクル 第一部 完。' },
        ],
      },
    ],
  },
];

export const STORY_STAGES: StoryStage[] = STORY.flatMap((c) => c.stages);
export function storyStage(id: string): StoryStage | undefined {
  return STORY_STAGES.find((s) => s.id === id);
}
export function chapterOf(id: string): StoryChapter | undefined {
  return STORY.find((c) => c.stages.some((s) => s.id === id));
}
