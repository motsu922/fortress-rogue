import Phaser from 'phaser';
import { registerHeroTypeSymbols } from './heroTypeSymbols';
import { DESTINATIONS, loadMenuBg } from './menuBg';
import { MENU_ART_IDS, MENU_ICON_IDS, UI_ICON_IDS, menuIconKey, uiIconKey } from './menuDock';
import { LINK_LOOK_IDS, linkLookKey } from '../data/links';
import { loadGearImages } from './gearIcon';
import { loadMaterialImages, loadOrbImages } from './materialIcon';
import { loadRankEmblems } from './rankEmblem';
import { loadFieldArt } from './fieldArt';
import { loadCurrencyImages } from './currency';
import { loadShardImage } from './storyArt';
import { registerBlendModes } from '../rendering/blend';
import { KEG_ART_KEY, drawPowderKeg } from '../rendering/kegArt';
import { deferFamiliar, effectLoads, projectileLoads, registerEffect, registerProjectile, deferSheet, registerSheet, sheetLoads } from '../rendering/spriteSheets';
import type { SpriteManifest } from '../rendering/spriteSheets';
import { RAID_SHEET } from './airRaid';
import { save } from '../meta/store';
import { FORM_ICONS } from '../data/icons';
import { registerIconAtlas, SKILL_ICONS_KEY, type IconSheetMap } from '../rendering/iconAtlas';

const MANIFEST_KEY = 'sprite-manifest';
import { FX_ATLAS, generateFxTextures, generateMiscTextures, generatePilotTextures, generateProjectileTextures, installLazyUnitTextures } from '../rendering/sprites';

