import type Phaser from 'phaser';
import type { TankId } from '../data/tanks';

/** 待機絵で見える片目。元シートの横中央・足元からの距離（px）。眼鏡や兜はレンズ・目の隙間。 */
export const EYE: Partial<Record<TankId, readonly [number, number]>> = {
  moon_huntress: [0, 42], time_alchemist: [1, 44], guardian: [-1, 42], storm: [-1, 41], vulcan: [1, 38], vulcan_titan: [-3, 40],
  phantom_mirage: [0, 40], phantom: [0, 40], medic: [-2, 42],
  crimson_sword: [-1, 44], dragonblood: [12, 41], abyss_knight: [-9, 45], seraph_knight: [-4, 42],
  elf_archer: [1, 41], shadow_hunter: [0, 42], storm_dragoon: [0, 41], moon_witch: [-3, 42],
  frost_witch: [4, 40], star_princess: [1, 41], smoke_alchemist: [3, 44], anemone: [-2, 41],
  iron_gunner: [-3, 44], cat_blades: [4, 39], sakura_miko: [-1, 41],
  twilight_priest: [-1, 43], flower_fairy: [9, 42], powder_alchemist: [-2, 40], quick_gunner: [-2, 42],
  harmonia: [3, 42], marionetta: [-2, 41], life_mage: [-1, 40],
  magnet_tinker: [-1, 46], firework_maker: [-1, 41], flag_captain: [-3, 42], gambler: [0, 42],
  porter: [1, 43], clock_tinker: [1, 42], zakar: [2, 40],
  drax_hunter: [-2, 42], baldo: [5, 44], olga: [3, 42], shino: [-1, 41], glen: [3, 42], setsuna: [4, 43],
  hood_sword: [-2, 41], dusk_mage: [-2, 41], rookie_guard: [2, 41],
  shadow_assassin: [-2, 41],
  gold_alchemist: [-2, 42],
  magic_marksman: [-1, 44],
  cannon_princess: [-3, 38],
  acrobat: [0, 40],
  saint: [-2, 42],
  apprentice_mage: [0, 38],
  commander: [1, 42],
};

/** 既存の画像に追従。装備効果ごとの最小〜最大を 0〜1 とした値で、光の広さ・強さ・周期を変える。 */
export function insightEye(body: Phaser.GameObjects.Image, id: TankId, q?: number, show = () => true) {
  if (q === undefined) return;
  const scene = body.scene;
  const base = EYE[id] ?? [1, 41];
  const glow = scene.add.graphics().setName('insight-eye').setDepth(body.depth + 0.1);
  body.parentContainer?.add(glow);
  const warm = q >= 0.85;
  const color = warm ? 0xffad35 : 0x1ddfff;
  for (let i = 6; i >= 1; i--) glow.fillStyle(color, 0.055 + (6 - i) * 0.045).fillCircle(0, 0, i * (1 + q));
  const w = 4 + 9 * q, inner = 3 + 3 * q;
  glow.fillStyle(warm ? 0xfff79d : 0xb5ffff, 0.94).fillTriangle(-w, 0, 0, -1, inner, 0).fillTriangle(-w, 0, 0, 1, inner, 0);
  glow.fillStyle(0xffffff).fillEllipse(0, 0, 3.1, 4.6 + 2 * q);
  glow.fillTriangle(0, -w * 0.6, 1.1, 0, -1.1, 0).fillTriangle(0, w * 0.6, 1.1, 0, -1.1, 0);
  const follow = () => {
    glow.setVisible(body.visible && body.active && show());
    if (!glow.visible) return;
    const [dx, dy] = body.texture.key === 'sheet_form:glen_drake' ? [4, 52]
      : body.texture.key === 'sheet_form:setsuna_wolf' ? [21, 28] : base;
    const x = dx * body.scaleX * (body.flipX ? -1 : 1), y = -dy * body.scaleY;
    const c = Math.cos(body.rotation), s = Math.sin(body.rotation);
    const pulse = (1 + Math.sin(scene.time.now * (0.003 + q * 0.004))) / 2;
    const scale = body.scaleY * (0.86 + pulse * (0.14 + q * 0.2));
    glow.setPosition(body.x + x * c - y * s, body.y + x * s + y * c).setRotation(body.rotation)
      .setScale(body.flipX ? -scale : scale, scale)
      .setAlpha(body.alpha * (0.62 + q * 0.23 + pulse * 0.15));
  };
  scene.events.on('postupdate', follow);
  body.once('destroy', () => {
    scene.events.off('postupdate', follow);
    glow.destroy();
  });
  follow();
}
