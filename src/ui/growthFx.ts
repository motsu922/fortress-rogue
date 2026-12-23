import type Phaser from 'phaser';
import { powerSaveMaxOn, powerSaveOn } from './settings';

/** 発光と紋章は既存のパネルに重ね、閉じれば一緒に破棄する。 */
export function growthBurst(scene: Phaser.Scene, parent: Phaser.GameObjects.Container, x: number, y: number, insight = false) {
  const color = insight ? 0x7af6ff : 0xffda67;
  const ring = scene.add.graphics().setPosition(x, y);
  parent.add(ring);
  ring.lineStyle(4, color, .92).strokeCircle(0, 0, 84).lineStyle(1, 0xffffff, .8).strokeCircle(0, 0, 94);
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    ring.lineStyle(3, color, .9).lineBetween(96*Math.cos(a),96*Math.sin(a), (i%2?115:142)*Math.cos(a),(i%2?115:142)*Math.sin(a));
  }
  ring.setScale(.32);
  scene.tweens.add({targets:ring,scale:1.65,alpha:0,angle:24,duration:780,ease:'Cubic.out',onComplete:()=>ring.destroy()});
  if (powerSaveMaxOn()) return;
  const n = powerSaveOn() ? 6 : 14;
  for (let i=0; i<n; i++) {
    const a = i*2*Math.PI/n;
    const star=scene.add.star(x,y,4,3,11,i%2 ? color : 0xfffadd);
    parent.add(star);
    scene.tweens.add({targets:star,x:x+192*Math.cos(a),y:y+115*Math.sin(a),scale:.1,angle:115,alpha:0,delay:i*12,duration:910,ease:'Quad.out',onComplete:()=>star.destroy()});
  }
}
