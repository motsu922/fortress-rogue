/**
 * 遠征を見下ろし戦闘で続けて進める（DECISIONS 716）。
 * 戦闘が終わったら地図へ戻らず、止まった戦場の上で次の分かれ道（戦闘・強敵・宝箱・商人・出来事・休息・ボス）を選ぶ。
 * 宝箱・商人・出来事・休息・祝福と秘宝の選択も同じ板の上で済ませ、戦闘のマスを選べばそのまま次の戦闘へ。
 * 遠征の進み方（metaの expedition.ts）はそのまま使い、1歩ごとに保存する（途中で閉じても地図から続けられる）。
 * 見た目は文字よりアイコンとメーター（有輝さんの方針）。
 */
import type Phaser from 'phaser';
import { audio } from '../audio/audio';
import { valleyResult } from '../core/battleResult';
import type { ScrollBattle } from '../core/scrollBattle';
import type { Difficulty } from '../core/types';
import { BLESSINGS, type BlessingId } from '../data/blessings';
import { RELICS, type RelicId } from '../data/relics';
import { addMaterials, unitById } from '../meta/collection';
import { noteDaily } from '../meta/daily';
import { claimDrops } from '../meta/drops';
import { battleMaterials } from '../meta/enhance';
import {
  applyBattleResult, applyRest, applyTreasure, battleFor, buy, canBuy, canChoose, canHoldRelic, chooseBlessing, chooseRelic,
  EVENTS, kindLabel, leaveShop, openEvent, openShop, reachable, resolveEvent, shopItemLabel, type NodeKind, type RunState,
} from '../meta/expedition';
import { battleXp, giveXp } from '../meta/progression';
import { persist, save } from '../meta/store';
import { expeditionValleyStage } from '../meta/valleyModes';
import { valleyDropOf, valleyDrops } from '../meta/valleyStory';
import { liveOps } from '../net/ops';
import { syncTraining } from '../platform/trainingClock';
import { url } from '../scroll/assets';
import { openModal } from './widgets';

const FIGHT: NodeKind[] = ['battle', 'elite', 'boss'];
const isFight = (k: NodeKind) => FIGHT.includes(k);
const img = (path: string, cls = '') => `<img class="${cls}" src="${url(path)}" alt="" draggable="false">`;
const nodeImg = (k: NodeKind, cls = 'rp-ic') => img(`sprites/expedition/node_${k}.png`, cls);
const relicImg = (id: RelicId, cls = 'rp-ic') => img(`sprites/expedition/relic_${id}.png`, cls);
const coin = img('sprites/ui/cur_coins.png', 'rp-coin');
const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

