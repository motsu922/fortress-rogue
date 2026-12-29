import type Phaser from 'phaser';

export interface ScrollRange {
  offset:number;
  limit:number;
  top:number;
  bottom:number;
  roster:boolean;
}

/** 縦の一覧では指を離すまでタップを保留。購入や出陣のボタンからでもスクロールできる。 */
export function bindPortraitScroll(scene:Phaser.Scene, scroll:(offset:number)=>void) {
  const canvas=scene.game.canvas;
  const indicator=document.createElement('div');
  indicator.className='portrait-track';
  const thumb=document.createElement('div');
  indicator.append(thumb);
  let range:ScrollRange|undefined;
  let start:TouchEvent|undefined;
  let swiping=false, speed=0, previous=0, time=0;
  let hold:ReturnType<typeof setTimeout>|undefined;
  let card=false, dragY:number|undefined;

  function clear() {
    clearTimeout(hold);
    start=undefined;
    dragY=undefined;
    card=false;
    swiping=false;
    speed=0;
  }
  function step(delta:number) {
    if(!range) return;
    const to=Math.max(0,Math.min(range.limit,range.offset+delta));
    if(to===range.offset) {speed=0; return;}
    range.offset=to;
    scroll(to);
  }
  function releasePress() {
    const down=start;
    clear();
    if(down && scene.sys.isActive()) scene.game.input.touch.onTouchStart(down);
  }
  function isRosterCard(point:Touch) {
    const rect=canvas.getBoundingClientRect();
    const x=(point.clientX-rect.left)*scene.scale.width/rect.width;
    const y=(point.clientY-rect.top)*scene.scale.height/rect.height;
    const cam=scene.cameras.cameras.find(c=>c.visible && x>=c.x && x<c.x+c.width && y>=c.y && y<c.y+c.height);
    if(!cam) return false;
    const p=cam.getWorldPoint(x,y);
    return (p.y>=58 && p.y<214) || (p.y>=281 && p.y<593);
  }
  function beginDrag() {
    const y=start?.changedTouches[0].clientY;
    releasePress();
    dragY=y;
  }
  function begin(e:TouchEvent) {
    if(!range || !scene.sys.isActive()) return;
    const point=e.changedTouches[0];
    if(e.touches.length!==1) {clear();e.stopImmediatePropagation();return;}
    clear();
    const y=point.clientY;
    if(y<range.top || y>range.bottom) return;
    start=e;
    previous=y;
    time=e.timeStamp;
    e.stopImmediatePropagation();
    // 編成の仲間は長押しから上下の入れ替えに移れる。横払いもそのまま使える。
    card=range.roster && isRosterCard(point);
    if(card) hold=setTimeout(beginDrag,270);
  }
  function move(e:TouchEvent) {
    if(dragY!==undefined) dragY=e.changedTouches[0].clientY;
    if(!start) return;
    const p=e.changedTouches[0], first=start.changedTouches[0];
    const dx=p.clientX-first.clientX, dy=p.clientY-first.clientY;
    if(!swiping && card && Math.abs(dx)>9 && Math.abs(dx)>Math.abs(dy)) {
      beginDrag();
      return;
    }
    e.stopImmediatePropagation();
    if(!swiping && Math.hypot(dx,dy)<8) return;
    clearTimeout(hold);
    swiping=true;
    const distance=previous-p.clientY;
    speed=Math.max(-2.4,Math.min(2.4,distance/Math.max(10,e.timeStamp-time)));
    step(distance);
    time=e.timeStamp;
    previous=p.clientY;
  }
  function end(e:TouchEvent) {
    dragY=undefined;
    if(!start) return;
    const from=start.changedTouches[0], to=e.changedTouches[0];
    if(!swiping && Math.hypot(from.clientX-to.clientX,from.clientY-to.clientY)<8) {
      // 同じタッチをPhaserへ渡す。終了イベントは通常のリスナーで一度だけ届く。
      releasePress();
      return;
    }
    if(e.cancelable) e.preventDefault();
    e.stopImmediatePropagation();
    const velocity=e.timeStamp-time<80?speed:0;
    clear();
    speed=velocity;
  }
  function coast(_time:number,dt:number) {
    // 控えを上端まで運ぶと、隠れていた出撃枠まで戻れる。
    if(range?.roster && dragY!==undefined && dragY<range.top+52) step(-Math.min(dt,40)*.5);
    if(!range || start || Math.abs(speed)<.035) return;
    step(speed*Math.min(dt,40));
    speed*=Math.exp(-dt/150);
  }
  function wheel(e:WheelEvent) {
    if(!range || !e.deltaY) return;
    e.preventDefault();
    clear();
    step(e.deltaY*(e.deltaMode===1?20:1));
  }
  const capture={capture:true,passive:false};
  canvas.addEventListener('touchstart',begin,capture);
  canvas.addEventListener('touchmove',move,capture);
  canvas.addEventListener('touchend',end,capture);
  canvas.addEventListener('touchcancel',clear,true);
  canvas.addEventListener('wheel',wheel,capture);
  scene.events.on('update',coast);
  scene.events.once('shutdown',()=>{
    clear();
    indicator.remove();
    canvas.removeEventListener('touchstart',begin,true);
    canvas.removeEventListener('touchmove',move,true);
    canvas.removeEventListener('touchend',end,true);
    canvas.removeEventListener('touchcancel',clear,true);
    canvas.removeEventListener('wheel',wheel,true);
    scene.events.off('update',coast);
  });
  return (next?:ScrollRange)=>{
    if(!next || next.limit<=0) {
      if(range) clear();
      range=undefined;
      indicator.remove();
      return;
    }
    range=next;
    const height=next.bottom-next.top;
    const size=Math.max(28,height*height/(height+next.limit));
    if(!indicator.isConnected) canvas.parentElement?.append(indicator);
    indicator.style.top=next.top+'px';
    indicator.style.height=height+'px';
    thumb.style.height=size+'px';
    thumb.style.transform='translateY('+(height-size)*next.offset/next.limit+'px)';
    indicator.dataset.offset=String(Math.round(next.offset));
    indicator.dataset.limit=String(Math.round(next.limit));
  };
}
