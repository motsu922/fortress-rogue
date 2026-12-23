/**
 * アカウントを削除（DECISIONS 683）：サーバーにある3つのデータ（クラウドセーブ・対戦・運営メール）を順に消し、
 * すべて消せたら端末のセーブも初期化する。消す処理そのものは src/net の既存の関数を注入して使う（ここは順番と結果だけ）。
 * Phaser・DOM・Firebase に依存しない（Vitest で試す）。
 */

/** 消す順番。クラウドは Apple の再認証（画面が出る）があるので、確認の直後に最初に行う */
export const ACCOUNT_PARTS = ['cloud', 'pvp', 'mail'] as const;
export type AccountPart = (typeof ACCOUNT_PARTS)[number];

/**
 * 1つの削除の結果。
 * - done：消した
 * - skipped：サーバーに消すものが無い（連携していない・まだ作られていない）
 * - appleManual：消したが、Apple側の連携の解除は iPhone の設定で行ってもらう
 */
export type PartOutcome = 'done' | 'skipped' | 'appleManual';
export type AccountDeleters = Record<AccountPart, () => Promise<PartOutcome>>;

export interface PartState {
  status: 'waiting' | 'running' | 'done' | 'skipped' | 'failed';
  /** Apple側の連携の解除が手作業で必要（クラウドのみ） */
  appleManual?: boolean;
  /** 失敗の理由（画面の文言に変えるのは UI 側） */
  error?: unknown;
}
export type AccountDeleteState = Record<AccountPart, PartState>;

export interface AccountDeleteResult {
  parts: AccountDeleteState;
  /** サーバーのデータがすべて消えた（または無かった） */
  complete: boolean;
  /** 端末のセーブを初期化した */
  reset: boolean;
}

export function freshDeleteState(): AccountDeleteState {
  return { cloud: { status: 'waiting' }, pvp: { status: 'waiting' }, mail: { status: 'waiting' } };
}

const finished = (s: PartState) => s.status === 'done' || s.status === 'skipped';

/**
 * 順に消す。前回の結果（previous）を渡すと、消せた部分は飛ばして失敗した部分だけやり直す。
 * 1つが失敗しても残りは続ける。すべて消せたときだけ resetLocal（端末のセーブの初期化）を呼ぶ。
 * 失敗が残るときは端末のデータを残し、もう一度試せるようにする。
 */
export async function deleteAccount(
  deleters: AccountDeleters,
  opts: { resetLocal: () => void; previous?: AccountDeleteState; onProgress?: (state: AccountDeleteState) => void },
): Promise<AccountDeleteResult> {
  const parts: AccountDeleteState = opts.previous ? { ...opts.previous } : freshDeleteState();
  const report = () => opts.onProgress?.({ ...parts });
  for (const id of ACCOUNT_PARTS) {
    if (finished(parts[id])) continue;
    parts[id] = { status: 'running' };
    report();
    try {
      const outcome = await deleters[id]();
      parts[id] = outcome === 'skipped' ? { status: 'skipped' } : { status: 'done', ...(outcome === 'appleManual' ? { appleManual: true } : {}) };
    } catch (error) {
      parts[id] = { status: 'failed', error };
    }
    report();
  }
  const complete = ACCOUNT_PARTS.every((id) => finished(parts[id]));
  if (complete) opts.resetLocal();
  return { parts, complete, reset: complete };
}
