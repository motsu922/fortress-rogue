/** 生活のレシピと戦闘効果。値は実機での確認まで仮。 */
export const ARTISANS={cooking:'porter',cutting:'vulcan_titan'} as const;
export type Trade=keyof typeof ARTISANS;
export const isArtisan=(id:string)=>id===ARTISANS.cooking || id===ARTISANS.cutting;
export const MASTERY={step:6,max:10,base:10,perLevel:4};
export const DISHES=['grill','stew','soup'] as const;
export const JEWELS=['ruby','sapphire','topaz'] as const;
export type Dish=typeof DISHES[number];
export type Jewel=typeof JEWELS[number];
export type Product=Dish|Jewel;
export const MEAL_BATTLES=3;
export const REGEN_SECONDS=6;
export const RECIPES={
  grill:{name:'川魚の塩焼き', cost:1, stat:'damage', value:8, color:'#ffa267'},
  stew:{name:'漁師の煮込み', cost:2, stat:'guard', value:12, color:'#f3be6c'},
  soup:{name:'香草のスープ', cost:3, stat:'regen', value:3, color:'#88e7a5'},
  ruby:{name:'ルビー', cost:2, stat:'damage', value:6, color:'#ff7c92'},
  sapphire:{name:'サファイア', cost:2, stat:'guard', value:8, color:'#79cdff'},
  topaz:{name:'トパーズ', cost:3, stat:'crit', value:8, color:'#ffd766'},
} as const;
export const isDish=(id:Product):id is Dish=>DISHES.some(d=>d===id);

export function effectText(id:Product) {
  const {stat,value}=RECIPES[id];
  switch(stat) {
    case 'damage': return '与ダメージ+'+value+'%';
    case 'guard': return '被ダメージ−'+value+'%';
    case 'regen': return REGEN_SECONDS+'秒ごとにHP'+value+'%回復';
    case 'crit': return '会心率+'+value+'%';
  }
}

/** 戦闘には食べ物と宝石の種類だけを渡す。元の技・装備の数値には書き込まない。 */
export type LifeBuff={dish?:Dish; jewel?:Jewel};
export function lifeBonus(buff:LifeBuff|undefined,stat:typeof RECIPES[Product]['stat']) {
  if(!buff) return 0;
  const food=buff.dish && RECIPES[buff.dish],gem=buff.jewel && RECIPES[buff.jewel];
  return ((food?.stat===stat?food.value:0)+(gem?.stat===stat?gem.value:0))/100;
}
