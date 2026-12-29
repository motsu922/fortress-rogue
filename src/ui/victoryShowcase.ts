import Phaser from 'phaser';
import { audio } from '../audio/audio';
import type { PerformanceRow } from '../core/contrib';
import type { ResultUnit } from '../core/types';
import { PORTRAIT_FOCUS } from '../data/portraitFocus';
import { PORTRAIT_H, PORTRAIT_W, portraitKey } from '../data/portraits';
import { TANKS } from '../data/tanks';
import { PORTRAIT_SCALE, unitImage } from '../rendering/sprites';
import { loadPortrait, portraitInBox } from './portrait';
import { band, portraitPage } from './portraitLayout';
import { uiOffset } from './services';
import { COLORS, sparkles, textJP } from './widgets';

type Hero = PerformanceRow & Pick<ResultUnit, 'defId'>;
type Ctx = CanvasRenderingContext2D;
const TYPE = '"Hiragino Sans", "Yu Gothic", Meiryo, sans-serif';
export const METRICS = [
  ['dealt', '与えたダメージ', '#ffab80'],
  ['prevented', '守ったダメージ', '#85e5ff'],
  ['chain', 'コンボダメージ', '#dfb0ff'],
  ['healed', '回復したHP', '#85f4ae'],
] as const;

const ROW_GAP = 44;
const metricY = (i: number) => 485 + i * ROW_GAP;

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
  } else if (i === 3) {
    c.fill(new Path2D('M-4 -11 H4 V-4 H11 V4 H4 V11 H-4 V4 H-11 V-4 H-4 Z'));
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

/** 目の位置を揃えて斜めに切る。立ち絵が届いたときだけ描き直す。 */
function paintPanel(c: Ctx, hero: Hero, src: CanvasImageSource | undefined, i: number, cuts: number[], extra: number) {
  const left = cuts[i], right = cuts[i + 1], x = (left + right) / 2;
  const first = !i, last = i === cuts.length - 2;
  const [light, mid, dark] = hero.mvp ? ['#fff7ae', '#e58222', '#661632']
    : first ? ['#c1feff', '#228ec0', '#202351'] : ['#ffe2ff', '#9a4ec5', '#38205f'];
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
  const bg = c.createRadialGradient(x, 245, 24, x, 245, 410);
  bg.addColorStop(0, light);
  bg.addColorStop(.55, mid);
  bg.addColorStop(1, dark);
  c.fillStyle = bg;
  c.fillRect(xl - tilt, 0, xr - xl + 2 * tilt, 720);
  c.save();
  c.translate(x, 245);
  for (let k = 0; k < 36; k++) {
    c.rotate(Math.PI / 18);
    c.fillStyle = k % 2 ? '#fff9dd21' : '#ffffff12';
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(720, 0);
    c.lineTo(720, k % 3 ? 22 : 60);
    c.fill();
  }
  c.strokeStyle = '#fff1c572';
  for (const r of [162, 167, 209]) {
    c.beginPath();
    c.arc(0, 0, r, 0, 2 * Math.PI);
    c.stroke();
  }
  c.restore();
  if (src) {
    const [fx, fy] = PORTRAIT_FOCUS[hero.defId] ?? [240, 160];
    const zoom = hero.mvp ? 2.26 : 1.96;
    c.save();
    c.translate(x + 24, hero.mvp ? 212 : 195);
    // 多くの立ち絵が右向き。右端は仲間の方へ向ける。
    c.scale(last && !first ? -zoom : zoom, zoom);
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = 'high';
    c.drawImage(src, -fx, -fy, PORTRAIT_W, PORTRAIT_H);
    c.restore();
  }
  const shade = c.createLinearGradient(0, 0, 0, 675);
  shade.addColorStop(0, '#0d0920bc');
  shade.addColorStop(.2, '#100b2100');
  shade.addColorStop(.42, '#100b2100');
  shade.addColorStop(.62, hero.mvp ? '#271125da' : '#0e0c21df');
  shade.addColorStop(.94, '#0c0a20fe');
  c.fillStyle = shade;
  c.fillRect(xl - tilt, 0, xr - xl + 2 * tilt, 720);
  for (let j = 0; j < 33; j++) {
    const px = xl + (j * 163.63) % (xr - xl), py = (j * 83.5) % 430;
    if (Math.abs(px - x) < 124 && py < 300) continue;
    c.save();
    c.translate(px, py);
    c.rotate(Math.PI / 4);
    c.fillStyle = j % 3 ? light : '#ffffffb0';
    c.fillRect(-2, -2, j % 3 + 2, j % 5 + 3);
    c.restore();
  }
  c.restore();
}

function paintFrame(c: Ctx, heroes: Hero[], cuts: number[]) {
  const gold = c.createLinearGradient(0, 0, 0, 652);
  gold.addColorStop(0, '#aa623b');
  gold.addColorStop(.26, '#fffdd5');
  gold.addColorStop(.62, '#ffca58');
  gold.addColorStop(1, '#af603100');
  for (const x of cuts.slice(1, -1)) {
    line(c, x + 64, 0, x - 64, 720, '#100820', 10);
    line(c, x + 64, 0, x - 64, 720, gold, 5);
    line(c, x + 71, 0, x - 57, 720, gold);
  }
  c.save();
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.shadowColor = '#160817';
  c.shadowBlur = 9;
  c.shadowOffsetY = 3;
  c.font = '900 56px "Hiragino Mincho ProN", "Yu Mincho", serif';
  c.strokeStyle = '#3b1614';
  c.lineWidth = 6;
  c.lineJoin = 'round';
  const title = '勝 利';
  c.strokeText(title, 640, 47);
  const foil = c.createLinearGradient(0, 24, 0, 74);
  foil.addColorStop(0, '#fffde1');
  foil.addColorStop(.52, '#fff19a');
  foil.addColorStop(1, '#ffb238');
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
    c.fillStyle = hero.mvp ? '#ffed9b' : '#fff8f0';
    c.shadowColor = '#10061b';
    c.shadowBlur = 7;
    c.font = `bold ${hero.mvp ? 39 : 34}px ${TYPE}`;
    c.fillText(TANKS[hero.defId].name, (cuts[i] + cuts[i + 1]) / 2, 430, 320);
    const edge = c.createLinearGradient(x - 166, 0, x + 166, 0);
    edge.addColorStop(0, '#ffd78900');
    edge.addColorStop(.5, '#ffe195');
    edge.addColorStop(1, '#ffd78900');
    line(c, x - 166, 458, x + 166, 458, edge, 2);
    c.textAlign = 'left';
    c.font = `bold 21px ${TYPE}`;
    c.fillStyle = '#f5f1fc';
    METRICS.forEach(([, label, color], j) => {
      const y = metricY(j);
      emblem(c, x - 141, y, j, color);
      c.fillText(label, x - 118, y);
      if (j < METRICS.length - 1) line(c, x - 154, y + ROW_GAP / 2, x + 154, y + ROW_GAP / 2, '#f7deff2a');
    });
    c.restore();
  });
}

