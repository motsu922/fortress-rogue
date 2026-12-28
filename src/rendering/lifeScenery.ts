/** 生活の拠点。地形と建物は背景の読み込み時だけ描く。座標はドット単位。 */
type Brush=CanvasRenderingContext2D;
export const CAMP_W=384, CAMP_H=136;
const ink='#281f2b';
function rect(c:Brush,color:string,x:number,y:number,w:number,h:number) {
  c.fillStyle=color;
  c.fillRect(Math.round(x),Math.round(y),w,h);
}
function shape(c:Brush,color:string,...points:number[]) {
  c.fillStyle=color;
  c.beginPath();
  for(let i=0;i<points.length;i+=2) c.lineTo(Math.round(points[i]),Math.round(points[i+1]));
  c.closePath();
  c.fill();
}
function line(c:Brush,color:string,w:number,...points:number[]) {
  c.strokeStyle=color;c.lineWidth=w;
  c.beginPath();
  for(let i=0;i<points.length;i+=2) c.lineTo(points[i],points[i+1]);
  c.stroke();
}
function wood(c:Brush,x:number,y:number,w:number,h:number) {
  rect(c,ink,x-1,y-1,w+2,h+2);
  rect(c,'#754030',x,y,w,h);
  rect(c,'#ac643a',x,y,w-2,h-2);
  rect(c,'#e9a85c',x,y,w,1);
  rect(c,'#713e2b',x+2,y+2,1,1);
}
function crystal(c:Brush,x:number,y:number,h:number,color:string) {
  const w=Math.round(h*.45);
  shape(c,ink,x-w-2,y-h*.6,x,y-h-2,x+w+2,y-h*.6,x+w,y+1,x-w,y+1);
  shape(c,color,x-w,y-h*.6,x,y-h,x+w,y-h*.6,x+w-1,y,x-w+1,y);
  shape(c,'#ffffffa8',x-w,y-h*.6,x,y-h,x-1,y-h*.4);
  shape(c,'#3c237388',x-1,y-h*.4,x+w,y-h*.6,x+w-1,y,x,y);
  rect(c,'#fff6d5',x-2,y-h+4,2,2);
}
export function campGround(c:Brush,image?:HTMLImageElement) {
  rect(c,'#619653',0,0,CAMP_W,CAMP_H);
  if(image) c.drawImage(image,-88,-48,482,192);
  // 炉の前の土の広場、左手の流れと桟橋
  shape(c,'#886044',73,90,124,67,260,63,384,89,384,136,54,136);
  shape(c,'#c18f54',74,94,125,69,249,68,356,88,370,115,290,119,250,136,112,136,57,114);
  for(let i=0;i<190;i++) {
    const x=92+i*43%260, y=79+i*29%54;
    rect(c,['#56383855','#f3ca7955','#51353055'][i%3],x,y,2+i%6,1+i%2);
  }
  shape(c,'#186583',0,84,20,83,57,93,80,136,0,136);
  shape(c,'#359cac',0,86,38,92,62,128,12,114,0,115);
  for(const x of [41,90]) wood(c,x,92,6,37);
  for(let i=0;i<5;i++) wood(c,38-i,93+i*5,63+i*2,4);
  for(const x of [37,97]) {
    wood(c,x,106,7,17);
    rect(c,'#ffc986',x,106,6,3);
    rect(c,'#e2c181',x,113,7,2);
  }
  // 岸と桟橋の影
  shape(c,'#11273c77',37,118,103,118,121,130,47,125);
  for(let i=0;i<24;i++) {
    const x=80+i*11%197,y=123+(i*23)%14;
    shape(c,'#5c623b',x,y,x+4,y-6,x+2,y+2,x-3,y-2);
  }
  // 隊商の天幕
  shape(c,'#66373a',73,74,118,14,169,14,206,78,99,83);
  shape(c,'#ad4e35',76,72,118,14,161,14,128,77);
  shape(c,'#f3a04a',81,62,118,14,162,14,139,61);
  shape(c,'#fee293',89,52,118,14,161,14,143,48);
  shape(c,'#cf603a',96,42,118,14,161,14,149,39);
  shape(c,'#713137',126,75,161,12,202,77);
  shape(c,'#2f2030',143,74,161,19,181,78);
  line(c,'#ffcb80',3,123,76,161,13,205,76);
  wood(c,158,9,4,12);
  shape(c,'#ac3030',162,4,184,7,177,11,161,13);
  line(c,'#83392d',1,90,65,131,13);
  line(c,'#ffc676',1,89,65,130,13);
  line(c,'#ffcd81',1,75,68,125,74);
  shape(c,'#31172b66',76,71,185,75,216,83,109,87);
  // 右奥の坑口と岩肌
  shape(c,'#423749',254,63,288,12,322,7,341,0,384,0,384,136,348,133);
  for(let i=0;i<20;i++) {
    const x=274+i*35%120, y=33+i*17%49;
    shape(c,'#685665',x-15,y,x-9,y-16,x+5,y-20,x+16,y-4,x+11,y+4);
    shape(c,'#a28577',x-15,y,x-9,y-16,x+5,y-20,x+1,y-14,x-8,y-10);
  }
  rect(c,'#241d30',285,33,66,48);
  for(const x of [285,344]) wood(c,x,24,9,59);
  wood(c,278,21,82,10);
  line(c,'#875034',6,294,50,310,33,324,33,343,50);
  wood(c,273,23,12,5);
  rect(c,ink,273,27,2,8);rect(c,ink,269,34,10,14);
  rect(c,'#ffad3b',271,36,6,10);rect(c,'#fff3a6',272,38,3,7);
  for(let i=0;i<6;i++) {
    const x=312+i*11,y=12-2*i;
    shape(c,'#8b7072',x-6,y,x+7,y-7,x+12,y-2,x+6,y+6);
  }
  for(const [x,y,h] of [[367,61,19],[380,60,28],[361,108,20],[376,111,30],[348,114,12]]) crystal(c,x,y,h,'#69cefa');
  for(const x of [137,231,332]) {
    shape(c,'#23132b55',x-7,87,x+29,84,x+48,90,x+15,94);
  }
  for(let i=0;i<80;i++) {
    const x=i*73%384,y=137-i%7;
    if(x>32 && x<73) continue;
    shape(c,['#3c5940','#697b37','#223f39','#344a35'][i%4],x-6,136,x-9,y-6,x,y-2,x+4,y-6-i%8,x+7,136);
    if(i%7===0) rect(c,'#f9c666',x,y-6,3,3);
  }
}
function sparks(c:Brush,x:number,y:number,time:number) {
  for(let i=0;i<7;i++) {
    const angle=i*.52;
    rect(c,i%2?'#fff9bf':'#ffb948',x+Math.cos(angle)*time*19,y-Math.sin(angle)*time*19+time*time*5,2,2);
  }
}

