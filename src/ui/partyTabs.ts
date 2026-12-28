import type Phaser from 'phaser';
import { openLife } from './lifePanel';
import { COLORS, NeonButton, headerBar, textJP } from './widgets';

/** 編成と訓練は同じ位置で切り替える。出陣準備では表示しない。 */
export function partyTabs(scene: Phaser.Scene, active: 'Select' | 'Training', change: () => void) {
  headerBar(scene, '');
  const training = active === 'Training';
  for (const [i, label] of ['編成', '訓練'].entries()) {
    const x = 86 + i * 144;
    const current = (i === 1) === training;
    if (current) {
      textJP(scene, x, 27, label, 26, COLORS.yellow).setOrigin(.5);
      scene.add.graphics().fillStyle(COLORS.yellow).fillRoundedRect(x - 60, 51, 120, 4, 2);
    } else {
      new NeonButton(scene, x, 28, { w: 134, h: 46, label, size: 23, accent: COLORS.cyan, onPress: change })
        .setName(training ? 'training-select' : 'select-training');
    }
  }
  new NeonButton(scene, 374, 28, { w: 134, h: 46, label: '生活', size: 23, accent: COLORS.green, onPress: () => openLife(scene) })
    .setName('party-life');
  textJP(scene, 460, 28, training ? 'アプリを閉じても成長　Lv1から3日でLv30' : 'ドラッグで交代・左右で並べ替え',
    17, COLORS.text).setOrigin(0, .5);
}
