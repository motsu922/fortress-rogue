import type { ValleyTerrain } from './scroll';

// 地面の断面を左から指定（手前、奥）。同じ道の中でも奥と手前で違う高さを通れる。
// 間隔と高さは実機調整前。背景の水平線と足元を同時に見せられる範囲に抑える。
type Section = readonly [number,number];
type Profile = { span:number; heights:readonly Section[] };
export const SLOPES:Record<string,Profile> = {
  meadow:    {span:465, heights:[[-17,2],[93,101],[-21,12],[36,83],[72,43],[-23,-8],[22,66],[89,90]]},
  riverside: {span:510, heights:[[62,102],[-28,3],[7,40],[83,72],[-20,25],[4,2],[48,91]]},
  hills:     {span:462, heights:[[-24,12],[43,97],[87,58],[-18,-22],[82,92],[24,72],[-10,42]]},
  canyon:    {span:516, heights:[[81,106],[-8,44],[-23,-26],[25,82],[94,73],[-22,4],[14,32]]},
  bridge:    {span:560, heights:[[-18,4],[76,86],[52,54],[-32,-12],[28,56],[89,96],[6,40]]},
  fortress:  {span:478, heights:[[-26,-4],[3,53],[91,86],[0,34],[18,0],[82,95],[34,72]]},
  highland:  {span:535, heights:[[42,86],[89,67],[-28,-15],[54,17],[96,108],[6,66],[-23,-8]]},
  terraces:  {span:440, heights:[[-28,8],[48,13],[91,99],[6,58],[-9,-16],[59,84],[8,47]]},
  lair:      {span:476, heights:[[33,81],[-29,-17],[73,54],[22,90],[-22,-10],[80,39],[16,-6]]},
  sky:       {span:512, heights:[[-26,-18],[70,25],[41,101],[-27,26],[62,67],[92,109],[34,53]]},
};

export function slopingField(site:string,chapter=1):ValleyTerrain {
  const {span,heights}=SLOPES[site]??SLOPES.meadow;
  return {walls:[],hills:[],slope:{span,heights,offset:(chapter-1)%heights.length}};
}

export const TRIAL_FIELD=slopingField('meadow');
