/* Ryoko media — 写真の置き場、写真の縮小、行き先の写真さがし、思い出のPDF */
(() => {
'use strict';
const R = window.R;
const { LS } = R;

/* ---------- しおりの紙の色 ---------- */
const PAPERS = [
  { id: 'sora', label: 'そら', cover: '#cfe9f7', deep: '#1f6fa8', tape: '#ffd84d' },
  { id: 'wakakusa', label: 'わかくさ', cover: '#dbeec4', deep: '#3f7d2c', tape: '#ff9f6e' },
  { id: 'momo', label: 'もも', cover: '#fbdbe2', deep: '#c2436a', tape: '#7fd0c8' },
  { id: 'lemon', label: 'レモン', cover: '#fdefae', deep: '#a66300', tape: '#6db6f2' },
  { id: 'fuji', label: 'ふじ', cover: '#e3dcf6', deep: '#6247b8', tape: '#ffd84d' },
];
const paperOf = (id) => PAPERS.find((p) => p.id === id) || PAPERS[0];

/* ---------- 端末の中の写真置き場(IndexedDB)。使えない端末では、開いている間だけ覚えておく ---------- */
const Store = {
  p: null, mem: new Map(), off: false,
  open() {
    if (!this.p) this.p = new Promise((res, rej) => {
      let rq;
      try { rq = indexedDB.open('ryoko-media', 1); } catch (e) { rej(e); return; }
      rq.onupgradeneeded = () => { rq.result.createObjectStore('blobs'); };
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => rej(rq.error || new Error('idb'));
      rq.onblocked = () => rej(new Error('idb'));
    });
    return this.p;
  },
  async tx(mode, fn) {
    const db = await this.open();
    return new Promise((res, rej) => {
      const t = db.transaction('blobs', mode), rq = fn(t.objectStore('blobs'));
      t.oncomplete = () => res(rq ? rq.result : undefined);
      t.onerror = t.onabort = () => rej(t.error || new Error('idb'));
    });
  },
  async run(mode, fn, fallback) {
    if (this.off) return fallback();
    // 置き場そのものが開けない端末(古いプライベートモードなど)だけ、メモリに切り替える
    try { await this.open(); } catch (e) { this.off = true; return fallback(); }
    return this.tx(mode, fn);
  },
  get(key) { return this.run('readonly', (s) => s.get(key), () => this.mem.get(key)); },
  put(key, val) { return this.run('readwrite', (s) => s.put(val, key), () => { this.mem.set(key, val); }); },
  del(key) { return this.run('readwrite', (s) => s.delete(key), () => { this.mem.delete(key); }); },
  keys(prefix) { return this.run('readonly', (s) => s.getAllKeys(IDBKeyRange.bound(prefix, prefix + '\uffff')), () => [...this.mem.keys()].filter((k) => k.startsWith(prefix))); },
};

/* ---------- 旅行ごとの写真の出し入れ(Trip に足す) ---------- */
const T = R.Trip.prototype;
const qGet = (name, id) => LS.get(`ryoko.${name}.${id}`, []) || [];
const qSet = (name, id, list) => LS.set(`ryoko.${name}.${id}`, list);

T.blobPath = function (id) { return `trips/${this.id}/d/${this.keys.blobs}/${id}`; };
/** まだ共有先へ送れていない写真の数 */
T.blobQueue = function () { return this.reg.db === 'local' ? 0 : qGet('bq', this.id).length; };

/** 写真を置く。まず端末に入れて、共有先へはうしろで送る */
T.putBlob = async function (id, blob) {
  const buf = await blob.arrayBuffer();
  await Store.put(`${this.id}/${id}`, { buf, type: blob.type || 'image/jpeg' });
  if (this._bp) this._bp.delete(id);
  if (this.reg.db !== 'local') {
    const q = qGet('bq', this.id);
    if (!q.includes(id)) { q.push(id); qSet('bq', this.id, q); }
    qSet('bd', this.id, qGet('bd', this.id).filter((x) => x !== id));
    this.pushBlobs();
  }
};
T.pushBlobs = async function () {
  if (this._pushing || this.stopped || !this.keys || this.reg.db === 'local') return;
  this._pushing = true;
  try {
    for (;;) {
      const dq = qGet('bd', this.id), q = qGet('bq', this.id);
      if (!dq.length && !q.length) break;
      try {
        if (dq.length) {
          await this.db.del(this.blobPath(dq[0]));
          qSet('bd', this.id, qGet('bd', this.id).filter((x) => x !== dq[0]));
          continue;
        }
        const id = q[0], rec = await Store.get(`${this.id}/${id}`);
        if (rec && rec.buf) await this.db.req('PUT', this.blobPath(id), await R.sealBytes(this.keys, 'blob/' + id, rec.buf), '?print=silent', 120000);
        qSet('bq', this.id, qGet('bq', this.id).filter((x) => x !== id));
        this._bretry = 0;
        this.emit();
      } catch (e) {
        if (this.stopped) return;
        this._bretry = Math.min((this._bretry || 0) + 1, 6);
        clearTimeout(this._btimer);
        this._btimer = setTimeout(() => this.pushBlobs(), 3000 * this._bretry);
        this.emit();
        return;
      }
    }
  } finally { this._pushing = false; }
};
/** 写真を取り出す。端末になければ共有先から取ってくる。なければ null */
T.getBlob = function (id) {
  if (!this._bp) this._bp = new Map();
  if (this._bp.has(id)) return this._bp.get(id);
  const p = (async () => {
    const key = `${this.id}/${id}`;
    try { const rec = await Store.get(key); if (rec && rec.buf) return new Blob([rec.buf], { type: rec.type || 'image/jpeg' }); } catch (e) { /* noop */ }
    if (this.reg.db === 'local' || !this.keys) return null;
    let str;
    try { str = await this.db.req('GET', this.blobPath(id), undefined, undefined, 90000); } catch (e) { return null; }
    if (typeof str !== 'string') return null;
    const buf = await R.unsealBytes(this.keys, 'blob/' + id, str);
    if (!buf) return null;
    try { await Store.put(key, { buf, type: 'image/jpeg' }); } catch (e) { /* noop */ }
    return new Blob([buf], { type: 'image/jpeg' });
  })();
  this._bp.set(id, p);
  // まだ届いていなかったときは、少しあとでもう一度ためせるようにする
  p.then((b) => { if (!b) setTimeout(() => { if (this._bp.get(id) === p) this._bp.delete(id); }, 5000); });
  return p;
};
T.blobUrl = async function (id) {
  if (!this._urls) this._urls = new Map();
  if (this._urls.has(id)) return this._urls.get(id);
  const b = await this.getBlob(id);
  if (!b || this.stopped) return null;
  if (!this._urls.has(id)) this._urls.set(id, URL.createObjectURL(b));
  return this._urls.get(id);
};
T.delBlob = async function (id) {
  try { await Store.del(`${this.id}/${id}`); } catch (e) { /* noop */ }
  if (this._urls && this._urls.has(id)) { URL.revokeObjectURL(this._urls.get(id)); this._urls.delete(id); }
  if (this._bp) this._bp.delete(id);
  qSet('bq', this.id, qGet('bq', this.id).filter((x) => x !== id));
  if (this.reg.db !== 'local') { const dq = qGet('bd', this.id); if (!dq.includes(id)) { dq.push(id); qSet('bd', this.id, dq); } this.pushBlobs(); }
};

const start0 = T.start, stop0 = T.stop, status0 = T.status;
T.start = async function () {
  await start0.call(this);
  this._bOnline = () => this.pushBlobs();
  this._bVis = () => { if (!document.hidden) this.pushBlobs(); };
  window.addEventListener('online', this._bOnline);
  document.addEventListener('visibilitychange', this._bVis);
  this.pushBlobs();
};
T.stop = function () {
  stop0.call(this);
  clearTimeout(this._btimer);
  window.removeEventListener('online', this._bOnline);
  document.removeEventListener('visibilitychange', this._bVis);
  if (this._urls) { for (const u of this._urls.values()) URL.revokeObjectURL(u); this._urls.clear(); }
};
T.status = function () {
  const s = status0.call(this), q = this.blobQueue();
  if (!q) return s;
  if (s.code === 'ok' || s.code === 'busy') return { code: 'busy', text: `写真を送信中 あと${q}枚` };
  if (s.code === 'off') return { code: 'off', text: `オフライン・写真${q}枚が未送信` };
  return s;
};

// お試しの旅行を共有に切り替えたら、端末にある写真もぜんぶ送る
const upload0 = R.uploadLocalTrip;
R.uploadLocalTrip = async (reg, dbUrl) => {
  const next = await upload0(reg, dbUrl);
  try { const keys = await Store.keys(reg.id + '/'); qSet('bq', reg.id, keys.map((k) => String(k).slice(reg.id.length + 1))); } catch (e) { /* noop */ }
  return next;
};
// 端末から外したら、端末に控えていた写真も消す
const remove0 = R.Reg.remove;
R.Reg.remove = function (id) {
  remove0.call(this, id);
  Store.keys(id + '/').then((keys) => Promise.all(keys.map((k) => Store.del(k)))).catch(() => {});
};
/** 旅行を開かずに、端末に控えてある写真を出す(一覧の表紙用)。なければ null */
const shelf = new Map();
async function localBlobUrl(tripId, blobId) {
  const key = `${tripId}/${blobId}`;
  if (shelf.has(key)) return shelf.get(key);
  try {
    const rec = await Store.get(key);
    if (!rec || !rec.buf) return null;
    if (!shelf.has(key)) shelf.set(key, URL.createObjectURL(new Blob([rec.buf], { type: rec.type || 'image/jpeg' })));
    return shelf.get(key);
  } catch (e) { return null; }
}

/* ---------- 写真を小さくする ---------- */
function loadImage(src) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => res(im);
    im.onerror = () => rej(new Error('image'));
    im.src = src;
  });
}
/** 1枚の写真から、大きさのちがうJPEGをまとめて作る。sizes: [{ max: 長い辺, q: 画質 }] */
async function shrink(file, sizes) {
  const url = URL.createObjectURL(file);
  try {
    const im = await loadImage(url);
    const w0 = im.naturalWidth, h0 = im.naturalHeight;
    if (!w0 || !h0) throw new Error('image');
    const out = [];
    for (const s of sizes) {
      const k = Math.min(1, s.max / Math.max(w0, h0));
      const w = Math.max(1, Math.round(w0 * k)), h = Math.max(1, Math.round(h0 * k));
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
      g.imageSmoothingQuality = 'high';
      g.drawImage(im, 0, 0, w, h);
      const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', s.q));
      c.width = c.height = 0;
      if (!blob) throw new Error('image');
      out.push({ blob, w, h });
    }
    return out;
  } finally { URL.revokeObjectURL(url); }
}
/** 写真に入っている撮った日時(なければ '')。'YYYY-MM-DDTHH:mm' */
async function exifDate(file) {
  try {
    const v = new DataView(await file.slice(0, 196608).arrayBuffer());
    if (v.getUint16(0) !== 0xFFD8) return '';
    let o = 2;
    while (o + 10 < v.byteLength) {
      const m = v.getUint16(o), len = v.getUint16(o + 2);
      if (m === 0xFFE1 && v.getUint32(o + 4) === 0x45786966) {
        const t = o + 10, le = v.getUint16(t) === 0x4949;
        const u16 = (p) => v.getUint16(p, le), u32 = (p) => v.getUint32(p, le);
        const find = (ifd, tag) => { const n = u16(ifd); for (let i = 0; i < n; i++) { const e = ifd + 2 + i * 12; if (u16(e) === tag) return e; } return 0; };
        const str = (e) => { const cnt = u32(e + 4), off = cnt > 4 ? t + u32(e + 8) : e + 8; let s = ''; for (let i = 0; i < cnt - 1; i++) s += String.fromCharCode(v.getUint8(off + i)); return s; };
        const ifd0 = t + u32(t + 4);
        let s = '';
        const ex = find(ifd0, 0x8769);
        if (ex) { const sub = t + u32(ex + 8); const e = find(sub, 0x9003) || find(sub, 0x9004); if (e) s = str(e); }
        if (!s) { const e = find(ifd0, 0x0132); if (e) s = str(e); }
        const mt = /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d)/.exec(s);
        return mt && mt[1] > '1990' ? `${mt[1]}-${mt[2]}-${mt[3]}T${mt[4]}:${mt[5]}` : '';
      }
      if ((m & 0xFF00) !== 0xFF00 || m === 0xFFDA) break;
      o += 2 + len;
    }
  } catch (e) { /* 読めない写真は、日時なしとして扱う */ }
  return '';
}