function statX(cuts: number[], i: number) {
  return (cuts[i] + cuts[i + 1]) / 2 - (i === 0 || i === cuts.length - 2 ? 14 : 28);
}

type Counter={text:Phaser.GameObjects.Text;value:number};

function drawPortraitVictory(scene:Phaser.Scene, heroes:Hero[], root:Phaser.GameObjects.Container, counters:Counter[]) {
  portraitPage(scene,[band(-290,1010,280,1000)]);
  root.add(textJP(scene,640,-210,'VICTORY',76,0xffe398,{
    fontFamily:'Georgia, serif',fontStyle:'bold italic',padding:{right:10},
  }).setOrigin(.5).setStroke('#572f27',9));
  heroes.forEach((hero,i)=>{
    const y=360+(i-(heroes.length-1)/2)*337;
    const card=scene.add.container(640,y);
    root.add(card);
    const g=scene.add.graphics();
    g.fillStyle(hero.mvp?0x523044:0x1f2845).fillRoundedRect(-346,-159,692,318,14);
    g.fillStyle(hero.mvp?0x885942:0x354265).fillRoundedRect(-337,-150,283,300,10);
    g.lineStyle(hero.mvp?5:2,hero.mvp?0xffdc80:0x8d94c5).strokeRoundedRect(-346,-159,692,318,14);
    card.add(g);
    portraitInBox(scene,card,hero.defId,-337,-150,283,300,{zoom:1.18,focusY:.025});
    const name=textJP(scene,-32,-125,TANKS[hero.defId].name,32,0xffe8b5).setOrigin(0,.5);
    if(name.width>205) name.setScale(205/name.width);
    card.add(name);
    if(hero.mvp) {
      const medal=scene.add.container(253,-125).setName('victory-mvp').setScale(1.45);
      if(scene.textures.exists('banner_victory')) medal.add(scene.add.image(0,0,'banner_victory').setDisplaySize(164,58));
      medal.add(textJP(scene,0,0,'MVP',28,0xffe393,{fontFamily:'Georgia, serif',fontStyle:'bold italic'}).setOrigin(.5).setStroke('#53281c',4));
      sparkles(scene,medal,-80,-26,160,52,0xffeb99,5);
      card.add(medal);
      scene.tweens.add({targets:medal,scale:1,delay:330,duration:350,ease:'Back.out'});
    }
    METRICS.forEach(([field,label,color],j)=>{
      const lineY=-64+j*58;
      g.lineStyle(1,0xffffff,.15).lineBetween(-32,lineY-28,324,lineY-28);
      const value=textJP(scene,324,lineY,'0',29,COLORS.text,{fontFamily:TYPE,fontStyle:'bold',color})
        .setOrigin(1,.5).setName(`victory-${hero.id}-${field}`);
      card.add([textJP(scene,-32,lineY,label,23,COLORS.text,{fontFamily:TYPE}).setOrigin(0,.5),value]);
      counters.push({text:value,value:hero[field]});
    });
    card.setAlpha(0).setX(i%2?710:570);
    scene.tweens.add({targets:card,x:640,alpha:1,delay:i*75,duration:300,ease:'Cubic.out'});
  });
}

