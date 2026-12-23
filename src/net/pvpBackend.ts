/**
 * 対戦（プレイヤーどうしの3対3・非同期）の通信。DECISIONS 352。
 * 本番は Firebase（匿名ログイン＋Firestore）を REST で呼ぶ（SDK を入れず、通信の中身を小さく保つ）。
 * 設定（VITE_FIREBASE_API_KEY・VITE_FIREBASE_PROJECT_ID）が無いときは null になり、対戦は今までどおりAIの相手だけになる。
 * 届いたデータは meta/pvp.ts の sanitize を必ず通す（他人のデータは信用しない）。
 */
import { PVP } from '../data/pvp';
import { TANK_LIST } from '../data/tanks';
import { initialStars } from '../meta/collection';
import { sanitizeDefense, sanitizeLog } from '../meta/pvp';
import type { Defense, DefenseLog, RemoteDefense } from '../meta/pvp';

export interface PvpBackend {
  /** 自分の uid（ログインしていなければログインしてから） */
  uid(): Promise<string>;
  /** 守りの編成を置く（上書き） */
  putDefense(d: Defense): Promise<void>;
  /** ポイントの近い守りを集める */
  findDefenses(lo: number, hi: number, limit: number, descending?: boolean): Promise<RemoteDefense[]>;
  /** 相手の守りに挑んだ結果を残す */
  reportAttack(defenderUid: string, attackerName: string, attackerWon: boolean): Promise<void>;
  /** 自分の守りの記録（since より後） */
  myLogs(since: number, limit: number): Promise<DefenseLog[]>;
  /** 対戦のデータを消す：自分の守り・守りの記録・匿名のアカウントをサーバーから消し、端末のログイン情報も忘れる（DECISIONS 494） */
  erase(): Promise<void>;
}

/* ───────── Firestore の値の形 ───────── */
type FsValue = { stringValue: string } | { integerValue: string } | { doubleValue: number } | { booleanValue: boolean } | { timestampValue: string } | { nullValue: null };
type FsFields = Record<string, FsValue>;
const fs = {
  str: (s: string): FsValue => ({ stringValue: s }),
  int: (n: number): FsValue => ({ integerValue: String(Math.floor(n)) }),
  bool: (b: boolean): FsValue => ({ booleanValue: b }),
  time: (ms: number): FsValue => ({ timestampValue: new Date(ms).toISOString() }),
};
function read(v: unknown): unknown {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  if ('stringValue' in o) return o.stringValue;
  if ('integerValue' in o) return Number(o.integerValue);
  if ('doubleValue' in o) return o.doubleValue;
  if ('booleanValue' in o) return o.booleanValue;
  if ('timestampValue' in o) return Date.parse(String(o.timestampValue));
  return undefined;
}

/** 守りの文書の形：中身は JSON の文字列（data）＋ 検索用のポイント */
export function defenseToFields(d: Defense): FsFields {
  return { data: fs.str(JSON.stringify(d)), points: fs.int(d.points), power: fs.int(d.power), name: fs.str(d.name) };
}
export function defenseFromDoc(doc: { name?: string; fields?: FsFields }): RemoteDefense | null {
  const uid = doc.name?.split('/').pop();
  const data = read(doc.fields?.data);
  if (!uid || typeof data !== 'string' || data.length > 16000) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(data);
  } catch {
    return null;
  }
  const d = sanitizeDefense(parsed);
  return d ? { ...d, uid } : null;
}
export function logFromDoc(doc: { name?: string; fields?: FsFields }): DefenseLog | null {
  const f = doc.fields ?? {};
  return sanitizeLog({ id: doc.name?.split('/').pop(), attacker: read(f.attacker), attackerName: read(f.attackerName), attackerWon: read(f.attackerWon), at: read(f.at) });
}

