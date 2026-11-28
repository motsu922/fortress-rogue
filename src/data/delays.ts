import raw from './json/delays.json';

export interface DelayTable {
  moveOnly: number;
  normalShot: number;
  splitShot: number;
  terrainShot: number;
  doubleShot: number;
  special: number;
  howitzerShot: number;
  pierceShot: number;
  bounceShot: number;
  quakeShot: number;
  railShot: number;
  thunderShot: number;
  meteorShot: number;
  wallShot: number;
  supportShot: number;
  airstrikeShot: number;
  movePerPx: number;
}

export type DelayKey = Exclude<keyof DelayTable, 'movePerPx'>;

const { _comment, ...values } = raw;
void _comment;
export const DEFAULT_DELAYS: DelayTable = values;
