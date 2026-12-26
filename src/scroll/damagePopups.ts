import type { Hero, Enemy, Point } from '../core/scrollBattle';
import { GLYPH_H, pixelBurst, pixelText, type PopPalette } from './pixelDigits';

type Ctx = CanvasRenderingContext2D;
type Target = Hero | Enemy;
interface Popup {
  target: Target; age: number; elapsed: number; amount: number; shown: number; weak: boolean;
  /** 技のダメージか。true は大きく、false（通常攻撃）は控えめに出す（DECISIONS 725） */
  skill?: boolean;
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

/** 高さから1ドットの大きさを決める。2より小さいと潰れて読めない */
const unitOf = (height: number) => Math.max(2, Math.round(height / GLYPH_H));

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
    this.notes.set(hero, { at: hero, lift: 58, text: '+' + sum, color: '#ffe15c', age: 0, size: 38 });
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
    c.save();
    for (const [key, n] of this.notes) {
      const t = n.age += dt;
      if (t > 1.1) { this.notes.delete(key); continue; }
      const pos = project({ x: n.at.x, z: n.at.z + n.lift, depth: n.at.depth });
      if (pos.x < -42 || pos.x > 1322 || pos.y < 20) continue;
      c.save(); c.globalAlpha = Math.min(1, (1.1 - t) / .25);
      if (n.text[0] === '+') { pixelText(c, n.text, pos.x, pos.y - 24 - t * 20, unitOf(n.size), 'yellow'); c.restore(); continue; }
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
      const unit = unitOf(height*(mini ? Math.min(scale,1.3) : scale));
      if (crit) pixelBurst(c, unit);
      pixelText(c, String(Math.round(p.shown)), 0, 0, unit, palette);
      c.restore();
    }
    c.restore();
    this.entries = this.entries.filter(p => p.age < damageStyle(p).duration);
  }
}
