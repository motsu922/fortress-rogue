import { expect, it } from 'vitest';
import { basicPoint, flatRange, planBasic, powerFor } from '../src/core/drawnAttack';
import { ScrollBattle } from '../src/core/scrollBattle';
import { liftAt, onSurface, surfaceHeight } from '../src/core/valleyTerrain';
import { VALLEY } from '../src/data/scroll';
import { SLOPES, slopingField, TRIAL_FIELD } from '../src/data/valleySlopes';
import { newSave } from '../src/meta/collection';
import { makeValleyStage } from '../src/meta/valleyStory';
import { groundLine, project, setZoom, unprojectTerrain, ZOOM, ZOOM_FAR, ZOOM_NEAR } from '../src/scroll/valleyCamera';

it('全72面の戦闘帯に連続した起伏があり、壁も独立した高台もない',()=>{
  const save=newSave();
  for(let rank=0;rank<72;rank++) {
    const stage=makeValleyStage(save,(1+Math.floor(rank/6))+'-'+(rank%6+1),123);
    const t=stage.terrain!;
    expect(t.walls).toEqual([]);
    expect(t.hills).toEqual([]);
    const h:number[]=[];
    for(let x=180;x<=stage.end;x+=25) h.push(surfaceHeight(t,x,0));
    expect(Math.max(...h)-Math.min(...h)).toBeGreaterThan(38);
    expect(Math.max(...h.slice(1).map((v,i)=>Math.abs(v-h[i])))).toBeLessThan(12);
  }
});

it('斜面の両端、断面の継ぎ目、負の座標でも表示した位置を両方の視界で狙える',()=>{
  const before=ZOOM;
  let error=0;
  try {
    for(const key in SLOPES) {
      const t=slopingField(key);
      const {span,heights}=t.slope!;
      for(const zoom of [ZOOM_NEAR,ZOOM_FAR]) {
        setZoom(zoom);
        for(let x=-span;x<span*heights.length;x+=span/8) {
          for(const dx of [-450,0,450]) for(const depth of [VALLEY.front,-105,0,145,VALLEY.back]) {
            const at={x,depth,z:0};
            const screen=project(onSurface(t,at),x+dx,368);
            const p=unprojectTerrain(screen.x,screen.y,x+dx,368,t);
            error=Math.max(error,Math.abs(x-p.x),Math.abs(depth-p.depth!));
          }
        }
      }
    }
  } finally { setZoom(before); }
  expect(error).toBeLessThan(.01);
});

it('ボス戦で手前いっぱいに移動しても、最も縦の短い画面に谷底の足元が収まる',()=>{
  const before=ZOOM;
  let bottom=0;
  try {
    for(const zoom of [ZOOM_FAR, ZOOM_NEAR, ZOOM_NEAR*1.16]) {
      setZoom(zoom);
      for(const key in SLOPES) {
        const t=slopingField(key);
        for(let cx=465;cx<4200;cx+=49) {
          const ground=groundLine(t,cx,570,1);
          for(let x=cx-690;x<cx+690;x+=24) {
            const p=project(onSurface(t,{x,depth:VALLEY.front,z:0}),cx,ground);
            if(p.x>=0 && p.x<=1280) bottom=Math.max(bottom,p.y);
          }
        }
      }
    }
  } finally { setZoom(before); }
  expect(bottom).toBeLessThan(550);
});

it('同じ強さの弓は上りで短く下りで遠くまで届き、予測の終点が地面になる',()=>{
  const g=new ScrollBattle(true);
  const h=g.heroes[1];
  h.def={...h.def,kit:undefined,basic:'arrow'};
  const fire=(x:number)=>{
    Object.assign(h,{x,depth:0,z:0});
    const s=planBasic(h,0,23,0,4000,g.terrain);
    expect(s.from.z).toBeCloseTo(liftAt(TRIAL_FIELD,h)+37);
    expect(s.to.z).toBeCloseTo(liftAt(TRIAL_FIELD,s.to));
    for(let i=0;i<100;i++) {
      const p=basicPoint(s,i/100);
      expect(p.z).toBeGreaterThan(liftAt(TRIAL_FIELD,p));
    }
    expect(basicPoint(s,1)).toEqual(s.to);
    return s.to.x-x;
  };
  expect(fire(465)-fire(930)).toBeGreaterThan(85);
});

it('オートの予測した引き量で同じ弾道を使うと坂の上でも下でも狙った場所に着弾する',()=>{
  const g=new ScrollBattle(true);
  const h=g.heroes[1];
  for(const basic of ['arrow','orb'] as const) {
    h.def={...h.def,kit:undefined,basic};
    for(const x of [465,930]) {
      Object.assign(h,{x,depth:0,z:0});
      const target={x:x+335,depth:0};
      const drop=liftAt(g.terrain,h)+37-liftAt(g.terrain,target);
      const power=powerFor(h,flatRange(basic,335,drop));
      const s=planBasic(h,0,power,0,4000,g.terrain);
      expect(Math.abs(s.to.x-target.x)).toBeLessThan(.02);
    }
  }
});
