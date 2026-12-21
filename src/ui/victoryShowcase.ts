import Phaser from 'phaser';
import { audio } from '../audio/audio';
import type { PerformanceRow } from '../core/contrib';
import type { TankState } from '../core/types';
import { PORTRAIT_FOCUS } from '../data/portraitFocus';
import { PORTRAIT_H, PORTRAIT_W, portraitKey } from '../data/portraits';
import { TANKS } from '../data/tanks';
import { PORTRAIT_SCALE, unitImage } from '../rendering/sprites';
import { loadPortrait } from './portrait';
import { uiOffset } from './services';
import { COLORS, sparkles, textJP } from './widgets';

type Hero = PerformanceRow & Pick<TankState, 'defId'>;
type Ctx = CanvasRenderingContext2D;
const TYPE = '"Hiragino Sans", "Yu Gothic", Meiryo, sans-serif';
const METRICS = [
  ['dealt', '与えたダメージ', '#ff9062'],
  ['prevented', '守ったダメージ', '#3cf5ff'],
  ['chain', '連鎖ダメージ', '#fc82ff'],
] as const;

// 3人のときは中央がMVP。左右の2人の順は変えず、1〜2人なら空の枠は作らない。
export function victoryOrder(rows: readonly PerformanceRow[]): number[] {
  const ids = rows.map(r => r.id);
  if (ids.length === 3) {
    const [mvp] = ids.splice(rows.findIndex(r => r.mvp), 1);
    ids.splice(1, 0, mvp);
  }
  return ids;
}

function line(c: Ctx, x: number, y: number, x2: number, y2: number, color: string | CanvasGradient, width = 1) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x2, y2);
  c.stroke();
}

function emblem(c: Ctx, x: number, y: number, i: number, color: string) {
  c.save();
  c.translate(x, y);
  c.fillStyle = c.strokeStyle = color;
  c.lineWidth = 3;
  c.lineJoin = 'round';
  if (i === 0) {
    c.rotate(Math.PI / 4);
    c.fill(new Path2D('M0 -15 L4 -9 L3 5 L9 5 L9 8 L2 8 L2 14 L-2 14 L-2 8 L-9 8 L-9 5 L-3 5 L-4 -9 Z'));
  } else if (i === 1) {
    c.stroke(new Path2D('M0 -11 L10 -7 Q10 6 0 12 Q-10 6 -10 -7 Z'));
    c.fill(new Path2D('M0 -7 L6 -4 Q6 3 0 8 Z'));
  } else {
    c.rotate(Math.PI / 4);
    for (const dy of [-6, 6]) {
      c.beginPath();
      c.roundRect(-5, dy - 7, 10, 14, 5);
      c.stroke();
    }
  }
  c.restore();
}

// 同じ色を背光、名前の帯、戦績の下地に使い、MVPの位置が変わっても金色を引き継ぐ。
const PALETTE = {
  gold: { light: '#fff86c', glow: '#ffad00', edge: '#ff335b', ink: '#591247', stripe: '#ff5a0a', accent: 0xffd332 },
  blue: { light: '#73fff9', glow: '#00d9ff', edge: '#104bff', ink: '#073580', stripe: '#0062ee', accent: 0x22ebff },
  pink: { light: '#ffb6ff', glow: '#f22af9', edge: '#7420ff', ink: '#500f84', stripe: '#ad16e7', accent: 0xfc64ff },
};

export function victoryPalette(mvp: boolean, index: number) {
  return mvp ? PALETTE.gold : index === 0 ? PALETTE.blue : PALETTE.pink;
}

/** 離れた位置の点ほど大きくし、顔の周りはすっきり残す。 */
function burst(c: Ctx, x: number, extent: number) {
  c.save();
  c.translate(x, 218);
  const rayLength = Math.hypot(extent, 218);
  c.fillStyle = '#ffffff52';
  for (let k = 0; k < 36; k++) {
    c.rotate(Math.PI / 18);
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(rayLength, 0);
    c.lineTo(rayLength, rayLength * (k % 3 ? .032 : .11));
    c.fill();
  }
  c.fillStyle = '#30109238';
  c.beginPath();
  for (let y = -216; y < 200; y += 12) {
    for (let dx = -extent + (y % 24 ? 6 : 0); dx < extent; dx += 12) {
      const r = Math.min(3.6, (Math.hypot(dx, y) - 164) * .026);
      if (r < .7) continue;
      c.moveTo(dx + r, y);
      c.arc(dx, y, r, 0, Math.PI * 2);
    }
  }
  c.fill();
  c.restore();
}

