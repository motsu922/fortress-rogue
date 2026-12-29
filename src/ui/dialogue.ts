import { portraitPage, band } from './portraitLayout';
/**
 * 会話の場面（ストーリーの戦闘の前後）：一枚絵を左右に立たせ、下の枠に名前とせりふ。タップで次へ、「スキップ」で終わり。
 * 一枚絵の無いキャラ（モンスター）はドット絵を大きく出す。DECISIONS 176。
 * 行に cg があると、そこから後ろは章の扉絵・出来事の絵を背景に出す（DECISIONS 178）。
 */
import Phaser from 'phaser';
import { audio } from '../audio/audio';
import { PORTRAIT_FOCUS, STORY_FACE_FOCUS } from '../data/portraitFocus';
import { talkFit, type StoryFace } from '../data/portraits';
import type { StoryLine } from '../data/story';
import { TANKS } from '../data/tanks';
import type { TankId } from '../data/tanks';
import { hasPortrait } from '../data/portraits';
import { PORTRAIT_SCALE, unitImage } from '../rendering/sprites';
import { bossArt } from '../data/bossArts';
import { loadPortraitFile, loadPortrait, loadStoryFace, portraitBox } from './portrait';
import { storyBackdrop } from './storyArt';
import { COLORS, NeonButton, drawCard, textJP } from './widgets';

const wideBox = { x: 40, y: 520, w: 1200, h: 180 };

export function speakerName(l: StoryLine): string {
  if (l.name) return l.name;
  if (l.who === 'narr') return '';
  const t = TANKS[l.who];
  return t ? t.name : '';
}

