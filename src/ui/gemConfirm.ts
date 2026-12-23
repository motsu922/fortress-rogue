import type Phaser from 'phaser';
import { save } from '../meta/store';
import { COLORS, NeonButton, openModal, textJP } from './widgets';

/** 確認中は他の操作を覆い、承認時に残高を再確認する。 */
export function confirmGems(scene: Phaser.Scene, item: string, cost: number, accept: () => void) {
  if (scene.children.getByName('gem-confirm')) return;
  if (!cost) return accept();
  const m = openModal(scene,'ダイヤの使用',{w:680,h:350,closable:false});
  m.root.setDepth(2200).setName('gem-confirm');
  const label=textJP(scene,640,280,item,28,COLORS.text).setOrigin(.5);
  if (label.width>620) label.setScale(620/label.width);
  const before=save.gems;
  m.c.add([label,textJP(scene,640,350,`ダイヤ  ${before}  →  ${before-cost}`,28,COLORS.cyan).setOrigin(.5)]);
  m.c.add(new NeonButton(scene,490,454,{simple:true,w:245,h:76,label:'やめる',onPress:m.close}).setName('gem-cancel'));
  m.c.add(new NeonButton(scene,790,454,{w:276,h:76,label:`${cost}個使う`,size:25,commitOnUp:true,onPress:()=>{
    if(!m.root.active) return;
    m.close();
    if(save.gems===before && before>=cost) accept();
  }}).setName('gem-accept'));
}