function nameBand(c: Ctx, x: number, extent: number, palette: typeof PALETTE.gold) {
  const { glow, stripe, light } = palette;
  const ribbon = c.createLinearGradient(x - 200, 0, x + 200, 0);
  ribbon.addColorStop(0, glow);
  ribbon.addColorStop(.46, stripe);
  ribbon.addColorStop(.63, stripe);
  ribbon.addColorStop(1, glow);
  c.save();
  c.translate(0, 430);
  c.transform(1, -.034, 0, 1, 0, x * .034);
  c.fillStyle = ribbon;
  c.fillRect(x - extent, -26, extent * 2, 52);
  line(c, x - extent, -26, x + extent, -26, '#fffde5', 3);
  line(c, x - extent, 27, x + extent, 27, light, 2);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const dx = x + side * (120 + i * 21);
      line(c, dx + 15, -24, dx - 15, 24, '#ffffff3d', 4 + i * 3);
    }
  }
  c.restore();
}

/** 目の位置を揃えて斜めに切る。立ち絵が届いたときだけ描き直す。 */
function paintPanel(c: Ctx, hero: Hero, src: CanvasImageSource | undefined, i: number, cuts: number[], extra: number) {
  const left = cuts[i], right = cuts[i + 1], x = (left + right) / 2;
  const first = !i, last = i === cuts.length - 2;
  const palette = victoryPalette(hero.mvp, i);
  const { light, glow, edge, ink } = palette;
  const tilt = 64;
  const xl = first ? -extra : left, xr = last ? 1280 + extra : right;
  const sl = first ? 0 : tilt, sr = last ? 0 : tilt;
  c.save();
  c.beginPath();
  c.moveTo(xl + sl, 0);
  c.lineTo(xr + sr, 0);
  c.lineTo(xr - sr, 720);
  c.lineTo(xl - sl, 720);
  c.closePath();
  c.clip();
  const extent = Math.max(x - xl, xr - x) + tilt;
  const bg = c.createRadialGradient(x, 218, 40, x, 218, 340);
  bg.addColorStop(0, light);
  bg.addColorStop(.49, glow);
  bg.addColorStop(1, edge);
  c.fillStyle = bg;
  c.fillRect(x - extent, 0, 2 * extent, 720);
  burst(c, x, extent);
  if (src) {
    const [fx, fy] = PORTRAIT_FOCUS[hero.defId] ?? [240, 160];
    const zoom = hero.mvp ? 2.26 : 1.96;
    c.save();
    c.translate(x + 24, hero.mvp ? 212 : 195);
    // 多くの立ち絵が右向き。右端は仲間の方へ向ける。
    c.scale(last && !first ? -zoom : zoom, zoom);
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = 'high';
    c.shadowColor = '#ffffff';
    c.shadowBlur = 10;
    c.filter = 'saturate(125%) contrast(104%)';
    c.drawImage(src, -fx, -fy, PORTRAIT_W, PORTRAIT_H);
    c.restore();
  }
  const shade = c.createLinearGradient(0, 0, 0, 675);
  shade.addColorStop(0, '#21096736');
  shade.addColorStop(.18, '#13083500');
  shade.addColorStop(.47, '#13083500');
  shade.addColorStop(.62, ink + '8a');
  shade.addColorStop(.68, ink);
  shade.addColorStop(.87, '#140b40');
  shade.addColorStop(.99, '#10082c');
  c.fillStyle = shade;
  c.fillRect(xl - tilt, 0, xr - xl + 2 * tilt, 720);
  if (hero.mvp) {
    // 金色の光は紋章の後ろだけ。顔や下の戦績にはかけない。
    c.save();
    c.translate(x, 356);
    c.scale(1, .32);
    const halo = c.createRadialGradient(0, 0, 0, 0, 0, 220);
    halo.addColorStop(0, '#fff48c');
    halo.addColorStop(.62, '#ffb000a8');
    halo.addColorStop(1, '#ff5a0000');
    c.fillStyle = halo;
    c.fillRect(-220, -220, 440, 440);
    c.restore();
  }
  const flecks = [light, '#ffffff', '#fff055', glow];
  for (let j = 0; j < 27; j++) {
    const px = xl + ((j * .618 + i * .27) % 1) * (xr - xl);
    const py = 9 + ((j * 83 + i * 97) % 373);
    if (Math.abs(px - x - 24) < 144 && py < 310) continue;
    c.save();
    c.translate(px, py);
    c.rotate(j * .72);
    c.fillStyle = flecks[j % flecks.length];
    if (j % 4 === 0) {
      c.fill(new Path2D('M0 -14 Q1 -2 10 0 Q1 2 0 14 Q-1 2 -10 0 Q-1 -2 0 -14Z'));
    } else c.fillRect(-3, -5, 4 + j % 3, 8 + j % 5);
    c.restore();
  }
  nameBand(c, x, extent, palette);
  c.restore();
}