/** 会話を流す。終わったら onDone（スキップでも） */
export function playDialogue(scene: Phaser.Scene, lines: readonly StoryLine[], onDone: () => void, stageId?: string): Phaser.GameObjects.Container {
  const tall=scene.scale.height>=scene.scale.width;
  const BOX=tall?{x:303,y:622,w:674,h:342}:wideBox;
  const root = scene.add.container(0, 0).setDepth(6000).setName('dialogue');
  if(tall) portraitPage(scene,[band(-272,990,290,990)],root);
  // 後ろの画面（章のカードなど）が透けてごちゃつかないよう、しっかり暗くする（DECISIONS 477。前は 0.55）
  const dim = scene.add.rectangle(640, 360, 2560, 1440, 0x08060c, 0.8).setInteractive();
  root.add(dim);
  // 一枚絵の背景（行の cg で切り替え。'none' で消す）
  const cgLayer = scene.add.container(0, 0).setName('dialogue-art');
  if(tall) cgLayer.setPosition(290,-194).setScale(700/1280);
  root.add(cgLayer);
  let cgNow = '';
  const setCg = (id: StoryLine['cg']) => {
    if (!id || id === cgNow) return;
    cgNow = id;
    const old = cgLayer.list.slice();
    if (id === 'none') {
      old.forEach((o) => o.destroy());
      dim.setFillStyle(0x08060c, 0.8);
      return;
    }
    dim.setFillStyle(0x08060c, 1);
    storyBackdrop(scene, id, { parent: cgLayer, dialogue: true });
    // 前の絵は新しい絵が出てから消す（一瞬暗くならないように）
    scene.time.delayedCall(320, () => old.forEach((o) => o.active && o.destroy()));
  };
  const stage = scene.add.container(0, 0);
  if(tall) stage.setY(80);
  root.add(stage);
  const g = scene.add.graphics();
  drawCard(g, BOX.x, BOX.y, BOX.w, BOX.h, 'plain');
  root.add(g);
  const plate = scene.add.graphics();
  root.add(plate);
  const name = textJP(scene, BOX.x + 40, BOX.y - 2, '', 24, COLORS.yellow).setOrigin(0, 0.5).setStroke('#1a0e06', 6);
  const body = textJP(scene, BOX.x + 40, BOX.y + 34, '', tall?28:26, COLORS.text, { wordWrap: { width: BOX.w - (tall?80:236), useAdvancedWrap: true }, lineSpacing: 10 }).setName('dialogue-text');
  const next = textJP(scene, BOX.x + BOX.w - 30, BOX.y + BOX.h - 18, '▼', 22, COLORS.yellow).setOrigin(1, 1);
  scene.tweens.add({ targets: next, y: next.y + 6, duration: 420, yoyo: true, repeat: -1 });
  root.add([name, body, next]);
  // 左右に立つ人：入れ替わったときだけ描き直す
  const side: Record<'l' | 'r', { who: string; obj: Phaser.GameObjects.GameObject | null }> = { l: { who: '', obj: null }, r: { who: '', obj: null } };
  // 会話専用の立ち絵があるときはそちらを優先する。
  const place = (k: 'l' | 'r', who: TankId | null, face?: StoryFace) => {
    const s = side[k];
    const boss = stageId && who && bossArt(stageId, who);
    const tag = boss ? 'portrait-boss-' + stageId : face ? `face:${face}` : (who ?? '');
    if (s.who === tag) return;
    s.obj?.destroy();
    s.who = tag;
    s.obj = null;
    const x = tall ? (k==='l'?470:810) : k === 'l' ? 250 : 1030;
    const load = boss ? (cb: (key: string) => void) => loadPortraitFile(scene, tag, 'bosses/' + stageId + '.webp', cb)
      : face ? (cb: (key: string) => void) => loadStoryFace(scene, face, cb) : who && hasPortrait(who) ? (cb: (key: string) => void) => loadPortrait(scene, who, cb) : null;
    if (load) {
      load((key) => {
        if (!root.active || side[k].who !== tag) return;
        // 絵ごとの余白の違いをならして、大きさ・頭の高さ・横の位置をそろえる（DECISIONS 430）
        const focus = face ? STORY_FACE_FOCUS[face] : who ? PORTRAIT_FOCUS[who] : undefined;
        const fit = talkFit(portraitBox(scene, key), k === 'r', boss ? undefined : focus?.[1]);
        const img = scene.add.image(x, fit.footY, key).setOrigin(fit.originX, fit.originY).setScale(fit.scale).setFlipX(k === 'r');
        stage.add(img);
        side[k].obj = img;
        img.setAlpha(0);
        scene.tweens.add({ targets: img, alpha: 1, duration: 200 });
        tint();
      });
    } else if (who && TANKS[who]) {
      const big = !!TANKS[who].boss;
      const img = unitImage(scene, x, BOX.y - 10, who, k === 'r' ? 1 : 0, (big ? 4 : 7) * PORTRAIT_SCALE).setFlipX(k === 'r');
      stage.add(img);
      s.obj = img;
    }
  };
  let speaking: 'l' | 'r' | null = null;
  const tint = () => {
    for (const k of ['l', 'r'] as const) {
      const o = side[k].obj as Phaser.GameObjects.Image | null;
      if (!o) continue;
      if (speaking === null || speaking === k) o.clearTint();
      else o.setTint(0x707080);
    }
  };
  let i = -1;
  const show = () => {
    i++;
    if (i >= lines.length) return finish();
    const l = lines[i];
    // 場面が切り替わる語りは一枚絵だけを見せ、話し始めたら立ち絵に視線を移す。
    if (l.cg && l.cg !== cgNow) {
      place('l', null);
      place('r', null);
    }
    setCg(l.cg);
    if (l.who !== 'narr' || l.face) {
      const k = l.right ? 'r' : 'l';
      place(k, l.who === 'narr' ? null : l.who, l.face);
      speaking = k;
    } else speaking = null;
    tint();
    const cast=!!(side.l.who || side.r.who);
    cgLayer.setAlpha(cast?0.46:1);
    if(tall){
      cgLayer.setY(cast?-210:180);
      portraitPage(scene,[band(cast?-222:168,990,290,990)],root);
    }
    const n = speakerName(l);
    name.setText(n);
    plate.clear();
    if (n) {
      plate.fillStyle(0x1a0e06, 0.92).fillRoundedRect(BOX.x + 20, BOX.y - 22, name.width + 40, 40, 8);
      plate.lineStyle(2, 0xd8b060, 1).strokeRoundedRect(BOX.x + 20, BOX.y - 22, name.width + 40, 40, 8);
    }
    // 名前つきの語り（一枚絵がまだ無い人。DECISIONS 413）は、ふつうのセリフと同じ字にする
    const narration = l.who === 'narr' && !l.name;
    body.setScale(1).setText(l.text).setColor(narration ? '#e8dcc0' : '#ffffff').setFontStyle(narration ? 'italic' : 'normal');
    if(tall && body.height>211) body.setScale(211/body.height);
  };
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    root.destroy(true);
    onDone();
  };
  dim.on('pointerdown', () => {
    audio.select();
    show();
  });
  // 挿絵の顔や紋章を隠さないように、せりふ枠の右側をボタン用に空ける（DECISIONS 760）。
  const skip = new NeonButton(scene, BOX.x + BOX.w - 96, tall?BOX.y+BOX.h-50:BOX.y + 48, { w: 140, h: tall?64:48, label: 'スキップ', size: tall?23:18, accent: COLORS.dim, onPress: finish }).setName('dialogue-skip');
  root.add(skip);
  scene.input.keyboard?.on('keydown-ENTER', () => !done && show());
  if (!lines.length) {
    scene.time.delayedCall(0, finish);
    return root;
  }
  show();
  return root;
}
