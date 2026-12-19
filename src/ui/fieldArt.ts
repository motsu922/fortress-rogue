import Phaser from 'phaser';

/**
 * 戦場に残る場の絵（DECISIONS 475）。
 * 瘴気の雲・凍る大地・星門・場の中で舞う粒を、コードの図形から描いた絵へ差し替えるための置き場。
 * 絵は public/fields/ に置き、届いたものの名前を FIELD_ART_READY に足す（足すまでは読み込まず、今までの描き方のまま動く）。
 * 公開先のファイル数に上限がある（DECISIONS 374）ので、舞う粒は1枚の横並びの絵にまとめる。
 */
export type FieldArtId = 'zone_ice' | 'zone_miasma' | 'gate' | 'gate_exit' | 'particles';

/** 届いて public/fields/ に置いた絵。ここに名前を足すと読み込まれ、戦闘で使われる */
export const FIELD_ART_READY: ReadonlySet<FieldArtId> = new Set<FieldArtId>(['zone_ice', 'zone_miasma', 'gate', 'gate_exit', 'particles']);

export const fieldArtKey = (id: FieldArtId): string => `field_${id}`;
const fieldArtUrl = (id: FieldArtId): string => `fields/${id === 'particles' ? 'fx_particles' : id}.webp`;

/** 舞う粒の絵の1コマの大きさ（tools/art/field_fx_art.py がこの大きさにそろえる） */
export const PARTICLE_CELL = 48;
/** 舞う粒の絵の並び（左から） */
export const PARTICLE_FRAME = { snow: 0, iceShard: 1, ember: 2, petal: 3, bubble: 4, star: 5 } as const;
export type ParticleLook = keyof typeof PARTICLE_FRAME;

export function loadFieldArt(scene: Phaser.Scene): void {
  for (const id of FIELD_ART_READY) {
    if (id === 'particles') scene.load.spritesheet(fieldArtKey(id), fieldArtUrl(id), { frameWidth: PARTICLE_CELL, frameHeight: PARTICLE_CELL });
    else scene.load.image(fieldArtKey(id), fieldArtUrl(id));
  }
}

/** 読めた絵だけ true（ファイルが無い・読めないときは今までの描き方に戻る） */
export function hasFieldArt(scene: Phaser.Scene, id: FieldArtId): boolean {
  return FIELD_ART_READY.has(id) && scene.textures.exists(fieldArtKey(id));
}

/** 残る場の種類 */
export type ZoneKind = 'fire' | 'heal' | 'frost' | 'ice' | 'miasma' | 'magnet';
/** 場の絵の動かし方 */
export type ZoneMotion = 'swirl' | 'flicker' | 'pulse' | 'shimmer' | 'drift';

export interface ZoneArtLook {
  key: string;
  /** 絵の縦の基準（地面の輪の中心が絵の下から1割くらい） */
  originY: number;
  motion: ZoneMotion;
  /** 絵の横幅（場の半径の何倍か）。輪が絵の横幅いっぱいの凍る大地は、場の広さに合うよう狭める */
  widthMul: number;
}

/** 場の種類ごとの絵。火の海・桜の結界・吹雪は前からの絵（DECISIONS 303）、凍る大地・瘴気の雲は届いたら */
export function zoneArtLook(scene: Phaser.Scene, kind: ZoneKind): ZoneArtLook | null {
  switch (kind) {
    case 'fire':
      return scene.textures.exists('zone_fire') ? { key: 'zone_fire', originY: 0.85, motion: 'flicker', widthMul: 2.5 } : null;
    case 'heal':
      return scene.textures.exists('zone_sakura') ? { key: 'zone_sakura', originY: 0.88, motion: 'pulse', widthMul: 2.5 } : null;
    case 'frost':
      return scene.textures.exists('zone_frost') ? { key: 'zone_frost', originY: 0.9, motion: 'swirl', widthMul: 2.5 } : null;
    case 'ice':
      return hasFieldArt(scene, 'zone_ice') ? { key: fieldArtKey('zone_ice'), originY: 0.57, motion: 'shimmer', widthMul: 2.1 } : null;
    case 'miasma':
      return hasFieldArt(scene, 'zone_miasma') ? { key: fieldArtKey('zone_miasma'), originY: 0.9, motion: 'drift', widthMul: 2.5 } : null;
    case 'magnet':
      // 大磁石（DECISIONS 480）：絵はまだ無い（輪と粒で見せる）
      return null;
  }
}

/** 場の中で舞う粒の見た目（種類ごと） */
export const ZONE_PARTICLE: Record<ZoneKind, ParticleLook> = { fire: 'ember', heal: 'petal', frost: 'snow', ice: 'iceShard', miasma: 'bubble', magnet: 'star' };

/** 描いた粒が使えるとき：粒の絵の名前とコマ。コードの点（fx_shell・6px）と同じくらいに見える大きさの倍率も返す */
export function particleArt(scene: Phaser.Scene, look: ParticleLook): { atlas: string; frame: number; scale: number } | null {
  if (!hasFieldArt(scene, 'particles')) return null;
  // fx_shell は 6px。描いた粒は形が分かるよう、その 2.2 倍くらいに見せる
  return { atlas: fieldArtKey('particles'), frame: PARTICLE_FRAME[look], scale: (6 * 2.2) / PARTICLE_CELL };
}

