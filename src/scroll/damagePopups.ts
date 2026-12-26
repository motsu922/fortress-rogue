import type { Hero, Enemy, Point } from '../core/scrollBattle';
import { drawPopGlyphs, POP_CELL_H, POP_CELL_W, POP_CHARS, type PopPalette } from '../ui/popGlyphs';

// 本編の PopNumber と同じ字形を Canvas から使用。単独版には Phaser を入れない。
type Ctx = CanvasRenderingContext2D;
type Target = Hero | Enemy;
interface Popup {
  target: Target; age: number; elapsed: number; amount: number; shown: number; weak: boolean;
  /** 技のダメージか。true は大きく、false（通常攻撃）は控えめに出す（DECISIONS 725） */
  skill?: boolean;
}
const atlas = new Map<PopPalette, { canvas: HTMLCanvasElement; advances: number[] }>();
function make(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}
function glyphs(palette: PopPalette) {
  const prior = atlas.get(palette);
  if (prior) return prior;
  const canvas = make(POP_CELL_W * POP_CHARS.length, POP_CELL_H);
  const advances = drawPopGlyphs(canvas.getContext('2d')!,make,palette).map(w => w.w * .82);
  const sheet = { canvas, advances };
  atlas.set(palette,sheet);
  return sheet;
}

export function damageStyle(p: Popup) {
  const mini = 'boss' in p.target && !p.target.boss;
  const crit = !mini && p.weak;
  const w = mini ? 0 : Math.min(1,p.amount / p.target.maxHp);
  const palette: PopPalette = mini ? (p.weak ? 'yellow' : 'white') : crit ? 'crit'
    : w >= .45 ? 'red' : w >= .25 ? 'orange' : w >= .1 ? 'yellow' : 'white';
  if (mini && p.skill !== undefined) return { palette: (p.skill ? 'orange' : 'white') as PopPalette, height: p.skill ? 42 : 17, mini, crit, w, duration: p.skill ? 1.5 : .75 };
  const height = mini ? 24 : Math.round(crit ? Math.min(72,48+w*40) : Math.min(58,30+w*50));
  return { palette, height, mini, crit, w, duration: mini ? 1.3 : crit ? 2.2 : 2 };
}

function digits(c: Ctx, n: number, palette: PopPalette, height: number) {
  const sheet = glyphs(palette);
  const indices = Array.from(String(n),Number);
  let x = -.5 * indices.reduce((v,i) => v + sheet.advances[i], 0);
  c.scale(height/120,height/120);
  indices.forEach((i,j) => {
    const width = sheet.advances[i];
    c.save();
    c.translate(x+width/2,0);
    c.rotate(j % 2 ? .06 : -.06);
    c.drawImage(sheet.canvas,i*POP_CELL_W,0,POP_CELL_W,POP_CELL_H,-POP_CELL_W/2,-POP_CELL_H/2,POP_CELL_W,POP_CELL_H);
    c.restore();
    x += width;
  });
}

function burst(c: Ctx, radius: number, age: number) {
  const scale = age < .09 ? age/.09*1.4 : age < .22 ? 1.4-(age-.09)/.13*.4 : 1+Math.sin(age*9)*.03;
  c.save(); c.translate(0,2); c.scale(scale,scale);
  c.rotate(age < .22 ? -.5+age/.22*.5 : Math.sin(age*3)*.04);
  for (const [k,ink] of [[1.12,'#1a0604'],[1.04,'#d8301c'],[.9,'#ffd23a'],[.55,'#fff4a8']] as const) {
    c.fillStyle = ink; c.beginPath();
    for (let i=0;i<28;i++) {
      const a = (i/14-.5) * Math.PI;
      const r = radius * k * (i%2 ? .62 : 1) * (1+Math.sin(i*2.3)*(k===.55 ? .06 : .12));
      c.lineTo(1.18*r*Math.cos(a),r*Math.sin(a));
    }
    c.closePath(); c.fill();
  }
  c.restore();
}

export class DamagePopups {
  private entries: Popup[] = [];
  reset() { this.entries.length = 0; this.notes.clear(); }

