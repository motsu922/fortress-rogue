import { ScrollBattle, type ValleyRecord } from './scrollBattle';

/** 戦闘を再計算するだけ。結果画面を開かず、報酬も発生しない。 */
export function replayValley(record: ValleyRecord) {
  const g = new ScrollBattle(true,record.stage);
  let next=0;
  for (let tick=0; tick<=record.ticks; tick++) {
    while (record.inputs[next]?.tick===tick) g.input(record.inputs[next++].action);
    if (tick===record.ticks || g.state!=='play') break;
    g.step();
    g.events.length=0;
  }
  return g;
}
