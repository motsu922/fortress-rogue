import type { SpriteManifest } from '../rendering/spriteSheets';
import { FORM_ICON } from '../data/valleyKit';
import { FOES, FOE_SPRITE, PARTY, type Foe, type ValleyStage } from '../data/scroll';

declare global {
  interface Window { meadowFiles?: Record<string, string> }
}
export const url = (path: string) => window.meadowFiles?.[path] ?? './' + path;
export const paths = {
  far: 'backgrounds/dayMeadow_far.png', near: 'backgrounds/dayMeadow_mid.png',
  soil: 'terrain/dayMeadow.png', skills: 'sprites/icons/skill_icons.webp',
  iai: 'sprites/icons/icon_iai.webp', sword: 'sprites/icons/icon_ui_swords.png',
};
export const sounds = ['slash', 'shino_flash', 'explode_s', 'bow', 'levelup', 'jump', 'step', 'select', 'buff', 'reward', 'defeat', 'charge', 'magic_cast'] as const;
type Sound = typeof sounds[number];

export function sources(m: SpriteManifest, stage?: ValleyStage, valley = !!stage) {
  const files: Record<string, string> = { ...paths };
  if (valley) {
    // 横版の旧背景は読み込まず、今の面のパノラマだけを展開。
    delete files.far; delete files.near; delete files.soil;
    files.panorama = 'backgrounds/valley/'+(stage?.panorama ?? 'dayMeadow')+'.webp';
  }
  const party = [...(stage?.party ?? PARTY), ...(stage?.rivals ?? [])];
  for (const p of party) files['face' + p.id] = 'portraits/' + p.id + '.webp';
  for (const p of [...(stage?.party ?? []), ...(stage?.rivals ?? [])]) {
    const kit=p.kit;
    if(!kit) continue;
    for(const move of kit.moves) {
      const pet=move.w.warhead.turret;
      if(pet) {
        const kind=pet.kind??'cannon';
        files['pet:'+kind]='sprites/'+m.familiars![kind].file;
      }
      if(move.w.warhead.keg) files.keg='sprites/'+m.projectiles!.powder_keg.file;
      if(FORM_ICON.includes(move.icon)) files['icon:'+move.icon]='sprites/icons/icon_'+move.icon+'.webp';
    }
    if(kit.unit.soulReap) files['pet:shadow']='sprites/'+m.familiars!.shadow.file;
    const form=kit.unit.fieldForm;
    if(form) files[form.sheet]='sprites/'+m.units![form.sheet].file;
  }
  if(valley && !stage) for(const id of ['iai','smoke_step','smoke_flash'])
    files['icon:'+id]='sprites/icons/icon_'+id+'.webp';
  for (const id of [...party.map(p => p.id), ...(stage ? stage.foes.map(f=>f.sprite ?? FOE_SPRITE[f.id] ?? f.id) : (Object.keys(FOES) as Foe[]).map(f=>FOE_SPRITE[f] ?? f))]) files[id] = 'sprites/' + m.units![id].file;
  for (const id of ['slash', 'fire', 'magic', 'spark', 'gold', 'meteor', 'moon', 'dirt', 'holy']) files[id] = 'sprites/' + m.effects![id].file;
  for (const id of ['arrow', 'bomb', 'orb']) files[id] = 'sprites/' + m.projectiles![id].file;
  return files;
}

export async function loadMeadow(stage?: ValleyStage, valley = !!stage) {
  const manifest: SpriteManifest = await (await fetch(url('sprites/manifest.json'))).json();
  const images: Record<string, HTMLImageElement> = {};
  await Promise.all(Object.entries(sources(manifest,stage,valley)).map(async ([key, path]) => {
    const image = new Image();
    image.src = url(path);
    await image.decode();
    images[key] = image;
  }));
  return { manifest, images };
}
export type MeadowArt = Awaited<ReturnType<typeof loadMeadow>>;

/** 交代を選んだ仲間の分だけ追加で読む。背景と共通の素材は読み直さない。 */
export async function loadRelief(art:MeadowArt,stage:ValleyStage,hero:ValleyStage['party'][number]) {
  const files=sources(art.manifest,{...stage,party:[hero],foes:[]});
  const decoded=await Promise.all(Object.entries(files).filter(([key])=>!art.images[key]).map(async ([key,path])=>{
    const image=new Image();
    image.src=url(path);
    await image.decode();
    return [key,image] as const;
  }));
  for(const [key,image] of decoded) art.images[key]=image;
}

// スマホの同時再生数を制限。同じ音の連打で再生中の音を毎フレーム巻き戻さない。
export class MeadowSound {
  enabled = true;
  private music = new Audio(url('audio/bgm_grass.mp3'));
  private effects = new Map<Sound, HTMLAudioElement>();
  constructor() {
    this.music.loop = true;
    this.music.volume = .19;
  }
  play(on: boolean) {
    if (this.enabled && on) void this.music.play().catch(() => {});
    else {
      this.music.pause();
      for (const fx of this.effects.values()) fx.pause();
    }
  }
  sound(id: Sound) {
    if (!this.enabled) return;
    let fx = this.effects.get(id);
    if (!fx) {
      fx = new Audio(url('audio/sfx/sfx_' + id + '.mp3'));
      fx.volume = .32;
      this.effects.set(id, fx);
    }
    if (!fx.paused) return;
    fx.currentTime = 0;
    void fx.play().catch(() => {});
  }
}
