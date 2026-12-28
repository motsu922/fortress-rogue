import { valleyResult } from '../core/battleResult';
import { ScrollBattle } from '../core/scrollBattle';
import { FIXED_DT } from '../data/balance';
import { DUEL } from '../data/duel';
import type { ValleyHero } from '../data/scroll';
import { TANKS } from '../data/tanks';
import { ARENA, arenaOf, ensureSeason, freeArenaReroll, rankIndex, rankOf, rerollArena, teamStrength } from '../meta/arena';
import { noteDaily } from '../meta/daily';
import { duelHero, duelStage } from '../meta/duel';
import { modeHint, modeOpen } from '../meta/modeUnlock';
import { buildDefense, playerName, pvpOf } from '../meta/pvp';
import { persist, save } from '../meta/store';
import { valleyDrops, valleyHero } from '../meta/valleyStory';
import { liveOps } from '../net/ops';
import { pvpBackend } from '../net/pvpBackend';
import { monetizeProvider } from '../platform/monetize';
import { isNativeApp } from '../platform/native';
import type { MeadowArt } from '../scroll/assets';
import { ArenaView } from '../scroll/arenaView';
import { arenaCards, arenaChallenge, syncArena, type ArenaCard, type ArenaPool } from './arenaMatch';
import { grantBattle } from './battleRewards';
import { button, el, face } from './panelParts';
import { matchOpponent } from './matchStats';
import { rankImage } from './rankEmblem';
import { rewardText } from './rewardRow';
import type { BattleConfig } from './services';

type Match = { game: ScrollBattle; config: BattleConfig; rest: number };
type Panel = { root: HTMLElement; active: readonly ValleyHero[]; art: MeadowArt };
type Meter = { hp: HTMLProgressElement; team: ScrollBattle; move: HTMLElement; until: number };
const signed = (n: number) => (n >= 0 ? '+' : '') + n;

/** 連戦1回につき1つ。下段を閉じても試合は続き、描画だけを外す。 */
export class StoryArena {
  private panel?: Panel;
  private match?: Match;
  private view?: ArenaView;
  private clock?: HTMLElement;
  private meters: Meter[] = [];
  private result?: { summary: string; body: HTMLElement };
  private page: 'list' | 'defense' | 'ranking' = 'list';
  private pool?: ArenaPool;
  private status = '';
  private news = '';
  private connected = false;
  private closed = false;
  private busy = false;
  private adEnd?: number;

  get state() { return this.match ? 'fighting' as const : this.result ? 'result' as const : 'idle' as const; }

  mount(panel: HTMLElement, active: readonly ValleyHero[], art: MeadowArt) {
    const root = el('div', '', 'story-arena');
    panel.append(root);
    if (!modeOpen(save, '闘技場')) {
      root.append(el('b', '闘技場', 'arena-lock'), el('span', modeHint('闘技場')));
      return () => root.remove();
    }
    this.panel = { root, active, art };
    if (!this.connected) {
      this.connected = true;
      ensureSeason(save);
      persist();
      this.connect();
    }
    this.render();
    return () => {
      this.detach();
      root.remove();
      this.panel = undefined;
    };
  }

  private detach() {
    this.view?.dispose();
    this.view = undefined;
    this.clock = undefined;
    this.meters = [];
  }

  private connect() {
    const be = pvpBackend();
    if (!be || pvpOf(save).optOut) { this.status = 'AI戦'; return; }
    this.status = '通信中';
    void syncArena(be, () => !this.closed).then(({ uid, list, got }) => {
      if (this.closed) return;
      this.pool = { uid, list };
      this.status = 'オンライン';
      if (got.fresh.length) this.news = '守りの記録 ' + got.fresh.length + '件　' + signed(got.delta) + 'pt';
    }, () => { this.status = 'AI戦'; }).then(() => {
      if (!this.closed && !this.match && !this.result && !this.busy) this.render();
    });
  }

