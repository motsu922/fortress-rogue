/** 控えに任せる生活。時間・受取量は実機での確認まで仮。 */
export const WORKS = ['fishing','mining'] as const;
export type Work = typeof WORKS[number];
export const LIFE = {
  storage:12, minutes:[30,27,24,21,18], levelEvery:8,
  fishing:{name:'釣り', place:'川辺', product:'魚', counter:'匹', material:'book_s', title:['釣り見習い','釣り名人','渓流の主']},
  mining:{name:'採掘', place:'鉱山', product:'鉱石', counter:'個', material:'stone', title:['採掘見習い','熟練鉱夫','山の主']},
} as const;
