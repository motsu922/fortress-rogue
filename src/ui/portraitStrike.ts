import type Phaser from 'phaser';
import { PORTRAIT_FOCUS } from '../data/portraitFocus';
import { portraitKey, PORTRAIT_H, PORTRAIT_W } from '../data/portraits';
import type { TankDef } from '../data/tanks';
import { textJP } from './widgets';

// 連鎖表示用の立ち絵を再利用する。画面上部で流し、キャラと照準の背面に置く。
export class PortraitStrike {
  private readonly band: Phaser.GameObjects.Container;
  private readonly face: Phaser.GameObjects.Image;
  private readonly sweep: Phaser.GameObjects.Graphics;
  private readonly eye: number;
  private elapsed = 0;

  constructor(scene: Phaser.Scene, def: TankDef, label: string, color: number, light: number, private readonly ms: number) {
    const key = portraitKey(def.id);
    this.band = scene.add.container(0, 0).setScrollFactor(0).setDepth(17.8).setName('ssr-portrait-strike').setAlpha(0);
    const bg = scene.add.graphics();
    const strip = (y: number, h: number, tint: number, alpha: number, top: number) => {
      bg.fillStyle(tint, alpha).beginPath().moveTo(-980, y).lineTo(top, y)
        .lineTo(top-h*.85, y+h).lineTo(-980, y+h).closePath().fillPath();
    };
    strip(-109,218,0x07071b,.88,502);
    strip(-103,206,color,.35,500);
    strip(-101,202,0x11102a,.74,479);
    strip(-105,4,light,1,503);
    strip(100,4,light,1,329);
    for(let i=0;i<18;i++){
      const y = (i*79)%187 - 94;
      bg.fillStyle(i%3 ? color : light,.28).fillTriangle(-836,y,-829,y+6+i%8,116-i*34,y-4);
    }
    for (const x of [487,503,539]) {
      bg.lineStyle(x===503 ? 12 : 3, x===503 ? color : light,.94).lineBetween(x,-107,x-183,107);
    }
    this.band.add(bg);
    const [eyeX,eyeY] = PORTRAIT_FOCUS[def.id] ?? [240,160];
    const h = 142;
    const y = Math.max(0,Math.min(PORTRAIT_H-h,Math.round(eyeY-h*.48)));
    this.eye = eyeX*202/h;
    this.face = scene.add.image(0,-101-y*202/h,key).setOrigin(0).setScale(202/h)
      .setCrop(0,y,PORTRAIT_W,h).setName('strike-face');
    this.face.texture.setFilter(0);
    this.band.add(this.face);
    const name = textJP(scene,102,-48,def.name,26,light).setOrigin(.5).setStroke('#100c26',5);
    const skill = textJP(scene,102,15,label,48,0xffffff).setOrigin(.5).setStroke('#100c26',8);
    if(skill.width>416) skill.setScale(416/skill.width);
    const line = scene.add.graphics();
    line.fillStyle(color,.96).fillTriangle(-104,59,301,56,194,63);
    line.fillStyle(light).fillTriangle(-92,59,268,59,-68,62);
    this.sweep = scene.add.graphics();
    this.sweep.fillStyle(0xffffff,.26).fillTriangle(0,-100,25,-100,-132,100);
    this.band.add([name,skill,line,this.sweep]);
  }

  update(cam: Phaser.Cameras.Scene2D.Camera, delta: number) {
    this.elapsed += delta;
    const t = Math.min(1, this.elapsed/this.ms);
    const enter = Math.max(0,1-t/.23)**3, leave = Math.max(0,(t-.74)/.26)**2;
    const x = -260*enter+340*leave;
    this.band.setPosition(cam.width/2+x/cam.zoom,cam.height/2-176/cam.zoom)
      .setAngle(-4).setScale(1/cam.zoom).setAlpha(Math.min(1,t*8)*(1-leave));
    this.face.x = -274-this.eye+46*t+112*enter;
    this.sweep.x = -500+920*t;
    return t<1;
  }

  destroy() { this.band.destroy(true); }
}
