import type Phaser from 'phaser';
import type { TankId } from '../data/tanks';

/** 待機絵で見える片目。元シートの横中央・足元からの距離（px）。眼鏡や兜はレンズ・目の隙間。 */
export const EYE: Partial<Record<TankId, readonly [number, number]>> = {
  guardian: [6, 39], storm: [3, 39], vulcan: [5, 39], vulcan_titan: [2, 40],
  phantom_mirage: [3, 40], phantom: [5, 39], medic: [-3, 43],
  crimson_sword: [1, 40], dragonblood: [-4, 44], abyss_knight: [7, 45], seraph_knight: [-3, 45],
  elf_archer: [0, 42], shadow_hunter: [0, 39], storm_dragoon: [-1, 38], moon_witch: [2, 43],
  frost_witch: [2, 36], star_princess: [0, 45], smoke_alchemist: [6, 43], anemone: [-6, 41],
  iron_gunner: [6, 43], cat_blades: [-2, 39], sakura_miko: [-3, 42],
  twilight_priest: [-2, 46], flower_fairy: [-7, 42], powder_alchemist: [2, 45], quick_gunner: [0, 38],
  harmonia: [3, 41], marionetta: [13, 40], life_mage: [-2, 43],
  magnet_tinker: [2, 39], firework_maker: [9, 43], flag_captain: [-1, 39], gambler: [-2, 39],
  porter: [6, 50], clock_tinker: [1, 40], zakar: [-2, 48],
  drax_hunter: [0, 48], baldo: [1, 49], olga: [2, 46], shino: [-1, 41], glen: [0, 44], setsuna: [2, 43],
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
    const [dx, dy] = body.texture.key === 'sheet_form:glen_drake' ? [6, 49]
      : body.texture.key === 'sheet_form:setsuna_wolf' ? [10, 49] : base;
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