/* ---------- 行き先の写真をさがす(ウィキペディアとウィキメディア・コモンズ) ---------- */
const WP = 'https://ja.wikipedia.org/w/api.php', WC = 'https://commons.wikimedia.org/w/api.php';
const WIKI_IMG = /^https:\/\/(upload|thumb)\.wikimedia\.org\/[^\s"'<>]+$/;
const wikiImg = (u) => (WIKI_IMG.test(String(u || '')) ? String(u) : '');
const wikiPage = (u) => (/^https:\/\/commons\.wikimedia\.org\/wiki\/[^\s"'<>]+$/.test(String(u || '')) ? String(u) : '');
async function api(base, params) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 12000);
  try {
    const r = await fetch(base + '?' + new URLSearchParams(Object.assign({ action: 'query', format: 'json', origin: '*' }, params)), { signal: ctl.signal });
    if (!r.ok) throw new Error('http');
    return await r.json();
  } finally { clearTimeout(timer); }
}
const plain = (html) => { try { return (new DOMParser().parseFromString(String(html || ''), 'text/html').body.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60); } catch (e) { return ''; } };
const NOT_PHOTO = /map|flag|locator|location|logo|emblem|symbol|seal of|coat of|icon|diagram|chart|地図|旗|紋章|市章|県章|位置|ロゴ/i;
const II = { prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiurlwidth: '500', iiextmetadatafilter: 'Artist|LicenseShortName', iiextmetadatalanguage: 'ja' };
function candidate(page) {
  const ii = page && page.imageinfo && page.imageinfo[0];
  if (!ii || ii.mime !== 'image/jpeg' || !(ii.width >= 800) || NOT_PHOTO.test(page.title || '')) return null;
  const tw = wikiImg(ii.thumburl), pg = wikiPage(ii.descriptionurl);
  if (!tw || !pg) return null;
  const em = ii.extmetadata || {};
  return { file: page.title, tw, w: ii.width, h: ii.height, page: pg, artist: plain(em.Artist && em.Artist.value), lic: plain(em.LicenseShortName && em.LicenseShortName.value) };
}
/** 地名から写真の候補をさがす。見つからなければ空の配列。つながらなければ例外 */
async function searchPlace(q) {
  q = String(q || '').normalize('NFKC').trim().slice(0, 40);
  if (!q) return [];
  let failed = 0;
  const pagesOf = (r) => Object.values((r && r.query && r.query.pages) || {});
  // 1) 百科事典の記事に使われている代表の写真
  const viaWiki = (async () => {
    const a = await api(WP, { generator: 'search', gsrsearch: q, gsrlimit: '8', gsrnamespace: '0', prop: 'pageimages', piprop: 'name', pilicense: 'free' });
    const names = [...new Set(pagesOf(a).filter((p) => p.pageimage).sort((x, y) => x.index - y.index).map((p) => 'File:' + String(p.pageimage).replace(/_/g, ' ')))];
    if (!names.length) return [];
    const b = await api(WC, Object.assign({ titles: names.join('|') }, II));
    const by = {};
    for (const p of pagesOf(b)) by[p.title] = p;
    return names.map((n) => candidate(by[n])).filter(Boolean);
  })().catch(() => { failed++; return []; });
  // 2) 写真の置き場を地名でさがしたもの
  const viaCommons = (async () => {
    const a = await api(WC, Object.assign({ generator: 'search', gsrsearch: `${q} filetype:bitmap filew:>1200`, gsrnamespace: '6', gsrlimit: '14' }, II));
    return pagesOf(a).sort((x, y) => x.index - y.index).map(candidate).filter(Boolean);
  })().catch(() => { failed++; return []; });
  const [a, b] = await Promise.all([viaWiki, viaCommons]);
  if (failed === 2) throw new Error('net');
  const wide = (c) => c.w >= c.h * 1.15;
  const seen = new Set(), out = [];
  for (const c of a.filter(wide).concat(b.filter(wide), a.filter((c) => !wide(c)), b.filter((c) => !wide(c)))) {
    if (seen.has(c.file)) continue;
    seen.add(c.file); out.push(c);
  }
  return out.slice(0, 12);
}
/** えらんだ候補を、表紙用の大きさで使える形にする */
async function resolvePlace(c) {
  const cover = { k: 'wiki', url: c.tw, tw: c.tw, w: c.w, h: c.h, page: c.page, artist: c.artist, lic: c.lic };
  try {
    const r = await api(WC, { titles: c.file, prop: 'imageinfo', iiprop: 'url|size', iiurlwidth: '1280' });
    const ii = Object.values((r.query && r.query.pages) || {})[0].imageinfo[0];
    const u = wikiImg(ii.thumburl);
    if (u) { cover.url = u; cover.w = ii.thumbwidth || c.w; cover.h = ii.thumbheight || c.h; }
  } catch (e) { /* 大きい画像が取れなければ、小さいほうをそのまま使う */ }
  return cover;
}
/** 旅行の名前から、行き先らしい言葉を拾う(見つからなければ '') */
function guessPlace(name) {
  let s = String(name || '').normalize('NFKC');
  s = s.replace(/(19|20)\d\d年?|\d{1,2}月|\d+泊\d+日|\d+日間?/g, ' ')
    .replace(/年末年始|年末|年始|お正月|正月|夏休み|冬休み|春休み|お盆|GW|ゴールデンウィーク|シルバーウィーク|連休|週末|日帰り|卒業|新婚|家族|社員|慰安|女子|男子|弾丸|ひとり|一人|ふたり|二人|みんなで|みんな|ドライブ/gi, ' ')
    .replace(/旅行|の旅|旅|ツアー|合宿|遠征|帰省|出張|トリップ|trip|travel|しおり|計画|予定/gi, ' ')
    .replace(/[!！?？〜~♪☆★・、。,.\-—_/／()（）「」『』【】[\]]/g, ' ');
  const tok = s.split(/\s+/).map((t) => t.replace(/^(in|to)$/i, '').replace(/^[でへにのと](?=.{2,})/, '').replace(/[へにでの]$/, '')).filter((t) => t.length >= 2);
  return tok[0] || '';
}

/* ---------- 1枚の絵を、A4 1ページのPDFにする ---------- */
function pdfFromJpeg(jpeg, pxW, pxH, title) {
  const te = new TextEncoder();
  const W = 595.28, H = 841.89;
  const parts = [], offs = [];
  let pos = 0;
  const push = (x) => { const b = typeof x === 'string' ? te.encode(x) : x; parts.push(b); pos += b.length; };
  const obj = (n, body) => { offs[n] = pos; push(`${n} 0 obj\n`); body(); push('\nendobj\n'); };
  const hex = (s) => 'FEFF' + [...String(s)].map((ch) => { const c = ch.codePointAt(0); if (c < 0x10000) return c.toString(16).padStart(4, '0'); const v = c - 0x10000; return (0xD800 + (v >> 10)).toString(16) + (0xDC00 + (v & 0x3FF)).toString(16); }).join('').toUpperCase();
  const d = new Date(), p2 = (n) => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}`;
  const tz = -d.getTimezoneOffset(), zone = tz === 0 ? 'Z' : `${tz > 0 ? '+' : '-'}${p2(Math.floor(Math.abs(tz) / 60))}'${p2(Math.abs(tz) % 60)}'`;
  push('%PDF-1.4\n'); push(new Uint8Array([0x25, 0xE2, 0xE3, 0xCF, 0xD3, 0x0A]));
  obj(1, () => push('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => push('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'));
  obj(3, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im0 4 0 R >> /ProcSet [/PDF /ImageC] >> /Contents 5 0 R >>`));
  obj(4, () => { push(`<< /Type /XObject /Subtype /Image /Width ${pxW} /Height ${pxH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`); push(jpeg); push('\nendstream'); });
  const content = `q ${W} 0 0 ${H} 0 0 cm /Im0 Do Q`;
  obj(5, () => push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`));
  obj(6, () => push(`<< /Title <${hex(title || 'Ryoko')}> /Producer (Ryoko) /CreationDate (D:${stamp}${zone}) >>`));
  const xref = pos;
  push('xref\n0 7\n0000000000 65535 f \n');
  for (let n = 1; n <= 6; n++) push(String(offs[n]).padStart(10, '0') + ' 00000 n \n');
  push(`trailer\n<< /Size 7 /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}

