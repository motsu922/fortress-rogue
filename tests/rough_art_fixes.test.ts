import { describe, expect, it } from 'vitest';
import fs from 'fs';
import { TANKS } from '../src/data/tanks';
import { weaponIcon } from '../src/data/icons';
import { raidLook } from '../src/data/raidLook';
import { STATUS_ICON, statusMarks } from '../src/rendering/statusIcons';

// 間に合わせに見えた絵・描写の手直し（DECISIONS 482）
describe('rough art fixes', () => {
  it('空爆の見せ方はわざの名前で決まる', () => {
    expect(raidLook(TANKS.star_princess.weaponNames?.airstrike)).toBe('stars');
    expect(raidLook(TANKS.abyss_summoner.weaponNames?.airstrike)).toBe('abyss');
    expect(raidLook(undefined)).toBe('wyvern');
  });

  it('状態の印は skill_icons にあるアイコンを借りる', () => {
    const ids = new Set<string>(JSON.parse(fs.readFileSync('public/sprites/icons/skill_icons.json', 'utf8')).ids);
    for (const [m, id] of Object.entries(STATUS_ICON)) expect(ids.has(id), m).toBe(true);
    expect(statusMarks({ poison: { burn: true }, rooted: true, regenBuff: {} })).toEqual(['burn', 'root', 'regen']);
    expect(statusMarks({})).toEqual([]);
  });

  it('ドラクスの銛・アネモネの糸の盾・借りていたわざにアイコンがある', () => {
    expect(weaponIcon(TANKS.drax, 'normal')).toBe('icon_normal_spear');
    expect(weaponIcon(TANKS.anemone, 'puppet_guard')).toBe('icon_puppet_guard');
    // 借りていた絵はすべて専用の絵になった
    for (const w of ['tin_soldier', 'puppet_knight', 'grand_finale', 'tune_up', 'mod_scatter', 'mod_homing', 'duel_shot', 'oath_shield'] as const) {
      const owner = Object.values(TANKS).find((t) => t.weapons.includes(w));
      if (owner) expect(weaponIcon(owner, w)).toBe(`icon_${w}`);
    }
  });

  it('キングスライムは王冠を描き足したスライムの下の段を使う', () => {
    const m = JSON.parse(fs.readFileSync('public/sprites/manifest.json', 'utf8'));
    const k = m.units.king_slime;
    const s = m.units.slime;
    expect(k.file).toBe(s.file);
    // 空きマスを詰めたシート（DECISIONS 682）では、動作の1コマ目は start（無ければ row × 横のマス数）
    const png = fs.readFileSync(`public/sprites/${s.file}`);
    const cols = png.readUInt32BE(16) / s.frameWidth;
    const cells = cols * (png.readUInt32BE(20) / s.frameHeight);
    type A = { row: number; start?: number; frames: number };
    const first = (a: A) => a.start ?? a.row * cols;
    const slimeEnd = Math.max(...Object.values<A>(s.animations).map((a) => first(a) + a.frames));
    for (const [n, a] of Object.entries<A>(s.animations)) {
      const ka: A = k.animations[n];
      expect(ka.frames, n).toBe(a.frames);
      // キングスライムのコマはスライムのコマの後ろ（元の下の段）にあり、シートの中に収まる
      expect(first(ka), n).toBeGreaterThanOrEqual(slimeEnd);
      expect(first(ka) + ka.frames, n).toBeLessThanOrEqual(cells);
    }
  });
});
