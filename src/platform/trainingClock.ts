import { campaigns } from '../net/ops';
import { persist, save } from '../meta/store';
import { advanceTraining } from '../meta/training';

/** ゲームを閉じた間も端末の時刻差で精算する。経験値・閃きが変わった時だけ保存。 */
export function syncTraining(): void {
  if (advanceTraining(save, Date.now(), campaigns())) persist();
}
