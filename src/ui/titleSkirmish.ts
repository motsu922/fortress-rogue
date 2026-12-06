/**
 * タイトルの下の小さな撃ち合い（DECISIONS 274）。見た目だけで、戦闘の仕組みは使わない。
 * 左右に3人ずつランダムなキャラを並べ、交代で相手に弾を撃つ。何発か当たると倒れ、新しいキャラが歩いて入ってくる。
 * 絵はスプライトシート（待機・移動・発動・被弾・撃破）。シートの無いキャラは出さない。
 */
import Phaser from 'phaser';
import { TANK_LIST } from '../data/tanks';
import { WEAPONS } from '../data/weapons';
import type { TankId } from '../data/tanks';
import { FX_ATLAS, UNIT_SCALE } from '../rendering/sprites';
import { effectSheet, frameAt, projectileImage, sheetFor } from '../rendering/spriteSheets';
import type { AnimName, LoadedSheet } from '../rendering/spriteSheets';
import { textJP } from './widgets';

/** 表示の倍率（戦場の何倍で描くか）・足元の高さ・並ぶ位置 */
const M = 2.3;
const FEET = 688;
const SLOTS = [
  [55, 150, 245],
  [655, 560, 465],
];
/** 敵だけのキャラ（手に入らない）は出さない */
const SKIP = new Set<TankId>(['shadow_guard', 'abyss_summoner']);

interface Fighter {
  id: TankId;
  side: 0 | 1;
  slot: number;
  img: Phaser.GameObjects.Image;
  sheet: LoadedSheet;
  anim: AnimName;
  t: number;
  hp: number;
  busy: boolean;
  dead: boolean;
}

function pool(): TankId[] {
  return TANK_LIST.filter((d) => !d.boss && !d.monster && !SKIP.has(d.id) && !!sheetFor(d.id) && !sheetFor(d.id)!.def.weaponLayer).map((d) => d.id);
}

