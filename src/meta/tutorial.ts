/**
 * はじめての案内（ストーリー1章に組み込むチュートリアル。DECISIONS 260）。
 * 戦闘の基本操作（1-1）→ キャラ強化（1-2 の前）→ キャラ編成（1-3 の前）→ 装備（1-4 の前）→ 装備強化（1-5 の前）→ ガチャ（1-5 をクリアした後）。
 * 段ごとに 0=まだ／1=始めた（贈り物を渡した）／2=おわり（とばした含む）。もう先へ進んでいる人には出さない。
 */
import type { PilotId } from '../data/pilots';
import type { MaterialId } from '../data/materials';
import type { Rarity } from '../data/tanks';
import type { Rng } from '../core/rng';
import { addGear, addMaterials, type SaveData } from './collection';
import { storyStars } from './story';

export type TutStep = 'battle' | 'levelup' | 'team' | 'equip' | 'enhance' | 'gacha';
export const TUT_STEPS: TutStep[] = ['battle', 'levelup', 'team', 'equip', 'enhance', 'gacha'];
export type TutState = 0 | 1 | 2;
export type TutorialSave = Partial<Record<TutStep, TutState>>;

/** 1章で魔法使いが加わる（1-2 の後） */
export const TUT_MAGE = 'vulcan';

/** 段ごとの「この前に案内する」ストーリーのステージ（ガチャは 1-5 をクリアした後、1-6 の前） */
export const TUT_STAGE: Record<Exclude<TutStep, 'battle'>, string> = {
  levelup: '1-2',
  team: '1-3',
  equip: '1-4',
  enhance: '1-5',
  gacha: '1-6',
};

/** 段の始めに渡す贈り物（1回だけ） */
export const TUT_GIFT: Record<TutStep, { materials?: Partial<Record<MaterialId, number>>; coins?: number; gems?: number; gear?: { id: PilotId; rarity: Rarity } }> = {
  battle: {},
  levelup: { materials: { book_s: 3 } },
  team: {},
  equip: { gear: { id: 'mina', rarity: 'SR' } },
  enhance: { materials: { stone: 3 }, coins: 120 },
  gacha: { gems: 100 },
};

export function sanitizeTutorial(raw: unknown): TutorialSave | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const out: TutorialSave = {};
  for (const k of TUT_STEPS) {
    const v = r[k];
    // 古い形（battle: true）も読む
    if (v === true) out[k] = 2;
    else if (v === 1 || v === 2) out[k] = v;
  }
  return out;
}

export function tutState(save: SaveData, step: TutStep): TutState {
  return save.tutorial?.[step] ?? 0;
}

/** いま案内するか。stageId は出陣しようとしているストーリーのステージ（ガチャはストーリー画面で呼ぶので無し） */
export function tutDue(save: SaveData, step: Exclude<TutStep, 'battle'>, stageId?: string): boolean {
  if (tutState(save, step) >= 2) return false;
  const at = TUT_STAGE[step];
  // その段のステージをもうクリアしている人（先へ進んだ人）には出さない
  if (storyStars(save, at) > 0) return false;
  if (step === 'gacha') return storyStars(save, '1-5') > 0;
  if (stageId !== at) return false;
  if (step === 'team') return save.units.some((u) => u.tank === TUT_MAGE);
  return true;
}

/** 段を始める：贈り物を渡す（2回目は渡さない）。渡したものを返す */
export function tutBegin(save: SaveData, step: TutStep, rng: Rng): { gearUid?: string; given: boolean } {
  if (tutState(save, step) >= 1) return { given: false };
  const g = TUT_GIFT[step];
  if (g.materials) addMaterials(save, g.materials);
  if (g.coins) save.coins += g.coins;
  if (g.gems) save.gems += g.gems;
  const gearUid = g.gear ? addGear(save, g.gear.id, rng, g.gear.rarity).uid : undefined;
  save.tutorial = { ...save.tutorial, [step]: 1 };
  return { gearUid, given: true };
}

export function tutFinish(save: SaveData, step: TutStep): void {
  save.tutorial = { ...save.tutorial, [step]: 2 };
}

/** 贈り物の文（案内の札に出す） */
export function tutGiftText(step: TutStep): string {
  const g = TUT_GIFT[step];
  const parts: string[] = [];
  if (g.materials?.book_s) parts.push(`見習いの書×${g.materials.book_s}`);
  if (g.materials?.stone) parts.push(`強化石×${g.materials.stone}`);
  if (g.coins) parts.push(`金貨${g.coins}`);
  if (g.gems) parts.push(`ダイヤ${g.gems}`);
  if (g.gear) parts.push(`装備品（${g.gear.rarity}）`);
  return parts.join('・');
}
