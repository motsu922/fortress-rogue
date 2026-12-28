import { Capacitor, registerPlugin } from '@capacitor/core';

const rotation=registerPlugin<{ story(o:{enabled:boolean}):Promise<void> }>('BattleOrientation');

/** ストーリーだけ端末の向きに追随。他の画面に戻るときは横画面に戻す。 */
export function storyRotation(enabled:boolean) {
  if(Capacitor.getPlatform()==='ios' && Capacitor.isPluginAvailable('BattleOrientation'))
    void rotation.story({enabled}).catch(error=>console.warn('BattleOrientation',error));
}