/* ───────── Firebase（REST） ───────── */
export interface FirebaseConfig {
  apiKey: string;
  projectId: string;
}
type Fetch = (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;
interface Auth {
  uid: string;
  idToken: string;
  refreshToken: string;
  /** idToken の期限（ミリ秒） */
  exp: number;
}
const AUTH_KEY = 'archchronicle.pvp.auth';

export class FirebaseBackend implements PvpBackend {
  private auth: Auth | null = null;
  private pending: Promise<Auth> | null = null;
  constructor(
    private cfg: FirebaseConfig,
    private http: Fetch = (u, i) => fetch(u, i),
    private store: { get(k: string): string | null; set(k: string, v: string): void } = localStore,
    private now: () => number = () => Date.now(),
  ) {}

  private get docs(): string {
    return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(this.cfg.projectId)}/databases/(default)/documents`;
  }

  private async call(url: string, method: string, body?: unknown, token?: string): Promise<unknown> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await this.http(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    if (!res.ok) {
      // 理由（USER_NOT_FOUND など）が読めれば文に入れる。アカウント削除で「もう無い」と見分けるため（DECISIONS 683）
      let reason = '';
      try {
        const m = ((await res.json()) as { error?: { message?: unknown } } | null)?.error?.message;
        if (typeof m === 'string') reason = ' ' + m.slice(0, 80);
      } catch {
        /* 本文なし */
      }
      throw new Error(`pvp ${method} ${res.status}${reason}`);
    }
    return res.json();
  }

  /** 匿名ログイン（初回）または、期限が近ければトークンの更新 */
  private async session(): Promise<Auth> {
    if (this.auth && this.auth.exp - 60000 > this.now()) return this.auth;
    this.pending ??= this.login().finally(() => (this.pending = null));
    return this.pending;
  }
  private async login(): Promise<Auth> {
    const saved = this.auth ?? loadAuth(this.store);
    const key = encodeURIComponent(this.cfg.apiKey);
    let a: Auth;
    if (saved?.refreshToken) {
      const r = (await this.call(`https://securetoken.googleapis.com/v1/token?key=${key}`, 'POST', { grant_type: 'refresh_token', refresh_token: saved.refreshToken })) as Record<string, string>;
      a = { uid: r.user_id, idToken: r.id_token, refreshToken: r.refresh_token, exp: this.now() + Number(r.expires_in ?? 3600) * 1000 };
    } else {
      const r = (await this.call(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${key}`, 'POST', { returnSecureToken: true })) as Record<string, string>;
      a = { uid: r.localId, idToken: r.idToken, refreshToken: r.refreshToken, exp: this.now() + Number(r.expiresIn ?? 3600) * 1000 };
    }
    if (!a.uid || !a.idToken) throw new Error('pvp login');
    this.auth = a;
    this.store.set(AUTH_KEY, JSON.stringify({ uid: a.uid, refreshToken: a.refreshToken }));
    return a;
  }

  async uid(): Promise<string> {
    return (await this.session()).uid;
  }

  async putDefense(d: Defense): Promise<void> {
    const a = await this.session();
    const fields = defenseToFields(d);
    // updatedAt はサーバーの時刻で（ルールで request.time と比べる）
    await this.call(`${this.docs}:commit`, 'POST', {
      writes: [
        { update: { name: `projects/${this.cfg.projectId}/databases/(default)/documents/defenses/${a.uid}`, fields }, updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }] },
      ],
    }, a.idToken);
  }

  async findDefenses(lo: number, hi: number, limit: number, descending = false): Promise<RemoteDefense[]> {
    const a = await this.session();
    const rows = (await this.call(`${this.docs}:runQuery`, 'POST', {
      structuredQuery: {
        from: [{ collectionId: 'defenses' }],
        where: {
          compositeFilter: {
            op: 'AND',
            filters: [
              { fieldFilter: { field: { fieldPath: 'points' }, op: 'GREATER_THAN_OR_EQUAL', value: fs.int(lo) } },
              { fieldFilter: { field: { fieldPath: 'points' }, op: 'LESS_THAN_OR_EQUAL', value: fs.int(hi) } },
            ],
          },
        },
        orderBy: [{ field: { fieldPath: 'points' }, direction: descending ? 'DESCENDING' : 'ASCENDING' }],
        limit,
      },
    }, a.idToken)) as { document?: { name?: string; fields?: FsFields } }[];
    return (Array.isArray(rows) ? rows : []).map((r) => (r.document ? defenseFromDoc(r.document) : null)).filter((d): d is RemoteDefense => !!d);
  }

  async reportAttack(defenderUid: string, attackerName: string, attackerWon: boolean): Promise<void> {
    const a = await this.session();
    if (!/^[A-Za-z0-9]{1,128}$/.test(defenderUid) || defenderUid === a.uid) return;
    await this.call(`${this.docs}/defenses/${defenderUid}/logs`, 'POST', {
      fields: { attacker: fs.str(a.uid), attackerName: fs.str(attackerName), attackerWon: fs.bool(attackerWon), at: fs.time(this.now()) },
    }, a.idToken);
  }

  async myLogs(since: number, limit: number): Promise<DefenseLog[]> {
    const a = await this.session();
    const rows = (await this.call(`${this.docs}/defenses/${a.uid}:runQuery`, 'POST', {
      structuredQuery: {
        from: [{ collectionId: 'logs' }],
        where: { fieldFilter: { field: { fieldPath: 'at' }, op: 'GREATER_THAN', value: fs.time(since) } },
        orderBy: [{ field: { fieldPath: 'at' }, direction: 'DESCENDING' }],
        limit,
      },
    }, a.idToken)) as { document?: { name?: string; fields?: FsFields } }[];
    return (Array.isArray(rows) ? rows : []).map((r) => (r.document ? logFromDoc(r.document) : null)).filter((l): l is DefenseLog => !!l);
  }

  async erase(): Promise<void> {
    // 一度もログインしていなければ、サーバーには何も無い
    if (!this.auth && !loadAuth(this.store)) return;
    let a: Auth;
    try {
      a = await this.session();
    } catch (e) {
      // 前の削除でアカウントまで消えていた（やり直し）：端末のログイン情報を忘れて終わり
      if (!errorHas(e, 'USER_NOT_FOUND')) throw e;
      this.forget();
      return;
    }
    // 守りの記録（持ち主だけが消せる）→ 守り → 匿名のアカウント の順に消す
    for (let round = 0; round < 10; round++) {
      const rows = (await this.call(`${this.docs}/defenses/${a.uid}:runQuery`, 'POST', {
        structuredQuery: { from: [{ collectionId: 'logs' }], select: { fields: [] }, limit: 200 },
      }, a.idToken)) as { document?: { name?: string } }[];
      const names = (Array.isArray(rows) ? rows : []).map((r) => r.document?.name).filter((n): n is string => !!n);
      if (!names.length) break;
      await this.call(`${this.docs}:commit`, 'POST', { writes: names.map((n) => ({ delete: n })) }, a.idToken);
      if (names.length < 200) break;
    }
    await this.call(`${this.docs}/defenses/${a.uid}`, 'DELETE', undefined, a.idToken);
    try {
      await this.call(`https://identitytoolkit.googleapis.com/v1/accounts:delete?key=${encodeURIComponent(this.cfg.apiKey)}`, 'POST', { idToken: a.idToken });
    } catch (e) {
      // 匿名ログインが古いと、アカウントの削除だけ「ログインし直し」を求められる（匿名は再認証できない）。
      // 守りと記録はもう消えていて、残るのは中身の無い匿名ID。端末から忘れて二度と使わない（DECISIONS 683。運営メールと同じ扱い）
      if (!errorHas(e, 'CREDENTIAL_TOO_OLD_LOGIN_AGAIN') && !errorHas(e, 'USER_NOT_FOUND')) throw e;
    }
    this.forget();
  }
  private forget(): void {
    this.auth = null;
    this.store.set(AUTH_KEY, '');
  }
}

const errorHas = (e: unknown, code: string) => e instanceof Error && e.message.includes(code);
const localStore = {
  get(k: string): string | null {
    try {
      return globalThis.localStorage?.getItem(k) ?? null;
    } catch {
      return null;
    }
  },
  set(k: string, v: string): void {
    try {
      globalThis.localStorage?.setItem(k, v);
    } catch {
      /* 保存できない端末では毎回ログインし直す */
    }
  },
};
function loadAuth(store: { get(k: string): string | null }): Pick<Auth, 'uid' | 'refreshToken'> | null {
  try {
    const r = JSON.parse(store.get(AUTH_KEY) ?? 'null') as { uid?: unknown; refreshToken?: unknown } | null;
    return r && typeof r.uid === 'string' && typeof r.refreshToken === 'string' ? { uid: r.uid, refreshToken: r.refreshToken } : null;
  } catch {
    return null;
  }
}

/* ───────── 試験・オフライン用（端末の中だけ） ───────── */
export class MemoryBackend implements PvpBackend {
  defenses = new Map<string, Defense>();
  logs = new Map<string, DefenseLog[]>();
  private n = 0;
  constructor(public me = 'me', private now: () => number = () => Date.now()) {}
  async uid() {
    return this.me;
  }
  async putDefense(d: Defense) {
    this.defenses.set(this.me, JSON.parse(JSON.stringify(d)));
  }
  async findDefenses(lo: number, hi: number, limit: number, descending = false) {
    return [...this.defenses.entries()]
      .filter(([, d]) => d.points >= lo && d.points <= hi)
      .sort(([, a], [, b]) => descending ? b.points - a.points : a.points - b.points)
      .slice(0, limit)
      .map(([uid, d]) => {
        const s = sanitizeDefense(d);
        return s ? { ...s, uid } : null;
      })
      .filter((d): d is RemoteDefense => !!d);
  }
  async reportAttack(defenderUid: string, attackerName: string, attackerWon: boolean) {
    if (defenderUid === this.me) return;
    const l = this.logs.get(defenderUid) ?? [];
    l.push({ id: `l${++this.n}`, attacker: this.me, attackerName, attackerWon, at: this.now() });
    this.logs.set(defenderUid, l);
  }
  async myLogs(since: number, limit: number) {
    return (this.logs.get(this.me) ?? []).filter((l) => l.at > since).slice(-limit).reverse();
  }
  async erase() {
    this.defenses.delete(this.me);
    this.logs.delete(this.me);
  }
}

/** 試し用の他のプレイヤー（?pvp=memory のときだけ。サーバー無しで画面と流れを確かめる） */
export function demoDefenses(n = 6): Defense[] {
  const ids = TANK_LIST.filter((t) => !t.monster && !t.boss && !t.retired).map((t) => t.id);
  const out: Defense[] = [];
  for (let i = 0; i < n; i++) {
    const heroes = [0, 1, 2].map((k) => {
      const id = ids[(i * 7 + k * 3) % ids.length];
      return { tankId: id, level: 1 + ((i * 9) % 30), stars: initialStars(id), skills: {}, gear: [] };
    });
    const d = sanitizeDefense({ v: 1, name: PVP.nameA[i % PVP.nameA.length] + PVP.nameB[(i * 5) % PVP.nameB.length], points: (i * 37) % 200, power: 0, heroes });
    if (d) out.push(d);
  }
  return out;
}

let backend: PvpBackend | null | undefined;
/** 使う通信先（設定が無ければ null）。試験では setPvpBackend で差し替える */
export function pvpBackend(): PvpBackend | null {
  if (backend === undefined && typeof location !== 'undefined' && new URLSearchParams(location.search).get('pvp') === 'memory') {
    const m = new MemoryBackend('me');
    demoDefenses().forEach((d, i) => m.defenses.set(`demo${i}`, d));
    backend = m;
    (globalThis as unknown as { __pvp?: MemoryBackend }).__pvp = m;
  }
  if (backend === undefined) {
    const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
    const apiKey = env.VITE_FIREBASE_API_KEY;
    const projectId = env.VITE_FIREBASE_PROJECT_ID;
    backend = apiKey && projectId ? new FirebaseBackend({ apiKey, projectId }) : null;
  }
  return backend;
}
export function setPvpBackend(b: PvpBackend | null): void {
  backend = b;
}
