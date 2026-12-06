/**
 * お知らせとメール（DECISIONS 267）。
 * お知らせ：運営からの読み物（新しいキャラ・調整・イベントなど）。読むと既読になる。
 * メール：プレゼント付きの手紙。受け取ると中身が所持に入る。期限（until）を過ぎたものは表示しない。
 * 新しいものは配列の先頭に足す（id は一度使ったら変えない。既読・受け取り済みの記録に使う）。
 */
import type { ShopBag } from './shop';

export interface NewsDef {
  id: string;
  /** 日付（YYYY-MM-DD） */
  date: string;
  /** 見出しの札 */
  tag: 'お知らせ' | '新キャラ' | '調整' | 'イベント';
  title: string;
  body: string;
}

export interface MailDef {
  id: string;
  date: string;
  from: string;
  title: string;
  body: string;
  gift: ShopBag;
  /** 受け取り期限（YYYY-MM-DD。この日まで）。無ければ無期限 */
  until?: string;
}

export const NEWS: NewsDef[] = [
  {
    id: 'n-menu',
    date: '2026-12-06',
    tag: 'お知らせ',
    title: 'メニューが新しくなりました',
    body: '召喚・ショップ・ミッション・お知らせ・メール・設定は、戦闘以外のどの画面でも上の帯のアイコンから開けるようになりました。\nタイトルのメニューは、冒険の行き先だけを大きく並べています。',
  },
  {
    id: 'n-balance-266',
    date: '2026-12-06',
    tag: '調整',
    title: 'わざの性能を調整しました',
    body: '使い魔は置いたその場で1発撃つようになりました。爆薬樽は起爆しなくても次の手番の始めに自分で爆発します。\n月夜・氷結の魔弾・呪いの魔弾・サイコロ・火の海などを強く、スロウの罠・入れ替わりの刃・吸命などを少し弱くしました。',
  },
  {
    id: 'n-clockwork',
    date: '2026-12-05',
    tag: '新キャラ',
    title: 'からくり使いの仲間が加わりました',
    body: '使い魔を強くするネジ（R）と、からくり騎士を呼び、全部の使い魔に一斉射撃させるマリオネッタ（SSR）が召喚に加わりました。',
  },
  {
    id: 'n-welcome',
    date: '2026-12-01',
    tag: 'お知らせ',
    title: 'アーチクロニクルへようこそ',
    body: '弓と魔法で魔物を討つ、ターン制の冒険へようこそ。\nまずはストーリーから始めましょう。メールに冒険の支度金が届いています。',
  },
];

export const MAIL: MailDef[] = [
  {
    id: 'm-menu-open',
    date: '2026-12-06',
    from: '運営',
    title: '新しいメニューの記念',
    body: 'メニューが新しくなった記念のプレゼントです。召喚に使ってください。',
    gift: { gems: 300 },
    until: '2027-01-31',
  },
  {
    id: 'm-welcome',
    date: '2026-12-01',
    from: '運営',
    title: '冒険の支度金',
    body: 'ようこそ、冒険者さん。旅の支度に役立ててください。',
    gift: { gems: 500, coins: 3000 },
  },
];