const CSS = `
#route-layer {position:fixed;inset:0;z-index:60;display:grid;place-items:center;background:#0b0f26b8;pointer-events:auto}
#route-layer .rp-box {position:relative;width:min(94vw,1120px);max-height:94vh;overflow:auto;padding:1.6vh 2.2vw 2.4vh;text-align:center;
  border:3px solid #ffdf99;border-radius:24px;background:linear-gradient(#273c59f2,#131829f2);box-shadow:0 0 0 5px #392530,0 18px 60px #0009;touch-action:pan-y}
#route-layer h2 {margin:.4vh 0 1.2vh;color:#ffe593;font-size:clamp(18px,3.4vh,30px);letter-spacing:2px}
#route-layer p {margin:.6vh 0;font-size:clamp(13px,2.3vh,19px)}
#route-layer .rp-row {display:flex;justify-content:center;align-items:stretch;gap:1.4vw;flex-wrap:wrap;margin:1vh 0}
#route-layer .rp-card {width:clamp(120px,17vw,200px);min-height:clamp(120px,30vh,230px);border-radius:20px;padding:1vh .8vw;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.6vh}
#route-layer .rp-card.wide {width:clamp(150px,24vw,280px)}
#route-layer .rp-card[disabled] {filter:grayscale(.9) brightness(.6)}
#route-layer .rp-card b {font-size:clamp(14px,2.6vh,22px);color:#ffe9a8}
#route-layer .rp-card small {font-size:clamp(11px,1.9vh,15px);font-weight:700;color:#e4ecff;line-height:1.3}
#route-layer .rp-ic {width:clamp(58px,13vh,110px);height:clamp(58px,13vh,110px);object-fit:contain;image-rendering:auto}
#route-layer .rp-ic.s {width:clamp(36px,7vh,56px);height:clamp(36px,7vh,56px)}
#route-layer .rp-coin {width:1.2em;height:1.2em;vertical-align:-.22em;margin-right:.2em}
#route-layer .rp-party {display:flex;justify-content:center;gap:1.6vw;margin:.6vh 0 1vh}
#route-layer .rp-mem {display:flex;flex-direction:column;align-items:center;gap:.4vh;border-radius:16px;padding:.6vh .6vw}
#route-layer .rp-face {width:clamp(46px,10vh,76px);height:clamp(46px,10vh,76px);border-radius:50%;object-fit:cover;object-position:50% 18%;border:3px solid #ffe2a0;background:#1d2747}
#route-layer .rp-mem.down .rp-face {filter:grayscale(1) brightness(.55)}
#route-layer .rp-hp {width:clamp(52px,11vh,84px);height:8px;border-radius:4px;background:#0b0717;overflow:hidden}
#route-layer .rp-hp i {display:block;height:100%;background:linear-gradient(90deg,#5ef28f,#b6ff6b)}
#route-layer .rp-hp i.low {background:linear-gradient(90deg,#ff5d5d,#ffb14a)}
#route-layer .rp-relics {display:flex;gap:2px;min-height:22px}
#route-layer .rp-relics img {width:22px;height:22px}
#route-layer .rp-gain {display:flex;justify-content:center;gap:2vw;font-size:clamp(14px,2.6vh,22px);color:#ffe593;margin:.4vh 0}
#route-layer footer {display:flex;justify-content:center;gap:1.4vw;margin-top:1.4vh}
#route-layer footer button {border-radius:30px;font-size:clamp(14px,2.6vh,22px);min-width:clamp(120px,16vw,190px);padding:1.2vh 1.4vw}
#route-layer .rp-map {position:absolute;left:1vw;top:1vh;border-radius:16px;padding:.6vh .9vw;font-size:clamp(12px,2vh,16px);display:flex;gap:.4em;align-items:center}
#route-layer .rp-map img {width:1.6em;height:1.6em}
#route-layer .rp-bless {width:clamp(58px,13vh,110px);height:clamp(58px,13vh,110px);border-radius:50%;display:grid;place-items:center;font-size:clamp(26px,6vh,50px);
  background:radial-gradient(#fff6c8,#ffbf45 55%,#c66b12);color:#5a2a06;text-shadow:none;border:3px solid #fff1bd}
@media(orientation:portrait){
  #route-layer .rp-box{max-height:calc(96dvh - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px));padding:12px;overscroll-behavior:contain}
  #route-layer .rp-box *{touch-action:pan-y}
  #route-layer h2{font-size:19px;margin-inline:5px}
  #route-layer .rp-map{position:static;margin:0 auto 7px;min-height:38px;font-size:14px}
  #route-layer .rp-card,#route-layer .rp-card.wide{min-height:120px;width:48%;padding:10px 4px}
  #route-layer .rp-ic,#route-layer .rp-bless{width:60px;height:60px}
  #route-layer .rp-card b{font-size:16px}
  #route-layer .rp-card small,#route-layer p{font-size:13px}
  #route-layer footer,#route-layer .rp-gain{flex-wrap:wrap;font-size:14px}
  #route-layer footer button{min-width:110px;font-size:16px}
}
`;

/** 遠征の戦闘のマスから、見下ろしで続けて進める。閉じたら遠征の地図（勝敗が付いていれば結果）へ */
export async function playExpeditionValley(scene: Phaser.Scene, startNode: number) {
  if (scene.game.isPaused || !save.run) return;
  scene.game.pause();
  scene.input.enabled = false;
  if (scene.input.keyboard) scene.input.keyboard.enabled = false;
  audio.stopBgm();
  const { openValleySession } = await import('../scroll/trial');
  const s = openValleySession('地図へ', CSS);
  const done = () => {
    s.close();
    scene.input.enabled = true;
    if (scene.input.keyboard) scene.input.keyboard.enabled = true;
    scene.game.resume();
    scene.scene.restart();
  };
  try {
    await new Route(s, done).fight(startNode);
  } catch (error) {
    console.error(error);
    s.close();
    scene.input.enabled = true;
    if (scene.input.keyboard) scene.input.keyboard.enabled = true;
    scene.game.resume();
    openModal(scene, '見下ろし戦闘を開けませんでした', { w: 650, h: 210 });
  }
}