/** 起動：ドット絵・エフェクト用テクスチャを生成 */

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }
  preload() {
    // 画像素材の一覧（無くても動く。読み込み失敗は無視）
    this.load.json(MANIFEST_KEY, 'sprites/manifest.json');
    // タイトルのロゴは先に読む（タイトル画面で読み始めると、遅い回線で文字の代わりのまま残ることがあった）
    this.load.image('training', 'ui/training.webp');
    this.load.image('title_logo', 'ui/title_logo.webp');
    // メニュー画面の背景（DECISIONS 276）
    loadMenuBg(this, 'day');
    this.load.spritesheet(DESTINATIONS, 'ui/destinations.webp', { frameWidth: 204, frameHeight: 82 });
    // わざ・連鎖のアイコンは1枚の絵にまとめてある（公開先のファイル数の上限のため。DECISIONS 374）。
    // 1枚のテクスチャのまま、create でアイコンごとのコマと icon_{ID} の別名を置く（DECISIONS 682）
    for (const id of ['iai', 'smoke_step', 'smoke_flash', 'night_fireworks', ...FORM_ICONS]) this.load.image(`icon_${id}`, `sprites/icons/icon_${id}.webp`);
    this.load.image(SKILL_ICONS_KEY, 'sprites/icons/skill_icons.webp');
    this.load.json(SKILL_ICONS_KEY, 'sprites/icons/skill_icons.json');
    // メニューのアイコン（上の帯。DECISIONS 267）
    for (const id of [...MENU_ICON_IDS, ...MENU_ART_IDS]) this.load.image(menuIconKey(id), `sprites/icons/icon_menu_${id}.png`);
    for (const id of UI_ICON_IDS) this.load.image(uiIconKey(id), `sprites/icons/icon_ui_${id}.png`);
    // 連鎖：頭の上の印と、効果ごとのアイコン
    this.load.image('link_mark', 'sprites/icons/link_mark.png');
    // 押すだけの固有スキルの場の絵（雷雲・聖域のドーム）
    this.load.image('field_storm_cloud', 'fields/storm_cloud.webp');
    this.load.image('field_sanctuary', 'fields/sanctuary.webp');
    // 残る場の絵（DECISIONS 303）
    for (const k of ['frost', 'fire', 'sakura']) this.load.image(`zone_${k}`, `fields/zone_${k}.webp`);
    for (const k of ['vortex', 'gold_shield', 'moon']) this.load.image(`fx_${k}`, `fields/fx_${k}.webp`);
    // 瘴気の雲・凍る大地・星門・舞う粒の絵（DECISIONS 475）。届いたものだけ読む（名前が field_ なので下でなめらかに縮める）
    loadFieldArt(this);
    // 連鎖・変化（SR）の弾の絵。ドット絵ではないのでなめらかに縮める
    for (const id of LINK_LOOK_IDS) this.load.image(linkLookKey(id), `chain/proj_${id}.png`);
    this.load.on(Phaser.Loader.Events.FILE_COMPLETE, (key: string) => {
      if ((key.startsWith('chain_proj_') || key.startsWith('field_')) && this.textures.exists(key)) this.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);
    });
    loadGearImages(this);
    loadMaterialImages(this);
    loadOrbImages(this);
    loadRankEmblems(this);
    loadCurrencyImages(this);
    loadShardImage(this);
    this.load.on('loaderror', () => {
      /* 素材なし：コード描画のドット絵を使う */
    });
  }

  /**
   * まとめたアイコンの絵に、icon_{ID} のコマと別名を置く（呼ぶ側は今までどおりのキーで使える）。
   * 以前は 134 個のキャンバスに写して元の1枚を捨てていた（約 40MB）。いまは1枚のまま（約 20.6MB。DECISIONS 682）
   */
  private sliceSkillIcons() {
    registerIconAtlas(this.textures, this.cache.json.get(SKILL_ICONS_KEY) as IconSheetMap | undefined);
  }

  create() {
    registerBlendModes(this.game);
    this.sliceSkillIcons();
    registerHeroTypeSymbols(this);
    // キャラのコード描画の絵は使うときに作る（DECISIONS 493）
    installLazyUnitTextures(this.textures);
    for (const t of [...generatePilotTextures(), ...generateMiscTextures(), ...generateProjectileTextures()]) this.textures.addCanvas(t.key, t.canvas);
    // エフェクト用テクスチャは1枚のアトラスにまとめる（1テクスチャで描画でき、バッチ効率が良い）
    const parts = generateFxTextures();
    const pad = 4;
    const width = parts.reduce((w, p) => w + p.canvas.width + pad, pad);
    const height = Math.max(...parts.map((p) => p.canvas.height)) + pad * 2;
    const atlas = document.createElement('canvas');
    atlas.width = width;
    atlas.height = height;
    const ctx = atlas.getContext('2d')!;
    const frames: { key: string; x: number; w: number; h: number }[] = [];
    let x = pad;
    for (const p of parts) {
      ctx.drawImage(p.canvas, x, pad);
      frames.push({ key: p.key, x, w: p.canvas.width, h: p.canvas.height });
      x += p.canvas.width + pad;
    }
    const tex = this.textures.addCanvas(FX_ATLAS, atlas)!;
    for (const f of frames) tex.add(f.key, 0, f.x, pad, f.w, f.h);
    tex.setFilter(Phaser.Textures.FilterMode.LINEAR);
    this.loadSpriteSheets();
  }

  /** manifest.json に書かれたスプライトシート・弾の画像を読み込み、登録してからタイトルへ */
  private loadSpriteSheets() {
    const m = this.cache.json.get(MANIFEST_KEY) as SpriteManifest | undefined;
    const loads = sheetLoads(m);
    const projs = projectileLoads(m);
    const fx = effectLoads(m);
    const fams = Object.entries(m?.familiars ?? {}).filter(([, d]) => d && typeof d.file === 'string' && d.frameWidth > 0);
    const shot = m?.familiarShot;
    // 使い魔のシートは起動時に読まない。使い魔を呼べる者がいる戦闘で読む（DECISIONS 682。BattleScene → requestFamiliars）
    for (const [kind, d] of fams) deferFamiliar(kind, d);
    if (shot) this.load.spritesheet('fam_shot', `sprites/${shot.file}`, { frameWidth: shot.frameWidth, frameHeight: shot.frameHeight });
    if (loads.length === 0 && projs.length === 0 && fx.length === 0 && !fams.length) {
      this.scene.start('Title');
      return;
    }
    // 起動時はホームに立つ英雄、空襲の竜、特殊なシートだけ。ほかは表示時に読む。
    // 冥竜の群れ（raid:abyss_wyvern）も、それを使う者（ザカールなど）がいる戦闘で読む（DECISIONS 682。BattleScene の battleSheetKeys）
    const party = new Set<string>(save.team.map(s => s.tank));
    for (const l of loads) {
      if (l.lookup.startsWith('form:') || l.lookup.startsWith('raid:') || (!l.lookup.includes('@') && !l.lookup.includes(':') && l.lookup !== RAID_SHEET)) {
        // 起動時の3人も編成から外れたら解放・再読込できるようにする。
        deferSheet(l);
        if (!party.has(l.lookup)) continue;
      }
      this.load.spritesheet(l.key, `sprites/${l.file}`, { frameWidth: l.frameWidth, frameHeight: l.frameHeight });
    }
    for (const p of projs) this.load.image(p.key, `sprites/${p.file}`);
    for (const f of fx) this.load.spritesheet(f.key, `sprites/${f.def.file}`, { frameWidth: f.def.frameWidth, frameHeight: f.def.frameHeight });
    this.load.once('complete', () => {
      for (const l of loads) {
        if (!this.textures.exists(l.key)) continue;
        const src = this.textures.get(l.key).getSourceImage() as { width: number };
        this.textures.get(l.key).setFilter(Phaser.Textures.FilterMode.NEAREST);
        registerSheet(l.lookup, l.key, l.def, src.width);
      }
      for (const p of projs) if (this.textures.exists(p.key)) registerProjectile(p.style, p.key, p.scale);
      // 爆薬樽は描き直した絵を使う（DECISIONS 481）。投げている間は幅16px
      if (!this.textures.exists(KEG_ART_KEY)) this.textures.addCanvas(KEG_ART_KEY, drawPowderKeg());
      registerProjectile('powder_keg', KEG_ART_KEY, 16 / this.textures.get(KEG_ART_KEY).getSourceImage().width);
      for (const f of fx) if (this.textures.exists(f.key)) registerEffect(f.name, f.key, f.def);
      if (shot && this.textures.exists('fam_shot') && !this.anims.exists('fam_shot_spin')) {
        this.textures.get('fam_shot').setFilter(Phaser.Textures.FilterMode.NEAREST);
        this.anims.create({ key: 'fam_shot_spin', frames: this.anims.generateFrameNumbers('fam_shot', { start: 0, end: shot.frames - 1 }), frameRate: shot.fps, repeat: -1 });
      }
      this.scene.start('Title');
    });
    this.load.start();
  }
}
