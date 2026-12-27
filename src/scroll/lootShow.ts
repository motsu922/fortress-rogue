import { PILOTS } from '../data/pilots';
import type { Point, ScrollBattle } from '../core/scrollBattle';
import { DROP_COLOR, LEGEND_COLOR, type GearDrop } from '../meta/drops';
import { GEAR_ART, LEGEND_SHEET } from '../data/gearArt';

/** 倒した敵が落とす装備。同じ戦いなら結果画面で受け取る物と同じ（DECISIONS 748） */
export type LootOf = (e: ScrollBattle['enemies'][number]) => GearDrop | null;
interface Loot { d: GearDrop; at: Point; t: number; tier: number; ink: string; shown: boolean }

/** 倒れてから光が立つまで、柱が伸びる時間、名前を大きく見せる時間（秒） */
const LOOT = { wait: .45, rise: .4, call: 2.2 };
const css = (n: number) => '#' + n.toString(16).padStart(6, '0');
const images = new Map<string, HTMLImageElement>();
const image = (src: string) => {
  let i = images.get(src);
  if (!i) { i = new Image(); i.src = src; images.set(src, i); }
  return i.complete && i.naturalWidth ? i : undefined;
};
const beams = new Map<string, HTMLCanvasElement>();
/** 下が明るく上へ消える縦の光。色ごとに1枚だけ作る */
function beam(ink: string) {
  let c = beams.get(ink);
  if (c) return c;
  c = document.createElement('canvas'); c.width = 32; c.height = 256;
  const x = c.getContext('2d')!, across = x.createLinearGradient(0, 0, 32, 0);
  across.addColorStop(0, ink + '00'); across.addColorStop(.5, ink); across.addColorStop(1, ink + '00');
  x.fillStyle = across; x.fillRect(0, 0, 32, 256);
  const up = x.createLinearGradient(0, 0, 0, 256);
  up.addColorStop(0, '#fff0'); up.addColorStop(.55, '#ffffff80'); up.addColorStop(1, '#fff');
  x.globalCompositeOperation = 'destination-in'; x.fillStyle = up; x.fillRect(0, 0, 32, 256);
  beams.set(ink, c);
  return c;
}

/** 装備のドロップの光の柱（ディアブロ風：R 青・SR 紫・SSR 金・伝説 赤い金）。柱は戦闘の終わりまで残る */
export class LootShow {
  private seen = new Set<number>();
  private list: Loot[] = [];
  constructor(private readonly of: LootOf, private readonly call: (tier: number, legend: boolean) => void) {}
  clear() { this.seen.clear(); this.list.length = 0; }
  tick(g: ScrollBattle, dt: number) {
    for (const e of g.enemies) if (e.hp <= 0 && e.rewardIndex !== undefined && !this.seen.has(e.rewardIndex)) {
      this.seen.add(e.rewardIndex);
      const d = this.of(e);
      if (d) this.list.push({ d, at: { x: e.x, depth: e.depth, z: 0 }, t: -LOOT.wait, tier: d.rarity === 'SSR' ? 2 : d.rarity === 'SR' ? 1 : 0,
        ink: css(d.legend ? LEGEND_COLOR : DROP_COLOR[d.rarity]), shown: false });
    }
    for (const l of this.list) {
      l.t += dt;
      if (l.t >= 0 && !l.shown) { l.shown = true; this.call(l.tier, !!l.d.legend); }
    }
  }
  /** 柱と根元の光。キャラの後ろに描く */
  under(c: CanvasRenderingContext2D, surface: (p: Point) => { x: number; y: number; k: number }) {
    for (const l of this.list) if (l.t >= 0) {
      const p = surface(l.at);
      if (p.x < -160 || p.x > 1440) continue;
      const u = Math.min(1, l.t / LOOT.rise), grow = 1 - (1 - u) ** 3, pulse = .72 + .28 * Math.sin(l.t * (4 + l.tier));
      const h = (250 + l.tier * 95) * p.k * grow, w = (44 + l.tier * 16) * p.k;
      c.save();
      c.globalCompositeOperation = 'lighter';
      const column = (ink: string, width: number, height: number, alpha: number) => {
        c.globalAlpha = alpha; c.drawImage(beam(ink), p.x - width / 2, p.y - height, width, height);
      };
      column(l.ink, w * 1.8, h * .75, .3 * pulse); column(l.ink, w, h, .75 * pulse); column('#ffffff', w * .26, h * .92, .8);
      const pool = c.createRadialGradient(0, 0, 0, 0, 0, 1);
      pool.addColorStop(0, l.ink + 'dd'); pool.addColorStop(1, l.ink + '00');
      c.save(); c.globalAlpha = pulse; c.translate(p.x, p.y); c.scale(w * 1.15, w * .42); c.fillStyle = pool; c.fillRect(-1, -1, 2, 2); c.restore();
      // 昇る光の粒
      c.fillStyle = l.ink;
      for (let i = 0; i < 6 + l.tier * 5; i++) {
        const v = (l.t * (.35 + (i % 3) * .1) + i * .37) % 1, s = (3 + l.tier) * p.k * (1 - v * .6);
        c.globalAlpha = 1 - v; c.fillRect(p.x + Math.sin(i * 2.4) * w * .42 - s / 2, p.y - v * h * .7 - s / 2, s, s);
      }
      c.restore();
    }
  }
  /** 跳ねて落ちる装備の絵と名前。キャラの手前に描く */
  over(c: CanvasRenderingContext2D, surface: (p: Point) => { x: number; y: number; k: number }, face: string) {
    for (const l of this.list) if (l.t >= 0) {
      const p = surface(l.at);
      if (p.x < -80 || p.x > 1360) continue;
      const t = l.t / .55, hop = t < 1 ? Math.sin(t * Math.PI) * 62 : t < 1.5 ? Math.sin((t - 1) * 2 * Math.PI) * 16 : 0;
      const s = 44 * p.k, y = p.y - s * .62 - hop * p.k;
      const legend = LEGEND_SHEET.indexOf(l.d.id), art = legend >= 0 ? image('sprites/gear/legend_sheet.png')
        : GEAR_ART.has(l.d.id) ? image('sprites/gear/gear_' + l.d.id + '.png') : undefined;
      const frame = image('sprites/gear/frame_' + (l.d.legend ? 'legend' : l.d.rarity.toLowerCase()) + '.png');
      c.save();
      c.imageSmoothingEnabled = true;
      if (frame) c.drawImage(frame, p.x - s * .62, y - s * .62, s * 1.24, s * 1.24);
      if (art) { if (legend >= 0) c.drawImage(art, legend * 256, 0, 256, 256, p.x - s / 2, y - s / 2, s, s); else c.drawImage(art, p.x - s / 2, y - s / 2, s, s); }
      const fade = Math.min(1, (l.t - .3) / .25, (LOOT.call + l.tier * .8 - l.t) / .4);
      if (fade > 0) {
        c.globalAlpha = fade; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.strokeStyle = '#1e0f14';
        const line = (text: string, size: number, ink: string, up: number) => {
          c.font = face.replace('$', String(size)); c.lineWidth = 7;
          const x = Math.max(110, Math.min(1170, p.x));
          c.strokeText(text, x, y - up); c.fillStyle = ink; c.fillText(text, x, y - up);
        };
        line(PILOTS[l.d.id].name, 22, '#fff6d8', s * .62 + 16);
        if (l.tier || l.d.legend) line(l.d.legend ? '伝説の装備！' : l.d.rarity + ' 装備！', 28, l.ink, s * .62 + 46);
      }
      c.restore();
    }
  }
}