function drawWideVictory(scene:Phaser.Scene, heroes:Hero[], root:Phaser.GameObjects.Container, counters:Counter[]) {
  const cuts = heroes.length === 3 ? [0, 410, 870, 1280] : heroes.map((_, i) => 1280 * i / heroes.length).concat(1280);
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
    paintFrame(c, heroes, cuts);
    c.restore();
    texture.refresh();
  };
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
      const text = textJP(scene, x + 149, metricY(j), '0', 34, COLORS.text,
        { fontFamily: 'Arial, sans-serif', fontStyle: 'bold italic', color, padding: { right: 5 } }).setOrigin(1, .5);
      root.add(text.setName(`victory-${hero.id}-${field}`));
      counters.push({ text, value: hero[field] });
    });
    if (!hero.mvp) return;
    const medal = scene.add.container(x + (heroes.length === 3 ? 28 : 14), 358).setName('victory-mvp').setScale(1.6).setAlpha(0);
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
}

/** 結果を表示するまで入力を1か所で受け、2回目以降のタップでは報酬を描き直さない。 */
export function showVictory(scene: Phaser.Scene, team: readonly Pick<ResultUnit, 'id' | 'defId'>[], rows: PerformanceRow[], hasRewards: boolean, next: () => void, blocked: () => boolean) {
  const heroes = team.map(t => ({ ...rows.find(r => r.id === t.id)!, defId: t.defId }));
  const root=scene.add.container(0,0).setName('victory-team');
  const counters:Counter[]=[];
  const tall=scene.scale.height>=scene.scale.width;
  if(tall) drawPortraitVictory(scene,heroes,root,counters);
  else drawWideVictory(scene,heroes,root,counters);
  scene.tweens.addCounter({
    from: 0, to: 1, delay: 200, duration: 640, ease: 'Cubic.out',
    onUpdate: t => {
      for (const { text, value } of counters) {
        if (value === 0) continue;
        text.setText(Math.round(value * (t.getValue() ?? 1)).toLocaleString('ja-JP'));
        text.setScale(Math.min(1, (tall?154:112) / text.width), 1);
      }
    },
  });
  const cue = textJP(scene, tall?475:640, tall?935:673, hasRewards ? 'タップで報酬へ  ▶' : 'タップで結果へ  ▶', 24, 0xffe297,
    { fontFamily: TYPE, fontStyle: 'bold' }).setOrigin(.5);
  root.add(cue);
  const pulse = scene.tweens.add({ targets: cue, alpha: .58, duration: 880, yoyo: true, repeat: -1 });
  const zone = scene.add.zone(640, 360, 2560, 1440).setName('victory-next').setInteractive({ useHandCursor: true });
  const advance = () => {
    if (!zone.active || blocked()) return;
    zone.destroy();
    scene.input.keyboard?.off('keydown-ENTER', advance);
    pulse.stop();
    cue.setVisible(false);
    audio.select();
    scene.tweens.add({ targets: root, alpha: .32, duration: 240, ease: 'Quad.out' });
    next();
  };
  zone.once('pointerdown', () => zone.once('pointerup', advance));
  scene.input.keyboard?.on('keydown-ENTER', advance);
}