function paintFrame(c: Ctx, heroes: Hero[], cuts: number[], place: number) {
  const gold = c.createLinearGradient(0, 0, 0, 652);
  gold.addColorStop(0, '#fff882');
  gold.addColorStop(.26, '#fffdd5');
  gold.addColorStop(.62, '#fff37c');
  gold.addColorStop(1, '#ff5dcd00');
  for (const x of cuts.slice(1, -1)) {
    line(c, x + 64, 0, x - 64, 720, '#100820', 10);
    line(c, x + 64, 0, x - 64, 720, gold, 5);
    line(c, x + 71, 0, x - 57, 720, gold);
  }
  c.save();
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.shadowColor = '#5a084e';
  c.shadowBlur = 9;
  c.shadowOffsetY = 3;
  c.font = '900 56px "Hiragino Mincho ProN", "Yu Mincho", serif';
  c.strokeStyle = '#490a55';
  c.lineWidth = 12;
  c.lineJoin = 'round';
  const title = place === 1 ? '優 勝' : '勝 利';
  c.strokeText(title, 640, 47);
  c.shadowColor = 'transparent';
  c.strokeStyle = '#cc2142';
  c.lineWidth = 6;
  c.strokeText(title, 640, 47);
  const foil = c.createLinearGradient(0, 24, 0, 74);
  foil.addColorStop(0, '#fffde1');
  foil.addColorStop(.52, '#fffc4f');
  foil.addColorStop(1, '#ff9500');
  c.fillStyle = foil;
  c.fillText(title, 640, 47);
  for (const side of [-1, 1]) {
    const start = 640 + side * 90, end = 640 + side * 270;
    const ink = c.createLinearGradient(start, 0, end, 0);
    ink.addColorStop(0, '#ffefa7');
    ink.addColorStop(1, '#ffa94000');
    line(c, start, 45, end, 45, ink, 3);
    line(c, start + side * 12, 51, end - side * 32, 51, ink);
    c.save();
    c.translate(start, 45);
    c.rotate(Math.PI / 4);
    c.fillRect(-5, -5, 10, 10);
    c.restore();
  }
  c.restore();
  heroes.forEach((hero, i) => {
    const x = statX(cuts, i);
    c.save();
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const nameX = (cuts[i] + cuts[i + 1]) / 2;
    const name = TANKS[hero.defId].name;
    c.font = `900 ${hero.mvp ? 39 : 34}px ${TYPE}`;
    c.save();
    c.translate(nameX, 430);
    c.rotate(-.034);
    c.lineJoin = 'round';
    c.strokeStyle = hero.mvp ? '#8f1b08' : '#22105e';
    c.lineWidth = 6;
    c.strokeText(name, 0, 0, 310);
    c.fillStyle = '#ffffff';
    c.fillText(name, 0, 0, 310);
    c.restore();
    c.textAlign = 'left';
    c.font = `bold 21px ${TYPE}`;
    c.fillStyle = '#ffffff';
    METRICS.forEach(([, label, color], j) => {
      const y = 491 + j * 52;
      emblem(c, x - 141, y, j, color);
      c.fillText(label, x - 118, y);
      if (j < 2) line(c, x - 154, y + 26, x + 154, y + 26, '#cbdbff48');
    });
    c.restore();
  });
}

function statX(cuts: number[], i: number) {
  return (cuts[i] + cuts[i + 1]) / 2 - (i === 0 || i === cuts.length - 2 ? 14 : 28);
}