// 厚手の作業手袋。道具を握る部分は柄の手前に描く。
function glove(c:Brush,x:number,y:number) {
  rect(c,ink,x-4,y-3,8,7);
  rect(c,'#8a4a30',x-3,y-2,6,5);
  rect(c,'#f8ba73',x-3,y-2,5,2);
  rect(c,'#c06c3b',x-2,y,4,2);
}
export function fishing(c:Brush,t:number,working:boolean) {
  for(let i=0;i<12;i++) {
    const x=(i*17+Math.floor(t*7))%37-6;
    rect(c,i%3?'#c7f8e5':'#68c9de',x,90+i*21%39,2+i%6,1);
  }
  const x=13+Math.round(10*Math.sin(t*1.8));
  shape(c,'#104c65',x-5,116,x,113,x+5,116,x+8,114,x+8,119,x+4,117,x,118);
  rect(c,'#6db9bc',x-2,115,1,1);
  if(!working) return;
  const pull=Math.max(0,Math.sin(t*2.1)-.68)*28;
  const y=Math.round(100+Math.sin(t*5)*1.6-pull*.6);
  line(c,'#f8f5d4',1,12,49-pull,14,y);
  for(const [color,size] of [[ink,4],['#edb768',2]] as const)
    line(c,color,size,56,94,31,58-pull,22,49-pull,12,48-pull);
  glove(c,50,87);
  rect(c,'#fff9d3',12,y-5,4,6); rect(c,'#eb4730',11,y-3,6,3);
  const wave=4+Math.round(t*8)%7;
  rect(c,'#d2fff4',14-wave,y+2,4,1);rect(c,'#d2fff4',11+wave,y+2,4,1);
}

