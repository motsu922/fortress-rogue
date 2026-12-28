import type { SheetDef } from '../rendering/spriteSheets';

/** 見下ろし戦場と闘技場の共通描画。足元を原点に、同じ切り出し位置と影を使う。 */
export function drawUnitFrame(c:CanvasRenderingContext2D,image:HTMLImageElement,d:SheetDef,frame:number) {
  const w=d.frameWidth,h=d.frameHeight,cols=image.width/w;
  c.drawImage(image,frame%cols*w,Math.floor(frame/cols)*h,w,h,-w/2,-Math.round(h*(d.anchorY??1)),w,h);
}

export function unitShadow(c:CanvasRenderingContext2D,x:number,y:number,boss=false,mid=false,hero=true) {
  c.fillStyle='#180c27aa';c.beginPath();
  c.ellipse(x,y,boss?84:mid?54:hero?32:26,boss?13:7,0,0,Math.PI*2);c.fill();
}
