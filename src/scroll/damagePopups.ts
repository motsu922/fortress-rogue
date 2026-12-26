import type { Hero, Enemy, HitTone, Point } from '../core/scrollBattle';
import { GLYPH_H, pixelBurst, pixelText, type PopPalette } from './pixelDigits';

type Ctx = CanvasRenderingContext2D;
type Target = Hero | Enemy;
interface Popup {
  target: Target; age: number; amount: number; weak: boolean;
  /** 続けて当たった何発目か。左右に散らす */
  row?: number;
  /** 技のダメージか。true は大きく、false（通常攻撃）は控えめに出す（DECISIONS 725） */
  skill?: boolean;
  /** 回復・毒・炎など。ふつうの攻撃には無い */
  tone?: HitTone;
}

export function damageStyle(p: Popup) {
  const style = baseStyle(p);
  // 色だけ替える。会心の星は特殊なダメージには出さない。大きさは、色が読めて戦場を隠さない範囲にそろえる
  return p.tone ? { ...style, palette: p.tone as PopPalette, crit: false, height: Math.min(40, Math.max(style.height, 30)), duration: Math.min(1.4, Math.max(style.duration, 1)) } : style;
}

function baseStyle(p: Popup) {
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

/** 同じ相手に同時に出す数字の数 */
const MAX_HITS = 8;
/** 続けて当たった数字を左右へ散らす幅（何発目かで順に使う） */
const SPREAD = [0, 34, -34, 17, -17, 51, -51];
const BOSS_SPREAD = [0, 100, -100, 50, -50, 150, -150];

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
    this.notes.set(hero, { at: hero, lift: 58, text: '+' + sum, color: '#4ff0ff', age: 0, size: 38 });
  }

  add(target: Target, amount: number, weak: boolean, skill?: boolean, tone?: HitTone) {
    if (!amount && 'stats' in target) {
      this.note(target, { x: target.x, z: target.z + target.stats.radius * 2 + 12, depth: target.depth }, '弾かれた', '#d8deea');
      return;
    }
    if (!amount) return;
    // 1発ごとに別の数字で出す（DECISIONS 753）。連打で画面が埋まらないよう、同じ相手には新しい MAX_HITS 個まで。
    const mine = this.entries.filter(p => p.target === target);
    if (mine.length >= MAX_HITS) this.entries.splice(this.entries.indexOf(mine[0]), 1);
    const last = mine[mine.length - 1];
    this.entries.push({ target, age: 0, amount, weak, skill, tone, row: last && last.age < .5 ? (last.row ?? 0) + 1 : 0 });
  }

  draw(c: Ctx, dt: number, project: (at: Point) => { x: number; y: number }) {
    const occupied: { x: number; y: number; h: number }[] = [];
    c.save();
    for (const [key, n] of this.notes) {
      const t = n.age += dt;
      if (t > 1.1) { this.notes.delete(key); continue; }
      const pos = project({ x: n.at.x, z: n.at.z + n.lift, depth: n.at.depth });
      if (pos.x < -42 || pos.x > 1322 || pos.y < 20) continue;
      c.save(); c.globalAlpha = Math.min(1, (1.1 - t) / .25);
      if (n.text[0] === '+') { pixelText(c, n.text, pos.x, pos.y - 24 - t * 20, unitOf(n.size), 'energy'); c.restore(); continue; }
      c.font = 'bold ' + n.size + 'px "DotGothic16", sans-serif'; c.textAlign = 'center'; c.lineWidth = n.size / 4; c.lineJoin = 'round';
      c.strokeStyle = '#2b2434'; c.fillStyle = n.color;
      c.strokeText(n.text, pos.x, pos.y - 14 - t * 20); c.fillText(n.text, pos.x, pos.y - 14 - t * 20);
      c.restore();
    }
    // 新しい数字を元の位置に出し、前の数字を上へ押し上げる
    for (const p of [...this.entries].reverse()) {
      const t = p.age += dt;
      const { palette, height, duration, mini, crit, w } = damageStyle(p);
      if (t >= duration) continue;
      const b = p.target;
      const boss = 'boss' in b && b.boss;
      // ボスは頭上のHPバー（midMark の 285）と同じ高さから出す（DECISIONS 758）
      const z = b.z + ('index' in b ? 80 : boss ? 285 : b.stats.radius * 2 + 12);
      const pos = project({ x:b.x, z, depth:b.depth });
      if (pos.x < -42 || pos.x > 1322 || !boss && pos.y < 20) continue;
      // 大きいボスでは横に広く散らし、画面の上端に積み重ならないようにする
      const side = boss ? BOSS_SPREAD[(p.row ?? 0) % BOSS_SPREAD.length] : SPREAD[(p.row ?? 0) % SPREAD.length] * (mini && !p.skill ? .7 : 1);
      const x = pos.x + side, y = boss ? Math.max(120,pos.y) + 62 : pos.y;
      const scale = t < .07 ? .3 + t/.07*1.5 : t < .2 ? 1.8-(t-.07)/.13*.92 : t < .3 ? .88+(t-.2)/.1*.12 : 1;
      const hop = t < .25 ? Math.sin(t/.25*Math.PI)*(crit ? 36 : 22+8*w) : 0;
      const rise = Math.max(0,t-duration+.35)*40;
      let top = y - 14 - t/duration*26 - (crit ? 18 : 0);
      const h = crit ? height+28 : height;
      for (const o of occupied) {
        if (Math.abs(x-o.x) < (mini ? 44 : 80) && Math.abs(top-o.y) < (o.h+h)/2+2) top = o.y - (o.h+h)/2 - 2;
      }
      occupied.push({ x, y:top, h });
      c.save(); c.globalAlpha = Math.min(1,(duration-t)/.35);
      const minY = boss ? 34+height*.5*scale : 60;
      c.translate(Math.round(x),Math.round(Math.max(minY,top-hop-rise)));
      const unit = unitOf(height*(mini ? Math.min(scale,1.3) : scale));
      if (crit) pixelBurst(c, unit);
      pixelText(c, String(Math.round(p.amount)), 0, 0, unit, palette);
      c.restore();
    }
    c.restore();
    this.entries = this.entries.filter(p => p.age < damageStyle(p).duration);
  }
}
