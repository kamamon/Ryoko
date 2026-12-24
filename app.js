/* Ryoko app — 画面 */
(() => {
'use strict';
const R = window.R;
const { h, LS, DAY, WD, rid, dateToDay, dayToDate, dtToMin, minToDt, dayParts, fmtDay, fmtClock, fmtSpan, fmtStamp, nowMin, barRange, CATS, catOf, TOPICS, MEMBER_COLORS, Reg, Known } = R;
const app = document.getElementById('app');
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = () => navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
const colorOf = (m) => MEMBER_COLORS[((m && m.color) || 0) % MEMBER_COLORS.length];

/* ---------- 共通の部品 ---------- */
let toastTimer = null;
R.toast = function (msg, opt = {}) {
  const box = document.getElementById('toasts');
  clearTimeout(toastTimer);
  const hide = () => { box.replaceChildren(); if (box.hidePopover) { try { box.hidePopover(); } catch (e) { /* noop */ } } };
  const el = h('div', { class: 'toast', role: 'status' }, h('span', { class: 'toast-m' }, msg),
    opt.undo ? h('button', { type: 'button', class: 'toast-b', onclick: () => { opt.undo(); hide(); } }, '元に戻す') : null);
  box.replaceChildren(el);
  if (box.showPopover) { try { if (box.matches(':popover-open')) box.hidePopover(); box.showPopover(); } catch (e) { /* noop */ } }
  toastTimer = setTimeout(hide, opt.undo ? 6000 : opt.long ? 6000 : 2600);
};
const toast = R.toast;

const ICONS = {
  sum: '<rect x="3.5" y="4" width="7" height="7" rx="1.5" stroke-width="2"/><rect x="13.5" y="4" width="7" height="4.5" rx="1.5" stroke-width="2"/><rect x="13.5" y="12" width="7" height="8" rx="1.5" stroke-width="2"/><rect x="3.5" y="14.5" width="7" height="5.5" rx="1.5" stroke-width="2"/>',
  bars: '<path d="M3 6h11M7 12h13M4 18h9" stroke-width="3.2" stroke-linecap="round"/>',
  check: '<rect x="3.5" y="3.5" width="17" height="17" rx="3" stroke-width="2"/><path d="M7.8 12.4l2.9 2.9 5.6-6.2" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>',
  people: '<circle cx="9" cy="8.5" r="3.2" stroke-width="2"/><path d="M3 19c.6-3.4 3-5 6-5s5.4 1.6 6 5" stroke-width="2" stroke-linecap="round"/><path d="M16 6.2a3 3 0 010 5.6M18.2 14.6c1.6.7 2.5 2.1 2.8 4.4" stroke-width="2" stroke-linecap="round"/>',
  back: '<path d="M14.5 5l-7 7 7 7" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
  tick: '<path d="M5.5 12.5l4.2 4.2 8.8-9.6" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
  ticket: '<path d="M4 8.5a2 2 0 012-2h12a2 2 0 012 2V10a2 2 0 000 4v1.5a2 2 0 01-2 2H6a2 2 0 01-2-2V14a2 2 0 000-4z" stroke-width="2" stroke-linejoin="round"/><path d="M14 7.5v9" stroke-width="2" stroke-dasharray="2 2.4"/>',
  air: '<path d="M12 2.5c.9 0 1.5 1 1.5 2.5v4l7.5 4.5v2l-7.5-2.3v4.3l2.3 1.7V21L12 20l-3.8 1v-1.8l2.3-1.7v-4.3L3 15.5v-2L10.5 9V5c0-1.5.6-2.5 1.5-2.5z" stroke-width="1.7" stroke-linejoin="round"/>',
  rail: '<rect x="5.5" y="3.5" width="13" height="13" rx="3" stroke-width="2"/><path d="M5.5 10.5h13M9 20.5l1.4-4M15 20.5l-1.4-4" stroke-width="2" stroke-linecap="round"/><circle cx="9" cy="13.6" r="1" fill="currentColor" stroke="none"/><circle cx="15" cy="13.6" r="1" fill="currentColor" stroke="none"/>',
  bus: '<rect x="4.5" y="4" width="15" height="13" rx="2.5" stroke-width="2"/><path d="M4.5 11h15M8 17v2.5M16 17v2.5" stroke-width="2" stroke-linecap="round"/><circle cx="8" cy="14" r="1" fill="currentColor" stroke="none"/><circle cx="16" cy="14" r="1" fill="currentColor" stroke="none"/>',
  ship: '<path d="M3.5 14.5h17l-2.2 5H5.7zM7 14.5V9.5h10v5M12 9.5V4.5" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>',
  book: '<path d="M5 4.5h11a3 3 0 013 3V20H8a3 3 0 01-3-3z" stroke-width="2" stroke-linejoin="round"/><path d="M5 17a3 3 0 013-3h11M9 8.5h6" stroke-width="2" stroke-linecap="round"/>',
  photo: '<rect x="3.5" y="5" width="17" height="14" rx="2.5" stroke-width="2"/><circle cx="8.6" cy="10" r="1.6" stroke-width="1.8"/><path d="M4.5 17l4.8-4.6 3.4 3.1 2.6-2.4 4.3 3.9" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>',
  camera: '<path d="M4 8.5a2 2 0 012-2h1.6l1.2-1.8h6.4l1.2 1.8H18a2 2 0 012 2v8.5a2 2 0 01-2 2H6a2 2 0 01-2-2z" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="12.6" r="3.3" stroke-width="2"/>',
};
function icon(name) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'ic-svg');
  s.innerHTML = ICONS[name];
  return s;
}

/* 下から出るシート。Androidの「戻る」でも閉じられるように、履歴に1つ積んでおく */
const sheets = [];
let sheetSeq = Date.now();
try { if (history.state && history.state.sheet) history.replaceState(null, ''); } catch (e) { /* noop */ }
window.addEventListener('popstate', () => {
  const cur = (history.state && history.state.sheet) || 0;
  for (const s of sheets.slice()) if (s.id > cur && s.dlg.open) s.dlg.close();
  if (cur && !sheets.some((s) => s.id === cur)) { try { history.back(); } catch (e) { /* noop */ } }
});
function sheet(title, build, opt = {}) {
  const id = ++sheetSeq;
  const dlg = h('dialog', { class: 'sheet' });
  const body = h('div', { class: 'sheet-b' });
  const close = () => { if (dlg.open) dlg.close(); };
  const head = h('div', { class: 'sheet-h' }, h('i', { class: 'grab', 'aria-hidden': 'true' }), h('h2', {}, title), h('button', { type: 'button', class: 'x', 'aria-label': '閉じる', onclick: close }, '×'));
  const inner = h('div', { class: 'sheet-in' }, head, body);
  dlg.append(inner);
  document.body.append(dlg);
  const rec = { id, dlg };
  sheets.push(rec);
  dlg.addEventListener('close', () => {
    const i = sheets.indexOf(rec);
    if (i >= 0) sheets.splice(i, 1);
    dlg.remove();
    try { if (history.state && history.state.sheet === id) history.back(); } catch (e) { /* noop */ }
    if (opt.onClose) opt.onClose();
  });
  dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
  // 見出しを下へ引っぱると閉じる
  let sy = null;
  head.addEventListener('pointerdown', (e) => { if (e.target.closest('.x')) return; sy = e.clientY; try { head.setPointerCapture(e.pointerId); } catch (err) { /* noop */ } });
  head.addEventListener('pointermove', (e) => { if (sy == null) return; const dy = Math.max(0, e.clientY - sy); inner.style.transform = dy > 4 ? `translateY(${dy}px)` : ''; });
  const drop = (e) => { if (sy == null) return; const dy = e.clientY - sy; sy = null; inner.style.transform = ''; if (dy > 90) close(); };
  head.addEventListener('pointerup', drop); head.addEventListener('pointercancel', () => { sy = null; inner.style.transform = ''; });
  build(body, close);
  dlg.showModal();
  try { history.pushState({ sheet: id }, ''); } catch (e) { /* noop */ }
  return { close, el: dlg };
}
function closeSheets() { for (const s of sheets.slice()) if (s.dlg.open) s.dlg.close(); }
function ask(title, msg, okLabel, danger) {
  return new Promise((res) => {
    let ok = false;
    sheet(title, (body, close) => {
      body.append(h('p', { class: 'ask-m' }, msg),
        h('div', { class: 'sheet-f' }, h('button', { type: 'button', class: 'btn', onclick: close }, 'やめる'),
          h('button', { type: 'button', class: 'btn grow ' + (danger ? 'dangerfill' : 'pri'), onclick: () => { ok = true; close(); } }, okLabel)));
    }, { onClose: () => res(ok) });
  });
}
function field(label, input, hint) { return h('label', { class: 'fld' }, h('span', { class: 'fld-l' }, label), input, hint ? h('span', { class: 'fld-h' }, hint) : null); }
/** えらぶボタンの並び。multi なら複数えらべる */
function chips(items, picked, onPick, opt = {}) {
  const box = h('div', { class: 'chips' + (opt.wrap === false ? '' : ' wrap'), role: 'group' });
  const draw = () => box.replaceChildren(...items.map((it) => {
    const on = opt.multi ? picked.has(it.id) : picked === it.id;
    return h('button', { type: 'button', class: 'chip' + (it.cls ? ' ' + it.cls : '') + (on ? ' on' : ''), 'aria-pressed': String(on), 'aria-label': it.aria || null, onclick: () => {
      if (opt.multi) { if (picked.has(it.id)) { if (picked.size > 1 || opt.allowNone) picked.delete(it.id); } else picked.add(it.id); }
      else picked = it.id;
      onPick(picked); draw();
    } }, it.swatch ? h('i', { class: 'sw', style: it.color ? { background: it.color } : null }) : null, it.label);
  }));
  draw();
  return box;
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch (e) {
    const ta = h('textarea', { style: { position: 'fixed', opacity: '0' } }); ta.value = text; document.body.append(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (err) { /* noop */ } ta.remove(); return ok;
  }
}
function errText(e) {
  if (e && e.code === 'notfound') return 'この旅行が見つかりません。リンクが正しいか確かめてください。';
  if (e && e.code === 'badpass') return '合言葉が違います。作った人に確かめてください。';
  if (e && (e.status === 401 || e.status === 403)) return '共有先に入れません。共有の準備(ルールの設定)を確かめてください。';
  if (e && e.message === 'storage') return 'この端末の保存場所がいっぱいです。';
  return 'つながりません。電波を確かめて、もう一度ためしてください。';
}
function tripDates(start, end) {
  if (!start) return '';
  const a = dateToDay(start), z = end ? dateToDay(end) : a;
  return a === z ? fmtDay(a) : `${fmtDay(a)}〜${fmtDay(z)}`;
}
const baseUrl = () => location.origin + location.pathname;
function shareLink(reg) {
  const extra = reg.db !== 'local' && reg.db !== R.configDb() ? `?db=${encodeURIComponent(reg.db.replace(/^https:\/\//, ''))}` : '';
  return `${baseUrl()}#/t/${reg.id}${extra}`;
}
function cover(title, sub, right, backHref) {
  return h('header', { class: 'cover' },
    backHref ? h('a', { class: 'cover-back', href: backHref, 'aria-label': 'もどる' }, icon('back')) : null,
    h('div', { class: 'cover-t' }, h('h1', {}, title), sub ? h('p', { class: 'cover-s' }, sub) : null),
    right || null);
}

/* ---------- しおりの色 ---------- */
/** しおりの紙の色を画面全体に伝える(下から出るシートにも効くように、いちばん外側に付ける) */
function setPaper(id) {
  const root = document.documentElement;
  if (id) root.dataset.paper = R.paperOf(id).id; else delete root.dataset.paper;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) { const c = getComputedStyle(root).getPropertyValue('--cover').trim(); if (c) meta.setAttribute('content', c); }
}

/* ---------- 表紙の写真 ---------- */
/** 表紙の写真を img にして返す(なければ null)。getOwn は、自分で登録した写真のURLを返す関数 */
function coverImg(cv, pos, getOwn) {
  if (!cv || typeof cv !== 'object') return null;
  const im = h('img', { class: 'cv-img', alt: '', decoding: 'async' });
  im.style.objectPosition = `50% ${pos == null ? 50 : pos}%`;
  im.addEventListener('error', () => im.classList.add('miss'));
  if (cv.k === 'wiki') {
    const u = R.wikiImg(cv.url) || R.wikiImg(cv.tw);
    if (!u) return null;
    im.referrerPolicy = 'no-referrer'; im.src = u;
  } else if (cv.k === 'own' && cv.id && getOwn) {
    im.classList.add('miss');
    // ほかの人が登録した写真は、届くまで少しかかることがある。何度か見にいく
    const tryOwn = (n) => Promise.resolve(getOwn(cv.id)).then((u) => { if (u) { im.src = u; im.classList.remove('miss'); } else if (n > 0) setTimeout(() => tryOwn(n - 1), 6000); });
    tryOwn(4);
  } else return null;
  return im;
}
/** 一覧(ホーム)に出す表紙。端末に控えてある情報だけで作る */
function shelfCover(t) {
  const cv = String(t.cv || '');
  if (cv.startsWith('wiki:')) return coverImg({ k: 'wiki', url: cv.slice(5) }, t.pos);
  if (cv.startsWith('own:')) return coverImg({ k: 'own', id: cv.slice(4) }, t.pos, (id) => R.localBlobUrl(t.id, id));
  return null;
}
function bookCard(t) {
  const im = shelfCover(t), today = Math.floor(nowMin() / DAY);
  let chip = '';
  if (t.start) { const a = dateToDay(t.start), z = dateToDay(t.end || t.start); chip = today < a ? `あと${a - today}日` : today <= z ? '旅行中' : 'おもいで'; }
  return h('li', {}, h('a', { class: 'bk paper-' + R.paperOf(t.paper).id + (im ? ' has-ph' : ''), href: '#/t/' + t.id },
    h('span', { class: 'bk-ph', 'aria-hidden': 'true' }, im),
    h('span', { class: 'bk-t' }, h('b', {}, t.name || '(名前なし)'), h('span', { class: 'num dates' }, tripDates(t.start, t.end)), t.db === 'local' ? h('span', { class: 'tag' }, 'この端末だけ') : null),
    chip ? h('span', { class: 'bk-chip' }, chip) : null));
}
/** 地名から写真の候補を出して、1枚えらぶ部品 */
function placePicker(opt) {
  let seq = 0, list = [], picked = null;
  const msg = h('p', { class: 'fld-h pk-msg', role: 'status' });
  const strip = h('div', { class: 'pk-strip', role: 'group', 'aria-label': '写真の候補' });
  const el = h('div', { class: 'pk' }, strip, msg);
  const draw = () => {
    strip.hidden = !list.length;
    strip.replaceChildren(...list.map((c, i) => {
      const im = h('img', { alt: '', loading: 'lazy', decoding: 'async' });
      im.referrerPolicy = 'no-referrer'; im.src = c.tw;
      return h('button', { type: 'button', class: 'pk-i' + (picked === c ? ' on' : ''), 'aria-pressed': String(picked === c), 'aria-label': `候補${i + 1}${c.artist ? ' 撮影 ' + c.artist : ''}`, onclick: () => { picked = picked === c ? null : c; draw(); opt.onPick(picked); } }, im);
    }));
  };
  draw();
  return {
    el,
    value: () => picked,
    unpick() { if (picked) { picked = null; draw(); } },
    clear() { ++seq; list = []; picked = null; draw(); msg.textContent = ''; },
    async search(q) {
      const my = ++seq;
      q = String(q || '').trim();
      if (!q) { list = []; picked = null; draw(); msg.textContent = ''; opt.onPick(null); return; }
      msg.textContent = '写真をさがしています…';
      let r;
      try { r = await R.places.search(q); }
      catch (e) { if (my !== seq) return; list = []; picked = null; draw(); msg.textContent = '写真をさがせませんでした。電波を確かめて、もう一度ためしてください。'; opt.onPick(null); return; }
      if (my !== seq) return;
      list = r; picked = opt.auto && r.length ? r[0] : null; draw();
      msg.textContent = r.length ? 'ウィキメディア・コモンズの写真です。使うときは、撮った人の名前とライセンスを表紙に出します。' : `「${q}」の写真は見つかりませんでした。地名を変えるか、自分の写真を登録してください。`;
      opt.onPick(picked);
    },
  };
}
/** スタンプに入れる日付の文字 */
function stampText(start, end) {
  const a = dateToDay(start), z = dateToDay(end || start), p = dayParts(a), q = dayParts(z);
  return { a: a === z ? `${p.m}.${p.d}` : `${p.m}.${p.d}-${q.m}.${q.d}`, b: a === z ? '日帰り' : `${z - a}泊${z - a + 1}日`, y: String(p.y) };
}
const localStamp = (ms) => { const d = new Date(ms || Date.now()); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const safeName = (s) => String(s || 'Ryoko').replace(/[\\/:*?"<>|\n\r\t]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40) || 'Ryoko';
function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: name, style: { display: 'none' } });
  document.body.append(a); a.click();
  setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 60000);
}