  /** 交代は冒険を完了するまで未保存。攻撃側だけ現在の戦列と、各枠の装備を使う。 */
  private team(active: readonly ValleyHero[]) {
    return active.map((h,i) => ({ ...save.team[i], tank: h.id, unit: save.units.find(u => u.tank === h.id)?.uid }));
  }

  private challenge(card: ArenaCard) {
    if (!this.panel || this.match || this.busy || this.result || !modeOpen(save,'闘技場')) return;
    const slots = this.team(this.panel.active);
    if (slots.length !== 3 || slots.some(s => !s.unit)) return;
    const config = { ...arenaChallenge(card), seed: crypto.getRandomValues(new Uint32Array(1))[0], dropMultiplier: liveOps().drop,
      team: slots.map(s => ({ tankId:s.tank, pilotId:s.pilot, unitUid:s.unit })) };
    const stage = duelStage(slots.map(s => valleyHero(save,s)), config.enemies.map(duelHero), config.seed, card.name);
    const game = new ScrollBattle(true,stage);
    game.input({kind:'energy'});
    this.match = { game, config, rest: 0 };
    this.render();
  }

  tick(dt: number) {
    if (this.adEnd !== undefined && performance.now() >= this.adEnd && this.panel) {
      const close = this.panel.root.querySelector('button');
      if (close && close.textContent !== '相手を入れ替える') close.textContent = '相手を入れ替える';
    }
    const match = this.match;
    if (!match) return;
    match.rest += dt;
    const { game } = match;
    while (match.rest >= FIXED_DT && game.state === 'play') {
      game.step();
      for (const meter of this.meters) {
        for (const event of meter.team.events) {
          if (event.kind !== 'cast' || !event.skillName || event.helper === undefined) continue;
          const hero = meter.team.heroes[event.helper];
          if (!hero) continue;
          meter.move.replaceChildren(el('b', hero.def.name), el('span', event.skillName));
          meter.until = game.time + 2;
        }
      }
      this.view?.collect();
      game.events.length = game.rival!.events.length = 0;
      match.rest -= FIXED_DT;
    }
    if (game.state !== 'play') { this.settle(); return; }
    this.view?.render(dt);
    for (const { hp, team, move, until } of this.meters) {
      const percent = Math.ceil(team.share() * 100);
      if (hp.value !== percent) hp.value = percent;
      if (game.time > until && move.firstChild) move.replaceChildren();
    }
    const time = Math.ceil(DUEL.limit - game.time) + '秒';
    if (this.clock && this.clock.textContent !== time) this.clock.textContent = time;
  }

  /** 章末や離脱時に残った試合は、同じ入力で最後まで計算する。 */
  private settle() {
    const match = this.match;
    if (!match) return;
    this.match = undefined;
    const { game, config } = match;
    while (game.state === 'play') {
      game.step();
      game.events.length = game.rival!.events.length = 0;
    }
    const battle = valleyResult(game);
    const drops = valleyDrops(game, {difficulty:config.difficulty}, config.dropMultiplier);
    const { win, arenaRec, gems, reward, performance, mats, items, xpOf } = grantBattle({config, battle, drops, durationMs: game.time * 1000});
    const enemy = matchOpponent(config, battle)!;
    const change = (arenaRec!.delta === 0 ? '±0' : signed(arenaRec!.delta)) + 'pt';
    const title = arenaRec!.rankUp ? rankOf(arenaRec!.points).name + 'に昇格！' : win ? '勝利！' : '敗北';
    const summary = title + '　' + change + (gems ? '　ダイヤ +' + gems : '');
    const body = el('div', '', 'arena-result');
    const loot = [rewardText({ coins:reward, ...mats })];
    if (items.length) loot.push('装備 ' + items.length + '個');
    const levels = [...xpOf.values()].filter(x => x.level > x.from).length;
    if (levels) loot.push(levels + '人Lv.UP');
    if (arenaRec!.rankReward) loot.push('昇格報酬 ' + rewardText(arenaRec!.rankReward));
    body.append(el('b', summary, win ? 'arena-win' : 'arena-loss'),
      button('次の相手へ', () => { this.result = undefined; this.render(); }, 'arena-next'),
      el('div', loot.join('　'), 'arena-loot'));
    for (const [i, rows] of [performance, enemy.rows].entries()) {
      const table = el('table');
      const header = table.createTHead().insertRow();
      for (const label of [i ? enemy.name : playerName(save), '与ダメ', '守った', '連鎖', '回復']) header.append(el('th', label));
      const section = table.createTBody();
      for (const row of rows) {
        const tr = section.insertRow();
        tr.classList.toggle('best', row.mvp);
        tr.insertCell().textContent = (row.mvp ? '★ ' : '') + TANKS[battle.tanks[row.id].defId].name;
        for (const n of [row.dealt, row.prevented, row.chain, row.healed]) tr.insertCell().textContent = String(Math.round(n));
      }
      body.append(table);
    }
    this.result = { summary, body };
    this.render();
  }

