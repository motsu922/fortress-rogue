import { afterEach, describe, expect, it } from 'vitest';
import { animDefOf, animStart, clearSheets, DEFAULT_ANIMS, frameAt, hasActionAnim, projectileImage, projectileLoads, registerProjectile, registerSheet, sheetFor, sheetLoads } from '../src/rendering/spriteSheets';

describe('sprite sheet manifest', () => {
  afterEach(() => clearSheets());

  it('lists unit sheets, equipment skins and projectiles; ignores broken entries', () => {
    const m = {
      units: { storm: { file: 'archer.png', frameWidth: 64, frameHeight: 64 }, broken: { file: 'x.png', frameWidth: 0, frameHeight: 64 } },
      skins: { guardian: { rei: { file: 'knight_holy.png', frameWidth: 64, frameHeight: 64 } } },
      projectiles: { arrow: { file: 'arrow.png' } },
    };
    const loads = sheetLoads(m);
    expect(loads.map((l) => l.lookup)).toEqual(['storm', 'guardian@rei']);
    expect(projectileLoads(m)).toEqual([{ key: 'ext_proj_arrow', file: 'arrow.png', style: 'arrow', scale: 0.5 }]);
    expect(sheetLoads(null)).toEqual([]);
  });

  it('falls back from a skin to the class sheet, and to null (code-drawn art) when nothing is supplied', () => {
    registerSheet('guardian', 'sheet_guardian', { file: 'k.png', frameWidth: 64, frameHeight: 64 }, 512);
    expect(sheetFor('guardian', 'rei')?.key).toBe('sheet_guardian');
    registerSheet('guardian@rei', 'sheet_guardian@rei', { file: 'kh.png', frameWidth: 64, frameHeight: 64 }, 512);
    expect(sheetFor('guardian', 'rei')?.key).toBe('sheet_guardian@rei');
    expect(sheetFor('storm')).toBeNull();
    registerProjectile('arrow', 'ext_proj_arrow', 0.5);
    expect(projectileImage('arrow')?.key).toBe('ext_proj_arrow');
    expect(projectileImage('bullet')).toBeNull();
  });

  it('maps time to frames: loops idle/walk, holds the last frame of one-shot animations', () => {
    registerSheet('storm', 'sheet_storm', { file: 'a.png', frameWidth: 64, frameHeight: 64, animations: { attack: { row: 3, frames: 6, fps: 12 } } }, 512);
    const sh = sheetFor('storm')!;
    expect(sh.cols).toBe(8);
    expect(frameAt(sh, 'idle', 0).index).toBe(0);
    expect(frameAt(sh, 'idle', 4 / DEFAULT_ANIMS.idle.fps).index).toBe(0); // 1周して戻る
    expect(frameAt(sh, 'walk', 1 / DEFAULT_ANIMS.walk.fps).index).toBe(8 + 1);
    expect(frameAt(sh, 'attack', 10)).toEqual({ index: 3 * 8 + 5, done: true });
    expect(frameAt(sh, 'death', 10).index).toBe(5 * 8 + 3);
  });

  it('回避・溜め・のけぞり・決めポーズ（DECISIONS 718）：絵があれば使い、無ければ移動・構え・被弾・待機で代用する', () => {
    registerSheet('storm', 'sheet_storm', {
      file: 'a.png', frameWidth: 64, frameHeight: 64,
      animations: { dodge: { row: 7, start: 50, frames: 6, fps: 18, loop: false } },
    }, 512);
    const sh = sheetFor('storm')!;
    expect(frameAt(sh, 'dodge', 0).index).toBe(50);
    expect(frameAt(sh, 'dodge', 10)).toEqual({ index: 55, done: true });
    // 溜め（絵なし）は構えの行で止まる、のけぞりは被弾、決めポーズは待機（繰り返し）
    expect(frameAt(sh, 'charge', 10)).toEqual({ index: 2 * 8 + 3, done: true });
    expect(frameAt(sh, 'flinch', 0).index).toBe(4 * 8);
    expect(frameAt(sh, 'pose', 4 / DEFAULT_ANIMS.idle.fps)).toEqual({ index: 0, done: false });
    // manifest を直接読む所（見下ろし戦闘）向け
    const anims = { walk: { row: 1, frames: 8, fps: 10, loop: true }, pose: { row: 9, frames: 7, fps: 12 } };
    expect(animDefOf(anims, 'dodge')).toBe(anims.walk);
    expect(animDefOf(anims, 'pose')).toBe(anims.pose);
    expect(hasActionAnim(anims, 'pose')).toBe(true);
    expect(hasActionAnim(anims, 'dodge')).toBe(false);
  });

  it('空きマスを詰めたシート（start あり）は行の途中から始まり、続きのコマは次の行へ折り返す（DECISIONS 682）', () => {
    registerSheet('storm', 'sheet_storm', {
      file: 'a.png', frameWidth: 64, frameHeight: 64,
      animations: { idle: { row: 0, start: 0, frames: 5, fps: 6, loop: true }, walk: { row: 0, start: 5, frames: 6, fps: 10, loop: true } },
    }, 7 * 64);
    const sh = sheetFor('storm')!;
    expect(animStart(sh, 'idle')).toBe(0);
    expect(animStart(sh, 'walk')).toBe(5);
    expect(frameAt(sh, 'walk', 3 / 10).index).toBe(8); // 2行目の2コマ目
    // start の無い動作は今までどおり row × 横のマス数
    expect(animStart(sh, 'attack')).toBe(3 * 7);
  });
});

describe('狙っている間に止めるコマ（DECISIONS 663）', () => {
  afterEach(() => clearSheets());
  it('アルトは構えの2コマ目で止まり、振り抜きのコマを見せない', () => {
    registerSheet('guardian', 'sheet_guardian', { file: 'k.png', frameWidth: 120, frameHeight: 88, animations: { aim: { row: 2, frames: 3, fps: 10 } } }, 1080);
    const s = sheetFor('guardian')!;
    expect(s.anims.aim.frames).toBe(2);
    expect(frameAt(s, 'aim', 10).index).toBe(2 * 9 + 1);
    // 装備の見た目違いも同じ
    registerSheet('guardian@rei', 'sheet_guardian@rei', { file: 'k.png', frameWidth: 120, frameHeight: 88, animations: { aim: { row: 2, frames: 3, fps: 10 } } }, 1080);
    expect(sheetFor('guardian', 'rei')!.anims.aim.frames).toBe(2);
  });
  it('表に無い者は構えの行を最後まで再生する', () => {
    registerSheet('storm', 'sheet_storm', { file: 'a.png', frameWidth: 120, frameHeight: 88, animations: { aim: { row: 2, frames: 3, fps: 10 } } }, 1080);
    expect(sheetFor('storm')!.anims.aim.frames).toBe(3);
  });
});