class Route {
  constructor(private readonly s: import('../scroll/trial').ValleySession, private readonly done: () => void) {}
  private get run(): RunState { return save.run!; }
  private set run(r: RunState) { save.run = r; persist(); }

  /** 板を出す。html の中の data-act のボタンに acts を割り当てる */
  private show(html: string, acts: Record<string, () => void>) {
    const l = this.s.layer;
    l.innerHTML = `<section class="rp-box">${html}</section>`;
    l.hidden = false;
    for (const el of l.querySelectorAll<HTMLButtonElement>('[data-act]')) {
      const f = acts[el.dataset.act!];
      if (!f || el.disabled) continue;
      el.onclick = () => { audio.select(); f(); };
    }
  }

  private party(): string {
    return `<div class="rp-party">${this.run.party.map((m) => this.member(m)).join('')}</div>`;
  }
  private member(m: RunState['party'][number], act?: string, disabled = false): string {
    const r = Math.max(0, Math.min(1, m.hp));
    const tag = act ? 'button' : 'div';
    return `<${tag} class="rp-mem${r <= 0 ? ' down' : ''}"${act ? ` data-act="${act}"` : ''}${disabled ? ' disabled' : ''}>
      ${img(`portraits/${m.tankId}.webp`, 'rp-face')}
      <span class="rp-hp"><i class="${r < .35 ? 'low' : ''}" style="width:${Math.round(r * 100)}%"></i></span>
      <span class="rp-relics">${(m.relics ?? []).map((id) => relicImg(id, '')).join('')}</span></${tag}>`;
  }
  private gold(): string { return `<div class="rp-gain">${coin}${this.run.gold}</div>`; }
  private mapButton(): string { return `<button class="rp-map" data-act="map">${img('sprites/expedition/node_rest.png', '')}地図</button>`; }

  /** 戦闘のマスを見下ろしで戦う */
  async fight(nodeId: number) {
    const before = this.run;
    const rate = liveOps().drop;
    const { stage, members, difficulty } = expeditionValleyStage(save, before, nodeId);
    const game = await this.s.fight(stage, new URLSearchParams(location.search).get('auto') === '1' ? undefined
      : (e) => valleyDropOf(stage, e, { difficulty, expeditionDepth: before.depth }, rate));
    if (!game) { this.done(); return; }
    const win = game.state === 'won';
    const hp = members.map((member, i) => ({ member, ratio: game.heroes[i].hp > 0 ? game.heroes[i].hp / game.heroes[i].maxHp : 0 }));
    const gain = this.grant(game, before, nodeId, difficulty, members, rate);
    const goldBefore = before.gold;
    this.run = applyBattleResult(before, { nodeId, win, hp });
    audio.jingle(win);
    if (this.run.over) {
      // 倒れた・ボスを倒した：遠征の結果は地図の画面で出す
      this.show(`<h2>${win ? '遠征 踏破！' : 'パーティは力尽きた…'}</h2>${this.party()}
        <footer><button class="gold" data-act="end">結果へ</button></footer>`, { end: () => this.done() });
      return;
    }
    this.after(`<div class="rp-gain"><span>${coin}+${this.run.gold - goldBefore}</span>${gain}</div>`);
  }

