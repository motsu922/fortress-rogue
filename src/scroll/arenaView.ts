import type { Point, ScrollBattle } from '../core/scrollBattle';
import { DUEL } from '../data/duel';
import { ENERGY } from '../data/valleyEnergy';
import { type MeadowArt, url } from './assets';
import { DuelScene } from './duelScene';
import { EnemyOutline } from './enemyOutline';
import { project } from './valleyCamera';
import { MeadowView } from './view';

/** 下段専用。背景は闘技場の絵。上段のズームとWebGLコンテキストには触れない。 */
export class ArenaView extends MeadowView {
  protected override readonly enemyOutline = new EnemyOutline();
  private readonly scene: DuelScene;
  private elapsed = 0;

  constructor(canvas: HTMLCanvasElement, art: MeadowArt, private game: ScrollBattle) {
    super(canvas.getContext('2d')!, { manifest: art.manifest, images: { ...art.images } });
    canvas.width = 896;
    canvas.height = 392;
    this.scene = new DuelScene(game);
    // 上段で未読のシートだけを、この試合の間だけ持つ。
    const sheets = new Set(this.scene.view.heroes.flatMap(h => [h.def.id, h.def.kit?.unit.fieldForm?.sheet]));
    for (const id of sheets) {
      if (!id || this.art.images[id]) continue;
      const img = new Image();
      img.src = url('sprites/' + art.manifest.units![id].file);
      void img.decode().then(() => { this.art.images[id] = img; }, () => {});
    }
  }

  collect() {
    if (this.game.events.length) this.receive(this.game.events);
    if (this.game.rival!.events.length) this.receive(this.scene.rivalEvents());
  }

  render(dt: number) {
    this.elapsed += dt;
    if (dt && this.elapsed < 1 / 24) return;
    const g = this.scene.sync(), c = this.ctx;
    const interval = this.elapsed;
    this.elapsed = 0;
    this.clock = g.time;
    const at = (p: Point) => project(p, DUEL.field / 2, 421, .68);
    c.setTransform(.7, 0, 0, .7, 0, 0);
    c.clearRect(0, 0, 1280, 560);
    c.imageSmoothingEnabled = false;
    for (const h of [...g.heroes].sort((a,b) => b.depth - a.depth)) {
      if (h.dead > .62) continue;
      const p = at(h), size = p.k * 2.2;
      const id = (h.form && h.def.kit?.unit.fieldForm?.sheet) || h.def.id;
      const d = this.art.manifest.units![id];
      c.save();
      c.translate(Math.round(p.x), Math.round(p.y));
      c.scale(size, size);
      if (h.fx.hidden) c.globalAlpha = .45;
      const color = h.foe ? '#ff756c' : '#5dffdb';
      if (this.art.images[id]) {
        const skill = h.charge?.slot ?? (h.swing && h.casting ? h.castSlot : 0);
        const t = h.charge ? .5 * (1 - h.charge.left / h.charge.max) : .5 + .5 * (1 - h.swing / ENERGY.cast.swing);
        const anim = skill ? skill === 1 ? 'skill1' : 'skill2' : this.anim(h, false);
        c.translate(-Math.round(h.x), Math.round(h.z));
        this.unit(h, id, anim, true, false, false, h.index * .15, undefined, skill ? t : undefined);
        c.translate(Math.round(h.x), -Math.round(h.z));
      } else {
        this.text(h.def.name, 0, -30, 20, color);
      }
      if (h.hp > 0) {
        c.fillStyle = '#211222';
        c.fillRect(-27, -d.frameHeight - 3, 54, 10);
        c.fillStyle = color;
        c.fillRect(-25, -d.frameHeight - 1, Math.round(50 * h.hp / h.maxHp), 6);
      }
      c.restore();
    }
    for (const shot of g.shots) {
      const p = at(shot);
      c.save();
      c.translate(p.x, p.y);
      c.rotate(Math.atan2(-shot.vz, shot.vx));
      const arrow = shot.kind === 'arrow' || shot.kind === 'wind' || shot.kind === 'stone';
      if (arrow) c.drawImage(this.art.images.arrow, -37, -9, 74, 18);
      else c.drawImage(this.art.images[shot.kind === 'bomb' ? 'bomb' : 'orb'], -22, -22, 44, 44);
      c.restore();
    }
    const projected = (p: Point) => {
      const {x, y} = at(p);
      return {x, z:-y};
    };
    for (const f of this.fx) {
      this.effect({ ...f, ...projected(f), from: f.from && projected(f.from) }, g);
      f.age += interval;
    }
    this.fx = this.fx.filter(f => f.age < .76);
    this.numbers.draw(c, interval, at);
  }

  dispose() {
    this.enemyOutline.dispose();
    this.ctx.canvas.width = this.ctx.canvas.height = 0;
  }
}
