/** 空爆の上空の演出の見せ方（src/ui/airRaid.ts。Phaser に依存しないのでテストから使える。DECISIONS 482） */
export type RaidLook = 'stars' | 'abyss' | 'wyvern';

/** 空爆のわざの名前 → 見せ方 */
export function raidLook(airstrikeName: string | undefined): RaidLook {
  const n = airstrikeName ?? '';
  if (/星/.test(n)) return 'stars';
  if (/冥/.test(n)) return 'abyss';
  return 'wyvern';
}