export function titleSkirmish(scene: Phaser.Scene): void {
  const ids = pool();
  if (ids.length < 2) return;
  const fighters: Fighter[] = [];
  const used = new Set<TankId>();
  const pick = (): TankId => {
    const free = ids.filter((id) => !used.has(id));
    const id = (free.length ? free : ids)[Math.floor(Math.random() * (free.length || ids.length))];
    used.add(id);
    return id;
  };
  const scaleOf = (sh: LoadedSheet) => M * ((sh.def.scale ?? UNIT_SCALE) / UNIT_SCALE);

  const play = (f: Fighter, anim: AnimName) => {
    f.anim = f.sheet.anims[anim]?.frames ? anim : 'idle';
    f.t = 0;
  };

  const spawn = (side: 0 | 1, slot: number, walkIn: boolean) => {
    const id = pick();
    const sh = sheetFor(id)!;
    const x = SLOTS[side][slot];
    const img = scene.add
      .image(walkIn ? (side === 0 ? -60 : 760) : x, FEET, sh.key, sh.anims.idle.row * sh.cols)
      .setOrigin(0.5, sh.def.anchorY ?? 1)
      .setScale(scaleOf(sh))
      .setFlipX(side === 1)
      .setDepth(3);
    if (sh.def.tint !== undefined) img.setTint(sh.def.tint);
    const f: Fighter = { id, side, slot, img, sheet: sh, anim: 'idle', t: Math.random(), hp: 3 + Math.floor(Math.random() * 3), busy: walkIn, dead: false };
    fighters.push(f);
    if (walkIn) {
      play(f, 'walk');
      scene.tweens.add({
        targets: img,
        x,
        alpha: { from: 0, to: 1 },
        duration: 1400,
        ease: 'Sine.out',
        onComplete: () => {
          play(f, 'idle');
          f.busy = false;
        },
      });
    }
  };
  for (const side of [0, 1] as const) for (let i = 0; i < 3; i++) spawn(side, i, false);

  /** 着弾：エフェクトの絵（無ければ光の輪）・被弾の動き・数字 */
  const impact = (target: Fighter, x: number, y: number, color: number, fx: string) => {
    const sheet = effectSheet(fx) ?? effectSheet('fire');
    if (sheet) {
      const e = scene.add.image(x, y + 30, sheet.key, 0).setOrigin(0.5, sheet.def.anchorY).setDepth(7);
      e.setScale(70 / sheet.def.contentWidth);
      let t = 0;
      const tick = (_: number, dt: number) => {
        t += dt / 1000;
        const n = Math.floor(t * sheet.def.fps);
        if (n >= sheet.def.frames || !e.active) {
          scene.events.off('update', tick);
          e.destroy();
        } else e.setFrame(n);
      };
      scene.events.on('update', tick);
    } else {
      const ring = scene.add.circle(x, y, 10, color, 0.8).setDepth(7);
      scene.tweens.add({ targets: ring, scale: 3, alpha: 0, duration: 300, onComplete: () => ring.destroy() });
    }
    if (target.dead || !target.img.active) return;
    const dmg = 80 + Math.floor(Math.random() * 220);
    const n = textJP(scene, target.img.x, FEET - 110, String(dmg), 22, 0xffffff).setOrigin(0.5).setStroke('#7a1010', 5).setDepth(8);
    scene.tweens.add({ targets: n, y: n.y - 34, alpha: 0, duration: 800, ease: 'Quad.out', onComplete: () => n.destroy() });
    target.img.setTint(0xff7a7a);
    scene.time.delayedCall(110, () => {
      if (!target.img.active) return;
      target.img.clearTint();
      if (target.sheet.def.tint !== undefined) target.img.setTint(target.sheet.def.tint);
    });
    const back = target.side === 0 ? -8 : 8;
    scene.tweens.add({ targets: target.img, x: target.img.x + back, duration: 80, yoyo: true });
    target.hp--;
    if (target.hp <= 0) {
      target.dead = true;
      target.busy = true;
      play(target, 'death');
      scene.tweens.add({
        targets: target.img,
        alpha: 0,
        delay: 900,
        duration: 500,
        onComplete: () => {
          target.img.destroy();
          fighters.splice(fighters.indexOf(target), 1);
          used.delete(target.id);
          spawn(target.side, target.slot, true);
        },
      });
    } else if (!target.busy) play(target, 'hit');
  };

  const shoot = (f: Fighter, target: Fighter) => {
    f.busy = true;
    const def = TANK_LIST.find((d) => d.id === f.id)!;
    const style = def.projectile ?? 'orb';
    const useCast = (f.sheet.anims.cast?.frames ?? 0) > 0 && Math.random() < 0.35;
    const anim: AnimName = useCast ? 'cast' : 'attack';
    play(f, anim);
    const a = f.sheet.anims[anim];
    const windup = Math.max(120, ((a.frames || 4) / (a.fps || 12)) * 500);
    scene.time.delayedCall(windup, () => {
      if (!f.img.active || f.dead) return;
      const dir = f.side === 0 ? 1 : -1;
      const sx = f.img.x + dir * 26;
      const sy = FEET - 52;
      const tx = target.img.active ? target.img.x : SLOTS[target.side][target.slot];
      const ty = FEET - 46;
      const ext = projectileImage(style);
      const color = WEAPONS[def.weapons[0]]?.fx.color ?? 0xffe08a;
      const core = ext
        ? scene.add.image(sx, sy, ext.key).setScale(ext.scale * M)
        : style !== 'orb' && scene.textures.exists(`proj_${style}`)
          ? scene.add.image(sx, sy, `proj_${style}`).setScale(UNIT_SCALE * M)
          : scene.add.image(sx, sy, FX_ATLAS, 'fx_shell').setScale(1.6);
      core.setDepth(6).setFlipX(dir < 0 && style !== 'orb');
      const glow = scene.add.image(sx, sy, FX_ATLAS, 'fx_glow').setBlendMode(Phaser.BlendModes.ADD).setTint(color).setScale(style === 'orb' ? 1.4 : 0.7).setDepth(5);
      const dist = Math.abs(tx - sx);
      const arc = 70 + dist * 0.25 + Math.random() * 70;
      const dur = 500 + dist * 0.55;
      let px = sx;
      let py = sy;
      scene.tweens.addCounter({
        from: 0,
        to: 1,
        duration: dur,
        onUpdate: (tw) => {
          const k = tw.getValue() ?? 0;
          const x = sx + (tx - sx) * k;
          const y = sy + (ty - sy) * k - arc * 4 * k * (1 - k);
          if (style !== 'orb') core.setRotation(Math.atan2(y - py, x - px) + (dir < 0 ? Math.PI : 0));
          core.setPosition(x, y);
          glow.setPosition(x, y);
          px = x;
          py = y;
        },
        onComplete: () => {
          core.destroy();
          glow.destroy();
          const fx = style === 'orb' ? 'magic' : style === 'potion' || style === 'bomb' ? 'fire' : 'spark';
          impact(target, tx, ty, color, fx);
        },
      });
    });
    scene.time.delayedCall(windup + 380, () => {
      if (f.dead || !f.img.active) return;
      play(f, 'idle');
      f.busy = false;
    });
  };

  // 交代で撃つ（左右どちらかの、手の空いているキャラが、生きている相手を狙う）
  let side: 0 | 1 = Math.random() < 0.5 ? 0 : 1;
  scene.time.addEvent({
    delay: 620,
    loop: true,
    callback: () => {
      const ready = fighters.filter((f) => f.side === side && !f.busy && !f.dead);
      const foes = fighters.filter((f) => f.side !== side && !f.dead && f.img.x === SLOTS[f.side][f.slot]);
      side = side === 0 ? 1 : 0;
      if (!ready.length || !foes.length) return;
      shoot(ready[Math.floor(Math.random() * ready.length)], foes[Math.floor(Math.random() * foes.length)]);
    },
  });

  // コマ送り
  const update = (_: number, dt: number) => {
    for (const f of fighters) {
      if (!f.img.active) continue;
      f.t += dt / 1000;
      const r = frameAt(f.sheet, f.anim, f.t);
      f.img.setFrame(r.index);
      if (r.done && f.anim === 'hit') play(f, 'idle');
    }
  };
  scene.events.on('update', update);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.events.off('update', update));
}
