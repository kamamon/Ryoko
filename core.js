/* Ryoko core — 小道具・日付・暗号・保存先・同期 */
(() => {
'use strict';
const R = (window.R = {});

/* ---------- 小道具 ---------- */
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch (e) { /* noop */ } },
};

/** DOM を作る。文字列は必ずテキストとして入る(HTMLとして解釈しない) */
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'style' && typeof v === 'object') for (const [sk, sv] of Object.entries(v)) { if (sk.startsWith('--')) el.style.setProperty(sk, sv); else el.style[sk] = sv; }
    else if (k === 'data') for (const [dk, dv] of Object.entries(v)) { if (dv != null) el.dataset[dk] = dv; }
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  const add = (c) => {
    if (c == null || c === false) return;
    if (Array.isArray(c)) c.forEach(add);
    else el.append(c.nodeType ? c : document.createTextNode(String(c)));
  };
  kids.forEach(add);
  return el;
}

const ALPHA = 'abcdefghijkmnpqrstuvwxyz23456789'; // 32文字(l と o と 0 と 1 は入れない)
function rid(n = 12) {
  const a = crypto.getRandomValues(new Uint8Array(n));
  let s = '';
  for (const v of a) s += ALPHA[v & 31];
  return s;
}
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* ---------- 日付(現地の時計のまま扱う。タイムゾーン変換はしない) ---------- */
const DAY = 1440;
const WD = ['日', '月', '火', '水', '木', '金', '土'];
const pad = (n) => String(n).padStart(2, '0');
function dateToDay(s) { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return Math.floor(Date.UTC(y, m - 1, d) / 86400000); }
function dayToDate(n) { const d = new Date(n * 86400000); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; }
function dtToMin(s) {
  const day = dateToDay(s);
  if (String(s).length <= 10) return day * DAY;
  const [hh, mm] = String(s).slice(11).split(':').map(Number);
  return day * DAY + (hh || 0) * 60 + (mm || 0);
}
function minToDt(m) { const day = Math.floor(m / DAY); const r = m - day * DAY; return `${dayToDate(day)}T${pad(Math.floor(r / 60))}:${pad(r % 60)}`; }
function dayParts(n) { const d = new Date(n * 86400000); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), w: d.getUTCDay() }; }
function fmtDay(n, withW = true) { const p = dayParts(n); return `${p.m}/${p.d}` + (withW ? `(${WD[p.w]})` : ''); }
function fmtClock(minOfDay) { return `${Math.floor(minOfDay / 60)}:${pad(minOfDay % 60)}`; }
/** [sm, em) を人が読む形に。em がちょうど0時なら前日の 24:00 と書く */
function fmtSpan(sm, em, allDay) {
  const d0 = Math.floor(sm / DAY);
  if (allDay) { const d1 = Math.floor((em - 1) / DAY); return d0 === d1 ? `${fmtDay(d0)} 終日` : `${fmtDay(d0)}〜${fmtDay(d1)}`; }
  let d1 = Math.floor(em / DAY), t1 = em - d1 * DAY;
  if (t1 === 0 && d1 > d0) { d1 -= 1; t1 = DAY; }
  const a = `${fmtDay(d0)} ${fmtClock(sm - d0 * DAY)}`;
  return d0 === d1 ? `${a}〜${fmtClock(t1)}` : `${a}〜${fmtDay(d1)} ${fmtClock(t1)}`;
}
function nowMin() { const n = new Date(); return Math.floor(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate(), n.getHours(), n.getMinutes()) / 60000); }
function todayStr() { return dayToDate(Math.floor(nowMin() / DAY)); }
function fmtStamp(ms) { if (!ms) return ''; const d = new Date(ms); return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${pad(d.getMinutes())}`; }
/** 予定の範囲を分に。終日は s〜e の日付(両端ふくむ) */
function barRange(b) {
  if (b.allDay) { const a = dateToDay(b.s), z = dateToDay(b.e || b.s); return { sm: a * DAY, em: (Math.max(a, z) + 1) * DAY }; }
  const sm = dtToMin(b.s); let em = dtToMin(b.e);
  if (!(em > sm)) em = sm + 60;
  return { sm, em };
}

/* ---------- 種類 ---------- */
const CATS = [
  { id: 'move', label: '移動' },
  { id: 'meal', label: '食事' },
  { id: 'stay', label: '宿泊' },
  { id: 'play', label: '観光・遊び' },
  { id: 'etc', label: 'その他' },
  { id: 'ng', label: '都合が悪い' },
];
const catOf = (id) => CATS.find((c) => c.id === id) || CATS[4];
const TOPICS = ['宿', '交通', '集合', 'お金', '持ち物', 'その他'];
const MEMBER_COLORS = ['#1f7a5c', '#c9972b', '#cf3a2e', '#2b62c4', '#7b4bb3', '#d0721f', '#1a8f9a', '#b03a75', '#5c6770', '#8a6a3c'];

/* ---------- 暗号(合言葉から鍵を作り、端末の中で暗号化する) ---------- */
const te = new TextEncoder(), td = new TextDecoder();
const ITER = 150000;
const b64u = {
  enc(buf) { const b = new Uint8Array(buf); let s = ''; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); },
  dec(str) { const s = atob(String(str).replace(/-/g, '+').replace(/_/g, '/')); const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; },
};
const normPw = (pw) => String(pw).normalize('NFKC').trim();
async function deriveMaster(pw, salt, iter) {
  const k = await crypto.subtle.importKey('raw', te.encode(normPw(pw)), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, k, 256));
}
async function keysFromMaster(master) {
  const hk = await crypto.subtle.importKey('raw', master, 'HKDF', false, ['deriveBits', 'deriveKey']);
  const none = new Uint8Array(0);
  const key = await crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: none, info: te.encode('ryoko/enc/v1') }, hk, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const ab = new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: none, info: te.encode('ryoko/access/v1') }, hk, 208));
  let access = '';
  for (const v of ab) access += ALPHA[v & 31];
  // 写真は大きいので、いつも読みこむ場所(access)とは別の場所(blobs)に置く
  const bb = new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: none, info: te.encode('ryoko/blob/v1') }, hk, 208));
  let blobs = '';
  for (const v of bb) blobs += ALPHA[v & 31];
  return { key, access, blobs };
}
async function seal(keys, path, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: te.encode(path) }, keys.key, te.encode(JSON.stringify(obj)));
  return '1.' + b64u.enc(iv) + '.' + b64u.enc(ct);
}
async function unseal(keys, path, str) {
  try {
    const [v, iv, ct] = String(str).split('.');
    if (v !== '1' || !iv || !ct) return null;
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64u.dec(iv), additionalData: te.encode(path) }, keys.key, b64u.dec(ct));
    return JSON.parse(td.decode(pt));
  } catch (e) { return null; }
}

/** 写真などのバイト列を暗号化して文字列にする */
async function sealBytes(keys, path, buf) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: te.encode(path) }, keys.key, buf);
  return '1.' + b64u.enc(iv) + '.' + b64u.enc(ct);
}
async function unsealBytes(keys, path, str) {
  try {
    const [v, iv, ct] = String(str).split('.');
    if (v !== '1' || !iv || !ct) return null;
    return await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64u.dec(iv), additionalData: te.encode(path) }, keys.key, b64u.dec(ct));
  } catch (e) { return null; }
}

/* ---------- 木の操作 ---------- */
function getSegs(tree, segs) { let n = tree; for (const s of segs) { if (n == null || typeof n !== 'object') return null; n = n[s]; } return n === undefined ? null : n; }
function setSegs(tree, segs, val) {
  if (!segs.length) return;
  const chain = [];
  let n = tree;
  for (let i = 0; i < segs.length - 1; i++) {
    const s = segs[i];
    if (n[s] == null || typeof n[s] !== 'object') { if (val == null) return; n[s] = {}; }
    chain.push([n, s]);
    n = n[s];
  }
  const last = segs[segs.length - 1];
  if (val == null) {
    delete n[last];
    for (let i = chain.length - 1; i >= 0; i--) { const [p, s] = chain[i]; if (Object.keys(p[s]).length === 0) delete p[s]; else break; }
  } else n[last] = val;
}
const segsOf = (path) => String(path).split('/').filter(Boolean);

/* ---------- 保存先 1: Firebase Realtime Database (REST) ---------- */
class HttpError extends Error { constructor(status, body) { super('HTTP ' + status); this.status = status; this.body = body; } }
class RemoteDB {
  constructor(base) { this.base = base.replace(/\/+$/, ''); this.kind = 'remote'; }
  u(path, q = '') { return `${this.base}/${path}.json${q}`; }
  async req(method, path, body, q, ms = 15000) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), ms);
    try {
      const r = await fetch(this.u(path, q), { method, body: body === undefined ? undefined : JSON.stringify(body), cache: 'no-store', signal: ctl.signal });
      if (!r.ok) throw new HttpError(r.status, await r.text().catch(() => ''));
      if (r.status === 204) return null;
      return await r.json();
    } finally { clearTimeout(timer); }
  }
  get(path, q) { return this.req('GET', path, undefined, q); }
  put(path, val) { return this.req('PUT', path, val); }
  del(path) { return this.req('DELETE', path); }
  /** 変更を受け取り続ける。つながらないときは数秒おきの読み直しに切り替える */
  listen(path, onData, onState) {
    let es = null, closed = false, pollTimer = null;
    const poll = async () => {
      try { const data = await this.get(path); if (closed) return; onData('put', { path: '/', data }); onState('live'); }
      catch (e) { if (!closed) onState(e.status === 401 || e.status === 403 ? 'denied' : 'down'); }
    };
    const startPoll = () => { if (pollTimer || closed) return; pollTimer = setInterval(() => { if (!document.hidden) poll(); }, 8000); poll(); };
    const stopPoll = () => { clearInterval(pollTimer); pollTimer = null; };
    const open = () => {
      if (closed) return;
      if (!('EventSource' in window)) { startPoll(); return; }
      try { es = new EventSource(this.u(path)); } catch (e) { startPoll(); return; }
      es.addEventListener('put', (e) => { stopPoll(); onState('live'); try { onData('put', JSON.parse(e.data)); } catch (err) { /* noop */ } });
      es.addEventListener('patch', (e) => { try { onData('patch', JSON.parse(e.data)); } catch (err) { /* noop */ } });
      es.addEventListener('cancel', () => onState('denied'));
      es.addEventListener('auth_revoked', () => onState('denied'));
      es.onerror = () => { if (closed) return; onState('down'); if (es.readyState === 2) { es = null; startPoll(); } };
    };
    open();
    return {
      close() { closed = true; if (es) es.close(); stopPoll(); },
      refresh: poll,
      ensure() { if (closed) return; if (!es || es.readyState === 2) { if (es) es.close(); stopPoll(); open(); } else poll(); },
    };
  }
}

/* ---------- 保存先 2: この端末だけ(お試し用) ---------- */
class LocalDB {
  constructor() {
    this.kind = 'local'; this.key = 'ryoko.localdb'; this.subs = new Set();
    this.bc = ('BroadcastChannel' in window) ? new BroadcastChannel('ryoko-localdb') : null;
    if (this.bc) this.bc.onmessage = () => this.notify(false);
  }
  load() { return LS.get(this.key, {}) || {}; }
  notify(tell = true) { for (const fn of this.subs) fn(); if (tell && this.bc) this.bc.postMessage(1); }
  async get(path) { return getSegs(this.load(), segsOf(path)); }
  async put(path, val) { const t = this.load(); setSegs(t, segsOf(path), val); if (!LS.set(this.key, t)) throw new Error('storage'); this.notify(); return val; }
  async del(path) { return this.put(path, null); }
  listen(path, onData, onState) {
    const send = () => onData('put', { path: '/', data: getSegs(this.load(), segsOf(path)) });
    this.subs.add(send);
    Promise.resolve().then(() => { onState('local'); send(); });
    return { close: () => this.subs.delete(send), refresh: send, ensure: send };
  }
}
const localDB = new LocalDB();
const openDB = (db) => (db === 'local' ? localDB : new RemoteDB(db));

/** 貼られたURLを共有先として使える形に整える。使えないものは null */
function cleanDbUrl(s) {
  s = String(s || '').trim().replace(/\.json$/, '').replace(/\/+$/, '');
  if (!s) return null;
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  let u;
  try { u = new URL(s); } catch (e) { return null; }
  const host = u.hostname.toLowerCase();
  if ((host === 'localhost' || host === '127.0.0.1') && u.protocol === 'http:') return u.origin; // 開発用
  if (u.protocol !== 'https:') return null;
  if (!/\.(firebaseio\.com|firebasedatabase\.app)$/.test(host)) return null;
  return 'https://' + host;
}
const configDb = () => cleanDbUrl((window.RYOKO_CONFIG || {}).databaseURL);
const defaultDb = () => configDb() || cleanDbUrl(LS.get('ryoko.db', '')) || null;

/** 共有先がちゃんと使えるか確かめる */
async function testDb(dbUrl) {
  const db = new RemoteDB(dbUrl);
  const probe = `trips/zz-test-${rid(10)}/d/${rid(10)}/ping`;
  try { await db.put(probe, 1); }
  catch (e) {
    if (e.status === 401 || e.status === 403) return { ok: false, why: 'rules' };
    if (e.status === 404) return { ok: false, why: 'nodb' };
    return { ok: false, why: 'net' };
  }
  try { const v = await db.get(probe); await db.del(probe); if (v !== 1) return { ok: false, why: 'net' }; }
  catch (e) { return { ok: false, why: 'rules' }; }
  let open = false;
  try { await db.get('trips', '?shallow=true'); open = true; } catch (e) { open = !(e.status === 401 || e.status === 403); }
  return { ok: true, tooOpen: open };
}

/* ---------- この端末が知っている旅行 ---------- */
const Reg = {
  all() { return (LS.get('ryoko.trips', []) || []).filter((t) => t && t.id); },
  get(id) { return this.all().find((t) => t.id === id) || null; },
  save(entry) { const list = this.all().filter((t) => t.id !== entry.id); list.push(entry); LS.set('ryoko.trips', list); },
  remove(id) { LS.set('ryoko.trips', this.all().filter((t) => t.id !== id)); LS.del('ryoko.cache.' + id); LS.del('ryoko.out.' + id); LS.del('ryoko.view.' + id); LS.del('ryoko.bq.' + id); LS.del('ryoko.bd.' + id); },
};

/** 引き継ぎで受け取ったが、まだ合言葉を入れていない旅行のID */
const Known = {
  all() { const have = new Set(Reg.all().map((t) => t.id)); return (LS.get('ryoko.known', []) || []).filter((id) => /^[a-z0-9]{6,24}$/.test(id) && !have.has(id)); },
  add(ids) { const cur = new Set(LS.get('ryoko.known', []) || []); for (const id of ids) if (/^[a-z0-9]{6,24}$/.test(id) && !Reg.get(id)) cur.add(id); LS.set('ryoko.known', [...cur].slice(-12)); },
  remove(id) { LS.set('ryoko.known', (LS.get('ryoko.known', []) || []).filter((x) => x !== id)); },
};
/** ほかのブラウザやホーム画面のアプリへ持っていく情報(共有先と旅行のID。合言葉は入らない) */
function carryQuery() {
  const parts = [];
  const db = !configDb() && cleanDbUrl(LS.get('ryoko.db', ''));
  if (db) parts.push('db=' + encodeURIComponent(db.replace(/^https:\/\//, '')));
  const ids = Reg.all().filter((t) => t.db !== 'local').map((t) => t.id).concat(Known.all()).slice(0, 10);
  if (ids.length) parts.push('k=' + ids.join('.'));
  return parts.join('&');
}
/** 受け取った引き継ぎ情報を、この端末に取りこむ。何か増えたら true */
function applyCarry(q) {
  let changed = false;
  const db = cleanDbUrl(q.get('db'));
  if (db && !defaultDb()) { LS.set('ryoko.db', db); changed = true; }
  const ids = String(q.get('k') || '').split('.').filter((id) => /^[a-z0-9]{6,24}$/.test(id) && !Reg.get(id));
  if (ids.length) { const before = Known.all().length; Known.add(ids); if (Known.all().length !== before) changed = true; }
  return changed;
}

/** 表紙の写真を、一覧用の短い形にする(「own:写真のID」か「wiki:小さい画像のURL」) */
function coverKey(c) {
  if (!c || typeof c !== 'object') return '';
  if (c.k === 'own' && c.id) return 'own:' + c.id;
  if (c.k === 'wiki' && (c.tw || c.url)) return 'wiki:' + (c.tw || c.url);
  return '';
}
class AppError extends Error { constructor(code) { super(code); this.code = code; } }

async function createTrip({ db, name, start, end, password, myName, extra }) {
  const id = rid(12), mid = rid(8), now = Date.now();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const master = await deriveMaster(password, salt, ITER);
  const keys = await keysFromMaster(master);
  const tree = {
    ok: await seal(keys, 'ok', { v: 1 }),
    info: await seal(keys, 'info', Object.assign({}, extra || {}, { name, start, end, at: now, by: myName })),
    m: { [mid]: await seal(keys, 'm/' + mid, { name: myName, color: 0, order: now, at: now, by: myName }) },
  };
  const store = openDB(db);
  await store.put(`trips/${id}/meta`, { v: 1, salt: b64u.enc(salt), iter: ITER });
  await store.put(`trips/${id}/d/${keys.access}`, tree);
  const ex = extra || {};
  const reg = { id, db, master: b64u.enc(master), me: mid, name, start, end, opened: now, dest: ex.dest || '', paper: ex.paper || '', cv: coverKey(ex.cover), pos: ex.pos == null ? 50 : ex.pos };
  Reg.save(reg);
  return reg;
}

/** 合言葉を確かめる。合っていれば、この端末に覚えさせる前の情報を返す */
async function checkTrip({ db, id, password }) {
  const store = openDB(db);
  const meta = await store.get(`trips/${id}/meta`);
  if (!meta || !meta.salt) throw new AppError('notfound');
  const iter = clamp(Number(meta.iter) || ITER, 10000, 2000000);
  const master = await deriveMaster(password, b64u.dec(meta.salt), iter);
  const keys = await keysFromMaster(master);
  const ok = await store.get(`trips/${id}/d/${keys.access}/ok`);
  if (!ok || !(await unseal(keys, 'ok', ok))) throw new AppError('badpass');
  return { id, db, master: b64u.enc(master) };
}

/** お試しで作った旅行を共有先へ写す */
async function uploadLocalTrip(reg, dbUrl) {
  const keys = await keysFromMaster(b64u.dec(reg.master));
  const meta = await localDB.get(`trips/${reg.id}/meta`);
  const tree = await localDB.get(`trips/${reg.id}/d/${keys.access}`);
  if (!meta || !tree) throw new AppError('notfound');
  const remote = new RemoteDB(dbUrl);
  await remote.put(`trips/${reg.id}/meta`, meta);
  await remote.put(`trips/${reg.id}/d/${keys.access}`, tree);
  const next = Object.assign({}, reg, { db: dbUrl });
  Reg.save(next);
  return next;
}

/* ---------- ひとつの旅行との同期 ---------- */
class Trip {
  constructor(reg) {
    this.reg = reg; this.id = reg.id; this.db = openDB(reg.db);
    this.raw = LS.get('ryoko.cache.' + reg.id, {}) || {};
    this.pending = LS.get('ryoko.out.' + reg.id, {}) || {};
    this.local = {}; this.sealed = {}; this.items = {};
    this.state = { info: null, members: [], bars: [], decisions: [], checks: [], ticks: {}, tickets: [], photos: [] };
    this.conn = reg.db === 'local' ? 'local' : 'connecting';
    this.subs = new Set(); this.cache = new Map(); this.seq = 0; this.chain = Promise.resolve();
    this.ready = false; this.gotRemote = false; this.retry = 0; this.flushing = false; this.stopped = false;
  }
  get base() { return `trips/${this.id}/d/${this.keys.access}`; }
  on(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
  emit() { for (const fn of this.subs) { try { fn(); } catch (e) { console.error(e); } } }
  get pendingCount() { return Object.keys(this.pending).length + Object.keys(this.local).length; }
  me() { return this.state.members.find((m) => m.id === this.reg.me) || null; }
  meName() { const m = this.me(); return m ? m.name : (this.reg.meName || ''); }

  async start() {
    this.keys = await keysFromMaster(b64u.dec(this.reg.master));
    await this.rebuild();
    this.sub = this.db.listen(this.base, (type, ev) => this.onRemote(type, ev), (st) => { if (this.stopped) return; this.conn = st; if (st === 'live' || st === 'local') this.flush(); this.emit(); });
    this._online = () => { if (this.sub) this.sub.ensure(); this.flush(); };
    this._vis = () => { if (!document.hidden) this._online(); };
    window.addEventListener('online', this._online);
    document.addEventListener('visibilitychange', this._vis);
    this.flush();
  }
  stop() {
    this.stopped = true;
    if (this.sub) this.sub.close();
    clearTimeout(this.retryTimer);
    window.removeEventListener('online', this._online);
    document.removeEventListener('visibilitychange', this._vis);
    this.subs.clear();
  }
  onRemote(type, ev) {
    if (!ev || this.stopped) return;
    const segs = segsOf(ev.path || '/');
    if (type === 'put') {
      if (!segs.length) this.raw = (ev.data && typeof ev.data === 'object') ? ev.data : {};
      else setSegs(this.raw, segs, ev.data);
    } else if (ev.data && typeof ev.data === 'object') {
      for (const k of Object.keys(ev.data)) setSegs(this.raw, segs.concat(segsOf(k)), ev.data[k]);
    }
    this.gotRemote = true;
    LS.set('ryoko.cache.' + this.id, this.raw);
    this.rebuild();
  }
  async rebuild() {
    const my = ++this.seq;
    const sealedAtStart = Object.assign({}, this.sealed);
    const flat = {};
    if (typeof this.raw.info === 'string') flat.info = this.raw.info;
    for (const k of ['m', 'b', 'k', 'c', 'x', 't', 'f']) {
      const g = this.raw[k];
      if (g && typeof g === 'object') for (const id of Object.keys(g)) if (typeof g[id] === 'string') flat[k + '/' + id] = g[id];
    }
    for (const [p, v] of Object.entries(this.pending)) { if (v == null) delete flat[p]; else flat[p] = v; }
    const items = {};
    for (const [p, v] of Object.entries(flat)) {
      const ck = p + '|' + v;
      let o = this.cache.get(ck);
      if (o === undefined) { o = await unseal(this.keys, p, v); this.cache.set(ck, o); }
      if (o) items[p] = o;
    }
    if (my !== this.seq) return;
    this.items = items;
    // 暗号化が済んで items に入ったものは、仮置き(local)から外す
    for (const p of Object.keys(this.local)) if (p in sealedAtStart && sealedAtStart[p] === this.local[p]) { delete this.local[p]; if (this.sealed[p] === sealedAtStart[p]) delete this.sealed[p]; }
    this.compose();
    this.ready = true;
    this.emit();
  }
  compose() {
    const all = Object.assign({}, this.items);
    for (const [p, o] of Object.entries(this.local)) { if (o == null) delete all[p]; else all[p] = o; }
    const st = { info: all.info || null, members: [], bars: [], decisions: [], checks: [], ticks: {}, tickets: [], photos: [] };
    for (const [p, o] of Object.entries(all)) {
      const i = p.indexOf('/');
      if (i < 0) continue;
      const row = Object.assign({}, o, { id: p.slice(i + 1) });
      const kind = p.slice(0, i);
      if (kind === 'm') st.members.push(row); else if (kind === 'b') st.bars.push(row); else if (kind === 'k') st.decisions.push(row);
      else if (kind === 'c') st.checks.push(row); else if (kind === 'x') st.ticks[row.id] = row; else if (kind === 't') st.tickets.push(row); else if (kind === 'f') st.photos.push(row);
    }
    st.members.sort((a, b) => (a.order || 0) - (b.order || 0) || String(a.name).localeCompare(String(b.name), 'ja'));
    st.checks.sort((a, b) => (a.order || 0) - (b.order || 0));
    st.tickets.sort((a, b) => String(a.s || '').localeCompare(String(b.s || '')) || (a.made || 0) - (b.made || 0));
    st.photos.sort((a, b) => String(a.t || '').localeCompare(String(b.t || '')) || (a.made || 0) - (b.made || 0));
    this.state = st;
    if (st.info) {
      // 一覧(ホーム)に出すぶんは、端末にも控えておく
      const r = this.reg, i = st.info, cv = coverKey(i.cover);
      if (r.name !== i.name || r.start !== i.start || r.end !== i.end || (r.dest || '') !== (i.dest || '') || (r.paper || '') !== (i.paper || '') || (r.cv || '') !== cv || (r.pos == null ? 50 : r.pos) !== (i.pos == null ? 50 : i.pos)) {
        r.name = i.name; r.start = i.start; r.end = i.end; r.dest = i.dest || ''; r.paper = i.paper || ''; r.cv = cv; r.pos = i.pos == null ? 50 : i.pos; Reg.save(r);
      }
    }
  }
  /** 書きこむ。画面にはすぐ出して、暗号化と送信はうしろで進める */
  put(kind, obj) {
    const path = kind === 'info' ? 'info' : kind + '/' + obj.id;
    const rec = Object.assign({}, obj, { at: Date.now(), by: this.meName() });
    delete rec.id;
    this.local[path] = rec;
    this.compose(); this.emit();
    this.chain = this.chain.then(async () => {
      const rawv = await seal(this.keys, path, rec);
      this.cache.set(path + '|' + rawv, rec);
      this.pending[path] = rawv; this.sealed[path] = rec;
      LS.set('ryoko.out.' + this.id, this.pending);
      await this.rebuild();
      this.flush();
    }).catch((e) => console.error(e));
    return Object.assign({}, rec, { id: obj.id });
  }
  remove(kind, id) {
    const path = kind + '/' + id;
    this.local[path] = null;
    this.compose(); this.emit();
    this.chain = this.chain.then(async () => {
      this.pending[path] = null; this.sealed[path] = null;
      LS.set('ryoko.out.' + this.id, this.pending);
      await this.rebuild();
      this.flush();
    }).catch((e) => console.error(e));
  }
  async flush() {
    if (this.flushing || this.stopped || !this.keys) return;
    this.flushing = true;
    try {
      for (;;) {
        const paths = Object.keys(this.pending);
        if (!paths.length) break;
        const p = paths[0], v = this.pending[p];
        try {
          if (v == null) await this.db.del(`${this.base}/${p}`); else await this.db.put(`${this.base}/${p}`, v);
        } catch (e) {
          this.sendError = (e && (e.status === 401 || e.status === 403)) ? 'denied' : 'down';
          this.retry = Math.min(this.retry + 1, 6);
          clearTimeout(this.retryTimer);
          this.retryTimer = setTimeout(() => this.flush(), 2000 * this.retry);
          this.emit();
          return;
        }
        setSegs(this.raw, segsOf(p), v);
        if (this.pending[p] === v) delete this.pending[p];
        LS.set('ryoko.cache.' + this.id, this.raw);
        LS.set('ryoko.out.' + this.id, this.pending);
      }
      this.retry = 0; this.sendError = null;
      this.emit();
    } finally { this.flushing = false; }
  }
  /** 画面に出す同期の状態 */
  status() {
    const n = Object.keys(this.pending).length;
    if (this.conn === 'local') return { code: 'local', text: 'この端末だけ' };
    if (this.conn === 'denied' || this.sendError === 'denied') return { code: 'bad', text: '共有先に入れません' };
    if (this.conn === 'down' || this.sendError === 'down') return { code: 'off', text: n ? `オフライン・未送信${n}件` : 'オフライン' };
    if (n) return { code: 'busy', text: '送信中' };
    if (this.conn === 'connecting') return { code: 'busy', text: '接続中' };
    return { code: 'ok', text: '共有中' };
  }
}

Object.assign(R, {
  LS, h, rid, clamp, DAY, WD, pad, dateToDay, dayToDate, dtToMin, minToDt, dayParts, fmtDay, fmtClock, fmtSpan, nowMin, todayStr, fmtStamp, barRange,
  CATS, catOf, TOPICS, MEMBER_COLORS, b64u, keysFromMaster, sealBytes, unsealBytes, coverKey, cleanDbUrl, configDb, defaultDb, testDb, openDB, localDB,
  Reg, Known, carryQuery, applyCarry, AppError, createTrip, checkTrip, uploadLocalTrip, Trip,
});
})();