  close() {
    this.closed = true;
    this.detach();
    this.panel = undefined;
    this.settle();
    return this.result?.summary;
  }

  private render() {
    if (!this.panel) return;
    const { root, active, art } = this.panel;
    this.detach();
    root.replaceChildren();
    root.parentElement!.scrollTop = 0;
    if (this.result) { root.append(this.result.body); return; }
    if (this.match) {
      const { game, config } = this.match;
      const bar = el('div', '', 'arena-versus');
      const moves = el('div', '', 'arena-moves');
      this.clock = el('b', Math.ceil(DUEL.limit - game.time) + '秒');
      const side = (name:string, team:ScrollBattle) => {
        const label = el('span',name);
        const hp = el('progress');
        hp.max = 100;
        hp.value = Math.ceil(team.share() * 100);
        hp.setAttribute('aria-label',name + 'の残りHP');
        label.append(hp);
        const move = el('div');
        moves.append(move);
        this.meters.push({ hp, team, move, until: 0 });
        return label;
      };
      bar.append(side(playerName(save),game), this.clock, side(config.arena!.name,game.rival!));
      const canvas = el('canvas');
      canvas.setAttribute('aria-label', '闘技場のオート戦闘');
      root.append(bar, canvas, moves, el('div','オート戦闘中　ほかのタブでも試合は続きます','arena-note'));
      this.view = new ArenaView(canvas, art, game);
      this.view.render(0);
      return;
    }
    if (this.busy) {
      root.append(el('b', this.adEnd ? '広告（テスト）' : '広告を準備中…', 'arena-lock'));
      if (this.adEnd) root.append(button('途中で閉じる', () => this.afterAd(performance.now() >= this.adEnd!)));
      return;
    }
    if (this.page !== 'list') { this.records(root); return; }
    const st = arenaOf(save);
    const team = { ...save, team: this.team(active) };
    const power = teamStrength(team).power;
    const top = el('div', '', 'arena-top');
    const badge = el('img');
    badge.src = './' + rankImage(rankIndex(st.points));
    badge.alt = '';
    top.append(badge, el('b', rankOf(st.points).name + '　' + st.points + 'pt'), el('span', '戦力 ' + power), el('small', this.status));
    root.append(top);
    for (const card of arenaCards(team,this.pool)) {
      const tier = ARENA.tiers[card.tier], gate = card.gate !== undefined;
      const row = el('div', '', 'arena-entry');
      row.dataset.tier = String(card.tier);
      if (gate) row.classList.add('gate');
      const name = el('div');
      name.append(el('b',card.name), el('small',(gate ? '昇格戦' : card.tier === 0 ? '初級' : tier.label) + '　戦力 ' + card.power));
      const heroes = el('div','','arena-faces');
      for (const h of card.heroes) {
        const f = face(h.tankId);
        f.setAttribute('aria-label', TANKS[h.tankId].name + ' Lv.' + h.level);
        f.append(el('small', 'Lv.' + h.level));
        heroes.append(f);
      }
      const go = button(gate ? '昇格戦' : '挑む', () => this.challenge(card));
      go.dataset.challenge = gate ? 'gate' : String(card.tier);
      go.setAttribute('aria-label',card.name + (gate ? 'との昇格戦' : 'に挑む'));
      go.append(el('small', gate ? '敗北 ±0pt' : '+' + tier.win + ' / ' + tier.lose + 'pt'));
      row.append(name, heroes, go);
      root.append(row);
    }
    const ops = el('div', '', 'arena-ops');
    ops.append(button('守り編成', () => { this.page = 'defense'; this.news = ''; this.render(); }),
      button('ランキング', () => { this.page = 'ranking'; this.render(); }),
      button(freeArenaReroll(save) ? '入れ替え・無料' : '入れ替え・広告', () => this.change()));
    root.append(ops);
    if (this.news) root.append(el('div', this.news));
    const gems = ARENA.gems.base + rankIndex(st.points) * ARENA.gems.perRank;
    root.append(el('div', '勝利でダイヤ +' + gems + '　昇格戦は' + ARENA.gateGemsMult + '倍', 'arena-note'));
  }

