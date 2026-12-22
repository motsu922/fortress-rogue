import type { TankState } from '../core/types';
import type { StatusMark } from '../rendering/statusIcons';

/**
 * キャラをタップしたときの「かかっている効果」の説明（DECISIONS 657）。Phaser に依存しない。
 * 有輝さん「戦闘中にキャラをタップしたらかかっているバフ、デバフの詳細情報を表示してほしい。」
 */
export interface StatusInfo {
  /** 頭上の印と同じアイコン。null は絵の無い効果（色の点） */
  mark: StatusMark | null;
  title: string;
  desc: string;
  /** 良い効果（バフ）か */
  good: boolean;
}

const pct = (v: number) => `${Math.round(v * 100)}%`;
/** 0〜1 の割合でも、100 倍した数でも読めるように */
const ratio = (v: number) => (v <= 1 ? pct(v) : `${Math.round(v)}%`);

/** かかっている効果を、頭上の印と同じ順に並べる */
export function statusInfos(t: TankState): StatusInfo[] {
  const out: StatusInfo[] = [];
  if (t.poison) {
    out.push({ mark: t.poison.burn ? 'burn' : 'poison', title: t.poison.burn ? 'やけど' : '毒', desc: `自分の手番のたびに ${t.poison.damage}ダメージ（あと${t.poison.turns}回）`, good: false });
  }
  if ((t.guarding ?? 0) > 0) out.push({ mark: 'guard', title: '盾の構え', desc: '受けるダメージを減らす（次の自分の手番まで）', good: true });
  if (t.ward) out.push({ mark: 'ward', title: '守りの羽', desc: `次に受ける一撃が ${pct(t.ward)} に`, good: true });
  if (t.decoy) out.push({ mark: 'decoy', title: '影分身', desc: '次に受ける一撃を無効にする', good: true });
  if (t.asleep) out.push({ mark: 'sleep', title: '眠り', desc: '次の自分の手番を飛ばす（攻撃を受けると起きる）', good: false });
  if (t.rooted || t.rootedTurn) out.push({ mark: 'root', title: '移動封じ', desc: t.rootedTurn ? 'この手番は歩けない' : '次の自分の手番で歩けない', good: false });
  if (t.slow) out.push({ mark: 'slow', title: t.frozen ? '凍結' : 'スロウ', desc: `行動ゲージの溜まりが ${ratio(t.slow.rate)} 遅い（あと${t.slow.turns}回）`, good: false });
  if (t.vuln) out.push({ mark: 'vuln', title: '脆弱', desc: `次に受ける一撃が ${pct(1 + t.vuln)} に`, good: false });
  if (t.soulMark) out.push({ mark: 'soul', title: '魂の刻印', desc: `倒れると敵の影の兵になる（あと${t.soulMark.turnsLeft}回）`, good: false });
  if (t.regenBuff) out.push({ mark: 'regen', title: '再生', desc: `手番の始めに最大HPの ${ratio(t.regenBuff.pct)} 回復（あと${t.regenBuff.turns}回）`, good: true });
  if (t.buff) out.push({ mark: 'buff', title: '攻撃アップ', desc: `攻撃力 ×${t.buff.attack.toFixed(2)}（あと${t.buff.actions}回の攻撃）`, good: true });
  if (t.smokeBoost) out.push({ mark: 'buff', title: '影渡りの力', desc: `次の斬撃 ×${t.smokeBoost.toFixed(2)}`, good: true });
  if (t.mark) out.push({ mark: null, title: '弱点の印', desc: `印を付けた人以外の次の一撃が +${pct(t.mark.bonus)}`, good: false });
  if (t.counter) out.push({ mark: null, title: '反撃の構え', desc: `受けたダメージの ${ratio(t.counter)} を相手に返す`, good: true });
  if ((t.shield ?? 0) > 0) out.push({ mark: null, title: '黄金の盾', desc: `あと ${Math.round(t.shield!)} までダメージを肩代わり${t.shieldTurns ? `（あと${t.shieldTurns}回）` : ''}`, good: true });
  if ((t.hidden ?? 0) > 0) out.push({ mark: null, title: '隠れ身', desc: '攻撃を受けない（次の自分の手番まで）', good: true });
  if ((t.headWard ?? 0) > 0) out.push({ mark: null, title: '頭の守り', desc: '一撃必殺を受けない', good: true });
  if ((t.healBlock ?? 0) > 0) out.push({ mark: null, title: '回復封じ', desc: '回復を受けない', good: false });
  if ((t.wingCut ?? 0) > 0) out.push({ mark: null, title: '羽斬り', desc: '仲間をかばえず、羽ばたけない', good: false });
  return out;
}