  /** 経験値・素材・装備を受け取る（ターン制の結果画面と同じ物） */
  private grant(game: ScrollBattle, run: RunState, nodeId: number, difficulty: Difficulty, members: number[], rate: number): string {
    if (new URLSearchParams(location.search).get('auto') === '1') return '';
    const win = game.state === 'won';
    const battle = valleyResult(game);
    syncTraining();
    let xp = 0;
    battle.tanks.forEach((t, i) => {
      const u = unitById(save, run.party[members[i]]?.unitUid);
      if (!u) return;
      const old = u.xp;
      giveXp(u, battleXp(win, t.stats.kills));
      xp = Math.max(xp, u.xp - old);
    });
    const b = battleFor(run, nodeId);
    const kills = battle.tanks.reduce((n, t) => n + t.stats.kills, 0);
    const mats = battleMaterials(b.seed, { win, difficulty, kills, elite: b.rivals.length > 0, boss: b.formation === 'boss' });
    if (Object.keys(mats).length) addMaterials(save, mats);
    const drops = valleyDrops(game, { difficulty, expeditionDepth: run.depth }, rate);
    const items = drops.length ? claimDrops(save, b.seed, drops) : [];
    if (win) { save.battlesWon++; noteDaily(save, 'win'); }
    persist();
    const parts = [xp ? `EXP +${xp}` : '', Object.keys(mats).length ? `素材 ×${Object.values(mats).reduce((n, v) => n + (v ?? 0), 0)}` : '', items.length ? `装備 ×${items.length}` : ''];
    return parts.filter(Boolean).map((t) => `<span>${t}</span>`).join('');
  }

  /** マスの後：選ぶ物（秘宝・祝福・商人・出来事）を済ませてから分かれ道 */
  private after(head = ''): void {
    const r = this.run;
    if (r.over) { this.done(); return; }
    if (r.relicPick) return this.relics(head);
    if (r.pending) return this.blessings(head);
    if (r.shop) return this.shop();
    if (r.event) return this.event();
    this.branches(head);
  }

  private branches(head = '') {
    const next = reachable(this.run).map((id) => this.run.nodes[id]);
    const cards = next.map((n) => {
      const b = isFight(n.kind) ? battleFor(this.run, n.id) : null;
      const pips = b ? `<small>${'⚔'.repeat(n.kind === 'boss' ? 3 : n.kind === 'elite' ? 2 : 1)}</small>` : '';
      return `<button class="rp-card" data-act="n${n.id}">${nodeImg(n.kind)}<b>${kindLabel(n.kind)}</b>${pips}</button>`;
    }).join('');
    const acts: Record<string, () => void> = { map: () => this.done() };
    for (const n of next) acts['n' + n.id] = () => this.enter(n.id);
    this.show(`${this.mapButton()}<h2>分かれ道</h2>${head}${this.party()}<div class="rp-row">${cards}</div>${this.gold()}`, acts);
  }

  private enter(nodeId: number) {
    const k = this.run.nodes[nodeId].kind;
    if (isFight(k)) { this.s.layer.hidden = true; void this.fight(nodeId).catch((e) => { console.error(e); this.done(); }); return; }
    if (k === 'rest') {
      const before = this.run.party.map((m) => m.hp);
      this.run = applyRest(this.run, nodeId);
      audio.fx('heal', .7);
      const heal = this.run.party.map((m, i) => Math.round((m.hp - before[i]) * 100));
      return this.after(`<div class="rp-gain">${nodeImg('rest', 'rp-ic s')}<span>HP +${Math.max(0, ...heal)}%</span></div>`);
    }
    if (k === 'treasure') {
      const g = this.run.gold;
      this.run = applyTreasure(this.run, nodeId);
      return this.after(`<div class="rp-gain">${nodeImg('treasure', 'rp-ic s')}<span>${coin}+${this.run.gold - g}</span></div>`);
    }
    if (k === 'shop') { this.run = openShop(this.run, nodeId); return this.after(); }
    if (k === 'event') { this.run = openEvent(this.run, nodeId); return this.after(); }
  }

