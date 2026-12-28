import { AREAS } from '../data/life';
import { STORY_STAGES } from '../data/story';
import type { SaveData } from './collection';

export const MODE_STAGE = { 召喚: '1-5', イベント: '1-6', 遠征: '3-6', 闘技場: '5-6' } as const;
export type ModeName = keyof typeof MODE_STAGE;

// 後のステージに星が残っている旧セーブにも対応。中断した遠征は最後まで続けられる。
export function modeOpen(save: Pick<SaveData, 'story' | 'run'>, name: ModeName): boolean {
  if (name === '遠征' && save.run) return true;
  const stars = save.story?.stars;
  if (!stars) return false;
  const start = STORY_STAGES.findIndex(s => s.id === MODE_STAGE[name]);
  return start >= 0 && STORY_STAGES.some((s, i) => i >= start && stars[s.id] > 0);
}

export function modeHint(name: ModeName) {
  return MODE_STAGE[name] + ' クリアで解放';
}

export function clearMessage(stage: string) {
  const name = (Object.keys(MODE_STAGE) as ModeName[]).find(k => MODE_STAGE[k] === stage);
  const opened:string[]=name?[name]:[];
  if(stage && AREAS.some(area=>area.stage===stage)) opened.push('生活の新エリア');
  return opened.length ? opened.join('・')+'解放！' : '初クリア！';
}