  private change() {
    if (this.busy || this.match) return;
    if (freeArenaReroll(save)) {
      if (rerollArena(save)) persist();
      this.render();
      return;
    }
    this.busy = true;
    const provider = monetizeProvider();
    if (provider) void provider.rewardedAd('arenaReroll').then(ok => this.afterAd(ok), () => this.afterAd(false));
    else if (isNativeApp()) this.afterAd(false);
    else this.adEnd = performance.now() + 3000;
    this.render();
  }

  private afterAd(ok: boolean) {
    if (this.closed || !this.busy) return;
    this.busy = false;
    this.adEnd = undefined;
    if (ok && rerollArena(save,true)) {
      noteDaily(save,'ad');
      persist();
      this.news = '';
    } else this.news = '広告が完了しなかったため、相手はそのままです';
    this.render();
  }

  private records(root: HTMLElement) {
    const back = button('戻る', () => { this.page = 'list'; this.render(); });
    const head = el('div','','arena-foot');
    head.append(el('b',this.page === 'ranking' ? '闘技場ランキング' : '守り編成'),back);
    root.append(head);
    if (this.page === 'defense') {
      root.append(el('div','守りには保存済みの編成を使います。'));
      const team = el('div','','arena-ops');
      for (const h of buildDefense(save)?.heroes ?? []) {
        const member = el('div',TANKS[h.tankId].name + ' Lv.' + h.level);
        member.prepend(face(h.tankId));
        team.append(member);
      }
      root.append(team,el('b','守りの記録'));
      const logs = pvpOf(save).logs ?? [];
      if (!logs.length) root.append(el('div','まだ記録がありません'));
      for (const log of logs.slice(0,7)) root.append(el('div',log.attackerName + '　' + (log.attackerWon ? '敗北' : '防衛成功') + '　' + signed(log.pts ?? 0) + 'pt'));
      return;
    }
    root.append(el('div', playerName(save) + '　' + arenaOf(save).points + 'pt'));
    const be = pvpBackend();
    if (!be || pvpOf(save).optOut) { root.append(el('div','オンライン対戦に参加すると表示されます')); return; }
    const board = el('div','読み込み中…');
    root.append(board);
    void be.findDefenses(0,100000,10,true).then(rows => {
      if (!board.isConnected) return;
      board.textContent = rows.length ? '' : '公開中の守り編成はありません';
      let rank = 0;
      rows.forEach((row,i) => {
        if (row.points !== rows[i-1]?.points) rank = i+1;
        const item = el('div','','arena-rank');
        item.append(el('span',rank + '位'),el('b',row.name),el('span',row.points + ' pt'));
        board.append(item);
      });
    }, () => { board.textContent = '通信できませんでした。もう一度お試しください'; });
  }
}