/** 結果を表示するまで入力を1か所で受け、2回目以降のタップでは報酬を描き直さない。 */
export function showVictory(scene: Phaser.Scene, team: TankState[], rows: PerformanceRow[], place: number, hasRewards: boolean, next: () => void) {
  const heroes = team.map(t => ({ ...rows.find(r => r.id === t.id)!, defId: t.defId }));
  const cuts = heroes.length === 3 ? [0, 410, 870, 1280] : heroes.map((_, i) => 1280 * i / heroes.length).concat(1280);
  const root = scene.add.container(0, 0).setName('victory-team');
  const key = 'result-victory';
  const extra = Math.max(0, uiOffset(scene).x);
  const texture = scene.textures.createCanvas(key, 1280 + 2 * extra, 720)!;
  const art = scene.add.image(640, 360, key).setScale(1.065);
  root.add(art);
  scene.tweens.add({ targets: art, scale: 1, duration: 480, ease: 'Cubic.out' });
  let dirty = true;
  const redraw = () => {
    if (!dirty || !art.active) return;
    dirty = false;
    const c = texture.context;
    c.save();
    c.translate(extra, 0);
    heroes.forEach((hero, i) => {
      const k = portraitKey(hero.defId);
      const src = scene.textures.exists(k) ? scene.textures.get(k).getSourceImage() as CanvasImageSource : undefined;
      paintPanel(c, hero, src, i, cuts, extra);
    });
    paintFrame(c, heroes, cuts, place);
    c.restore();
    texture.refresh();
  };
  const counters: { text: Phaser.GameObjects.Text; value: number }[] = [];
  heroes.forEach((hero, i) => {
    const x = statX(cuts, i);
    if (!scene.textures.exists(portraitKey(hero.defId))) {
      const fallback = unitImage(scene, x, 320, hero.defId, 0, 6 * PORTRAIT_SCALE);
      root.add(fallback);
      loadPortrait(scene, hero.defId, () => {
        if (!art.active) return;
        fallback.destroy();
        dirty = true;
        scene.events.once(Phaser.Scenes.Events.PRE_RENDER, redraw);
      });
    }
    METRICS.forEach(([field, , color], j) => {
      const text = textJP(scene, x + 149, 491 + j * 52, '0', 34, COLORS.text,
        { fontFamily: 'Arial, sans-serif', fontStyle: 'bold italic', color, padding: { right: 5 } }).setOrigin(1, .5);
      root.add(text.setName(`victory-${hero.id}-${field}`));
      counters.push({ text, value: hero[field] });
    });
    if (!hero.mvp) return;
    const medal = scene.add.container((cuts[i] + cuts[i + 1]) / 2, 351).setName('victory-mvp').setScale(1.6).setAlpha(0);
    root.add(medal);
    if (scene.textures.exists('banner_victory')) medal.add(scene.add.image(0, 0, 'banner_victory').setDisplaySize(355, 104));
    medal.add(textJP(scene, 0, 1, 'MVP', 42, 0xffec90, {
      fontFamily: 'Georgia, serif', fontStyle: 'bold italic', padding: { right: 6 },
    }).setOrigin(.5).setStroke('#4c1a10', 5));
    scene.tweens.add({ targets: medal, scale: 1, alpha: 1, delay: 420, duration: 320, ease: 'Back.out' });
    sparkles(scene, medal, -185, -50, 370, 104, 0xffea8e, 8);
  });
  redraw();
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    scene.events.off(Phaser.Scenes.Events.PRE_RENDER, redraw);
    scene.textures.remove(key);
  });
  scene.tweens.addCounter({
    from: 0, to: 1, delay: 200, duration: 640, ease: 'Cubic.out',
    onUpdate: t => {
      for (const { text, value } of counters) {
        if (value === 0) continue;
        text.setText(Math.round(value * (t.getValue() ?? 1)).toLocaleString('ja-JP'));
        text.setScale(Math.min(1, 112 / text.width), 1);
      }
    },
  });
  const cue = textJP(scene, 640, 664, hasRewards ? 'タップで報酬へ  ▶' : 'タップで結果へ  ▶', 24, 0xffef6e,
    { fontFamily: TYPE, fontStyle: 'bold' }).setOrigin(.5);
  root.add(cue);
  const pulse = scene.tweens.add({ targets: cue, alpha: .76, duration: 880, yoyo: true, repeat: -1 });
  const zone = scene.add.zone(640, 360, 2560, 1440).setName('victory-next').setInteractive({ useHandCursor: true });
  const advance = () => {
    if (!zone.active) return;
    zone.destroy();
    scene.input.keyboard?.off('keydown-ENTER', advance);
    pulse.stop();
    cue.setVisible(false);
    audio.select();
    scene.tweens.add({ targets: root, alpha: .4, duration: 240, ease: 'Quad.out' });
    next();
  };
  zone.once('pointerdown', () => zone.once('pointerup', advance));
  scene.input.keyboard?.once('keydown-ENTER', advance);
}
