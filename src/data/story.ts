/**
 * ストーリーモード：章とステージ、戦闘の前後の会話（データ駆動。本文はここを書き換えるだけで差し替えられる）。DECISIONS 176。
 * 主人公の一行は はじめの3人（弓使い・騎士・聖職者）。魔法使いは 1-2 の後で仲間に加わる（DECISIONS 244）。会話の話し手は キャラID（一枚絵があれば出す）か 'narr'（語り）。
 */
import type { Difficulty } from '../core/types';
import type { TankId } from './tanks';
import { STORY_INTERLUDES } from './storyInterludes';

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
export type StoryArt = 'ch1' | 'ch2' | 'ch3' | 'ev_shatter' | 'ev_hydra' | 'ev_skyway' | 'ev_ending' | 'ch4' | 'ch5' | 'ch6' | 'ev_starspring' | 'ev_shadowdragon' | 'ev_ending2';
export const STORY_ART: readonly StoryArt[] = ['ch1', 'ch2', 'ch3', 'ev_shatter', 'ev_hydra', 'ev_skyway', 'ev_ending', 'ch4', 'ch5', 'ch6', 'ev_starspring', 'ev_shadowdragon', 'ev_ending2'];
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
  firstClear: 50,
  firstClearBoss: 150,
  threeStars: 30,
};

const A: TankId = 'storm'; // 弓使い
const K: TankId = 'guardian'; // 騎士
const M: TankId = 'vulcan'; // 魔法使い（1-2 の後で仲間に）
const C: TankId = 'medic'; // 聖職者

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
          { who: 'goblin_bomber', text: 'ギギッ！ ニンゲン、ドカンするー！', right: true },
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
          { who: 'goblin_shaman', text: 'カケラ、カエセ……カケラ、ワレラノ チカラ……', right: true },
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
        enemies: [{ id: 'necromancer' }, { id: 'skeleton_warrior' }, { id: 'goblin_shaman' }],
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
          { who: 'golem', text: 'ゴゴゴゴ……', right: true, name: '水晶ゴーレム' },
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
          { who: 'cyclops', text: 'オオオオ……！', right: true, name: '単眼の巨人' },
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
          { who: 'abyss_summoner', text: '影の紋章が満ちれば、冥府はこの世と重なる。待ちわびたぞ、この日を。', right: true },
          { who: M, text: 'また会ったわね。今度こそ、門ごと閉じてあげる！' },
        ],
        after: [
          { who: 'abyss_summoner', text: 'ぐ……だが遅い。ルージュはもう、天の頂にいる。', right: true },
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
          { who: 'dragon', text: 'グォォォォ……！', right: true, name: '影の紫晶竜' },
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
          { who: 'narr', text: 'アーチクロニクル 第二部 完。' },
        ],
      },
    ],
  },
];

// 章の合間の会話（仲間4人の物語、storyInterludes.ts）を、初めて挑むときの会話の頭に入れる。DECISIONS 410
for (const c of STORY) for (const s of c.stages) {
  const pre = STORY_INTERLUDES[s.id];
  if (pre) s.before = [...pre, ...s.before];
}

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
};
export function chapterOf(id: string): StoryChapter | undefined {
  return STORY.find((c) => c.stages.some((s) => s.id === id));
}
