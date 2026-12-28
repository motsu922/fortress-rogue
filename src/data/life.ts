/** 控えに任せる生活。時間・受取量は実機での確認まで仮。 */
export const WORKS = ['fishing','mining','farming'] as const;
export type Work = typeof WORKS[number];
export const LIFE = {
  storage:12, minutes:[30,27,24,21,18], levelEvery:8,
  fishing:{name:'釣り', place:'川辺', product:'魚', item:'fish', counter:'匹', material:'book_s', title:['釣り見習い','釣り名人','渓流の主']},
  mining:{name:'採掘', place:'鉱山', product:'鉱石', item:'ore', counter:'個', material:'stone', title:['採掘見習い','熟練鉱夫','山の主']},
  farming:{name:'農園', place:'畑', product:'野菜', item:'vegetables', counter:'個', title:['畑の見習い','菜園名人','豊作の達人']},
} as const;

/** 解放地点、必要戦力、作業速度、襲撃率は仮。初級は旧版と同じ安全な作業。 */
export const AREAS=[
  {stage:'',power:0,speed:1,sky:'dayMeadow'},
  {stage:'1-6',power:10,speed:2,sky:'sunsetCanyon'},
  {stage:'3-6',power:22,speed:3,sky:'snowField'},
  {stage:'6-6',power:35,speed:4,sky:'twilightHighland'},
  {stage:'9-6',power:50,speed:5,sky:'skyRuins'},
] as const;
export const AREA_NAMES={
  fishing:['草原の小川','夕日の渓流','氷河の湖','月影の水辺','天空の泉'],
  mining:['丘の坑口','赤岩鉱山','氷晶洞窟','古城の鉱脈','星の採掘場'],
  farming:['風車の畑','夕映えの段畑','雪解け農園','古城の菜園','空中庭園'],
} as const;
export const RAID_CHANCE=.35, RAID_SPREAD=8;
export const RAID_FOES={
  fishing:['slime','harpy','king_slime','azure_lizard'],
  mining:['mimic','gem_lizard','troll','earth_drake'],
  farming:['wolf','harpy','troll','king_slime'],
} as const;