/* ---------- チケット(飛行機・新幹線など) ---------- */
const TK_KINDS = [
  { id: 'air', label: '飛行機', icon: 'air', no: '便名', noPh: '例: JAL907', from: '出発する空港', to: '着く空港', seatPh: '例: 23A・23B', dep: '出発', arr: '到着' },
  { id: 'rail', label: '新幹線・電車', icon: 'rail', no: '列車名', noPh: '例: のぞみ12号', from: '乗る駅', to: '降りる駅', seatPh: '例: 5号車 12A・12B', dep: '出発', arr: '到着' },
  { id: 'bus', label: 'バス', icon: 'bus', no: '便名・路線', noPh: '例: 高速バス 111便', from: '乗る所', to: '降りる所', seatPh: '例: 3A', dep: '出発', arr: '到着' },
  { id: 'ship', label: '船', icon: 'ship', no: '船・便の名前', noPh: '例: フェリー 第3便', from: '乗る港', to: '着く港', seatPh: '例: 2等 自由席', dep: '出発', arr: '到着' },
  { id: 'etc', label: '入場券など', icon: 'ticket', no: 'チケットの名前', noPh: '例: 水族館 入場券', from: '場所', to: '', seatPh: '例: A列 12番', dep: 'はじまり', arr: 'おわり' },
];
const tkKind = (id) => TK_KINDS.find((k) => k.id === id) || TK_KINDS[0];
function tkTitle(t) {
  const route = t.from && t.to ? `${t.from}→${t.to}` : (t.from || t.to || '');
  return [t.no, route].filter(Boolean).join(' ') || tkKind(t.kind).label;
}
/** チケットの出発・到着を分に。時刻が入っていなければ null */
function tkTimes(t) {
  const timed = (v) => v && String(v).length > 10;
  const sm = timed(t.s) ? dtToMin(t.s) : null;
  let em = timed(t.e) ? dtToMin(t.e) : null;
  if (sm != null && em != null && !(em > sm)) em = null;
  return { sm, em, day: t.s ? dateToDay(t.s) : null };
}
const safeLink = (u) => (/^https?:\/\//i.test(String(u || '')) ? String(u) : '');

/* ---------- チェックリストの候補を、旅行の内容から作る ---------- */
const CK_GROUPS = ['予約・手配', '持ち物', '出発前'];
const defaultScope = (group) => (group === '予約・手配' ? 'one' : 'each');
function suggestChecks(st) {
  const info = st.info || {}, out = [];
  const [G1, G2, G3] = CK_GROUPS;
  const add = (group, scope, text) => out.push({ group, scope, text });
  const d0 = dateToDay(info.start), d1 = dateToDay(info.end || info.start);
  const nights = Math.max(0, d1 - d0), month = dayParts(d0).m;
  const tickets = st.tickets || [];
  const text = [info.name || ''].concat(st.bars.map((b) => `${b.title || ''} ${b.memo || ''}`), st.decisions.map((k) => `${k.title || ''} ${k.body || ''}`),
    tickets.map((t) => `${tkKind(t.kind).label} ${t.no || ''} ${t.from || ''} ${t.to || ''} ${t.memo || ''}`)).join('\n');
  const has = (re) => re.test(text);
  // その種類のチケットが全部「取った」になっていれば、予約の項目は出さない
  const got = (kind) => tickets.some((t) => t.kind === kind) && tickets.every((t) => t.kind !== kind || t.status !== 'todo');
  const FLIGHT = /飛行機|空港|フライト|航空|JAL|ANA|LCC|ピーチ|ジェットスター|スカイマーク|羽田|成田|関空|伊丹/i;
  const ABROAD = /海外|パスポート|入国|出国|ハワイ|グアム|韓国|ソウル|台湾|台北|バンコク|ベトナム|シンガポール|ヨーロッパ|アメリカ|香港/;
  const TRAIN = /新幹線|電車|特急|JR|切符|きっぷ|鉄道/i, CAR = /レンタカー|ドライブ|運転|高速|車で|マイカー|駐車/;
  const SEA = /海水浴|ビーチ|プール|ダイビング|シュノーケル|マリン|SUP|川遊び|泳/i, SNOW = /スキー|スノボ|スノーボード|ゲレンデ/;
  const CAMP = /キャンプ|BBQ|バーベキュー|テント|コテージ|グランピング/i, ONSEN = /温泉|銭湯|サウナ/, HIKE = /登山|ハイキング|トレッキング|山登り/;

  const stays = [...new Set(st.bars.filter((b) => b.cat === 'stay').map((b) => b.title || '宿'))].slice(0, 3);
  if (stays.length) for (const t of stays) add(G1, 'one', `宿の予約を確かめる(${t})`);
  else if (nights > 0) add(G1, 'one', '宿を予約する');
  if (has(FLIGHT) && !got('air')) add(G1, 'one', '航空券を予約する');
  if (has(TRAIN) && !got('rail')) add(G1, 'one', '切符・指定席を予約する');
  if (has(/レンタカー/)) add(G1, 'one', 'レンタカーを予約する');
  if (has(/夜行バス|高速バス|バスツアー/) && !got('bus')) add(G1, 'one', 'バスを予約する');
  if (has(/ディズニー|USJ|ユニバ|遊園地|テーマパーク|ライブ|フェス|観戦|チケット|水族館|美術館/i) && !tickets.some((t) => t.kind === 'etc')) add(G1, 'one', 'チケットを買う');
  if (has(ABROAD)) add(G1, 'one', '海外旅行保険に入る');
  if (has(CAMP)) add(G1, 'one', '食材を買い出す');
  for (const k of st.decisions.filter((v) => v.status === 'open').slice(0, 5)) add(G1, 'one', `決める: ${k.title}`);
  if (!st.decisions.some((k) => k.topic === '集合') && !st.bars.some((b) => /集合/.test(b.title || ''))) add(G1, 'one', '集合の場所と時間を決める');
  if (!st.decisions.some((k) => k.topic === 'お金')) add(G1, 'one', '費用の分け方を決める');
  for (const t of tickets.filter((v) => v.status === 'todo').slice(0, 5)) add(G1, 'one', `チケットを取る: ${tkTitle(t)}`);
  add(G1, 'one', '予約の内容を全員に伝える');

  add(G2, 'each', '財布・現金'); add(G2, 'each', 'スマホ・充電器'); add(G2, 'each', '身分証・保険証'); add(G2, 'each', '常備薬');
  if (nights > 0) { add(G2, 'each', `着替え(${nights}泊分)`); add(G2, 'each', '洗面用具'); }
  add(G2, 'each', '折りたたみ傘');
  if (has(FLIGHT)) add(G2, 'each', '航空券の控え(予約番号)');
  if (has(ABROAD)) { add(G2, 'each', 'パスポート'); add(G2, 'each', '変換プラグ'); }
  if (has(TRAIN)) add(G2, 'each', '切符・ICカード');
  if (has(CAR)) { add(G2, 'each', '運転免許証(運転する人)'); add(G2, 'one', 'ETCカード'); }
  if (has(SEA)) { add(G2, 'each', '水着'); add(G2, 'each', 'タオル'); add(G2, 'each', '日焼け止め'); add(G2, 'each', 'サンダル'); }
  if (has(SNOW)) { add(G2, 'each', 'ウェア・手袋・ゴーグル'); add(G2, 'each', '防寒インナー'); }
  if (has(CAMP)) { add(G2, 'each', '虫よけ'); add(G2, 'each', '軍手'); add(G2, 'one', 'ごみ袋'); }
  if (has(ONSEN)) add(G2, 'each', 'タオル・着替え袋');
  if (has(HIKE)) { add(G2, 'each', '歩きやすい靴'); add(G2, 'each', '雨具'); add(G2, 'each', '飲み物'); }
  if ([12, 1, 2].includes(month)) { add(G2, 'each', '防寒着・手袋'); add(G2, 'each', 'カイロ'); }
  else if ([6, 7, 8, 9].includes(month)) { add(G2, 'each', '帽子'); add(G2, 'each', '日焼け止め'); add(G2, 'each', '飲み物'); }

  add(G3, 'each', '戸締まり・火の元を確かめる'); add(G3, 'each', 'スマホを充電する');
  const norm = (s) => String(s).replace(/\s+/g, '');
  const seen = new Set(st.checks.map((c) => norm(c.text || '')));
  return out.filter((o) => { const k = norm(o.text); if (seen.has(k)) return false; seen.add(k); return true; });
}

/* ---------- ホーム ---------- */
function demoChart() {
  const row = (name, color, bars) => h('div', { class: 'demo-r' }, h('span', { class: 'demo-n' }, h('i', { class: 'dot', style: { background: color } }), name),
    h('div', { class: 'demo-t' }, bars.map(([cat, l, w, t]) => h('i', { class: 'demo-b c-' + cat, style: { left: l + '%', width: w + '%' } }, t))));
  return h('figure', { class: 'demo', 'aria-label': '工程表の見本' },
    h('div', { class: 'demo-h' }, h('span', { class: 'demo-n' }), h('div', { class: 'demo-t demo-days' }, ['1日目', '2日目', '3日目'].map((d) => h('span', {}, d)))),
    row('みんな', 'var(--ink-2)', [['move', 2, 20, '移動'], ['stay', 24, 43, '宿泊'], ['play', 69, 22, '観光']]),
    row('あや', MEMBER_COLORS[2], [['ng', 2, 14, '仕事'], ['meal', 40, 14, '朝市']]),
    row('けん', MEMBER_COLORS[3], [['play', 36, 24, '釣り'], ['move', 80, 16, '先に帰る']]),
    h('figcaption', {}, 'みんなの予定を横棒で並べて、空いている時間をひと目で比べられます。'));
}
function transferLink() { const c = R.carryQuery(); return c ? `${baseUrl()}#/?${c}` : ''; }
function homeScreen() {
  const trips = Reg.all().sort((a, b) => (b.opened || 0) - (a.opened || 0));
  const known = Known.all();
  const db = R.defaultDb();
  const link = transferLink();
  const el = h('div', { class: 'screen home' },
    h('header', { class: 'cover cover-home' }, h('p', { class: 'home-k' }, 'みんなで作る 旅のしおり'), h('h1', { class: 'wordmark' }, 'Ryoko'), h('p', { class: 'tagline' }, '予定も、きっぷも、思い出の写真も。ひとつのしおりにまとめます。')),
    h('main', { class: 'page' },
      trips.length
        ? h('section', {}, h('h2', { class: 'sec' }, 'この端末にあるしおり'),
          h('ul', { class: 'triplist shelf' }, trips.map(bookCard)))
        : (known.length ? null : demoChart()),
      known.length ? h('section', {}, h('h2', { class: 'sec' }, '合言葉を入れると開ける旅行'),
        h('ul', { class: 'triplist' }, known.map((id, i) => h('li', { class: 'known' }, h('a', { href: '#/t/' + id }, h('b', {}, `引き継いだ旅行${known.length > 1 ? ' ' + (i + 1) : ''}`), h('span', { class: 'dates' }, '合言葉を入れて開く'), h('span', { class: 'chev', 'aria-hidden': 'true' }, '›')),
          h('button', { type: 'button', class: 'x', 'aria-label': 'この一覧から消す', onclick: () => { Known.remove(id); route(); } }, '×'))))) : null,
      h('div', { class: 'actions' },
        h('a', { class: 'btn pri big', href: '#/new' }, '新しいしおり(旅行の枠)を作る'),
        h('a', { class: 'btn big', href: '#/join' }, '招待された旅行に参加する')),
      db ? null : h('div', { class: 'note' },
        isStandalone() ? h('b', {}, 'ホーム画面のアプリは、ブラウザとは保存場所が別です。') : h('b', {}, 'みんなで共有するには、最初に一度だけ準備がいります。'),
        isStandalone() ? h('p', {}, 'ブラウザで使っていた内容は、ブラウザ側の「引き継ぎ用のリンクをコピー」を押して、上の「招待された旅行に参加する」に貼ると引き継げます。') : h('p', {}, '準備の前でも、この端末だけで工程表をためせます。'),
        h('a', { class: 'btn sm', href: '#/setup' }, '共有の準備をする')),
      link ? h('div', { class: 'handover' },
        h('h2', { class: 'sec' }, 'ほかのブラウザやホーム画面へ引き継ぐ'),
        h('p', { class: 'fld-h' }, 'ホーム画面に追加したアプリや別のブラウザは、保存場所が別になります。下のリンクをコピーして、引き継ぎ先の「招待された旅行に参加する」に貼ると、共有先と旅行の一覧を持っていけます(合言葉は入れ直します)。'),
        h('div', { class: 'row wrap' },
          h('button', { type: 'button', class: 'btn', onclick: async () => { toast((await copyText(link)) ? '引き継ぎ用のリンクをコピーしました' : 'コピーできませんでした'); } }, '引き継ぎ用のリンクをコピー'),
          h('a', { class: 'btn', href: '#/setup' }, '共有の設定'))) : null));
  return { el, path: '' };
}

/* ---------- 枠を作る ---------- */
function newScreen() {
  const db = R.defaultDb();
  const name = h('input', { type: 'text', maxlength: '40', placeholder: '例: 沖縄 年末旅行', required: true, autocomplete: 'off', enterkeyhint: 'next' });
  const start = h('input', { type: 'date', required: true });
  const end = h('input', { type: 'date', required: true });
  const pw = h('input', { type: 'text', maxlength: '60', placeholder: '6文字以上がおすすめ', required: true, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'next' });
  const me = h('input', { type: 'text', maxlength: '20', placeholder: '例: たろう', required: true, autocomplete: 'nickname', value: LS.get('ryoko.myname', '') || '', enterkeyhint: 'done' });
  const err = h('p', { class: 'err', role: 'alert' });
  const go = h('button', { type: 'submit', class: 'btn pri big' }, '枠を作る');
  start.addEventListener('change', () => { if (!end.value || end.value < start.value) end.value = start.value; end.min = start.value; });
  // 行き先を入れると、表紙に使う写真の候補を出す。旅行の名前に地名があれば、先に入れておく
  const dest = h('input', { type: 'text', maxlength: '30', placeholder: '例: 沖縄、箱根、ハワイ', autocomplete: 'off', enterkeyhint: 'next', 'aria-label': '行き先' });
  let paper = R.PAPERS[Math.floor(Math.random() * R.PAPERS.length)].id, destTouched = false, destTimer = 0;
  const pk = placePicker({ auto: true, onPick: () => {} });
  const lookUp = () => { clearTimeout(destTimer); destTimer = setTimeout(() => pk.search(dest.value), 700); };
  dest.addEventListener('input', () => { destTouched = true; lookUp(); });
  name.addEventListener('input', () => { if (destTouched) return; const g = R.places.guess(name.value); if (g !== dest.value) { dest.value = g; lookUp(); } });
  const form = h('form', { class: 'form', onsubmit: async (e) => {
    e.preventDefault(); err.textContent = '';
    const v = { name: name.value.trim(), start: start.value, end: end.value, password: pw.value, myName: me.value.trim() };
    if (!v.name || !v.myName || !v.start || !v.end) { err.textContent = 'まだ入っていない所があります。'; return; }
    if (v.end < v.start) { err.textContent = '終わる日は、始まる日より後にしてください。'; return; }
    if (dateToDay(v.end) - dateToDay(v.start) > 120) { err.textContent = '期間は120日までにしてください。'; return; }
    if (pw.value.trim().length < 4) { err.textContent = '合言葉は4文字以上にしてください。'; return; }
    go.disabled = true; go.textContent = '作っています…';
    clearTimeout(destTimer);
    try {
      const extra = { dest: dest.value.trim(), paper };
      if (extra.dest && pk.value()) extra.cover = await R.places.resolve(pk.value());
      const reg = await R.createTrip(Object.assign({ db: db || 'local', extra }, v));
      LS.set('ryoko.myname', v.myName);
      sessionStorage.setItem('ryoko.fresh', reg.id);
      location.hash = '#/t/' + reg.id + '/chart';
    } catch (ex) { err.textContent = errText(ex); go.disabled = false; go.textContent = '枠を作る'; }
  } },
    field('旅行の名前', name),
    h('div', { class: 'fld' }, h('span', { class: 'fld-l' }, '行き先(入れなくてもよい)'), dest, pk.el,
      h('span', { class: 'fld-h' }, '行き先を入れると、表紙に入れる写真の候補が出ます。写真はあとで変えたり、自分の写真にしたりできます。')),
    h('div', { class: 'row2' }, field('始まる日', start), field('終わる日', end)),
    h('p', { class: 'fld-h' }, '日にちが未定なら、候補の期間を広めに入れておけます。あとで変えられます。'),
    field('合言葉(パスワード)', pw, 'この合言葉を知っている人だけが、中を見たり書いたりできます。忘れると開けなくなります。'),
    field('あなたの名前', me),
    h('div', { class: 'fld' }, h('span', { class: 'fld-l' }, 'しおりの色'), chips(R.PAPERS.map((p) => ({ id: p.id, label: p.label, swatch: true, color: p.cover, cls: 'paperchip' })), paper, (v) => { paper = v; setPaper(v); })),
    err, go,
    db ? null : h('p', { class: 'fld-h' }, '共有の準備がまだなので、この端末だけの旅行として作ります。準備ができたら、そのまま共有に切り替えられます。'));
  setPaper(paper);
  return { el: h('div', { class: 'screen' }, cover('新しいしおりを作る', null, null, '#/'), h('main', { class: 'page' }, form)), path: 'new', destroy() { clearTimeout(destTimer); setPaper(null); } };
}

/* ---------- 参加する ---------- */
function joinScreen(id, dbParam) {
  const err = h('p', { class: 'err', role: 'alert' });
  if (!id) {
    const link = h('input', { type: 'text', placeholder: 'リンクをここに貼る', required: true, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'go' });
    const form = h('form', { class: 'form', onsubmit: (e) => {
      e.preventDefault();
      const v = link.value.trim();
      const m = /#\/t\/([a-z0-9]{6,24})(?:\/[a-z]+)?(\?[^\s]*)?/i.exec(v) || /^([a-z0-9]{8,24})$/i.exec(v);
      if (m) { location.hash = '#/t/' + m[1].toLowerCase() + (m[2] || ''); return; }
      // 引き継ぎ用のリンク(共有先と旅行の一覧だけが入っている)
      const qi = v.indexOf('?');
      const q = new URLSearchParams(qi < 0 ? '' : v.slice(qi + 1));
      if (/#\//.test(v) && (q.get('db') || q.get('k'))) { R.applyCarry(q); toast('引き継ぎました'); location.hash = '#/'; return; }
      err.textContent = 'リンクの形ではないようです。もう一度コピーして貼ってください。';
    } }, field('招待リンク、または引き継ぎ用のリンク', link, '作った人から送られた招待リンクは、そのまま開いても参加できます。'), err, h('button', { type: 'submit', class: 'btn pri big' }, '次へ'),
      h('button', { type: 'button', class: 'btn big', onclick: async () => { try { const t = await navigator.clipboard.readText(); if (t) link.value = t.trim(); } catch (ex) { toast('貼り付けられませんでした。入力らんを長押しして貼り付けてください'); } } }, 'コピーしたリンクを貼り付ける'));
    return { el: h('div', { class: 'screen' }, cover('旅行に参加する', null, null, '#/'), h('main', { class: 'page' }, form)), path: 'join' };
  }
  const linkDb = R.cleanDbUrl(dbParam);
  const pw = h('input', { type: 'text', placeholder: '合言葉', required: true, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'go' });
  const go = h('button', { type: 'submit', class: 'btn pri big' }, '開く');
  const form = h('form', { class: 'form', onsubmit: async (e) => {
    e.preventDefault(); err.textContent = '';
    go.disabled = true; go.textContent = '確かめています…';
    try {
      let db = linkDb || R.defaultDb();
      if (!db) { if (await R.localDB.get(`trips/${id}/meta`)) db = 'local'; else throw new R.AppError('nodb'); }
      const found = await R.checkTrip({ db, id, password: pw.value });
      if (linkDb && !R.defaultDb()) LS.set('ryoko.db', linkDb);
      Reg.save(Object.assign(found, { me: null, name: '', opened: Date.now() }));
      Known.remove(id);
      route();
    } catch (ex) {
      err.textContent = ex && ex.code === 'nodb' ? 'このリンクには共有先の情報がありません。作った人に、もう一度リンクを送ってもらってください。' : errText(ex);
      go.disabled = false; go.textContent = '開く';
    }
  } }, h('p', { class: 'lead' }, '旅行を開きます。作った人から聞いた合言葉を入れてください。'), field('合言葉(パスワード)', pw), err, go);
  return { el: h('div', { class: 'screen' }, cover('旅行に参加する', null, null, '#/'), h('main', { class: 'page' }, form)), path: null };
}

/* ---------- 共有の準備 ---------- */
const RULES = `{
  "rules": {
    "trips": {
      "$trip": {
        "meta": {
          ".read": true,
          ".write": "!data.exists()"
        },
        "d": {
          "$access": {
            ".read": true,
            ".write": true
          }
        }
      }
    }
  }
}`;
function setupScreen() {
  const cfg = R.configDb(), cur = R.defaultDb();
  const url = h('input', { type: 'url', inputmode: 'url', placeholder: 'https://〜.firebasedatabase.app', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', value: cur || '' });
  const msg = h('p', { class: 'err', role: 'alert' });
  const go = h('button', { type: 'button', class: 'btn pri big', onclick: async () => {
    msg.className = 'err'; msg.textContent = '';
    const clean = R.cleanDbUrl(url.value);
    if (!clean) { msg.textContent = 'URLの形が違うようです。「https://」で始まり「firebasedatabase.app」か「firebaseio.com」で終わるものを貼ってください。'; return; }
    go.disabled = true; go.textContent = '確かめています…';
    const r = await R.testDb(clean);
    go.disabled = false; go.textContent = 'つながるか確かめて保存する';
    if (!r.ok) {
      msg.textContent = r.why === 'rules' ? 'つながりましたが、書きこめません。手順3のルールを貼って「公開」を押したか確かめてください。'
        : r.why === 'nodb' ? 'このURLのデータベースが見つかりません。URLをもう一度コピーしてください。'
        : 'つながりません。URLと電波を確かめてください。';
      return;
    }
    LS.set('ryoko.db', clean);
    syncUrl('setup');
    msg.className = 'okmsg';
    msg.textContent = r.tooOpen ? '保存しました。ただしルールがゆるく、だれでも一覧を見られる状態です。手順3のルールに貼りかえることをおすすめします。' : '保存しました。この端末で作る旅行は、これで共有できます。';
  } }, 'つながるか確かめて保存する');
  const rules = h('pre', { class: 'code' }, RULES);
  const step = (title, ...body) => h('li', {}, h('b', { class: 'step-t' }, title), ...body);
  const el = h('div', { class: 'screen' }, cover('共有の準備', null, null, '#/'),
    h('main', { class: 'page prose' },
      h('p', { class: 'lead' }, 'みんなの端末で同じ内容を見るために、データの置き場所を1つ用意します。Googleの「Firebase」を無料の範囲で使います。作業は最初の1回だけ、5分ほどです。参加する人は、この準備もアカウントもいりません。'),
      cfg ? h('p', { class: 'okmsg' }, 'この準備はもう済んでいます(共有先は設定ファイルに登録されています)。') : null,
      h('ol', { class: 'steps' },
        step('Firebase のプロジェクトを作る', h('p', {}, h('a', { href: 'https://console.firebase.google.com/', target: '_blank', rel: 'noopener' }, 'Firebase コンソール'), ' を開き、Googleアカウントでログインして「プロジェクトを作成」を押します。名前は「ryoko」など何でもかまいません。Googleアナリティクスなどはオフのままで大丈夫です。')),
        step('Realtime Database を作る', h('p', {}, 'メニューから「Realtime Database」を開き、「データベースを作成」を押します(似た名前の「Firestore Database」ではありません)。場所は日本に近い「シンガポール」、ルールは「ロックモード」を選びます。')),
        step('ルールを貼りかえる', h('p', {}, '「ルール」タブを開き、中身をぜんぶ消して下の文に貼りかえ、「公開」を押します。'), rules,
          h('button', { type: 'button', class: 'btn', onclick: async () => { toast((await copyText(RULES)) ? 'ルールをコピーしました' : 'コピーできませんでした。長押しで選んでください'); } }, 'ルールをコピーする')),
        step('URLをここに貼る', h('p', {}, '「データ」タブの上に出ているURL(https://〜firebasedatabase.app)をコピーして、下に貼ります。ブラウザのアドレスらんのURLとは別のものです。'), field('データベースのURL', url), msg, go)),
      h('h2', { class: 'sec' }, '中身は守られます'),
      h('p', {}, '予定や決まったことは、合言葉から作った鍵でこの端末の中で暗号化してから送ります。置き場所に残るのは暗号文だけで、合言葉を知らない人には読めません。'),
      h('p', { class: 'fine' }, 'ホーム画面に追加したアプリや別のブラウザでは、保存場所が別になります。そのときは、最初の画面の「引き継ぎ用のリンクをコピー」を使うか、もう一度このURLを貼ってください。')));
  return { el, path: 'setup' };
}

/* ---------- 旅行の画面 ---------- */
const TABS = ['sum', 'chart', 'tickets', 'check', 'photos', 'members'];
function tripScreen(reg, tabArg) {
  reg.opened = Date.now(); Reg.save(reg);
  const trip = new R.Trip(reg);
  let tab = TABS.includes(tabArg) ? tabArg : (tabArg === 'decisions' ? 'sum' : (LS.get('ryoko.tab.' + reg.id, 'sum') || 'sum'));
  if (!TABS.includes(tab)) tab = 'sum';
  let chart = null, raf = 0, dead = false, asked = false;
  const head = h('header', { class: 'cover cover-trip' });
  // 表紙の写真は、画面を描き直すたびに読みこみ直さないよう、置き場所ごとに1つずつ持っておく
  const coverSlots = {};
  const coverFor = (slot) => {
    const info = st().info, cv = info && info.cover, key = cv ? R.coverKey(cv) + '|' + (info.pos == null ? 50 : info.pos) : '';
    const c = coverSlots[slot] || (coverSlots[slot] = { key: null, im: null });
    if (c.key !== key) { c.key = key; c.im = key ? coverImg(cv, info.pos, (id) => trip.blobUrl(id)) : null; }
    return c.im;
  };
  // 写真をえらぶ入力は、画面を描き直しても消えない所に1つだけ置く
  const photoFile = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, 'aria-hidden': 'true', tabindex: '-1' });
  photoFile.addEventListener('change', () => { const fs = [...photoFile.files]; photoFile.value = ''; addPhotos(fs); });
  const main = h('main', { class: 'tmain' });
  const nav = h('nav', { class: 'tnav', 'aria-label': '画面の切り替え' });
  const el = h('div', { class: 'screen trip' }, head, main, nav, photoFile);
  const st = () => trip.state;
  const memberName = (id) => { if (id === 'all') return 'みんな'; const m = st().members.find((x) => x.id === id); return m ? m.name : ''; };
  const whoItems = () => [{ id: 'all', label: 'みんな' }].concat(st().members.map((m) => ({ id: m.id, label: m.name, swatch: true, color: colorOf(m) })));
  const keepScroll = (list) => { const old = main.querySelector('.list'); const t = old ? old.scrollTop : 0; main.replaceChildren(list); list.scrollTop = t; };

  function go(id) {
    if (tab === id) return;
    if (tab === 'chart' && chart) { chart.select(null); chart.stash(); }
    tab = id; LS.set('ryoko.tab.' + reg.id, id);
    syncUrl(`t/${reg.id}/${id}`);
    drawNav(); main.replaceChildren(); drawMain();
  }
  function drawHead() {
    const info = st().info, s = trip.status(), im = coverFor('head');
    if (!dead) setPaper(info ? info.paper : reg.paper);
    head.classList.toggle('has-ph', !!im);
    head.replaceChildren(...[
      im ? h('span', { class: 'cover-ph', 'aria-hidden': 'true' }, im) : null,
      h('a', { class: 'cover-back', href: '#/', 'aria-label': 'しおりの一覧へ' }, icon('back')),
      h('div', { class: 'cover-t' }, h('h1', {}, info ? info.name : (reg.name || '旅行')),
        h('p', { class: 'cover-s num' }, info ? `${tripDates(info.start, info.end)}　${st().members.length}人` : '')),
      h('span', { class: 'sync sync-' + s.code, role: 'status' }, s.text)].filter(Boolean));
  }
  function drawNav() {
    const b = (id, label, ic) => h('button', { type: 'button', class: tab === id ? 'on' : '', 'aria-current': tab === id ? 'page' : null, onclick: () => go(id) }, icon(ic), h('span', {}, label));
    nav.replaceChildren(b('sum', 'しおり', 'book'), b('chart', '工程表', 'bars'), b('tickets', 'チケット', 'ticket'), b('check', 'チェック', 'check'), b('photos', '写真', 'photo'), b('members', 'メンバー', 'people'));
  }
  function drawMain() {
    if (!trip.ready) { main.replaceChildren(h('p', { class: 'wait' }, '読みこんでいます…')); return; }
    if (!st().info) {
      const s = trip.status();
      main.replaceChildren(h('div', { class: 'wait' }, h('p', {}, s.code === 'off' ? 'オフラインのため、まだ読みこめていません。電波のある所で開き直してください。' : s.code === 'bad' ? '共有先に入れません。共有の準備(ルールの設定)を確かめてください。' : trip.gotRemote ? 'この旅行のデータが見つかりません。' : '読みこんでいます…')));
      return;
    }
    if (tab === 'chart') {
      if (!chart) chart = new R.Chart({ trip, isLocked: (b) => !!ticketOf(b), onEdit: editBar, onCopy: copyBar, onMember: editMember, onAddMember: () => editMember(null), onCompare: compareSheet, onOptions: optionsSheet });
      const back = chart.el.parentNode !== main;
      if (back) main.replaceChildren(chart.el);
      chart.render();
      if (back) chart.unstash();
    } else if (tab === 'sum') drawSum();
    else if (tab === 'check') drawCheck();
    else if (tab === 'tickets') drawTickets();
    else if (tab === 'photos') drawPhotos();
    else drawMembers();
  }
  function refresh() { if (dead) return; cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { if (dead) return; drawHead(); drawMain(); whoAmI(); }); }

  /* --- 自分はだれか --- */
  function whoAmI(force) {
    if ((asked && !force) || !trip.ready || !st().info) return;
    if (trip.me() && !force) return;
    if (trip.reg.db !== 'local' && !trip.gotRemote) return;
    asked = true;
    sheet('あなたはだれですか', (body, close) => {
      const pick = (id) => { reg.me = id; Reg.save(reg); close(); refresh(); };
      const name = h('input', { type: 'text', maxlength: '20', placeholder: '名前', value: st().members.length ? '' : (LS.get('ryoko.myname', '') || ''), enterkeyhint: 'done' });
      body.append(
        st().members.length ? h('div', { class: 'who' }, st().members.map((m) => h('button', { type: 'button', class: 'btn big', onclick: () => pick(m.id) }, h('i', { class: 'dot', style: { background: colorOf(m) } }), m.name))) : null,
        h('form', { class: 'form tight', onsubmit: (e) => {
          e.preventDefault();
          const v = name.value.trim();
          if (!v) return;
          const id = rid(8);
          reg.me = id; reg.meName = v; Reg.save(reg); LS.set('ryoko.myname', v);
          trip.put('m', { id, name: v, color: st().members.length % MEMBER_COLORS.length, order: Date.now() });
          close(); refresh();
        } }, field(st().members.length ? '一覧にいないときは、名前を入れて加わる' : '名前を入れて加わる', name), h('button', { type: 'submit', class: 'btn pri big' }, 'この名前で加わる')));
    });
  }

  /* --- 予定の編集 --- */
  function editBar(bar, isNew) {
    if (bar && bar.id && ticketOf(bar)) { editTicket(ticketOf(bar)); return; }
    const d = Object.assign({ title: '', cat: 'play', memo: '', who: 'all', allDay: false }, bar);
    const r0 = barRange(d);
    const sDate = dayToDate(Math.floor(r0.sm / DAY));
    let eDate, sTime = '09:00', eTime = '10:00';
    if (d.allDay) eDate = dayToDate(Math.floor((r0.em - 1) / DAY));
    else { sTime = minToDt(r0.sm).slice(11); eDate = minToDt(r0.em).slice(0, 10); eTime = minToDt(r0.em).slice(11); }
    let whoSet = new Set([d.who]);
    const title = h('input', { type: 'text', maxlength: '40', placeholder: '例: 空港に集合', value: d.title || '', autocomplete: 'off', enterkeyhint: 'done' });
    const iSD = h('input', { type: 'date', value: sDate, required: true, 'aria-label': 'はじめの日' }), iED = h('input', { type: 'date', value: eDate, required: true, 'aria-label': 'おわりの日' });
    const iST = h('input', { type: 'time', value: sTime, 'aria-label': 'はじめの時刻' }), iET = h('input', { type: 'time', value: eTime, 'aria-label': 'おわりの時刻' });
    const allDay = h('input', { type: 'checkbox', checked: d.allDay ? true : null });
    const memo = h('textarea', { rows: '2', maxlength: '300', placeholder: '場所・持ち物・予約番号など' }); memo.value = d.memo || '';
    const err = h('p', { class: 'err', role: 'alert' });
    const timeRow = h('div', { class: 'when' });
    const lenRow = h('div', { class: 'chips' });
    const current = () => {
      const o = { title: title.value.trim(), cat: d.cat, memo: memo.value.trim(), allDay: allDay.checked };
      if (o.allDay) { o.s = iSD.value; o.e = iED.value < iSD.value ? iSD.value : iED.value; }
      else { o.s = `${iSD.value}T${iST.value || '09:00'}`; o.e = `${iED.value}T${iET.value || '10:00'}`; }
      return o;
    };
    const ghost = () => { if (isNew && chart && tab === 'chart' && iSD.value && iED.value) chart.setGhost(Object.assign(current(), { who: [...whoSet][0] })); };
    // 長さをワンタップで決める
    const setLen = (min) => { if (!iSD.value || !iST.value) return; const ne = minToDt(dtToMin(`${iSD.value}T${iST.value}`) + min); iED.value = ne.slice(0, 10); iET.value = ne.slice(11); ghost(); };
    const drawWhen = () => {
      timeRow.replaceChildren(
        h('div', { class: 'when-r' }, h('span', { class: 'when-l' }, 'はじめ'), iSD, allDay.checked ? null : iST),
        h('div', { class: 'when-r' }, h('span', { class: 'when-l' }, 'おわり'), iED, allDay.checked ? null : iET));
      lenRow.hidden = allDay.checked;
      lenRow.replaceChildren(...[[30, '30分'], [60, '1時間'], [90, '1時間半'], [120, '2時間'], [180, '3時間']].map(([m, l]) => h('button', { type: 'button', class: 'chip', onclick: () => setLen(m) }, l)));
    };
    // はじめを動かしたら、長さを保ったまま おわり もずらす
    let prevS = allDay.checked ? dateToDay(iSD.value) * DAY : dtToMin(`${iSD.value}T${iST.value}`);
    const shiftEnd = () => {
      if (!iSD.value) return;
      if (allDay.checked) {
        const ns = dateToDay(iSD.value) * DAY, delta = ns - prevS;
        if (iED.value) iED.value = dayToDate(Math.max(dateToDay(iSD.value), dateToDay(iED.value) + Math.round(delta / DAY)));
        prevS = ns;
      } else {
        if (!iST.value) return;
        const ns = dtToMin(`${iSD.value}T${iST.value}`), delta = ns - prevS;
        if (iED.value && iET.value) { const ne = minToDt(dtToMin(`${iED.value}T${iET.value}`) + delta); iED.value = ne.slice(0, 10); iET.value = ne.slice(11); }
        prevS = ns;
      }
      ghost();
    };
    iSD.addEventListener('change', shiftEnd); iST.addEventListener('change', shiftEnd);
    iED.addEventListener('change', ghost); iET.addEventListener('change', ghost);
    allDay.addEventListener('change', () => { prevS = allDay.checked ? dateToDay(iSD.value) * DAY : dtToMin(`${iSD.value}T${iST.value || '09:00'}`); if (allDay.checked && iED.value < iSD.value) iED.value = iSD.value; drawWhen(); ghost(); });
    drawWhen();
    const s = sheet(isNew ? '予定を入れる' : '予定を変える', (body, close) => {
      const save = () => {
        err.textContent = '';
        const o = current();
        if (!iSD.value || !iED.value) { err.textContent = '日にちを入れてください。'; return; }
        if (!o.allDay && !(dtToMin(o.e) > dtToMin(o.s))) { err.textContent = 'おわりは、はじめより後にしてください。'; return; }
        if (!o.title) o.title = catOf(o.cat).label;
        LS.set('ryoko.lastcat', o.cat === 'ng' ? (LS.get('ryoko.lastcat', 'play') || 'play') : o.cat);
        let firstId = null;
        if (isNew) for (const who of whoSet) { const id = rid(10); firstId = firstId || id; trip.put('b', Object.assign({ id, who }, o)); }
        else { firstId = d.id; trip.put('b', Object.assign({}, bar, o, { who: [...whoSet][0] })); }
        if (chart) { chart.ghost = null; if (tab === 'chart') { chart.sel = chart.c && chart.c.form === 'list' ? null : firstId; chart.render(); chart.reveal(barRange(o).sm); } }
        close();
      };
      body.append(h('form', { class: 'form tight', onsubmit: (e) => { e.preventDefault(); save(); } },
        field('なにをする', title),
        h('div', { class: 'fld' }, h('span', { class: 'fld-l' }, '種類'), chips(CATS.map((k) => ({ id: k.id, label: k.label, cls: 'c-' + k.id, swatch: true })), d.cat, (v) => { d.cat = v; ghost(); })),
        h('div', { class: 'fld' }, h('span', { class: 'fld-l' }, isNew ? 'だれの予定(複数えらべます)' : 'だれの予定'),
          isNew ? chips(whoItems(), whoSet, (v) => { whoSet = v; ghost(); }, { multi: true }) : chips(whoItems(), d.who, (v) => { whoSet = new Set([v]); })),
        h('div', { class: 'fld' }, h('span', { class: 'fld-l' }, 'いつ'), h('label', { class: 'check' }, allDay, '終日(時間を決めない)'), timeRow, lenRow),
        field('メモ', memo),
        err,
        !isNew && bar.by ? h('p', { class: 'fine' }, `最後に変えた人: ${bar.by}　${fmtStamp(bar.at)}`) : null,
        h('div', { class: 'sheet-f' },
          isNew ? null : h('button', { type: 'button', class: 'btn danger', onclick: () => { trip.remove('b', d.id); if (chart) chart.sel = null; close(); toast('削除しました', { undo: () => trip.put('b', bar) }); } }, '削除'),
          h('button', { type: 'submit', class: 'btn pri grow' }, '保存する'))));
    }, { onClose: () => { if (chart && chart.ghost) chart.setGhost(null); } });
    ghost();
    return s;
  }
  function copyBar(bar) {
    if (bar.tk) { bar = Object.assign({}, bar); delete bar.tk; }
    const others = whoItems().filter((x) => x.id !== bar.who);
    if (!others.length) { toast('コピー先のメンバーがいません'); return; }
    let picked = new Set();
    sheet('同じ予定をほかの人にも入れる', (body, close) => {
      body.append(h('p', { class: 'lead' }, `「${bar.title || catOf(bar.cat).label}」 ${fmtSpan(barRange(bar).sm, barRange(bar).em, bar.allDay)}`),
        chips(others, picked, (v) => { picked = v; }, { multi: true, allowNone: true }),
        h('div', { class: 'sheet-f' }, h('button', { type: 'button', class: 'btn pri grow', onclick: () => {
          if (!picked.size) { close(); return; }
          const made = [];
          for (const who of picked) { const id = rid(10); made.push(id); trip.put('b', Object.assign({}, bar, { id, who })); }
          close();
          toast(`${made.length}人ぶん入れました`, { undo: () => made.forEach((id) => trip.remove('b', id)) });
        } }, 'えらんだ人に入れる')));
    });
  }
  function compareSheet() {
    if (!chart) return;
    const all = st().members;
    let shown = new Set(all.filter((m) => !(chart.view.hidden || []).includes(m.id)).map((m) => m.id));
    sheet('比べるメンバーをえらぶ', (body, close) => {
      const apply = () => { chart.view.hidden = all.filter((m) => !shown.has(m.id)).map((m) => m.id); chart.saveView(); chart.render(); };
      const box = h('div', {});
      const draw = () => box.replaceChildren(chips(all.map((m) => ({ id: m.id, label: m.name, swatch: true, color: colorOf(m) })), shown, (v) => { shown = v; apply(); }, { multi: true }));
      draw();
      body.append(h('p', { class: 'lead' }, 'えらんだ人だけを並べます。「全員の空き」も、えらんだ人で数え直します。'), box,
        h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn', onclick: () => { shown = new Set(all.map((m) => m.id)); apply(); draw(); } }, '全員を出す'),
          trip.me() ? h('button', { type: 'button', class: 'btn', onclick: () => { shown = new Set([reg.me]); apply(); draw(); } }, '自分だけ') : null),
        h('p', { class: 'fld-h' }, '「全員の空き」は、時間の決まった予定と「都合が悪い」が入っていない所です。終日の宿泊などは空きとして数えます。'),
        h('div', { class: 'sheet-f' }, h('button', { type: 'button', class: 'btn pri grow', onclick: close }, '閉じる')));
    });
  }
  function optionsSheet() {
    if (!chart) return;
    sheet('表示のしかた', (body, close) => {
      const v = chart.view;
      const draw = () => {
        const c = chart.c, z = chart.zoomInfo();
        const night = h('input', { type: 'checkbox', checked: v.night ? true : null });
        night.addEventListener('change', () => { v.night = night.checked; chart.saveView(); chart.render(); });
        const stamp = h('input', { type: 'checkbox', checked: v.stampOn ? true : null });
        stamp.addEventListener('change', () => { v.stampOn = stamp.checked; chart.saveView(); chart.select(null); chart.render(); });
        body.replaceChildren(...[
          h('div', { class: 'fld' }, h('span', { class: 'fld-l' }, '並べ方'),
            chips([{ id: 'who', label: '人ごと' }, { id: 'cat', label: '種類ごと' }], c.group, (g) => { v.group = g; chart.saveView(); chart.select(null); chart.render(); draw(); }),
            h('span', { class: 'fld-h' }, c.group === 'cat' ? '移動・食事・宿泊などの種類で行を分けます。丸の色がだれの予定かを表します。' : 'メンバーごとに行を分けて、予定を見比べます。')),
          h('div', { class: 'fld' }, h('span', { class: 'fld-l' }, '大きさ'),
            h('div', { class: 'row tight' },
              h('button', { type: 'button', class: 'btn', disabled: z.min, onclick: () => { chart.zoomStep(-1); draw(); } }, '− 縮める'),
              h('button', { type: 'button', class: 'btn', disabled: z.max, onclick: () => { chart.zoomStep(1); draw(); } }, '＋ 広げる'),
              h('button', { type: 'button', class: 'btn', onclick: () => { chart.zoomFit(); draw(); } }, c.mode === 'time' ? '1日を画面に収める' : '全期間を収める')),
            h('span', { class: 'fld-h' }, '工程表を2本の指でつまんでも、大きさを変えられます。')),
          c.group === 'who' ? h('label', { class: 'check' }, stamp, h('span', {}, '連続入力(タップだけで予定を入れる)', h('span', { class: 'fld-h blk' }, '「都合が悪い」日をまとめて入れるときなどに便利です。'))) : null,
          c.mode === 'time' ? h('label', { class: 'check' }, night, '深夜(0〜6時)も表示する') : null,
          h('div', { class: 'sheet-f' }, h('button', { type: 'button', class: 'btn pri grow', onclick: close }, '閉じる'))].filter(Boolean));
      };
      draw();
    });
  }

  /* --- メンバー --- */
  function editMember(m) {
    const isNew = !m;
    let color = isNew ? st().members.length % MEMBER_COLORS.length : (m.color || 0);
    const name = h('input', { type: 'text', maxlength: '20', placeholder: '名前', value: isNew ? '' : m.name, autocomplete: 'off', enterkeyhint: 'done' });
    const err = h('p', { class: 'err', role: 'alert' });
    sheet(isNew ? 'メンバーを追加する' : 'メンバーを変える', (body, close) => {
      body.append(h('form', { class: 'form tight', onsubmit: (e) => {
        e.preventDefault();
        const v = name.value.trim();
        if (!v) { err.textContent = '名前を入れてください。'; return; }
        if (isNew) trip.put('m', { id: rid(8), name: v, color, order: Date.now() });
        else trip.put('m', Object.assign({}, m, { name: v, color }));
        close();
      } },
        field('名前', name),
        h('div', { class: 'fld' }, h('span', { class: 'fld-l' }, '色'), chips(MEMBER_COLORS.map((c, i) => ({ id: i, label: '', aria: `色${i + 1}`, swatch: true, color: c, cls: 'colorchip' })), color, (v) => { color = v; })),
        err,
        !isNew && m.id !== reg.me ? h('button', { type: 'button', class: 'btn', onclick: () => { reg.me = m.id; Reg.save(reg); close(); refresh(); toast(`${m.name} を自分にしました`); } }, 'この人を自分にする') : null,
        h('div', { class: 'sheet-f' },
          !isNew && m.id !== reg.me ? h('button', { type: 'button', class: 'btn danger', onclick: async () => {
            close();
            const mine = st().bars.filter((b) => b.who === m.id);
            if (!(await ask('メンバーを外す', `${m.name} を外します。この人の予定${mine.length}件も消えます。`, '外す', true))) return;
            mine.forEach((b) => trip.remove('b', b.id));
            trip.remove('m', m.id);
            toast(`${m.name} を外しました`, { undo: () => { trip.put('m', m); mine.forEach((b) => trip.put('b', b)); } });
          } }, '外す') : null,
          h('button', { type: 'submit', class: 'btn pri grow' }, isNew ? '追加する' : '保存する'))));
    });
  }
  function exportText() {
    const info = st().info, L = [];
    L.push(`【${info.name}】${tripDates(info.start, info.end)}${info.dest ? ' 行き先: ' + info.dest : ''}`);
    const dec = st().decisions.filter((k) => k.status !== 'open'), open = st().decisions.filter((k) => k.status === 'open');
    if (dec.length) { L.push('', '■決まったこと'); for (const k of dec) L.push(`・${k.topic ? '[' + k.topic + '] ' : ''}${k.title}${k.body ? '\n　' + k.body.replace(/\n/g, '\n　') : ''}`); }
    if (open.length) { L.push('', '■検討中'); for (const k of open) L.push(`・${k.topic ? '[' + k.topic + '] ' : ''}${k.title}`); }
    const bars = st().bars.map((b) => Object.assign({ b }, barRange(b))).filter((x) => memberName(x.b.who)).sort((a, b) => a.sm - b.sm);
    if (bars.length) {
      L.push('', '■スケジュール');
      let cur = null;
      for (const x of bars) {
        const day = Math.floor(x.sm / DAY);
        if (day !== cur) { cur = day; L.push(fmtDay(day)); }
        const span = fmtSpan(x.sm, x.em, x.b.allDay).replace(fmtDay(day) + ' ', '');
        L.push(`　${span}　[${memberName(x.b.who)}] ${x.b.title || catOf(x.b.cat).label}`);
      }
    }
    if (st().tickets.length) {
      L.push('', '■チケット');
      for (const t of st().tickets) {
        const tm = tkTimes(t);
        const when = tm.sm != null ? (tm.em != null ? fmtSpan(tm.sm, tm.em, false) : `${fmtDay(Math.floor(tm.sm / DAY))} ${fmtClock(tm.sm - Math.floor(tm.sm / DAY) * DAY)}`) : (tm.day != null ? fmtDay(tm.day) : '');
        L.push(`・${when} [${tkKind(t.kind).label}] ${tkTitle(t)}${t.seat ? ' / 座席 ' + t.seat : ''}${t.code ? ' / 予約番号 ' + t.code : ''}${t.status === 'todo' ? ' / まだ取っていない' : ''}(${tkWhoNames(t).join('・')})`);
      }
    }
    if (st().checks.length) {
      L.push('', '■チェックリスト');
      for (const g of checkGroups()) {
        L.push(`[${g.name}]`);
        for (const it of g.items) { const p = progress(it); L.push(`　${p.done >= p.total ? '☑' : '□'} ${it.text}${it.scope === 'one' ? (it.who && memberName(it.who) ? `(担当: ${memberName(it.who)})` : '') : `(${p.done}/${p.total}人)`}`); }
      }
    }
    return L.join('\n');
  }
  function editInfo() {
    const info = st().info;
    const name = h('input', { type: 'text', maxlength: '40', value: info.name, required: true });
    const start = h('input', { type: 'date', value: info.start, required: true }), end = h('input', { type: 'date', value: info.end, required: true });
    const err = h('p', { class: 'err', role: 'alert' });
    sheet('旅行の名前と期間', (body, close) => {
      body.append(h('form', { class: 'form tight', onsubmit: (e) => {
        e.preventDefault();
        if (!name.value.trim() || !start.value || !end.value) { err.textContent = 'まだ入っていない所があります。'; return; }
        if (end.value < start.value) { err.textContent = '終わる日は、始まる日より後にしてください。'; return; }
        trip.put('info', Object.assign({}, info, { name: name.value.trim(), start: start.value, end: end.value }));
        close();
      } }, field('旅行の名前', name), h('div', { class: 'row2' }, field('始まる日', start), field('終わる日', end)), err,
        h('div', { class: 'sheet-f' }, h('button', { type: 'submit', class: 'btn pri grow' }, '保存する'))));
    });
  }
  function shareSheet(fresh) {
    const link = shareLink(reg);
    sheet(fresh ? '枠ができました' : '招待する', (body, close) => {
      const copyBtn = h('button', { type: 'button', class: 'btn', onclick: async () => { const ok = await copyText(link); copyBtn.textContent = ok ? 'コピーしました' : 'コピーできませんでした'; } }, 'リンクをコピー');
      body.append(
        h('p', { class: 'lead' }, 'このリンクを参加する人に送ってください。参加する人はアカウントもアプリもいりません。合言葉は、リンクとは別に伝えるのが安全です。'),
        h('div', { class: 'linkbox' }, link),
        h('div', { class: 'sheet-f' },
          copyBtn,
          navigator.share ? h('button', { type: 'button', class: 'btn pri grow', onclick: () => { navigator.share({ title: st().info ? st().info.name : 'Ryoko', text: `「${st().info ? st().info.name : '旅行'}」の予定を共有します`, url: link }).catch(() => {}); } }, 'リンクを送る') : h('button', { type: 'button', class: 'btn pri grow', onclick: close }, '閉じる')));
    });
  }
  function drawMembers() {
    const info = st().info, local = reg.db === 'local', db = R.defaultDb();
    const list = h('div', { class: 'list' },
      h('h2', { class: 'sec' }, 'メンバー'),
      h('ul', { class: 'mlist' }, st().members.map((m) => h('li', {}, h('button', { type: 'button', onclick: () => editMember(m) },
        h('i', { class: 'dot', style: { background: colorOf(m) } }), h('span', { class: 'mname' }, m.name),
        m.id === reg.me ? h('span', { class: 'tag' }, '自分') : null, h('span', { class: 'chev', 'aria-hidden': 'true' }, '›'))))),
      h('button', { type: 'button', class: 'btn big', onclick: () => editMember(null) }, '＋ メンバーを追加する'),
      h('p', { class: 'fld-h' }, 'まだ参加していない人の名前も、先に入れておけます。'),

      h('h2', { class: 'sec' }, '招待'),
      local
        ? h('div', { class: 'note' }, h('b', {}, 'この旅行は、いまこの端末だけにあります。'),
          db ? h('p', {}, '共有を始めると、リンクと合言葉でほかの人も開けるようになります。') : h('p', {}, 'ほかの人と共有するには、先に共有の準備をしてください。'),
          db ? h('button', { type: 'button', class: 'btn pri', onclick: async (e) => {
            e.target.disabled = true;
            try { await trip.chain; const next = await R.uploadLocalTrip(reg, db); toast('共有を始めました'); Object.assign(reg, next); route(); }
            catch (ex) { e.target.disabled = false; toast(errText(ex), { long: true }); }
          } }, '共有を始める') : h('a', { class: 'btn', href: '#/setup' }, '共有の準備をする'))
        : h('div', {}, h('p', {}, 'リンクと合言葉を知っている人が、見たり書いたりできます。アカウントはいりません。'),
          h('button', { type: 'button', class: 'btn pri big', onclick: () => shareSheet(false) }, '招待リンクを出す')),

      h('h2', { class: 'sec' }, 'この旅行'),
      h('dl', { class: 'kv' }, h('dt', {}, '名前'), h('dd', {}, info.name), h('dt', {}, '期間'), h('dd', { class: 'num' }, tripDates(info.start, info.end)), info.dest ? [h('dt', {}, '行き先'), h('dd', {}, info.dest)] : null),
      h('div', { class: 'stack' },
        h('button', { type: 'button', class: 'btn big', onclick: editInfo }, '名前と期間を変える'),
        h('button', { type: 'button', class: 'btn big', onclick: coverSheet }, '表紙の写真・行き先・色を変える'),
        h('button', { type: 'button', class: 'btn big', onclick: async () => { toast((await copyText(exportText())) ? '文章にしてコピーしました。LINEなどに貼れます' : 'コピーできませんでした'); } }, '全部を文章にしてコピー(LINE用)'),
        trip.me() ? h('button', { type: 'button', class: 'btn big', onclick: () => whoAmI(true) }, '自分を選び直す') : null,
        h('button', { type: 'button', class: 'btn big danger', onclick: async () => {
          if (!(await ask('この端末から外す', local ? 'この旅行はこの端末にしかないため、外すと元に戻せません。' : 'この端末の一覧から外します。リンクと合言葉があれば、また開けます。', '外す', true))) return;
          if (local) { try { await R.localDB.del('trips/' + reg.id); } catch (ex) { /* noop */ } }
          Reg.remove(reg.id); location.hash = '#/';
        } }, 'この端末から外す')));
    keepScroll(list);
  }

  /* --- 決まったこと・検討中 --- */
  function editDecision(k, preset) {
    const isNew = !k;
    const d = Object.assign({ title: '', body: '', topic: 'その他', status: 'done' }, preset || {}, k || {});
    const title = h('input', { type: 'text', maxlength: '60', placeholder: '例: 宿は〇〇ホテルに2泊', value: d.title, autocomplete: 'off', enterkeyhint: 'next' });
    const bodyT = h('textarea', { rows: '4', maxlength: '1000', placeholder: 'くわしい内容(料金・時間・予約した人など)' }); bodyT.value = d.body || '';
    const err = h('p', { class: 'err', role: 'alert' });
    sheet(isNew ? (d.status === 'open' ? '検討中のことを書く' : '決まったことを書く') : '内容を変える', (body, close) => {
      body.append(h('form', { class: 'form tight', onsubmit: (e) => {
        e.preventDefault();
        const t = title.value.trim();
        if (!t) { err.textContent = '見出しを入れてください。'; return; }
        trip.put('k', Object.assign({}, k || { id: rid(10), made: Date.now() }, { title: t, body: bodyT.value.trim(), topic: d.topic, status: d.status }));
        close();
      } },
        field('見出し', title),
        h('div', { class: 'fld' }, h('span', { class: 'fld-l' }, '状態'), chips([{ id: 'done', label: '決定' }, { id: 'open', label: '検討中' }], d.status, (v) => { d.status = v; })),
        h('div', { class: 'fld' }, h('span', { class: 'fld-l' }, '分類'), chips(TOPICS.map((t) => ({ id: t, label: t })), d.topic, (v) => { d.topic = v; })),
        field('内容', bodyT), err,
        !isNew && k.by ? h('p', { class: 'fine' }, `最後に変えた人: ${k.by}　${fmtStamp(k.at)}`) : null,
        h('div', { class: 'sheet-f' },
          isNew ? null : h('button', { type: 'button', class: 'btn danger', onclick: () => { trip.remove('k', k.id); close(); toast('削除しました', { undo: () => trip.put('k', k) }); } }, '削除'),
          h('button', { type: 'submit', class: 'btn pri grow' }, '保存する'))));
    });
  }
  function nextPlans(limit) {
    const now = nowMin(), seen = new Set(), out = [];
    const all = st().bars.map((b) => Object.assign({ b }, barRange(b))).filter((x) => memberName(x.b.who) && x.em > now && !x.b.allDay).sort((a, b) => a.sm - b.sm);
    for (const x of all) {
      const key = `${x.sm}|${x.em}|${x.b.title}`;
      const hit = out.find((o) => o.key === key);
      if (hit) { hit.who.push(memberName(x.b.who)); continue; }
      if (seen.size >= limit) break;
      seen.add(key); out.push({ key, x, who: [memberName(x.b.who)] });
    }
    return out;
  }
  function drawSum() {
    const info = st().info, today = Math.floor(nowMin() / DAY), d0 = dateToDay(info.start), d1 = dateToDay(info.end || info.start);
    const all = st().decisions.slice().sort((a, b) => (b.at || 0) - (a.at || 0));
    const open = all.filter((k) => k.status === 'open'), done = all.filter((k) => k.status !== 'open');
    const ck = checkStats();
    let hero;
    if (today < d0) hero = h('p', { class: 'hero-n' }, '出発まで あと', h('b', { class: 'num' }, String(d0 - today)), '日');
    else if (today <= d1) hero = h('p', { class: 'hero-n' }, 'いま', h('b', { class: 'num' }, String(today - d0 + 1)), '日目', d1 > d0 ? h('small', {}, `(全${d1 - d0 + 1}日)`) : null);
    else hero = h('p', { class: 'hero-n done' }, 'この旅行は終わりました');
    const stat = (n, label, onclick, sub) => h('button', { type: 'button', class: 'stat', onclick }, h('b', { class: 'num' }, n), h('span', {}, label), sub ? h('small', {}, sub) : null);
    const jump = (cls) => () => { const t = main.querySelector(cls); if (t) t.scrollIntoView({ block: 'start', behavior: 'smooth' }); };
    const dItem = (k) => h('li', { class: 'drow' + (k.status === 'open' ? ' open' : '') },
      h('button', { type: 'button', class: 'dbody', onclick: () => editDecision(k) },
        h('span', { class: 'dtopic' }, k.topic || 'その他'),
        h('span', { class: 'dmain' }, h('b', { class: 'dt' }, k.title), k.body ? h('span', { class: 'dd' }, k.body) : null, h('span', { class: 'dm' }, `${k.by || ''}　${fmtStamp(k.at)}`))),
      k.status === 'open' ? h('button', { type: 'button', class: 'btn sm decide', onclick: () => { trip.put('k', Object.assign({}, k, { status: 'done' })); toast('決定にしました', { undo: () => trip.put('k', k) }); } }, '決定にする') : null);
    const plans = nextPlans(4);
    const groups = TOPICS.map((t) => ({ t, items: done.filter((k) => (k.topic || 'その他') === t) })).filter((g) => g.items.length);
    const list = h('div', { class: 'list dash' },
      hyoshi(hero),
      h('div', { class: 'stats' },
        stat(String(done.length), '決まったこと', jump('.sec-done')),
        stat(String(open.length), '検討中', jump('.sec-open')),
        stat(ck.total ? `${ck.done}/${ck.total}` : '0', 'チェック', () => go('check'), ck.total ? null : 'まだありません')),

      h('section', { class: 'sec-open' },
        h('div', { class: 'sec-h' }, h('h2', {}, 'これから決めること'), h('button', { type: 'button', class: 'btn sm', onclick: () => editDecision(null, { status: 'open' }) }, '＋ 書く')),
        open.length ? h('ul', { class: 'dlist' }, open.map(dItem)) : h('p', { class: 'empty' }, '検討中のことはありません。')),

      h('section', { class: 'sec-done' },
        h('div', { class: 'sec-h' }, h('h2', {}, '決まったこと', h('i', { class: 'hanko', 'aria-hidden': 'true' }, '決定')), h('button', { type: 'button', class: 'btn sm', onclick: () => editDecision(null, { status: 'done' }) }, '＋ 書く')),
        groups.length ? groups.map((g) => h('ul', { class: 'dlist' }, g.items.map(dItem))) : h('p', { class: 'empty' }, '宿、集合時間、費用の分け方など、決まったことをここに残しておくと、あとで聞き直さずに済みます。')),

      h('section', {},
        h('div', { class: 'sec-h' }, h('h2', {}, 'このあとの予定'), h('button', { type: 'button', class: 'btn sm', onclick: () => go('chart') }, '工程表を開く')),
        plans.length ? h('ul', { class: 'plist' }, plans.map((p) => {
          const x = p.x, day = Math.floor(x.sm / DAY);
          return h('li', { class: 'c-' + catOf(x.b.cat).id }, h('span', { class: 'p-when num' }, h('small', {}, fmtDay(day)), fmtClock(x.sm - day * DAY)), h('i', { class: 'li-c' }),
            h('span', { class: 'p-main' }, h('b', {}, x.b.title || catOf(x.b.cat).label), h('small', {}, p.who.join('・'))));
        })) : h('p', { class: 'empty' }, st().bars.length ? '時間の決まった予定は、このあとありません。' : 'まだ予定が入っていません。工程表から入れられます。')),

      h('section', {},
        h('div', { class: 'sec-h' }, h('h2', {}, 'チケット'), h('button', { type: 'button', class: 'btn sm', onclick: () => go('tickets') }, 'チケットを開く')),
        nextTickets(2).length ? nextTickets(2).map((t) => ticketCard(t, true)) : h('p', { class: 'empty' }, st().tickets.length ? 'このあと使うチケットはありません。' : '飛行機や新幹線の便名・座席・予約番号をまとめておけます。')),

      st().photos.length ? h('section', {},
        h('div', { class: 'sec-h' }, h('h2', {}, '写真'), h('button', { type: 'button', class: 'btn sm', onclick: () => go('photos') }, '写真を開く')),
        h('div', { class: 'ph-strip' }, st().photos.slice(-6).reverse().map((x) => h('button', { type: 'button', class: 'ph', 'aria-label': x.cap ? `写真 ${x.cap}` : '写真', onclick: () => go('photos') }, thumbOf(x))))) : null,

      h('section', {},
        h('div', { class: 'sec-h' }, h('h2', {}, 'チェックリスト'), h('button', { type: 'button', class: 'btn sm', onclick: () => go('check') }, 'チェックを開く')),
        ck.total ? h('div', { class: 'meters' }, meter('自分の分', ck.mine), meter('みんなで1つ', ck.shared))
          : h('p', { class: 'empty' }, '持ち物や予約の確認を、旅行の内容から自動で作れます。')));
    keepScroll(list);
  }
  /** しおりの表紙: 写真、名前、日付のスタンプ、出発までの日数、メンバー */
  function hyoshi(hero) {
    const info = st().info, im = coverFor('hero'), cv = info.cover, sp = stampText(info.start, info.end);
    const credit = im && cv && cv.k === 'wiki' && R.wikiPage(cv.page)
      ? h('p', { class: 'hy-credit' }, '写真: ', h('a', { href: R.wikiPage(cv.page), target: '_blank', rel: 'noopener noreferrer' }, `${cv.artist || 'ウィキメディア・コモンズ'}${cv.lic ? '(' + cv.lic + ')' : ''}`)) : null;
    return h('section', { class: 'hyoshi' + (im ? ' has-ph' : '') },
      h('div', { class: 'hy-ph' }, im,
        h('i', { class: 'tape t1', 'aria-hidden': 'true' }), h('i', { class: 'tape t2', 'aria-hidden': 'true' }),
        h('button', { type: 'button', class: 'hy-edit', onclick: coverSheet }, icon('camera'), h('span', {}, im ? '表紙を変える' : '表紙に写真を入れる'))),
      h('div', { class: 'hy-t' },
        h('div', { class: 'hy-tt' }, h('p', { class: 'hy-k' }, info.dest ? `${info.dest}への旅` : '旅のしおり'), h('h2', { class: 'hy-name' }, info.name)),
        h('div', { class: 'stamp', role: 'img', 'aria-label': `${tripDates(info.start, info.end)} ${sp.b}` }, h('small', {}, sp.y), h('b', { class: 'num' }, sp.a), h('small', {}, sp.b))),
      hero,
      st().members.length ? h('ul', { class: 'hy-mem', 'aria-label': 'メンバー' }, st().members.map((m) => h('li', {}, h('i', { class: 'dot', style: { background: colorOf(m) } }), m.name))) : null,
      credit);
  }
  /** 表紙の写真・行き先・しおりの色を決める */
  function coverSheet() {
    const info = st().info;
    let pos = info.pos == null ? 50 : info.pos, paper = R.paperOf(info.paper).id;
    let own = null, cand = null, removed = false;   // own: 自分の写真 / cand: さがした写真 / removed: はずす
    const dest = h('input', { type: 'text', maxlength: '30', placeholder: '例: 沖縄、箱根、ハワイ', value: info.dest || R.places.guess(info.name), autocomplete: 'off', enterkeyhint: 'search', 'aria-label': '行き先' });
    const prev = h('div', { class: 'cv-prev' });
    const file = h('input', { type: 'file', accept: 'image/*', hidden: true });
    const err = h('p', { class: 'err', role: 'alert' });
    sheet('表紙と背景', (body, close) => {
      const drawPrev = () => {
        let im = null;
        if (own) { im = h('img', { class: 'cv-img', alt: '' }); im.src = own.url; }
        else if (cand) { im = h('img', { class: 'cv-img', alt: '' }); im.referrerPolicy = 'no-referrer'; im.src = cand.tw; }
        else if (!removed) im = coverImg(info.cover, pos, (id) => trip.blobUrl(id));
        if (im) im.style.objectPosition = `50% ${pos}%`;
        prev.className = 'cv-prev paper-' + paper + (im ? ' has-ph' : '');
        prev.replaceChildren(im || h('span', {}, '写真なし(しおりの色だけ)'));
        off.hidden = !im;
      };
      const pk = placePicker({ auto: false, onPick: (c) => { cand = c; if (c) { own = null; removed = false; } drawPrev(); } });
      const off = h('button', { type: 'button', class: 'btn', onclick: () => { own = null; cand = null; removed = true; pk.unpick(); drawPrev(); } }, '写真をはずす');
      const find = () => { if (dest.value.trim()) pk.search(dest.value); else dest.focus(); };
      dest.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); dest.blur(); find(); } });
      file.addEventListener('change', async () => {
        const f = file.files[0]; file.value = '';
        if (!f) return;
        try {
          const [x] = await R.shrink(f, [{ max: 1600, q: 0.8 }]);
          if (own) URL.revokeObjectURL(own.url);
          own = { blob: x.blob, w: x.w, h: x.h, url: URL.createObjectURL(x.blob) }; cand = null; removed = false; pk.unpick(); drawPrev();
        } catch (e) { toast('この写真は読みこめませんでした'); }
      });
      const saveBtn = h('button', { type: 'button', class: 'btn pri grow', onclick: async () => {
        err.textContent = ''; saveBtn.disabled = true; saveBtn.textContent = '保存しています…';
        try {
          const old = info.cover;
          let next = old || null;
          if (own) { const id = 'c' + rid(10); await trip.putBlob(id, own.blob); next = { k: 'own', id, w: own.w, h: own.h }; }
          else if (cand) next = await R.places.resolve(cand);
          else if (removed) next = null;
          trip.put('info', Object.assign({}, st().info, { dest: dest.value.trim(), cover: next, pos, paper }));
          if (old && old.k === 'own' && (!next || next.id !== old.id)) trip.delBlob(old.id);
          close();
        } catch (e) { err.textContent = e && e.name === 'QuotaExceededError' ? 'この端末の保存場所がいっぱいで、写真を入れられませんでした。' : '保存できませんでした。もう一度ためしてください。'; saveBtn.disabled = false; saveBtn.textContent = '保存する'; }
      } }, '保存する');
      body.append(
        prev,
        h('div', { class: 'fld' }, h('span', { class: 'fld-l' }, '行き先の写真をさがす'),
          h('div', { class: 'row tight nowrap' }, dest, h('button', { type: 'button', class: 'btn', onclick: find }, 'さがす')), pk.el),
        h('div', { class: 'row tight' }, h('button', { type: 'button', class: 'btn grow', onclick: () => file.click() }, icon('camera'), '自分の写真を使う'), off), file,
        h('div', { class: 'fld' }, h('span', { class: 'fld-l' }, '写真の見せる位置'), chips([{ id: 15, label: '上のほう' }, { id: 50, label: 'まん中' }, { id: 85, label: '下のほう' }], [15, 50, 85].includes(pos) ? pos : 50, (v) => { pos = v; drawPrev(); })),
        h('div', { class: 'fld' }, h('span', { class: 'fld-l' }, 'しおりの色'), chips(R.PAPERS.map((p) => ({ id: p.id, label: p.label, swatch: true, color: p.cover, cls: 'paperchip' })), paper, (v) => { paper = v; drawPrev(); })),
        h('p', { class: 'fld-h' }, '表紙の写真と色は、メンバー全員のしおりに出ます。'),
        err, h('div', { class: 'sheet-f' }, saveBtn));
      drawPrev();
    }, { onClose: () => { if (own) URL.revokeObjectURL(own.url); } });
  }

  /* --- 写真(アルバム)と思い出のPDF --- */
  const thumbEls = new Map();
  let adding = null, waitTimer = 0;
  function thumbOf(p) {
    let im = thumbEls.get(p.id);
    if (!im) { im = h('img', { alt: '', decoding: 'async' }); thumbEls.set(p.id, im); }
    im.alt = p.cap || '写真';
    if (!im.dataset.ok && !im.dataset.busy) {
      im.dataset.busy = '1';
      trip.blobUrl('q' + p.id).then((u) => {
        delete im.dataset.busy;
        if (u) { im.src = u; im.dataset.ok = '1'; im.classList.remove('wait'); return; }
        // ほかの人が送っている途中かもしれないので、少し待ってからもう一度見にいく
        im.classList.add('wait');
        if (!waitTimer && !dead) waitTimer = setTimeout(() => { waitTimer = 0; if (tab === 'photos' || tab === 'sum') refresh(); }, 6500);
      });
    }
    return im;
  }
  async function addPhotos(files) {
    const list = files.filter((f) => /^image\//.test(f.type) || /\.(jpe?g|png|heic|heif|webp)$/i.test(f.name));
    if (!list.length || adding) return;
    const room = 300 - st().photos.length;
    if (room <= 0) { toast('写真は300枚までです'); return; }
    const todo = list.slice(0, Math.min(room, 40));
    let failed = 0, ok = 0, full = false;
    adding = { done: 0, total: todo.length }; refresh();
    for (const f of todo) {
      try {
        const [big, small] = await R.shrink(f, [{ max: 1400, q: 0.8 }, { max: 360, q: 0.72 }]);
        const id = rid(10), t = (await R.exifDate(f)) || localStamp(f.lastModified);
        await trip.putBlob('q' + id, small.blob);
        await trip.putBlob('p' + id, big.blob);
        trip.put('f', { id, w: big.w, h: big.h, t, cap: '', made: Date.now() });
        ok++;
      } catch (e) { failed++; if (e && e.name === 'QuotaExceededError') { full = true; break; } }
      adding.done++; refresh();
    }
    adding = null; refresh();
    if (full) toast('この端末の保存場所がいっぱいで、途中で止まりました', { long: true });
    else if (failed) toast(`${ok}枚を登録しました。${failed}枚は読みこめませんでした`, { long: true });
    else toast(list.length > todo.length ? `${ok}枚を登録しました(一度に入れられるのは40枚までです)` : `${ok}枚を登録しました`, { long: list.length > todo.length });
  }
  async function removePhoto(p) {
    const [big, small] = await Promise.all([trip.getBlob('p' + p.id), trip.getBlob('q' + p.id)]);
    trip.remove('f', p.id); thumbEls.delete(p.id);
    await trip.delBlob('p' + p.id); await trip.delBlob('q' + p.id);
    toast('写真を削除しました', { undo: async () => { if (small) await trip.putBlob('q' + p.id, small); if (big) await trip.putBlob('p' + p.id, big); trip.put('f', p); } });
  }
  function viewPhoto(p) {
    const im = h('img', { alt: p.cap || '写真' });
    trip.blobUrl('q' + p.id).then((u) => { if (u && !im.src) im.src = u; });
    trip.blobUrl('p' + p.id).then((u) => { if (u) im.src = u; });
    const cap = h('input', { type: 'text', maxlength: '30', placeholder: '例: 美ら海水族館にて', value: p.cap || '', autocomplete: 'off', enterkeyhint: 'done' });
    const day = h('input', { type: 'date', value: p.t ? String(p.t).slice(0, 10) : '' });
    sheet('写真', (body, close) => {
      body.append(h('form', { class: 'form tight', onsubmit: (e) => {
        e.preventDefault();
        const keep = p.t && String(p.t).slice(0, 10) === day.value ? p.t : day.value;
        trip.put('f', Object.assign({}, p, { cap: cap.value.trim(), t: keep || '' }));
        close();
      } },
        h('div', { class: 'pv' }, im),
        field('ひとこと(入れなくてもよい)', cap, 'PDFにするとき、写真の下に入ります。'),
        field('撮った日', day),
        h('button', { type: 'button', class: 'btn', onclick: async (e) => {
          e.target.disabled = true;
          const b = await trip.getBlob('p' + p.id);
          if (!b) { toast('写真をまだ読みこめていません'); e.target.disabled = false; return; }
          const id = 'c' + rid(10), old = st().info.cover;
          try { await trip.putBlob(id, b); } catch (ex) { toast('表紙にできませんでした'); e.target.disabled = false; return; }
          trip.put('info', Object.assign({}, st().info, { cover: { k: 'own', id, w: p.w, h: p.h }, pos: 50 }));
          if (old && old.k === 'own') trip.delBlob(old.id);
          close(); toast('表紙にしました');
        } }, 'この写真を表紙にする'),
        p.by ? h('p', { class: 'fine' }, `登録した人: ${p.by}　${fmtStamp(p.at)}`) : null,
        h('div', { class: 'sheet-f' },
          h('button', { type: 'button', class: 'btn danger', onclick: () => { close(); removePhoto(p); } }, '削除'),
          h('button', { type: 'submit', class: 'btn pri grow' }, '保存する'))));
    });
  }
  /** 思い出のページに入れる、日ごとの行程 */
  function dayLines() {
    const info = st().info, d0 = dateToDay(info.start), d1 = dateToDay(info.end || info.start), out = [];
    const all = st().bars.filter((b) => b.cat !== 'ng' && memberName(b.who)).map((b) => Object.assign({ b }, barRange(b)));
    for (let d = d0; d <= d1 && out.length < 7; d++) {
      const names = [];
      for (const x of all.filter((v) => Math.floor(v.sm / DAY) === d).sort((a, b) => (a.b.allDay ? 1 : 0) - (b.b.allDay ? 1 : 0) || a.sm - b.sm)) {
        const t = x.b.title || catOf(x.b.cat).label;
        if (!names.includes(t)) names.push(t);
      }
      if (names.length) out.push({ label: `${d - d0 + 1}日目 ${fmtDay(d)}`, text: names.join(' → ') });
    }
    return out;
  }
  function memorySheet() {
    const info = st().info, photos = st().photos, MAX = 24;
    if (!photos.length) { toast('先に写真を登録してください'); return; }
    let picked = new Set(photos.slice(0, MAX).map((p) => p.id));
    const days = dayLines(), urls = [];
    const note = h('input', { type: 'text', maxlength: '40', placeholder: '例: また行こうね!', autocomplete: 'off', enterkeyhint: 'done' });
    const withDays = h('input', { type: 'checkbox', checked: days.length ? true : null });
    const grid = h('div', { class: 'ph-grid pick' }), cnt = h('p', { class: 'fld-h', role: 'status' }), out = h('div', { class: 'mem-out' });
    const err = h('p', { class: 'err', role: 'alert' });
    sheet('思い出を1枚のPDFにする', (body, close) => {
      const drawGrid = () => {
        grid.replaceChildren(...photos.map((p) => {
          const on = picked.has(p.id), im = h('img', { alt: p.cap || '写真', loading: 'lazy' });
          trip.blobUrl('q' + p.id).then((u) => { if (u) im.src = u; });
          return h('button', { type: 'button', class: 'ph' + (on ? ' on' : ''), 'aria-pressed': String(on), onclick: () => {
            if (on) picked.delete(p.id); else if (picked.size >= MAX) { toast(`1枚に入れられるのは${MAX}枚までです`); return; } else picked.add(p.id);
            drawGrid();
          } }, im, h('i', { class: 'ph-ck', 'aria-hidden': 'true' }, on ? icon('tick') : null));
        }));
        cnt.textContent = `${picked.size}枚えらんでいます(${MAX}枚まで)。枚数が少ないほど、1枚ずつ大きく入ります。`;
      };
      const go = h('button', { type: 'button', class: 'btn pri grow' }, 'PDFを作る');
      go.addEventListener('click', async () => {
        const sel = photos.filter((p) => picked.has(p.id));
        err.textContent = '';
        if (!sel.length) { err.textContent = '入れる写真を1枚以上えらんでください。'; return; }
        go.disabled = true;
        try {
          const items = [];
          for (let i = 0; i < sel.length; i++) {
            go.textContent = `写真を読みこんでいます… ${i + 1}/${sel.length}`;
            const u = await trip.blobUrl('p' + sel[i].id);
            if (!u) continue;
            const im = await R.loadImage(u);
            items.push({ im, w: im.naturalWidth, h: im.naturalHeight, cap: sel[i].cap || '' });
          }
          if (!items.length) throw new Error('nophoto');
          go.textContent = 'ページを作っています…';
          const d0 = dateToDay(info.start), d1 = dateToDay(info.end || info.start), a = dayParts(d0), z = dayParts(d1), sp = stampText(info.start, info.end);
          const canvas = await R.renderMemory({
            title: info.name, dest: info.dest || '', paper: info.paper, note: note.value.trim(),
            dateText: d0 === d1 ? `${a.y}年${a.m}月${a.d}日(${WD[a.w]})` : `${a.y}年${a.m}月${a.d}日(${WD[a.w]})〜${a.y === z.y ? '' : z.y + '年'}${z.m}月${z.d}日(${WD[z.w]})`,
            spanText: sp.b, stampA: sp.a, stampB: sp.y,
            members: st().members.map((m) => m.name), photos: items, days: withDays.checked ? days : [],
          });
          const jpeg = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.9));
          if (!jpeg) throw new Error('canvas');
          const pdf = R.pdfFromJpeg(new Uint8Array(await jpeg.arrayBuffer()), canvas.width, canvas.height, `${info.name} 旅の思い出`);
          canvas.width = canvas.height = 0;
          const base = `${safeName(info.name)} 旅の思い出`, url = URL.createObjectURL(jpeg);
          urls.push(url);
          const pdfFile = (() => { try { return new File([pdf], base + '.pdf', { type: 'application/pdf' }); } catch (e) { return null; } })();
          const canShare = !!(pdfFile && navigator.canShare && navigator.canShare({ files: [pdfFile] }));
          const pv = h('img', { class: 'mem-pv', alt: 'できあがったページ' }); pv.src = url;
          out.replaceChildren(
            h('p', { class: 'okmsg' }, 'できました。A4たて1ページのPDFです。'), pv,
            h('div', { class: 'stack' },
              canShare ? h('button', { type: 'button', class: 'btn pri big', onclick: () => { navigator.share({ files: [pdfFile], title: base }).catch(() => {}); } }, 'PDFを保存・共有する') : null,
              h('button', { type: 'button', class: 'btn big' + (canShare ? '' : ' pri'), onclick: () => saveBlob(pdf, base + '.pdf') }, 'PDFをダウンロード'),
              h('button', { type: 'button', class: 'btn big', onclick: () => saveBlob(jpeg, base + '.jpg') }, '画像(JPEG)で保存')));
          go.textContent = 'もう一度作る';
          requestAnimationFrame(() => out.scrollIntoView({ block: 'start', behavior: 'smooth' }));
        } catch (e) {
          console.error(e);
          err.textContent = e && e.message === 'nophoto' ? '写真をまだ読みこめていません。電波のある所で、もう一度ためしてください。' : 'ページを作れませんでした。写真の枚数を減らして、もう一度ためしてください。';
          go.textContent = 'PDFを作る';
        } finally { go.disabled = false; }
      });
      body.append(
        h('p', { class: 'lead' }, '写真と旅行の名前・日にち・メンバーを、A4の紙1枚にまとめます。入れる写真をタップでえらんでください。'),
        grid, cnt,
        field('ひとこと(入れなくてもよい)', note),
        days.length ? h('label', { class: 'check' }, withDays, '行程(日ごとの予定)も入れる') : null,
        err, out,
        h('div', { class: 'sheet-f' }, go));
      drawGrid();
    }, { onClose: () => urls.forEach((u) => URL.revokeObjectURL(u)) });
  }
  function drawPhotos() {
    const info = st().info, d0 = dateToDay(info.start), d1 = dateToDay(info.end || info.start), photos = st().photos;
    const dayOf = (p) => (p.t ? dateToDay(String(p.t).slice(0, 10)) : null);
    const days = [...new Set(photos.map(dayOf))].sort((a, b) => (a == null ? 1e9 : a) - (b == null ? 1e9 : b));
    for (const id of [...thumbEls.keys()]) if (!photos.some((p) => p.id === id)) thumbEls.delete(id);
    const list = h('div', { class: 'list album' },
      h('div', { class: 'row tight top' },
        h('button', { type: 'button', class: 'btn pri grow', disabled: adding ? true : null, onclick: () => photoFile.click() }, adding ? `登録しています… ${adding.done}/${adding.total}` : '＋ 写真を登録する'),
        photos.length ? h('button', { type: 'button', class: 'btn grow', onclick: memorySheet }, '思い出をPDFにする') : null),
      !photos.length ? h('p', { class: 'empty' }, '旅行の写真を登録すると、メンバー全員で見られます。えらんだ写真を、思い出として1枚のPDFにまとめることもできます。') : null,
      days.map((day) => {
        const items = photos.filter((p) => dayOf(p) === day), p = day == null ? null : dayParts(day);
        return h('section', { class: 'ld' },
          p ? h('div', { class: 'ld-h' + (p.w === 0 ? ' sun' : p.w === 6 ? ' sat' : '') }, h('b', { class: 'num' }, `${p.m}/${p.d}`), h('span', { class: 'wd' }, `(${WD[p.w]})`),
            day >= d0 && day <= d1 && d1 > d0 ? h('span', { class: 'nth' }, `${day - d0 + 1}日目`) : null, h('span', { class: 'nth cnt' }, `${items.length}枚`))
            : h('div', { class: 'ld-h' }, h('b', {}, '日付なし'), h('span', { class: 'nth cnt' }, `${items.length}枚`)),
          h('div', { class: 'ph-grid' }, items.map((x) => h('button', { type: 'button', class: 'ph', 'aria-label': x.cap ? `写真 ${x.cap}` : '写真', onclick: () => viewPhoto(x) }, thumbOf(x), x.cap ? h('span', { class: 'ph-cap' }, x.cap) : null))));
      }),
      h('p', { class: 'fine' }, '写真は、この端末で小さくしてから暗号化して送ります。見られるのは、合言葉を知っているメンバーだけです。'));
    keepScroll(list);
  }

  function meter(label, p) {
    if (!p.total) return null;
    return h('div', { class: 'meter' }, h('span', { class: 'meter-l' }, label, h('b', { class: 'num' }, `${p.done}/${p.total}`)),
      h('span', { class: 'meter-b', role: 'img', 'aria-label': `${label} ${p.total}件のうち${p.done}件が済み` }, h('i', { style: { width: Math.round((p.done / p.total) * 100) + '%' } })));
  }

  /* --- チケット --- */
  let tkMine = false;
  /** この予定のもとになっているチケット(なければ null) */
  function ticketOf(b) { return (b && b.tk && st().tickets.find((t) => t.id === b.tk)) || null; }
  const tkMembers = (t) => (t.who || []).filter((id) => st().members.some((m) => m.id === id));
  const tkForAll = (t) => { const ids = tkMembers(t); return !ids.length || (ids.length === st().members.length && ids.length > 1); };
  const tkWhoNames = (t) => (tkForAll(t) ? ['みんな'] : tkMembers(t).map(memberName));
  /** チケットの内容を、工程表のバーに写す(全員ぶんなら「みんな」の行に1本、そうでなければ1人1本) */
  function syncTicketBars(t) {
    // バーの名前(id)はチケットと人から決める。2台で同時に保存しても、同じバーが2本にならない
    const linked = st().bars.filter((b) => b.tk === t.id);
    const tm = tkTimes(t);
    const want = t.chart !== false && tm.sm != null ? (tkForAll(t) ? ['all'] : tkMembers(t)) : [];
    for (const b of linked) if (!want.includes(b.who)) trip.remove('b', b.id);
    for (const who of want) {
      const cur = linked.find((b) => b.who === who);
      trip.put('b', Object.assign({}, cur || { id: 'tk' + t.id + who }, { who, title: tkTitle(t), cat: t.kind === 'etc' ? 'play' : 'move', allDay: false, s: minToDt(tm.sm), e: minToDt(tm.em != null ? tm.em : tm.sm + 60), memo: t.seat ? `座席 ${t.seat}` : '', tk: t.id }));
    }
  }
  function removeTicket(t) {
    const bars = st().bars.filter((b) => b.tk === t.id);
    bars.forEach((b) => trip.remove('b', b.id));
    trip.remove('t', t.id);
    return () => { trip.put('t', t); bars.forEach((b) => trip.put('b', b)); };
  }
  function nextTickets(limit) {
    const now = nowMin();
    return st().tickets.filter((t) => { const tm = tkTimes(t); const end = tm.em != null ? tm.em : tm.sm != null ? tm.sm + 60 : tm.day != null ? (tm.day + 1) * DAY : -1; return end > now; }).slice(0, limit);
  }
  function editTicket(t, preset) {
    const isNew = !t, me = trip.me(), info = st().info;
    const d = Object.assign({ kind: 'air', no: '', from: '', to: '', s: info.start, e: '', seat: '', code: '', price: '', memo: '', link: '', status: 'booked', chart: true, who: me ? [me.id] : [] }, preset || {}, t || {});
    let who = new Set(tkMembers(d));
    const inp = (attrs) => h('input', Object.assign({ type: 'text', autocomplete: 'off' }, attrs));
    const no = inp({ maxlength: '40', value: d.no, enterkeyhint: 'next' }), from = inp({ maxlength: '30', value: d.from, enterkeyhint: 'next' }), to = inp({ maxlength: '30', value: d.to, enterkeyhint: 'next' });
    const sD = h('input', { type: 'date', value: String(d.s || '').slice(0, 10), required: true }), sT = h('input', { type: 'time', value: String(d.s || '').slice(11) });
    const eD = h('input', { type: 'date', value: String(d.e || d.s || '').slice(0, 10) }), eT = h('input', { type: 'time', value: String(d.e || '').slice(11) });
    const seat = inp({ maxlength: '60', value: d.seat }), code = inp({ maxlength: '40', value: d.code, autocapitalize: 'characters', spellcheck: 'false' });
    const price = inp({ maxlength: '30', value: d.price, placeholder: '例: 1人 12,800円' });
    const link = h('input', { type: 'url', inputmode: 'url', maxlength: '300', value: d.link || '', placeholder: 'https://', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
    const memo = h('textarea', { rows: '2', maxlength: '400', placeholder: '搭乗口、受け取り方、QRコードの場所など' }); memo.value = d.memo || '';
    const toChart = h('input', { type: 'checkbox', checked: d.chart !== false ? true : null });
    const err = h('p', { class: 'err', role: 'alert' });
    const L = { no: h('span', { class: 'fld-l' }), from: h('span', { class: 'fld-l' }), to: h('span', { class: 'fld-l' }), dep: h('span', { class: 'when-l' }), arr: h('span', { class: 'when-l' }) };
    const toFld = h('label', { class: 'fld' }, L.to, to), arrow = h('i', { class: 'route-a', 'aria-hidden': 'true' }, '→');
    const route = h('div', { class: 'route' }, h('label', { class: 'fld' }, L.from, from), arrow, toFld);
    const relabel = () => {
      const k = tkKind(d.kind);
      L.no.textContent = k.no; no.placeholder = k.noPh; L.from.textContent = k.from; L.to.textContent = k.to || ''; L.dep.textContent = k.dep; L.arr.textContent = k.arr;
      toFld.hidden = !k.to; arrow.hidden = !k.to; route.classList.toggle('one', !k.to); seat.placeholder = k.seatPh;
      sD.setAttribute('aria-label', k.dep + 'の日'); sT.setAttribute('aria-label', k.dep + 'の時刻'); eD.setAttribute('aria-label', k.arr + 'の日'); eT.setAttribute('aria-label', k.arr + 'の時刻');
    };
    relabel();
    sD.addEventListener('change', () => { if (!eD.value || eD.value < sD.value) eD.value = sD.value; });
    sheet(isNew ? 'チケットを登録する' : 'チケットを変える', (body, close) => {
      const members = st().members.map((m) => ({ id: m.id, label: m.name, swatch: true, color: colorOf(m) }));
      const whoBox = h('div', {});
      const drawWho = () => whoBox.replaceChildren(chips(members, who, (v) => { who = v; }, { multi: true, allowNone: true }));
      drawWho();
      body.append(h('form', { class: 'form tight', onsubmit: (e) => {
        e.preventDefault(); err.textContent = '';
        const k = tkKind(d.kind);
        const rec = { kind: d.kind, no: no.value.trim(), from: from.value.trim(), to: k.to ? to.value.trim() : '', seat: seat.value.trim(), code: code.value.trim(), price: price.value.trim(), memo: memo.value.trim(), status: d.status, chart: toChart.checked, who: [...who] };
        if (!sD.value) { err.textContent = `${k.dep}の日を入れてください。`; return; }
        if (!rec.no && !rec.from && !rec.to) { err.textContent = `「${k.no}」か「${k.from}」を入れてください。`; return; }
        rec.s = sT.value ? `${sD.value}T${sT.value}` : sD.value;
        rec.e = eT.value ? `${eD.value || sD.value}T${eT.value}` : '';
        if (rec.e && rec.s.length > 10 && !(dtToMin(rec.e) > dtToMin(rec.s))) { err.textContent = `${k.arr}は、${k.dep}より後にしてください。日をまたぐときは、${k.arr}の日を次の日にします。`; return; }
        const lk = link.value.trim();
        if (lk && !safeLink(lk)) { err.textContent = 'リンクは https:// で始まるものを入れてください。'; return; }
        rec.link = lk;
        const saved = trip.put('t', Object.assign({}, t || { id: rid(10), made: Date.now() }, rec));
        syncTicketBars(saved);
        close();
        if (isNew) toast(rec.chart && rec.s.length > 10 ? '登録しました。工程表にも入れました' : '登録しました');
      } },
        h('div', { class: 'fld' }, h('span', { class: 'fld-l' }, '種類'), chips(TK_KINDS.map((k) => ({ id: k.id, label: k.label })), d.kind, (v) => { d.kind = v; relabel(); })),
        h('label', { class: 'fld' }, L.no, no),
        route,
        h('div', { class: 'fld' }, h('span', { class: 'fld-l' }, 'いつ'),
          h('div', { class: 'when' }, h('div', { class: 'when-r' }, L.dep, sD, sT), h('div', { class: 'when-r' }, L.arr, eD, eT)),
          h('span', { class: 'fld-h' }, '時刻が決まっていなければ、空のままでかまいません。')),
        h('div', { class: 'fld' }, h('span', { class: 'fld-l' }, 'だれの分(同じ便に乗る人)'), whoBox,
          h('div', { class: 'row tight' }, h('button', { type: 'button', class: 'btn sm', onclick: () => { who = new Set(st().members.map((m) => m.id)); drawWho(); } }, '全員'),
            me ? h('button', { type: 'button', class: 'btn sm', onclick: () => { who = new Set([me.id]); drawWho(); } }, '自分だけ') : null)),
        h('div', { class: 'fld' }, h('span', { class: 'fld-l' }, '手配'), chips([{ id: 'booked', label: '取った' }, { id: 'todo', label: 'まだ取っていない' }], d.status, (v) => { d.status = v; })),
        h('div', { class: 'row2' }, field('座席', seat), field('予約番号', code)),
        h('span', { class: 'fld-h' }, '予約番号は、この旅行のメンバー全員に見えます。'),
        field('料金(入れなくてもよい)', price),
        field('メモ', memo),
        field('予約のページのリンク(入れなくてもよい)', link),
        h('label', { class: 'check' }, toChart, '工程表にも入れる(時刻があるとき)'),
        err,
        !isNew && t.by ? h('p', { class: 'fine' }, `最後に変えた人: ${t.by}　${fmtStamp(t.at)}`) : null,
        h('div', { class: 'sheet-f' },
          isNew ? null : h('button', { type: 'button', class: 'btn danger', onclick: () => { const undo = removeTicket(t); close(); toast('削除しました', { undo }); } }, '削除'),
          h('button', { type: 'submit', class: 'btn pri grow' }, isNew ? '登録する' : '保存する'))));
    });
  }
  /** 切符の形の表示。上をタップすると変更、下に座席と予約番号 */
  function ticketCard(t, compact) {
    const k = tkKind(t.kind), tm = tkTimes(t);
    const clock = (m) => fmtClock(m - Math.floor(m / DAY) * DAY);
    const dep = tm.sm != null ? clock(tm.sm) : '';
    let arr = '';
    if (tm.em != null) { const gap = Math.floor(tm.em / DAY) - Math.floor(tm.sm / DAY); arr = (gap === 1 ? '翌' : gap > 1 ? fmtDay(Math.floor(tm.em / DAY), false) + ' ' : '') + clock(tm.em); }
    const kv = (label, val, extra) => (val ? h('span', { class: 'tk-kv' }, h('small', {}, label), h('b', {}, val), extra || null) : null);
    const href = safeLink(t.link);
    return h('article', { class: 'tk' + (t.status === 'todo' ? ' todo' : '') },
      h('button', { type: 'button', class: 'tk-top', 'aria-label': `${tkTitle(t)} を変える`, onclick: () => editTicket(t) },
        h('span', { class: 'tk-kind' }, icon(k.icon), h('span', {}, k.label), t.no ? h('b', { class: 'tk-no' }, t.no) : null, h('span', { class: 'sp' }),
          compact && tm.day != null ? h('span', { class: 'tk-date num' }, fmtDay(tm.day)) : null, t.status === 'todo' ? h('span', { class: 'tag todo' }, 'まだ取っていない') : null),
        k.to
          ? h('span', { class: 'tk-route' }, h('span', { class: 'tk-st' }, h('b', {}, t.from || '—'), h('span', { class: 'num' }, dep || '　')), h('i', { class: 'tk-arrow', 'aria-hidden': 'true' }),
            h('span', { class: 'tk-st end' }, h('b', {}, t.to || '—'), h('span', { class: 'num' }, arr || '　')))
          : h('span', { class: 'tk-route one' }, h('span', { class: 'tk-st' }, t.from ? h('b', {}, t.from) : null, dep ? h('span', { class: 'num' }, [dep, arr].filter(Boolean).join('〜')) : null))),
      h('div', { class: 'tk-bot' },
        t.seat || t.code || (!compact && t.price) ? h('div', { class: 'tk-kvs' }, kv('座席', t.seat),
          kv('予約番号', t.code, h('button', { type: 'button', class: 'btn sm', 'aria-label': '予約番号をコピー', onclick: async () => { toast((await copyText(t.code)) ? '予約番号をコピーしました' : 'コピーできませんでした'); } }, 'コピー')),
          compact ? null : kv('料金', t.price)) : null,
        !compact && t.memo ? h('p', { class: 'tk-memo' }, t.memo) : null,
        h('div', { class: 'tk-foot' }, h('span', { class: 'tk-who' }, tkWhoNames(t).join('・')),
          !compact && href ? h('a', { class: 'btn sm', href, target: '_blank', rel: 'noopener noreferrer' }, '予約のページを開く') : null)));
  }
  function drawTickets() {
    const info = st().info, d0 = dateToDay(info.start), d1 = dateToDay(info.end || info.start), today = Math.floor(nowMin() / DAY);
    const me = trip.me();
    const all = st().tickets, shown = tkMine && me ? all.filter((t) => tkForAll(t) || tkMembers(t).includes(me.id)) : all;
    const days = [...new Set(shown.map((t) => tkTimes(t).day))].sort((a, b) => a - b);
    const list = h('div', { class: 'list tickets' },
      h('button', { type: 'button', class: 'btn pri big', onclick: () => editTicket(null) }, '＋ チケットを登録する'),
      all.length && me && st().members.length > 1 ? chips([{ id: 'all', label: 'みんなの分' }, { id: 'mine', label: '自分の分だけ' }], tkMine ? 'mine' : 'all', (v) => { tkMine = v === 'mine'; drawTickets(); }, { wrap: false }) : null,
      !all.length ? h('p', { class: 'empty' }, '飛行機や新幹線などの便名・時刻・座席・予約番号を、ここにまとめておけます。登録すると、工程表にも自動で入ります。') : null,
      all.length && !shown.length ? h('p', { class: 'empty' }, '自分の分のチケットは、まだありません。') : null,
      days.map((day) => {
        const p = dayParts(day);
        return h('section', { class: 'ld' },
          h('div', { class: 'ld-h' + (p.w === 0 ? ' sun' : p.w === 6 ? ' sat' : '') + (day === today ? ' today' : '') }, h('b', { class: 'num' }, `${p.m}/${p.d}`), h('span', { class: 'wd' }, `(${WD[p.w]})`),
            day >= d0 && day <= d1 && d1 > d0 ? h('span', { class: 'nth' }, `${day - d0 + 1}日目`) : null),
          shown.filter((t) => tkTimes(t).day === day).map((t) => ticketCard(t, false)));
      }));
    keepScroll(list);
  }

  /* --- チェックリスト --- */
  const tickKey = (it, who) => it.id + '_' + (it.scope === 'one' ? 'all' : who);
  const ticked = (it, who) => !!st().ticks[tickKey(it, who)];
  function progress(it) {
    if (it.scope === 'one') return { done: ticked(it) ? 1 : 0, total: 1 };
    const ms = st().members;
    return { done: ms.filter((m) => ticked(it, m.id)).length, total: ms.length };
  }
  function setTick(it, who, on) { const id = tickKey(it, who); if (on) { if (!st().ticks[id]) trip.put('x', { id }); } else if (st().ticks[id]) trip.remove('x', id); }
  function checkGroups() {
    const names = CK_GROUPS.slice();
    for (const it of st().checks) if (!names.includes(it.group || '持ち物')) names.push(it.group);
    return names.map((name) => ({ name, items: st().checks.filter((it) => (it.group || '持ち物') === name) })).filter((g) => g.items.length);
  }
  function checkStats() {
    const mine = { done: 0, total: 0 }, shared = { done: 0, total: 0 };
    for (const it of st().checks) {
      if (it.scope === 'one') { shared.total++; if (ticked(it)) shared.done++; }
      else if (reg.me) { mine.total++; if (ticked(it, reg.me)) mine.done++; }
    }
    return { mine, shared, done: mine.done + shared.done, total: mine.total + shared.total };
  }
  function removeCheck(it) {
    const ticks = Object.keys(st().ticks).filter((id) => id.startsWith(it.id + '_'));
    ticks.forEach((id) => trip.remove('x', id));
    trip.remove('c', it.id);
    return () => { trip.put('c', it); ticks.forEach((id) => trip.put('x', { id })); };
  }
  function addCheck(text, group, scope) {
    const t = String(text || '').trim();
    if (!t) return null;
    return trip.put('c', { id: rid(10), text: t.slice(0, 60), group, scope: scope || defaultScope(group), order: Date.now() + Math.random() });
  }
  function editCheck(it, presetGroup) {
    const isNew = !it;
    const d = Object.assign({ text: '', group: presetGroup || '持ち物', scope: defaultScope(presetGroup || '持ち物'), who: '' }, it || {});
    const text = h('input', { type: 'text', maxlength: '60', placeholder: '例: 充電器', value: d.text, autocomplete: 'off', enterkeyhint: 'done' });
    const groupIn = h('input', { type: 'text', maxlength: '16', placeholder: '新しいグループ名', autocomplete: 'off' });
    const err = h('p', { class: 'err', role: 'alert' });
    const groups = [...new Set(CK_GROUPS.concat(st().checks.map((c) => c.group || '持ち物'), [d.group]))];
    sheet(isNew ? 'チェック項目を追加する' : 'チェック項目を変える', (body, close) => {
      const extra = h('div', { class: 'fld' });
      const drawExtra = () => {
        if (d.scope === 'one') extra.replaceChildren(h('span', { class: 'fld-l' }, '担当'), chips([{ id: '', label: '決めない' }].concat(st().members.map((m) => ({ id: m.id, label: m.name, swatch: true, color: colorOf(m) }))), d.who || '', (v) => { d.who = v; }));
        else if (!isNew) extra.replaceChildren(h('span', { class: 'fld-l' }, 'だれが済んだか(タップで切り替え)'),
          chips(st().members.map((m) => ({ id: m.id, label: m.name, swatch: true, color: colorOf(m) })), new Set(st().members.filter((m) => ticked(it, m.id)).map((m) => m.id)), (set) => { for (const m of st().members) setTick(it, m.id, set.has(m.id)); }, { multi: true, allowNone: true }));
        else extra.replaceChildren();
      };
      drawExtra();
      body.append(h('form', { class: 'form tight', onsubmit: (e) => {
        e.preventDefault();
        const t = text.value.trim();
        if (!t) { err.textContent = '内容を入れてください。'; return; }
        const group = groupIn.value.trim() || d.group;
        if (isNew) trip.put('c', { id: rid(10), text: t, group, scope: d.scope, who: d.scope === 'one' ? d.who : '', order: Date.now() });
        else {
          if (it.scope !== d.scope) Object.keys(st().ticks).filter((id) => id.startsWith(it.id + '_')).forEach((id) => trip.remove('x', id));
          trip.put('c', Object.assign({}, it, { text: t, group, scope: d.scope, who: d.scope === 'one' ? d.who : '' }));
        }
        close();
      } },
        field('内容', text),
        h('div', { class: 'fld' }, h('span', { class: 'fld-l' }, 'グループ'), chips(groups.map((g) => ({ id: g, label: g })), d.group, (v) => { d.group = v; groupIn.value = ''; }), groupIn),
        h('div', { class: 'fld' }, h('span', { class: 'fld-l' }, 'チェックのしかた'),
          chips([{ id: 'each', label: '各自でチェック' }, { id: 'one', label: 'みんなで1つ' }], d.scope, (v) => { d.scope = v; drawExtra(); }),
          h('span', { class: 'fld-h' }, '「各自」は持ち物のように1人ずつ、「みんなで1つ」は予約のようにだれかが済ませればよいものに使います。')),
        extra, err,
        h('div', { class: 'sheet-f' },
          isNew ? null : h('button', { type: 'button', class: 'btn danger', onclick: () => { const undo = removeCheck(it); close(); toast('削除しました', { undo }); } }, '削除'),
          h('button', { type: 'submit', class: 'btn pri grow' }, isNew ? '追加する' : '保存する'))));
    });
  }
  function autoChecks() {
    const sug = suggestChecks(st());
    if (!sug.length) { toast('いまの内容から足せる候補は、もう全部入っています'); return; }
    const picked = new Set(sug.map((_, i) => i));
    sheet('チェックリストを自動で作る', (body, close) => {
      const count = h('button', { type: 'button', class: 'btn pri grow' });
      const upd = () => { count.textContent = picked.size ? `えらんだ${picked.size}件を追加する` : '追加しないで閉じる'; };
      const box = h('div', { class: 'auto' });
      for (const g of [...new Set(sug.map((s) => s.group))]) {
        box.append(h('h3', { class: 'auto-h' }, g));
        sug.forEach((s, i) => {
          if (s.group !== g) return;
          const cb = h('input', { type: 'checkbox', checked: true });
          cb.addEventListener('change', () => { if (cb.checked) picked.add(i); else picked.delete(i); upd(); });
          box.append(h('label', { class: 'check auto-i' }, cb, h('span', {}, s.text, h('small', {}, s.scope === 'one' ? 'みんなで1つ' : '各自'))));
        });
      }
      count.addEventListener('click', () => {
        const made = [];
        let n = 0;
        sug.forEach((s, i) => { if (picked.has(i)) { const r = trip.put('c', { id: rid(10), text: s.text, group: s.group, scope: s.scope, who: '', order: Date.now() + (n++) }); made.push(r.id); } });
        close();
        if (made.length) toast(`${made.length}件を追加しました`, { undo: () => made.forEach((id) => trip.remove('c', id)) });
      });
      upd();
      body.append(h('p', { class: 'lead' }, '旅行の期間・工程表・決まったことから、要りそうなものを出しました。いらないものはチェックを外してください。'),
        h('div', { class: 'row tight' }, h('button', { type: 'button', class: 'btn sm', onclick: () => { box.querySelectorAll('input').forEach((c, i) => { c.checked = true; }); sug.forEach((_, i) => picked.add(i)); upd(); } }, 'すべてえらぶ'),
          h('button', { type: 'button', class: 'btn sm', onclick: () => { box.querySelectorAll('input').forEach((c) => { c.checked = false; }); picked.clear(); upd(); } }, 'すべて外す')),
        box, h('div', { class: 'sheet-f' }, count));
    });
  }
  function tidyChecks() {
    const all = st().checks, finished = all.filter((it) => { const p = progress(it); return p.total > 0 && p.done >= p.total; });
    sheet('チェックリストを整理する', (body, close) => {
      const wipe = (items, msg) => async () => {
        close();
        if (!items.length) { toast('消すものがありません'); return; }
        if (!(await ask('まとめて消す', `${items.length}件を消します。`, '消す', true))) return;
        const undos = items.map(removeCheck);
        toast(msg, { undo: () => undos.forEach((u) => u()) });
      };
      body.append(h('div', { class: 'stack' },
        h('button', { type: 'button', class: 'btn big', onclick: wipe(finished, '済んだものを消しました') }, `全員が済んだものを消す(${finished.length}件)`),
        h('button', { type: 'button', class: 'btn big danger', onclick: wipe(all, 'すべて消しました') }, `すべて消す(${all.length}件)`)),
        h('p', { class: 'fld-h' }, '1つずつ消すときは、項目の名前をタップして「削除」を押します。'));
    });
  }
  function drawCheck() {
    const groups = checkGroups(), ck = checkStats(), me = trip.me();
    const row = (it) => {
      const p = progress(it), mineOn = it.scope === 'one' ? ticked(it) : (me ? ticked(it, me.id) : false);
      const sub = it.scope === 'one' ? (it.who && memberName(it.who) ? `担当: ${memberName(it.who)}` : 'みんなで1つ') : null;
      return h('li', { class: 'ck' + (mineOn ? ' on' : '') },
        h('button', { type: 'button', class: 'ckb', role: 'checkbox', 'aria-checked': String(mineOn), 'aria-label': `${it.text} ${mineOn ? '済み' : 'まだ'}`, onclick: () => {
          if (it.scope !== 'one' && !me) { whoAmI(true); return; }
          setTick(it, me ? me.id : 'all', !mineOn);
        } }, mineOn ? icon('tick') : null),
        h('button', { type: 'button', class: 'ck-t', onclick: () => editCheck(it) }, h('span', { class: 'ck-n' }, it.text), sub ? h('small', {}, sub) : null),
        it.scope === 'one' ? null : h('button', { type: 'button', class: 'ck-p num' + (p.done >= p.total && p.total ? ' full' : ''), 'aria-label': `${p.total}人のうち${p.done}人が済み。くわしく見る`, onclick: () => editCheck(it) }, `${p.done}/${p.total}`));
    };
    const quick = (g) => {
      const input = h('input', { type: 'text', maxlength: '60', placeholder: `「${g}」に追加`, autocomplete: 'off', enterkeyhint: 'done', 'aria-label': `${g}に追加する項目` });
      // 続けて入れられるよう、入力らんはそのまま残す(キーボードを閉じさせない)
      return h('form', { class: 'ck-add', onsubmit: (e) => { e.preventDefault(); if (addCheck(input.value, g)) { input.value = ''; input.focus(); } } }, input, h('button', { type: 'submit', class: 'btn' }, '追加'));
    };
    const meters = () => h('div', { class: 'meters' }, meter('自分の分', ck.mine), meter('みんなで1つ', ck.shared));
    const cnt = (g) => `${g.items.filter((it) => { const p = progress(it); return p.total > 0 && p.done >= p.total; }).length}/${g.items.length}`;
    // 入力の途中なら、画面を作り直さずに中身だけ差し替える
    const act = document.activeElement;
    if (act && act.closest && act.closest('.ck-add') && main.contains(act)) {
      const secs = [...main.querySelectorAll('.ckg')];
      if (secs.length === groups.length && secs.every((sec, i) => sec.dataset.g === groups[i].name)) {
        secs.forEach((sec, i) => { sec.querySelector('.cklist').replaceChildren(...groups[i].items.map(row)); sec.querySelector('.cnt').textContent = cnt(groups[i]); });
        const m = main.querySelector('.meters');
        if (m) m.replaceWith(meters());
        return;
      }
    }
    const list = h('div', { class: 'list checks' },
      st().checks.length ? meters() : null,
      h('div', { class: 'row tight top' },
        h('button', { type: 'button', class: 'btn pri grow', onclick: autoChecks }, '自動で作る'),
        h('button', { type: 'button', class: 'btn grow', onclick: () => editCheck(null) }, '＋ 追加する'),
        st().checks.length ? h('button', { type: 'button', class: 'btn', onclick: tidyChecks }, '整理') : null),
      !st().checks.length ? h('p', { class: 'empty' }, '持ち物や、予約などのやることを並べておけます。「自動で作る」を押すと、旅行の期間や工程表の内容から候補を出します。') : null,
      groups.map((g) => h('section', { class: 'ckg', data: { g: g.name } }, h('div', { class: 'sec-h' }, h('h2', {}, g.name), h('span', { class: 'num cnt' }, cnt(g))),
        h('ul', { class: 'cklist' }, g.items.map(row)), quick(g.name))));
    keepScroll(list);
  }

  trip.on(refresh);
  drawHead(); drawNav(); drawMain();
  trip.start().then(() => {
    refresh();
    if (sessionStorage.getItem('ryoko.fresh') === reg.id) { sessionStorage.removeItem('ryoko.fresh'); if (reg.db !== 'local') shareSheet(true); else toast('この端末だけの旅行として作りました'); }
  }).catch((e) => { console.error(e); main.replaceChildren(h('p', { class: 'wait' }, 'この旅行を開けませんでした。一覧に戻って、もう一度ためしてください。')); });
  return { el, trip, path: `t/${reg.id}/${tab}`, destroy() { dead = true; setPaper(null); cancelAnimationFrame(raf); clearTimeout(waitTimer); if (chart) chart.destroy(); trip.stop(); } };
}

/* ---------- 画面の切り替え ---------- */
let current = null;
/** アドレスに、共有先と旅行のIDを添えておく。ホーム画面に追加したときに、いっしょに持っていけるようにするため */
function syncUrl(path) {
  if (path == null) return;
  const c = R.carryQuery();
  const want = '#/' + path + (c ? '?' + c : '');
  if (location.hash !== want) { try { history.replaceState(history.state, '', want); } catch (e) { /* noop */ } }
}
function route() {
  const raw = location.hash.replace(/^#\/?/, '');
  const qi = raw.indexOf('?');
  const segs = (qi < 0 ? raw : raw.slice(0, qi)).split('/').filter(Boolean);
  const q = new URLSearchParams(qi < 0 ? '' : raw.slice(qi + 1));
  closeSheets();
  if (current && current.destroy) current.destroy();
  const carried = q.get('k') ? R.applyCarry(q) : false;
  let scr;
  if (segs[0] === 'new') scr = newScreen();
  else if (segs[0] === 'join') scr = joinScreen(null, null);
  else if (segs[0] === 'setup') scr = setupScreen();
  else if (segs[0] === 't' && segs[1]) {
    const id = segs[1].toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 24);
    const reg = Reg.get(id);
    scr = reg ? tripScreen(reg, segs[2]) : joinScreen(id, q.get('db'));
  } else { if (!q.get('k') && q.get('db')) R.applyCarry(q); scr = homeScreen(); }
  current = scr;
  app.replaceChildren(scr.el);
  window.scrollTo(0, 0);
  syncUrl(scr.path);
  if (carried && !Reg.all().length) toast('共有先と旅行の一覧を引き継ぎました', { long: true });
}
window.addEventListener('hashchange', route);
R.screen = () => current;

// キーボードが出たとき、下から出るシートが隠れないようにする
if (window.visualViewport) {
  const vv = window.visualViewport;
  const fit = () => document.documentElement.style.setProperty('--kb', Math.max(0, window.innerHeight - vv.height - vv.offsetTop) + 'px');
  vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit);
}
// iPhone は「ホーム画面に追加」で今のアドレスをそのまま覚えさせたいので、アプリの設定ファイルは Android などにだけ渡す
if (!isIOS) document.head.append(h('link', { rel: 'manifest', href: 'manifest.webmanifest' }));
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});

if (!window.crypto || !crypto.subtle) app.replaceChildren(h('p', { class: 'wait' }, 'このブラウザでは開けません。https のページとして、新しめのブラウザで開いてください。'));
else route();
})();