/* ---------- 思い出のページを描く ---------- */
const F_HAND = '"Yusei Magic", "Zen Maru Gothic", "Hiragino Maru Gothic ProN", "Hiragino Sans", sans-serif';
const F_BODY = '"Zen Maru Gothic", "Hiragino Maru Gothic ProN", "Hiragino Sans", "Noto Sans JP", sans-serif';
const F_NUM = '"Barlow Condensed", "Zen Maru Gothic", sans-serif';
const INK = '#23314f', INK2 = '#5b6680', STAMP = '#e0452f';

/** 写真を、行ごとに高さをそろえて並べる。ars: 横÷縦。返り値は { x, y, w, h } の配列 */
function layoutRows(ars, W, H, gap, extra) {
  const n = ars.length, total = ars.reduce((a, b) => a + b, 0);
  let best = null;
  for (let k = 1; k <= Math.min(n, 9); k++) {
    const rows = [], target = total / k;
    let cur = [], sum = 0;
    for (let i = 0; i < n; i++) {
      cur.push(i); sum += ars[i];
      const left = n - i - 1, rowsLeft = k - rows.length - 1;
      if (left === 0 || (rowsLeft > 0 && (left <= rowsLeft || sum + ars[i + 1] / 2 >= target))) { rows.push({ idx: cur, sum }); cur = []; sum = 0; }
    }
    const hs = rows.map((r) => (W - gap * (r.idx.length - 1)) / r.sum);
    const room = H - gap * (rows.length - 1) - extra * rows.length;
    if (room <= 40) continue;
    const f = Math.min(1, room / hs.reduce((a, b) => a + b, 0));
    const fh = hs.map((v) => v * f);
    const area = rows.reduce((a, r, i) => a + fh[i] * fh[i] * r.sum, 0) * Math.sqrt(Math.min(...fh) / Math.max(...fh));
    if (!best || area > best.area) best = { area, rows, fh };
  }
  const out = new Array(n);
  if (!best) return out;
  const used = best.fh.reduce((a, b) => a + b, 0) + gap * (best.rows.length - 1) + extra * best.rows.length;
  let y = Math.max(0, (H - used) / 2);
  best.rows.forEach((r, ri) => {
    const h = best.fh[ri], rowW = h * r.sum + gap * (r.idx.length - 1);
    let x = (W - rowW) / 2;
    for (const i of r.idx) { out[i] = { x, y, w: h * ars[i], h }; x += h * ars[i] + gap; }
    y += h + extra + gap;
  });
  return out;
}
function ellipsis(g, text, maxW) {
  text = String(text || '');
  if (g.measureText(text).width <= maxW) return text;
  let lo = 0, hi = text.length;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (g.measureText(text.slice(0, mid) + '…').width <= maxW) lo = mid; else hi = mid - 1; }
  return text.slice(0, lo) + '…';
}
function fitSize(g, text, maxW, font, max, min) {
  let s = max;
  for (; s > min; s -= 4) { g.font = font(s); if (g.measureText(text).width <= maxW) break; }
  g.font = font(s);
  return s;
}
/**
 * 思い出のページ(A4たて、1654×2339px)を描いて canvas を返す
 * o: { title, dest, dateText, spanText, stampA, stampB, members, note, photos: [{ im, w, h, cap }], days: [{ label, text }], paper }
 */