export function kitchen(c:Brush,t:number) {
  for(let i=0;i<7;i++) {
    const x=143+i*4, h=5+Math.round(3*Math.sin(t*13+i));
    rect(c,'#f9571d',x,87-h,4,h);rect(c,'#ffd750',x,89-h,2,h);
  }
  wood(c,139,90,34,4);
  rect(c,'#f96e2b',143,87,25,3);
  rect(c,'#ffe877',147,87,18,2);
  shape(c,ink,138,64,173,64,170,78,165,83,146,83,141,77);
  shape(c,'#4c4053',140,68,169,68,166,76,162,80,149,80,144,76);
  rect(c,'#bba3a2',144,70,3,5);
  rect(c,ink,135,62,41,7);
  rect(c,'#de9559',137,63,37,2);
  rect(c,'#f3b342',141,64,28,3);
  const stir=Math.sin(t*3);
  line(c,'#4f2e25',5,136+stir*2,53,155+stir*7,66);
  line(c,'#d89b61',2,136+stir*2,52,155+stir*7,65);
  glove(c,139+stir*2,56);
  for(let i=0;i<4;i++) {
    const rise=(t*19+i*7)%28;
    rect(c,rise<15?'#fff6d0bb':'#fff6d066',154+i*4+Math.sin(i+t*5)*2,61-rise,3+i%2,3);
  }
}
function hammer(c:Brush,x:number,y:number,length:number,phase:number,pick:boolean) {
  const strike=Math.min(1,phase*1.5),a=-1.13+1.51*(phase<.67?strike*strike:(1-phase)*3);
  c.save();c.translate(x,y);c.rotate(a);
  wood(c,-6,-2,length+9,4);
  c.translate(length,0);
  if(pick) {
    shape(c,ink,-10,-17,1,-12,5,-4,5,5,1,12,-10,17,-2,4,-2,-4);
    shape(c,'#cbe0ed',-7,-14,2,-8,4,3,-1,10,-6,13,0,3,-1,-5);
  } else {
    rect(c,ink,-5,-9,11,18);rect(c,'#8793af',-4,-8,9,14);rect(c,'#d6e6f6',-4,3,9,3);
  }
  c.restore();
  glove(c,x,y);
  if(phase>.62 && phase<.92) sparks(c,x+length-5,y+length*.38+4,(phase-.62)/.3);
}
export function workbench(c:Brush,t:number,gem:string) {
  for(const x of [232,263]) wood(c,x,71,6,19);
  wood(c,232,80,36,4);
  wood(c,228,65,44,9);
  rect(c,ink,236,62,24,4);
  crystal(c,248,61,9,gem);
  crystal(c,265,64,6,'#f286ad');
  hammer(c,231,54,18,t%1,false);
}
export function mining(c:Brush,t:number,working:boolean) {
  shape(c,ink,333,117,343,99,365,94,382,104,384,119);
  shape(c,'#71607c',336,115,344,100,364,96,381,105,377,116);
  shape(c,'#bd9d86',343,104,346,100,364,96,360,103,347,108);
  crystal(c,365,109,15,'#90e4ff');
  if(working) hammer(c,325,89,31,t%1,true);
}
