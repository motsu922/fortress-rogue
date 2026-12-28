import type { TankId } from '../data/tanks';
import { PORTRAIT_FOCUS } from '../data/portraitFocus';
import { PORTRAIT_W } from '../data/portraits';

export function el<K extends keyof HTMLElementTagNameMap>(tag:K, text='', css='') {
  const n=document.createElement(tag);
  n.className=css;
  n.textContent=text;
  return n;
}
export function button(label:string,action:()=>void,css='') {
  const b=el('button',label,css);
  b.type='button';
  b.onclick=action;
  return b;
}
export function face(id:TankId) {
  const box=el('span','','face'), img=el('img');
  const [x,y]=PORTRAIT_FOCUS[id]??[240,160];
  img.alt='';img.draggable=false;img.loading='lazy';
  img.style.left=(50-x*170/PORTRAIT_W)+'%';
  img.style.top=(40-y*170/PORTRAIT_W)+'%';
  img.src='./portraits/'+id+'.webp';
  box.append(img);
  return box;
}