async function renderMemory(o) {
  const W = 1654, H = 2339, M = 96;
  const paper = paperOf(o.paper);
  const words = [o.title, o.dest, o.dateText, o.spanText, o.note, (o.members || []).join(''), (o.days || []).map((d) => d.label + d.text).join(''), o.photos.map((p) => p.cap || '').join(''), '旅の思い出行程メンバー'].join('');
  if (document.fonts && document.fonts.load) {
    await Promise.all([document.fonts.load('400 64px "Yusei Magic"', words), document.fonts.load('500 32px "Zen Maru Gothic"', words), document.fonts.load('700 32px "Zen Maru Gothic"', words), document.fonts.load('600 40px "Barlow Condensed"', '0123456789.→')]).catch(() => {});
  }
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.textBaseline = 'alphabetic';
  // 紙
  g.fillStyle = '#fffdf8'; g.fillRect(0, 0, W, H);
  // 上の色紙の帯(下をはさみで波に切った形)
  const bandH = 340;
  g.fillStyle = paper.cover; g.fillRect(0, 0, W, bandH);
  g.fillStyle = '#fffdf8';
  for (let x = 0; x < W + 44; x += 44) { g.beginPath(); g.arc(x, bandH + 6, 22, Math.PI, 0); g.fill(); }
  // 見出し
  g.save(); g.translate(M + 6, 132); g.rotate(-0.035);
  g.fillStyle = paper.tape; g.globalAlpha = 0.9; g.fillRect(-26, -56, 330, 74); g.globalAlpha = 1;
  g.fillStyle = INK; g.font = `400 46px ${F_HAND}`; g.fillText('旅の思い出', 0, 0);
  g.restore();
  const titleW = W - M * 2 - 330;
  fitSize(g, o.title, titleW, (s) => `400 ${s}px ${F_HAND}`, 124, 56);
  g.fillStyle = INK; g.fillText(ellipsis(g, o.title, titleW), M, 280);
  // 日付のスタンプ
  g.save(); g.translate(W - M - 150, 286); g.rotate(0.16);
  g.strokeStyle = STAMP; g.fillStyle = STAMP; g.globalAlpha = 0.88;
  g.lineWidth = 7; g.beginPath(); g.arc(0, 0, 146, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 130, 0, Math.PI * 2); g.stroke();
  g.textAlign = 'center';
  g.lineWidth = 3; g.beginPath(); g.moveTo(-118, -30); g.lineTo(118, -30); g.moveTo(-118, 36); g.lineTo(118, 36); g.stroke();
  fitSize(g, o.dest || 'たび', 190, (s) => `400 ${s}px ${F_HAND}`, 46, 22); g.fillText(ellipsis(g, o.dest || 'たび', 190), 0, -52);
  fitSize(g, o.stampA, 224, (s) => `600 ${s}px ${F_NUM}`, 60, 30); g.fillText(o.stampA, 0, 26);
  g.font = `600 44px ${F_NUM}`; g.fillText(o.stampB, 0, 92);
  g.restore(); g.globalAlpha = 1; g.textAlign = 'left';
  // 日にちとメンバー
  let y = bandH + 92;
  g.fillStyle = INK; g.font = `700 36px ${F_BODY}`;
  g.fillText(ellipsis(g, [o.dateText, o.spanText].filter(Boolean).join('　'), W - M * 2 - 340), M, y);
  if (o.members && o.members.length) {
    y += 54; g.fillStyle = INK2; g.font = `500 30px ${F_BODY}`;
    g.fillText(ellipsis(g, 'メンバー　' + o.members.join('・'), W - M * 2), M, y);
  }
  if (o.note) {
    y += 74; g.font = `400 42px ${F_HAND}`;
    const t = ellipsis(g, o.note, W - M * 2 - 20), tw = g.measureText(t).width;
    g.fillStyle = '#ffe66b'; g.fillRect(M - 8, y - 18, tw + 16, 26);
    g.fillStyle = INK; g.fillText(t, M, y);
  }
  // 下: 行程
  const days = (o.days || []).slice(0, 7);
  const footH = days.length ? 96 + days.length * 50 : 0;
  const footTop = H - 86 - footH;
  if (days.length) {
    g.strokeStyle = '#c5ccd8'; g.lineWidth = 3; g.setLineDash([4, 12]); g.lineCap = 'round';
    g.beginPath(); g.moveTo(M, footTop + 8); g.lineTo(W - M, footTop + 8); g.stroke(); g.setLineDash([]);
    g.fillStyle = paper.deep; g.font = `400 38px ${F_HAND}`; g.fillText('行程', M, footTop + 66);
    days.forEach((d, i) => {
      const yy = footTop + 122 + i * 50;
      g.fillStyle = INK; g.font = `700 28px ${F_BODY}`; g.fillText(d.label, M, yy);
      g.fillStyle = INK2; g.font = `500 28px ${F_BODY}`; g.fillText(ellipsis(g, d.text, W - M * 2 - 330), M + 330, yy);
    });
  }
  g.fillStyle = '#8d96aa'; g.font = `600 26px ${F_NUM}`; g.textAlign = 'right';
  g.fillText('Ryoko', W - M, H - 44); g.textAlign = 'left';
  // 写真
  const pad = 16, anyCap = o.photos.some((p) => p.cap), capH = anyCap ? 56 : 0, gap = pad * 2 + 30;
  const top = y + 56 + pad, bottom = (days.length ? footTop : H - 96) - 30 - pad;
  const rects = layoutRows(o.photos.map((p) => p.w / p.h), W - M * 2 - pad * 2, bottom - top, gap, capH);
  o.photos.forEach((p, i) => {
    const r = rects[i];
    if (!r) return;
    const cx = M + pad + r.x + r.w / 2, cy = top + r.y + (r.h + capH) / 2;
    g.save(); g.translate(cx, cy); g.rotate((((i * 37) % 5) - 2) * 0.0075);
    const fx = -r.w / 2 - pad, fy = -(r.h + capH) / 2 - pad, fw = r.w + pad * 2, fh = r.h + capH + pad * 2;
    g.shadowColor = 'rgba(35, 49, 79, .26)'; g.shadowBlur = 22; g.shadowOffsetY = 8;
    g.fillStyle = '#ffffff'; g.fillRect(fx, fy, fw, fh);
    g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0;
    try { g.drawImage(p.im, -r.w / 2, fy + pad, r.w, r.h); } catch (e) { g.fillStyle = '#e6e9ef'; g.fillRect(-r.w / 2, fy + pad, r.w, r.h); }
    if (p.cap) {
      g.fillStyle = INK; g.textAlign = 'center';
      fitSize(g, p.cap, r.w - 8, (s) => `400 ${s}px ${F_HAND}`, 32, 22);
      g.fillText(ellipsis(g, p.cap, r.w - 8), 0, fy + pad + r.h + 42);
      g.textAlign = 'left';
    }
    if (i % 3 === 0 && r.w > 150) {
      g.rotate(i % 2 ? 0.05 : -0.06); g.globalAlpha = 0.82; g.fillStyle = paper.tape;
      g.fillRect(-64, fy - 18, 128, 38); g.globalAlpha = 1;
    }
    g.restore();
  });
  return c;
}

Object.assign(R, {
  PAPERS, paperOf, localBlobUrl, shrink, exifDate, loadImage, wikiImg, wikiPage,
  places: { search: searchPlace, resolve: resolvePlace, guess: guessPlace },
  pdfFromJpeg, renderMemory, layoutRows,
});
})();