  /** 「弾かれた」「エネルギー＋1」のような短い文字。同じ相手には重ねない */
  private notes = new Map<unknown, { at: Point; lift: number; text: string; color: string; age: number; size: number }>();
  note(key: unknown, at: Point, text: string, color: string) {
    if ((this.notes.get(key)?.age ?? 1) >= .35) this.notes.set(key, { at: { x: at.x, z: at.z, depth: at.depth }, lift: 0, text, color, age: 0, size: 20 });
  }
  /** 癖で増えたエネルギー。キャラの頭上に付いて動き、続けて増えたら「＋2」とまとめる */
  gain(hero: Point, n: number) {
    const prev = this.notes.get(hero), sum = prev && prev.age < .4 ? Number(prev.text.slice(1)) + n : n;
    this.notes.set(hero, { at: hero, lift: 58, text: '＋' + sum, color: '#ffe15c', age: 0, size: 38 });
  }

  add(target: Target, amount: number, weak: boolean, skill?: boolean) {
    if (!amount && 'stats' in target) {
      this.note(target, { x: target.x, z: target.z + target.stats.radius * 2 + 12, depth: target.depth }, '弾かれた', '#d8deea');
      return;
    }
    if (!amount) return;
    const prev = this.entries.find(p => p.target === target && p.skill === skill);
    // リアルタイムの連打で1回の会心表示が戦闘中ずっと残らないよう、合計の窓は初撃から測る。
    if (prev && prev.elapsed < .75) {
      prev.amount += amount;
      prev.age = Math.min(.1,prev.age);
      prev.weak ||= weak;
    } else {
      if (prev) this.entries.splice(this.entries.indexOf(prev),1);
      this.entries.push({ target, age: 0, elapsed: 0, amount, shown: 0, weak, skill });
    }
  }

  draw(c: Ctx, dt: number, project: (at: Point) => { x: number; y: number }, bossLead = 0) {
    const occupied: { x: number; y: number; h: number }[] = [];
    c.save(); c.imageSmoothingEnabled = true;
    for (const [key, n] of this.notes) {
      const t = n.age += dt;
      if (t > 1.1) { this.notes.delete(key); continue; }
      const pos = project({ x: n.at.x, z: n.at.z + n.lift, depth: n.at.depth });
      if (pos.x < -42 || pos.x > 1322 || pos.y < 20) continue;
      c.save(); c.globalAlpha = Math.min(1, (1.1 - t) / .25);
      c.font = 'bold ' + n.size + 'px "DotGothic16", sans-serif'; c.textAlign = 'center'; c.lineWidth = n.size / 4; c.lineJoin = 'round';
      c.strokeStyle = '#2b2434'; c.fillStyle = n.color;
      c.strokeText(n.text, pos.x, pos.y - 14 - t * 20); c.fillText(n.text, pos.x, pos.y - 14 - t * 20);
      c.restore();
    }
    for (const p of this.entries) {
      const t = p.age += dt;
      p.elapsed += dt;
      const { palette, height, duration, mini, crit, w } = damageStyle(p);
      if (t >= duration) continue;
      const b = p.target;
      const z = b.z + ('index' in b ? 80 : b.stats.radius * 2 + 12);
      const pos = project({ x:b.x, z, depth:b.depth });
      if (pos.x < -42 || pos.x > 1322 || pos.y < 20) continue;
      const boss = 'boss' in b && b.boss;
      const x = boss ? Math.max(90,Math.min(991,pos.x+b.face*bossLead)) : pos.x, y = pos.y;
      p.shown += (p.amount - p.shown) * Math.min(1,dt*16);
      if (p.amount-p.shown < 1) p.shown = p.amount;
      const scale = t < .07 ? .3 + t/.07*1.5 : t < .2 ? 1.8-(t-.07)/.13*.92 : t < .3 ? .88+(t-.2)/.1*.12 : 1;
      const hop = t < .25 ? Math.sin(t/.25*Math.PI)*(crit ? 36 : 22+8*w) : 0;
      const rise = Math.max(0,t-duration+.35)*40;
      let top = y - 14 - t/duration*26 - (crit ? 18 : 0);
      const h = crit ? height+28 : height;
      for (const o of occupied) {
        if (Math.abs(x-o.x) < (mini ? 66 : 105) && Math.abs(top-o.y) < Math.max(o.h,h)+7) top = o.y - Math.max(o.h,h) - 7;
      }
      if (t < duration-.25) occupied.push({ x, y:top, h });
      c.save(); c.globalAlpha = Math.min(1,(duration-t)/.35);
      const minY = boss ? 91+height*.5*scale : 60;
      c.translate(Math.round(x),Math.round(Math.max(minY,top-hop-rise)));
      if (crit) burst(c,40+w*30,t);
      digits(c,Math.round(p.shown),palette,height*(mini ? Math.min(scale,1.3) : scale));
      c.restore();
    }
    c.restore();
    this.entries = this.entries.filter(p => p.age < damageStyle(p).duration);
  }
}
