import type Phaser from 'phaser';
import css from './readingPanel.css?inline';

/** 長い説明・規約は画面幅で折り返す。閉じるまで下の戦場や購入ボタンには触れない。 */
export function readingPanel(scene:Phaser.Scene, title:string, sections:readonly (readonly [string,string])[]) {
  const dialog=document.createElement('dialog');
  dialog.className='reading-panel';
  dialog.setAttribute('aria-label',title);
  const style=document.createElement('style');
  style.textContent=css;
  const bar=document.createElement('header');
  const name=document.createElement('strong');
  name.textContent=title;
  const close=document.createElement('button');
  close.textContent='閉じる';
  close.onclick=()=>dialog.close();
  bar.append(name,close);
  const body=document.createElement('article');
  for(const [heading,text] of sections) {
    if(heading) {
      const h=document.createElement('h3');
      h.textContent=heading;
      body.append(h);
    }
    const paragraph=document.createElement('p');
    paragraph.textContent=text;
    body.append(paragraph);
  }
  dialog.append(style,bar,body);
  const input=scene.input;
  const wasEnabled=input.enabled;
  input.enabled=false;
  const release=()=>{
    input.enabled=wasEnabled;
    scene.events.off('shutdown',release);
    dialog.removeEventListener('close',release);
    dialog.remove();
  };
  scene.events.once('shutdown',release);
  dialog.addEventListener('close',release);
  document.body.append(dialog);
  dialog.showModal();
}
