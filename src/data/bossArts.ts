import type { TankId } from './tanks';

export type BossFilm = 'cleave' | 'venom' | 'amethyst' | 'shatter' | 'quake' | 'eclipse';
type Pattern = 'sweep' | 'rain' | 'breath' | 'nova' | 'fault' | 'mirror' | 'fangs' | 'pillars' | 'judgement' | 'rupture' | 'vortex' | 'extinction';
type Art = {
  owner: TankId; title: string; name: string; film: BossFilm; base: number; size: number;
  pattern: Pattern; aim: 'group' | 'nearest' | 'farthest' | 'weakest' | 'highest'; interval: number; hint: string;
};
// 初撃は最短でボスの2手目。味方に手番が来なければ延期。間隔は敵全体の行動数ではなく本人の手番で数える。
export const BOSS_ARTS: Record<string, Art> = {
  '1-6': { owner: 'orc_chief', title: '断崖の族長', name: '断崖の大薙ぎ', film: 'cleave', base: 165, size: 190,
    pattern: 'sweep', aim: 'nearest', interval: 3, hint: '一番近い味方を横に薙ぐ。高低差をつけよう。' },
  '2-6': { owner: 'hydra', title: '沼のヒュドラ', name: '三頭の毒雨', film: 'venom', base: 185, size: 72,
    pattern: 'rain', aim: 'group', interval: 3, hint: '横に並ぶ仲間を毒雨で狙う。散開しよう。' },
  '3-6': { owner: 'dragon', title: '紫晶竜', name: '紫晶の咆哮', film: 'amethyst', base: 225, size: 740,
    pattern: 'breath', aim: 'group', interval: 3, hint: '扇状のブレス。竜から見て一直線に並ばない。' },
  '4-6': { owner: 'golem', title: '星の泉の番人', name: '星環破砕', film: 'shatter', base: 235, size: 185,
    pattern: 'nova', aim: 'highest', interval: 4, hint: '一番高い足場の味方から円形に炸裂。高台は一人で。' },
  '5-6': { owner: 'cyclops', title: '鎖断ちの巨人', name: '大地隆起', film: 'quake', base: 245, size: 230,
    pattern: 'fault', aim: 'group', interval: 3, hint: '広い地割れ。吹き飛ばしに備え、崖から離れよう。' },
  '6-6': { owner: 'dragon', title: '影の紫晶竜', name: '影縫いの双翼', film: 'amethyst', base: 260, size: 820,
    pattern: 'mirror', aim: 'farthest', interval: 4, hint: '遠い味方を両側から挟み撃ち。射線を上下にずらそう。' },
  '7-6': { owner: 'hydra', title: '冥府の番犬', name: '三つ首の挟撃', film: 'cleave', base: 260, size: 80,
    pattern: 'fangs', aim: 'nearest', interval: 3, hint: '一番近い味方を左右から噛む。守護役を前へ。' },
  '8-6': { owner: 'abyss_summoner', title: '召喚士ザカール', name: '冥界の光柱', film: 'eclipse', base: 260, size: 56,
    pattern: 'pillars', aim: 'group', interval: 3, hint: '縦に走る三本の柱。真上や真下に重ならない。' },
  '9-6': { owner: 'abyss_summoner', title: '冥門のザカール', name: '魂の断罪', film: 'eclipse', base: 285, size: 52,
    pattern: 'judgement', aim: 'weakest', interval: 4, hint: '残りHPの割合が低い味方を十字に狙う。早めに回復。' },
  '10-6': { owner: 'dragonblood_giant', title: '竜血の巨人', name: '竜血地裂斬', film: 'quake', base: 300, size: 106,
    pattern: 'rupture', aim: 'nearest', interval: 3, hint: '前衛から奥へ三段の地割れ。後衛は高台へ。' },
  '11-6': { owner: 'dragonblood_hydra', title: '竜血のヒュドラ', name: '血毒の大渦', film: 'venom', base: 310, size: 88,
    pattern: 'vortex', aim: 'weakest', interval: 4, hint: '弱った味方の周囲から中心へ毒が迫る。斜めに離れよう。' },
  '12-6': { owner: 'dragon', title: '目覚めた亡骸', name: '終焉の逆鱗', film: 'amethyst', base: 340, size: 920,
    pattern: 'extinction', aim: 'group', interval: 3, hint: '扇のブレスに続いて骨の雨。密集を避けよう。' },
};

export function bossArt(stage: string, id: TankId) {
  const art = BOSS_ARTS[stage];
  return art?.owner === id ? art : undefined;
}

/** 固定は予告時の地形座標、追尾と必中は予告した本人だけを追う。 */
export function bossAimMode(stage: string) {
  switch (BOSS_ARTS[stage].pattern) {
    case 'judgement': return '必中';
    case 'nova': case 'fangs': case 'vortex': return '追尾';
    default: return '固定';
  }
}

/** 章ボス専用の戦闘シート（public/sprites/manifest.json の units のキー。DECISIONS 660） */
export const chapterBossKey = (stage: string) => 'chapter_boss_' + stage.split('-')[0];