  private relics(head = '', picked: RelicId | null = null): void {
    const pick = this.run.relicPick!;
    if (picked) {
      // 持たせる仲間を選ぶ
      const members = this.run.party.map((m, i) => this.member(m, 'm' + i, !canHoldRelic(this.run, i, picked))).join('');
      const acts: Record<string, () => void> = { back: () => this.relics(head) };
      this.run.party.forEach((_, i) => { acts['m' + i] = () => { this.run = chooseRelic(this.run, picked, i); this.after(); }; });
      this.show(`<h2>だれに持たせる？</h2><div class="rp-row">${relicImg(picked)}</div><p>${esc(RELICS[picked].name)}</p>
        <div class="rp-party">${members}</div>${pick.choices.length > 1 ? '<footer><button data-act="back">選び直す</button></footer>' : ''}`, acts);
      return;
    }
    if (pick.choices.length === 1) return this.relics(head, pick.choices[0]);
    const cards = pick.choices.map((id, i) => {
      const ok = this.run.party.some((_, k) => canHoldRelic(this.run, k, id));
      return `<button class="rp-card wide" data-act="r${i}"${ok ? '' : ' disabled'}>${relicImg(id)}<b>${esc(RELICS[id].name)}</b><small>${esc(RELICS[id].text)}</small></button>`;
    }).join('');
    const acts: Record<string, () => void> = { skip: () => { this.run = chooseRelic(this.run, null); this.after(); } };
    pick.choices.forEach((id, i) => { acts['r' + i] = () => this.relics(head, id); });
    this.show(`<h2>秘宝を1つ</h2>${head}<div class="rp-row">${cards}</div>
      ${pick.bought ? '' : '<footer><button data-act="skip">受け取らない</button></footer>'}`, acts);
  }

  private blessings(head = '') {
    const choices = this.run.pending!.choices;
    const cards = choices.map((id: BlessingId, i) => {
      const b = BLESSINGS[id];
      const n = this.run.blessings.filter((x) => x === id).length;
      return `<button class="rp-card wide" data-act="b${i}"><span class="rp-bless">${esc(b.name.slice(0, 1))}</span><b>${esc(b.name)}${n ? ` ×${n + 1}` : ''}</b><small>${esc(b.text)}</small></button>`;
    }).join('');
    const acts: Record<string, () => void> = { skip: () => { this.run = chooseBlessing(this.run, null); this.after(); } };
    choices.forEach((id, i) => { acts['b' + i] = () => { this.run = chooseBlessing(this.run, id); this.after(); }; });
    this.show(`<h2>祝福を1つ</h2>${head}<div class="rp-row">${cards}</div><footer><button data-act="skip">受け取らない</button></footer>`, acts);
  }

  private shop() {
    const items = this.run.shop!.items;
    const icon = (it: (typeof items)[number]) => it.kind === 'relic' ? relicImg(it.relic!) : it.kind === 'blessing'
      ? `<span class="rp-bless">${esc(BLESSINGS[it.blessing!].name.slice(0, 1))}</span>`
      : img(`sprites/icons/${it.kind === 'potion' ? 'icon_ui_potion_red' : 'icon_ui_potion_blue'}.png`, 'rp-ic');
    const cards = items.map((it, i) => {
      const l = shopItemLabel(it);
      const off = it.sold || !canBuy(this.run, i);
      return `<button class="rp-card" data-act="i${i}"${off ? ' disabled' : ''}>${icon(it)}<b>${esc(l.name)}</b><small>${esc(l.text)}</small><b>${it.sold ? '売り切れ' : coin + it.price}</b></button>`;
    }).join('');
    const acts: Record<string, () => void> = { leave: () => { this.run = leaveShop(this.run); this.after(); } };
    items.forEach((_, i) => { acts['i' + i] = () => { this.run = buy(this.run, i); audio.fx('reward', .6); this.after(); }; });
    this.show(`<h2>${nodeImg('shop', 'rp-ic s')}商人</h2>${this.party()}<div class="rp-row">${cards}</div>${this.gold()}
      <footer><button class="gold" data-act="leave">先へ進む</button></footer>`, acts);
  }

  private event() {
    const e = EVENTS[this.run.event!.id];
    const buttons = e.choices.map((c, i) => `<button data-act="c${i}"${canChoose(this.run, i) ? '' : ' disabled'}>${esc(c.label)}<small>${esc(c.text)}</small></button>`).join('');
    const acts: Record<string, () => void> = {};
    e.choices.forEach((_, i) => { acts['c' + i] = () => {
      const g = this.run.gold;
      this.run = resolveEvent(this.run, i);
      const d = this.run.gold - g;
      this.after(`<p>${esc(this.run.log)}</p>${d ? `<div class="rp-gain">${coin}${d > 0 ? '+' : ''}${d}</div>` : ''}`);
    }; });
    this.show(`<h2>${nodeImg('event', 'rp-ic s')}${esc(e.title)}</h2><p>${esc(e.text)}</p>${this.party()}${this.gold()}<footer>${buttons}</footer>`, acts);
  }
}
