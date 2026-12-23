/* Ryoko app — 画面 */
(() => {
'use strict';
const R = window.R;
const { h, LS, DAY, rid, dateToDay, dayToDate, dtToMin, minToDt, fmtDay, fmtSpan, fmtStamp, todayStr, barRange, CATS, catOf, TOPICS, MEMBER_COLORS, Reg } = R;
const app = document.getElementById('app');

/* ---------- 共通の部品 ---------- */
let toastTimer = null;
R.toast = function (msg, opt = {}) {
  const box = document.getElementById('toasts');
  clearTimeout(toastTimer);
  const el = h('div', { class: 'toast', role: 'status' }, h('span', { class: 'toast-m' }, msg),
    opt.undo ? h('button', { type: 'button', class: 'toast-b', onclick: () => { opt.undo(); box.replaceChildren(); } }, '元に戻す') : null);
  box.replaceChildren(el);
  if (box.showPopover) { try { if (box.matches(':popover-open')) box.hidePopover(); box.showPopover(); } catch (e) { /* noop */ } }
  toastTimer = setTimeout(() => { box.replaceChildren(); if (box.hidePopover) { try { box.hidePopover(); } catch (e) { /* noop */ } } }, opt.undo ? 6000 : opt.long ? 6000 : 2600);
};
const toast = R.toast;

const ICONS = {
  bars: '<path d="M3 6h11M7 12h13M4 18h9" stroke-width="3.2" stroke-linecap="round"/>',
  stamp: '<circle cx="12" cy="12" r="8.2" stroke-width="2"/><path d="M8.3 12.3l2.6 2.6 4.8-5.4" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
  people: '<circle cx="9" cy="8.5" r="3.2" stroke-width="2"/><path d="M3 19c.6-3.4 3-5 6-5s5.4 1.6 6 5" stroke-width="2" stroke-linecap="round"/><path d="M16 6.2a3 3 0 010 5.6M18.2 14.6c1.6.7 2.5 2.1 2.8 4.4" stroke-width="2" stroke-linecap="round"/>',
  back: '<path d="M14.5 5l-7 7 7 7" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
};
function icon(name) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'ic-svg');
  s.innerHTML = ICONS[name];
  return s;
}

const openSheets = new Set();
function sheet(title, build, opt = {}) {
  const dlg = h('dialog', { class: 'sheet' });
  const body = h('div', { class: 'sheet-b' });
  const close = () => { if (dlg.open) dlg.close(); };
  dlg.append(h('div', { class: 'sheet-in' },
    h('div', { class: 'sheet-h' }, h('h2', {}, title), h('button', { type: 'button', class: 'x', 'aria-label': '閉じる', onclick: close }, '×')), body));
  document.body.append(dlg);
  openSheets.add(dlg);
  dlg.addEventListener('close', () => { openSheets.delete(dlg); dlg.remove(); if (opt.onClose) opt.onClose(); });
  dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
  build(body, close);
  dlg.showModal();
  return { close, el: dlg };
}
function closeSheets() { for (const d of [...openSheets]) if (d.open) d.close(); }
function ask(title, msg, okLabel, danger) {
  return new Promise((res) => {
    let ok = false;
    sheet(title, (body, close) => {
      body.append(h('p', { class: 'ask-m' }, msg),
        h('div', { class: 'row end' }, h('button', { type: 'button', class: 'btn', onclick: close }, 'やめる'),
          h('button', { type: 'button', class: 'btn ' + (danger ? 'dangerfill' : 'pri'), onclick: () => { ok = true; close(); } }, okLabel)));
    }, { onClose: () => res(ok) });
  });
}
function field(label, input, hint) { return h('label', { class: 'fld' }, h('span', { class: 'fld-l' }, label), input, hint ? h('span', { class: 'fld-h' }, hint) : null); }
/** えらぶボタンの並び。multi なら複数えらべる */
function chips(items, picked, onPick, opt = {}) {
  const box = h('div', { class: 'chips' + (opt.wrap === false ? '' : ' wrap'), role: 'group' });
  const draw = () => box.replaceChildren(...items.map((it) => {
    const on = opt.multi ? picked.has(it.id) : picked === it.id;
    return h('button', { type: 'button', class: 'chip' + (it.cls ? ' ' + it.cls : '') + (on ? ' on' : ''), 'aria-pressed': String(on), onclick: () => {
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
function shareLink(reg) {
  const base = location.origin + location.pathname;
  const extra = reg.db !== 'local' && reg.db !== R.configDb() ? `?db=${encodeURIComponent(reg.db.replace(/^https:\/\//, ''))}` : '';
  return `${base}#/t/${reg.id}${extra}`;
}
function cover(title, sub, right, backHref) {
  return h('header', { class: 'cover' },
    backHref ? h('a', { class: 'cover-back', href: backHref, 'aria-label': 'もどる' }, icon('back')) : null,
    h('div', { class: 'cover-t' }, h('h1', {}, title), sub ? h('p', { class: 'cover-s' }, sub) : null),
    right || null);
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
function homeScreen() {
  const trips = Reg.all().sort((a, b) => (b.opened || 0) - (a.opened || 0));
  const db = R.defaultDb();
  const el = h('div', { class: 'screen home' },
    h('header', { class: 'cover cover-home' }, h('h1', { class: 'wordmark' }, 'Ryoko'), h('p', { class: 'tagline' }, '旅行ごとに、みんなの予定と決まったことをひとつに。')),
    h('main', { class: 'page' },
      trips.length
        ? h('section', {}, h('h2', { class: 'sec' }, 'この端末にある旅行'),
          h('ul', { class: 'triplist' }, trips.map((t) => h('li', {}, h('a', { href: '#/t/' + t.id },
            h('b', {}, t.name || '(名前なし)'), h('span', { class: 'num dates' }, tripDates(t.start, t.end)),
            t.db === 'local' ? h('span', { class: 'tag' }, 'この端末だけ') : null)))))
        : demoChart(),
      h('div', { class: 'actions' },
        h('a', { class: 'btn pri big', href: '#/new' }, '旅行の枠を作る'),
        h('a', { class: 'btn big', href: '#/join' }, '招待された旅行に参加する')),
      db ? h('p', { class: 'fine' }, h('a', { href: '#/setup' }, '共有の設定を見る'))
        : h('div', { class: 'note' }, h('b', {}, 'みんなで共有するには、最初に一度だけ準備がいります。'),
          h('p', {}, '準備の前でも、この端末だけで工程表をためせます。'),
          h('a', { class: 'btn sm', href: '#/setup' }, '共有の準備をする'))));
  return { el };
}

/* ---------- 枠を作る ---------- */
function newScreen() {
  const db = R.defaultDb();
  const name = h('input', { type: 'text', maxlength: '40', placeholder: '例: 沖縄 年末旅行', required: true, autocomplete: 'off' });
  const start = h('input', { type: 'date', required: true });
  const end = h('input', { type: 'date', required: true });
  const pw = h('input', { type: 'text', maxlength: '60', placeholder: '6文字以上がおすすめ', required: true, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
  const me = h('input', { type: 'text', maxlength: '20', placeholder: '例: たろう', required: true, autocomplete: 'nickname', value: LS.get('ryoko.myname', '') || '' });
  const err = h('p', { class: 'err', role: 'alert' });
  const go = h('button', { type: 'submit', class: 'btn pri big' }, '枠を作る');
  start.addEventListener('change', () => { if (!end.value || end.value < start.value) end.value = start.value; end.min = start.value; });
  const form = h('form', { class: 'form', onsubmit: async (e) => {
    e.preventDefault(); err.textContent = '';
    const v = { name: name.value.trim(), start: start.value, end: end.value, password: pw.value, myName: me.value.trim() };
    if (!v.name || !v.myName || !v.start || !v.end) { err.textContent = 'まだ入っていない所があります。'; return; }
    if (v.end < v.start) { err.textContent = '終わる日は、始まる日より後にしてください。'; return; }
    if (dateToDay(v.end) - dateToDay(v.start) > 120) { err.textContent = '期間は120日までにしてください。'; return; }
    if (pw.value.trim().length < 4) { err.textContent = '合言葉は4文字以上にしてください。'; return; }
    go.disabled = true; go.textContent = '作っています…';
    try {
      const reg = await R.createTrip(Object.assign({ db: db || 'local' }, v));
      LS.set('ryoko.myname', v.myName);
      sessionStorage.setItem('ryoko.fresh', reg.id);
      location.hash = '#/t/' + reg.id;
    } catch (ex) { err.textContent = errText(ex); go.disabled = false; go.textContent = '枠を作る'; }
  } },
    field('旅行の名前', name),
    h('div', { class: 'row2' }, field('始まる日', start), field('終わる日', end)),
    h('p', { class: 'fld-h' }, '日にちが未定なら、候補の期間を広めに入れておけます。あとで変えられます。'),
    field('合言葉(パスワード)', pw, 'この合言葉を知っている人だけが、中を見たり書いたりできます。忘れると開けなくなります。'),
    field('あなたの名前', me),
    err, go,
    db ? null : h('p', { class: 'fld-h' }, '共有の準備がまだなので、この端末だけの旅行として作ります。準備ができたら、そのまま共有に切り替えられます。'));
  return { el: h('div', { class: 'screen' }, cover('旅行の枠を作る', null, null, '#/'), h('main', { class: 'page' }, form)) };
}

/* ---------- 参加する ---------- */
function joinScreen(id, dbParam) {
  const err = h('p', { class: 'err', role: 'alert' });
  if (!id) {
    const link = h('input', { type: 'text', placeholder: '招待リンクをここに貼る', required: true, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
    const form = h('form', { class: 'form', onsubmit: (e) => {
      e.preventDefault();
      const v = link.value.trim();
      const m = /#\/t\/([a-z0-9]{6,24})(\?[^\s]*)?/i.exec(v) || /^([a-z0-9]{8,24})$/i.exec(v);
      if (!m) { err.textContent = '招待リンクの形ではないようです。もう一度コピーして貼ってください。'; return; }
      location.hash = '#/t/' + m[1].toLowerCase() + (m[2] || '');
    } }, field('招待リンク', link, '作った人から送られたリンクを、そのまま開いても参加できます。'), err, h('button', { type: 'submit', class: 'btn pri big' }, '次へ'));
    return { el: h('div', { class: 'screen' }, cover('旅行に参加する', null, null, '#/'), h('main', { class: 'page' }, form)) };
  }
  const linkDb = R.cleanDbUrl(dbParam);
  const pw = h('input', { type: 'text', placeholder: '合言葉', required: true, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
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
      route();
    } catch (ex) {
      err.textContent = ex && ex.code === 'nodb' ? 'このリンクには共有先の情報がありません。作った人に、もう一度リンクを送ってもらってください。' : errText(ex);
      go.disabled = false; go.textContent = '開く';
    }
  } }, h('p', { class: 'lead' }, '招待された旅行を開きます。作った人から聞いた合言葉を入れてください。'), field('合言葉(パスワード)', pw), err, go);
  return { el: h('div', { class: 'screen' }, cover('旅行に参加する', null, null, '#/'), h('main', { class: 'page' }, form)) };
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
    msg.className = 'okmsg';
    msg.textContent = r.tooOpen ? '保存しました。ただしルールがゆるく、だれでも一覧を見られる状態です。手順3のルールに貼りかえることをおすすめします。' : '保存しました。この端末で作る旅行は、これで共有できます。';
  } }, 'つながるか確かめて保存する');
  const rules = h('pre', { class: 'code' }, RULES);
  const step = (n, title, ...body) => h('li', {}, h('b', { class: 'step-t' }, title), ...body);
  const el = h('div', { class: 'screen' }, cover('共有の準備', null, null, '#/'),
    h('main', { class: 'page prose' },
      h('p', { class: 'lead' }, 'みんなの端末で同じ内容を見るために、データの置き場所を1つ用意します。Googleの「Firebase」を無料の範囲で使います。作業は最初の1回だけ、5分ほどです。'),
      cfg ? h('p', { class: 'okmsg' }, 'この準備はもう済んでいます(共有先は設定ファイルに登録されています)。') : null,
      h('ol', { class: 'steps' },
        step(1, 'Firebase のプロジェクトを作る', h('p', {}, h('a', { href: 'https://console.firebase.google.com/', target: '_blank', rel: 'noopener' }, 'Firebase コンソール'), ' を開き、Googleアカウントでログインして、プロジェクトを作成します。名前は「ryoko」など何でもかまいません。アナリティクスは使わなくて大丈夫です。')),
        step(2, 'Realtime Database を作る', h('p', {}, 'メニューの「構築」から「Realtime Database」を選び、「データベースを作成」を押します。場所は日本に近い「シンガポール」、ルールは「ロックモード」を選びます。')),
        step(3, 'ルールを貼りかえる', h('p', {}, '「ルール」タブを開き、中身をぜんぶ消して下の文に貼りかえ、「公開」を押します。'), rules,
          h('button', { type: 'button', class: 'btn sm', onclick: async () => { toast((await copyText(RULES)) ? 'ルールをコピーしました' : 'コピーできませんでした。長押しで選んでください'); } }, 'ルールをコピーする')),
        step(4, 'URLをここに貼る', h('p', {}, '「データ」タブの上に出ているURL(https://〜)をコピーして、下に貼ります。'), field('データベースのURL', url), msg, go)),
      h('h2', { class: 'sec' }, '中身は守られます'),
      h('p', {}, '予定や決まったことは、合言葉から作った鍵でこの端末の中で暗号化してから送ります。置き場所に残るのは暗号文だけで、合言葉を知らない人には読めません。'),
      h('p', { class: 'fine' }, 'URLを設定ファイル(config.js)に書いておくと、招待リンクが短くなります。')));
  return { el };
}

/* ---------- 旅行の画面 ---------- */
function tripScreen(reg, tabArg) {
  reg.opened = Date.now(); Reg.save(reg);
  const trip = new R.Trip(reg);
  let tab = ['chart', 'decisions', 'members'].includes(tabArg) ? tabArg : 'chart';
  let chart = null, raf = 0, dead = false, asked = false, filter = 'all';
  const head = h('header', { class: 'cover cover-trip' });
  const main = h('main', { class: 'tmain' });
  const nav = h('nav', { class: 'tnav', 'aria-label': '画面の切り替え' });
  const el = h('div', { class: 'screen trip' }, head, main, nav);
  const st = () => trip.state;
  const memberName = (id) => { if (id === 'all') return 'みんな'; const m = st().members.find((x) => x.id === id); return m ? m.name : ''; };

  function drawHead() {
    const info = st().info, s = trip.status();
    head.replaceChildren(
      h('a', { class: 'cover-back', href: '#/', 'aria-label': '旅行の一覧へ' }, icon('back')),
      h('div', { class: 'cover-t' }, h('h1', {}, info ? info.name : (reg.name || '旅行')),
        h('p', { class: 'cover-s num' }, info ? `${tripDates(info.start, info.end)}　${st().members.length}人` : '')),
      h('span', { class: 'sync sync-' + s.code, role: 'status' }, s.text));
  }
  function drawNav() {
    const b = (id, label, ic) => h('button', { type: 'button', class: tab === id ? 'on' : '', 'aria-current': tab === id ? 'page' : null, onclick: () => { if (tab === id) return; if (tab === 'chart' && chart) { chart.select(null); chart.stash(); } tab = id; history.replaceState(null, '', `#/t/${reg.id}/${id}`); drawNav(); drawMain(true); } }, icon(ic), label);
    nav.replaceChildren(b('chart', '工程表', 'bars'), b('decisions', '決まったこと', 'stamp'), b('members', 'メンバー', 'people'));
  }
  function drawMain(switched) {
    if (!trip.ready) { main.replaceChildren(h('p', { class: 'wait' }, '読みこんでいます…')); return; }
    if (!st().info) {
      const s = trip.status();
      main.replaceChildren(h('div', { class: 'wait' }, h('p', {}, s.code === 'off' ? 'オフラインのため、まだ読みこめていません。電波のある所で開き直してください。' : s.code === 'bad' ? '共有先に入れません。共有の準備(ルールの設定)を確かめてください。' : trip.gotRemote ? 'この旅行のデータが見つかりません。' : '読みこんでいます…')));
      return;
    }
    if (tab === 'chart') {
      if (!chart) chart = new R.Chart({ trip, onEdit: editBar, onCopy: copyBar, onMember: editMember, onAddMember: () => editMember(null), onCompare: compareSheet });
      const back = chart.el.parentNode !== main;
      if (back) main.replaceChildren(chart.el);
      chart.render();
      if (back) chart.unstash();
    } else if (tab === 'decisions') drawDecisions(switched);
    else drawMembers(switched);
  }
  function refresh() { if (dead) return; cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { if (dead) return; drawHead(); drawMain(false); whoAmI(); }); }

  /* --- 自分はだれか --- */
  function whoAmI() {
    if (asked || !trip.ready || !st().info) return;
    if (trip.me()) return;
    if (trip.reg.db !== 'local' && !trip.gotRemote) return;
    asked = true;
    sheet('あなたはだれですか', (body, close) => {
      const pick = (id) => { reg.me = id; Reg.save(reg); close(); refresh(); };
      const name = h('input', { type: 'text', maxlength: '20', placeholder: '名前', value: LS.get('ryoko.myname', '') || '' });
      body.append(
        st().members.length ? h('div', { class: 'who' }, st().members.map((m) => h('button', { type: 'button', class: 'btn', onclick: () => pick(m.id) }, h('i', { class: 'dot', style: { background: MEMBER_COLORS[(m.color || 0) % MEMBER_COLORS.length] } }), m.name))) : null,
        h('form', { class: 'form tight', onsubmit: (e) => {
          e.preventDefault();
          const v = name.value.trim();
          if (!v) return;
          const id = rid(8);
          reg.me = id; reg.meName = v; Reg.save(reg); LS.set('ryoko.myname', v);
          trip.put('m', { id, name: v, color: st().members.length % MEMBER_COLORS.length, order: Date.now() });
          close(); refresh();
        } }, field(st().members.length ? '一覧にいないときは、名前を入れて加わる' : '名前を入れて加わる', name), h('button', { type: 'submit', class: 'btn pri' }, 'この名前で加わる')));
    });
  }

  /* --- 予定の編集 --- */
  function editBar(bar, isNew) {
    const d = Object.assign({ title: '', cat: 'play', memo: '', who: 'all', allDay: false }, bar);
    const r0 = barRange(d);
    let sDate = dayToDate(Math.floor(r0.sm / DAY)), eDate, sTime = '09:00', eTime = '10:00';
    if (d.allDay) eDate = dayToDate(Math.floor((r0.em - 1) / DAY));
    else { sTime = minToDt(r0.sm).slice(11); eDate = minToDt(r0.em).slice(0, 10); eTime = minToDt(r0.em).slice(11); }
    let whoSet = new Set([d.who]);
    const whoItems = [{ id: 'all', label: 'みんな' }].concat(st().members.map((m) => ({ id: m.id, label: m.name, swatch: true, color: MEMBER_COLORS[(m.color || 0) % MEMBER_COLORS.length] })));
    const title = h('input', { type: 'text', maxlength: '40', placeholder: '例: 空港に集合', value: d.title || '', autocomplete: 'off', enterkeyhint: 'done' });
    const iSD = h('input', { type: 'date', value: sDate, required: true }), iED = h('input', { type: 'date', value: eDate, required: true });
    const iST = h('input', { type: 'time', value: sTime, step: '300' }), iET = h('input', { type: 'time', value: eTime, step: '300' });
    const allDay = h('input', { type: 'checkbox', checked: d.allDay ? true : null });
    const memo = h('textarea', { rows: '2', maxlength: '300', placeholder: '場所・持ち物・予約番号など' }); memo.value = d.memo || '';
    const err = h('p', { class: 'err', role: 'alert' });
    const timeRow = h('div', { class: 'when' });
    const current = () => {
      const o = { title: title.value.trim(), cat: d.cat, memo: memo.value.trim(), allDay: allDay.checked };
      if (o.allDay) { o.s = iSD.value; o.e = iED.value < iSD.value ? iSD.value : iED.value; }
      else { o.s = `${iSD.value}T${iST.value || '09:00'}`; o.e = `${iED.value}T${iET.value || '10:00'}`; }
      return o;
    };
    const ghost = () => { if (isNew && chart && iSD.value && iED.value) chart.setGhost(Object.assign(current(), { who: [...whoSet][0] })); };
    const drawWhen = () => {
      timeRow.replaceChildren(
        h('div', { class: 'when-r' }, h('span', { class: 'when-l' }, 'はじめ'), iSD, allDay.checked ? null : iST),
        h('div', { class: 'when-r' }, h('span', { class: 'when-l' }, 'おわり'), iED, allDay.checked ? null : iET));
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
        if (chart) { chart.ghost = null; chart.sel = firstId; chart.render(); chart.reveal(barRange(o).sm); }
        close();
      };
      body.append(h('form', { class: 'form tight', onsubmit: (e) => { e.preventDefault(); save(); } },
        field('なにをする', title),
        h('div', { class: 'fld' }, h('span', { class: 'fld-l' }, '種類'), chips(CATS.map((k) => ({ id: k.id, label: k.label, cls: 'c-' + k.id, swatch: true })), d.cat, (v) => { d.cat = v; ghost(); })),
        h('div', { class: 'fld' }, h('span', { class: 'fld-l' }, isNew ? 'だれの予定(複数えらべます)' : 'だれの予定'),
          isNew ? chips(whoItems, whoSet, (v) => { whoSet = v; ghost(); }, { multi: true }) : chips(whoItems, d.who, (v) => { whoSet = new Set([v]); })),
        h('div', { class: 'fld' }, h('span', { class: 'fld-l' }, 'いつ'), h('label', { class: 'check' }, allDay, '終日(時間を決めない)'), timeRow),
        field('メモ', memo),
        err,
        h('div', { class: 'row end' },
          isNew ? null : h('button', { type: 'button', class: 'btn danger', onclick: () => { trip.remove('b', d.id); if (chart) chart.sel = null; close(); toast('削除しました', { undo: () => trip.put('b', bar) }); } }, '削除'),
          h('span', { class: 'sp' }),
          h('button', { type: 'submit', class: 'btn pri' }, '保存する')),
        !isNew && bar.by ? h('p', { class: 'fine' }, `最後に変えた人: ${bar.by}　${fmtStamp(bar.at)}`) : null));
    }, { onClose: () => { if (chart && chart.ghost) chart.setGhost(null); } });
    ghost();
    return s;
  }
  function copyBar(bar) {
    const others = [{ id: 'all', label: 'みんな' }].concat(st().members.map((m) => ({ id: m.id, label: m.name, swatch: true, color: MEMBER_COLORS[(m.color || 0) % MEMBER_COLORS.length] }))).filter((x) => x.id !== bar.who);
    if (!others.length) { toast('コピー先のメンバーがいません'); return; }
    let picked = new Set();
    sheet('同じ予定をほかの人にも入れる', (body, close) => {
      body.append(h('p', { class: 'lead' }, `「${bar.title || catOf(bar.cat).label}」 ${fmtSpan(barRange(bar).sm, barRange(bar).em, bar.allDay)}`),
        chips(others, picked, (v) => { picked = v; }, { multi: true, allowNone: true }),
        h('div', { class: 'row end' }, h('button', { type: 'button', class: 'btn pri', onclick: () => {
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
      const night = h('input', { type: 'checkbox', checked: chart.view.night ? true : null });
      const apply = () => { chart.view.hidden = all.filter((m) => !shown.has(m.id)).map((m) => m.id); chart.view.night = night.checked; chart.saveView(); chart.render(); };
      const box = h('div', {});
      const draw = () => box.replaceChildren(chips(all.map((m) => ({ id: m.id, label: m.name, swatch: true, color: MEMBER_COLORS[(m.color || 0) % MEMBER_COLORS.length] })), shown, (v) => { shown = v; apply(); }, { multi: true }));
      draw();
      night.addEventListener('change', apply);
      body.append(h('p', { class: 'lead' }, 'えらんだ人だけを並べます。「全員の空き」も、えらんだ人で数え直します。'), box,
        h('p', { class: 'fld-h' }, '「全員の空き」は、時間の決まった予定と「都合が悪い」が入っていない所です。終日の宿泊などは空きとして数えます。'),
        h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn sm', onclick: () => { shown = new Set(all.map((m) => m.id)); apply(); draw(); } }, '全員を出す'),
          trip.me() ? h('button', { type: 'button', class: 'btn sm', onclick: () => { shown = new Set([reg.me]); apply(); draw(); } }, '自分だけ') : null),
        h('label', { class: 'check' }, night, '深夜(0〜6時)も表示する'),
        h('div', { class: 'row end' }, h('button', { type: 'button', class: 'btn pri', onclick: close }, '閉じる')));
    });
  }

  /* --- メンバー --- */
  function editMember(m) {
    const isNew = !m;
    let color = isNew ? st().members.length % MEMBER_COLORS.length : (m.color || 0);
    const name = h('input', { type: 'text', maxlength: '20', placeholder: '名前', value: isNew ? '' : m.name, autocomplete: 'off' });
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
        h('div', { class: 'fld' }, h('span', { class: 'fld-l' }, '色'), chips(MEMBER_COLORS.map((c, i) => ({ id: i, label: '', swatch: true, color: c, cls: 'colorchip' })), color, (v) => { color = v; })),
        err,
        !isNew && m.id !== reg.me ? h('button', { type: 'button', class: 'btn sm', onclick: () => { reg.me = m.id; Reg.save(reg); close(); refresh(); toast(`${m.name} を自分にしました`); } }, 'この人を自分にする') : null,
        h('div', { class: 'row end' },
          !isNew && m.id !== reg.me ? h('button', { type: 'button', class: 'btn danger', onclick: async () => {
            close();
            const mine = st().bars.filter((b) => b.who === m.id);
            if (!(await ask('メンバーを外す', `${m.name} を外します。この人の予定${mine.length}件も消えます。`, '外す', true))) return;
            mine.forEach((b) => trip.remove('b', b.id));
            trip.remove('m', m.id);
            toast(`${m.name} を外しました`, { undo: () => { trip.put('m', m); mine.forEach((b) => trip.put('b', b)); } });
          } }, '外す') : null,
          h('span', { class: 'sp' }), h('button', { type: 'submit', class: 'btn pri' }, isNew ? '追加する' : '保存する'))));
    });
  }
  function exportText() {
    const info = st().info, L = [];
    L.push(`【${info.name}】${tripDates(info.start, info.end)}`);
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
        h('div', { class: 'row end' }, h('button', { type: 'submit', class: 'btn pri' }, '保存する'))));
    });
  }
  function shareSheet(fresh) {
    const link = shareLink(reg);
    sheet(fresh ? '枠ができました' : '招待する', (body, close) => {
      body.append(
        h('p', { class: 'lead' }, 'このリンクを参加する人に送ってください。合言葉は、リンクとは別に伝えるのが安全です。'),
        h('div', { class: 'linkbox' }, link),
        h('div', { class: 'row' },
          navigator.share ? h('button', { type: 'button', class: 'btn pri', onclick: () => { navigator.share({ title: st().info ? st().info.name : 'Ryoko', text: `「${st().info ? st().info.name : '旅行'}」の予定を共有します`, url: link }).catch(() => {}); } }, 'リンクを送る') : null,
          h('button', { type: 'button', class: 'btn', onclick: async () => { toast((await copyText(link)) ? 'リンクをコピーしました' : 'コピーできませんでした'); } }, 'リンクをコピー')),
        h('div', { class: 'row end' }, h('button', { type: 'button', class: 'btn', onclick: close }, '閉じる')));
    });
  }
  function drawMembers() {
    const info = st().info, local = reg.db === 'local', db = R.defaultDb();
    const keep = main.querySelector('.list') ? main.querySelector('.list').scrollTop : 0;
    const list = h('div', { class: 'list' },
      h('h2', { class: 'sec' }, 'メンバー'),
      h('ul', { class: 'mlist' }, st().members.map((m) => h('li', {}, h('button', { type: 'button', onclick: () => editMember(m) },
        h('i', { class: 'dot', style: { background: MEMBER_COLORS[(m.color || 0) % MEMBER_COLORS.length] } }), h('span', { class: 'mname' }, m.name),
        m.id === reg.me ? h('span', { class: 'tag' }, '自分') : null, h('span', { class: 'chev', 'aria-hidden': 'true' }, '›'))))),
      h('button', { type: 'button', class: 'btn', onclick: () => editMember(null) }, '＋ メンバーを追加する'),
      h('p', { class: 'fld-h' }, 'まだ参加していない人の名前も、先に入れておけます。'),

      h('h2', { class: 'sec' }, '招待'),
      local
        ? h('div', { class: 'note' }, h('b', {}, 'この旅行は、いまこの端末だけにあります。'),
          db ? h('p', {}, '共有を始めると、リンクと合言葉でほかの人も開けるようになります。') : h('p', {}, 'ほかの人と共有するには、先に共有の準備をしてください。'),
          db ? h('button', { type: 'button', class: 'btn pri sm', onclick: async (e) => {
            e.target.disabled = true;
            try { await trip.chain; const next = await R.uploadLocalTrip(reg, db); toast('共有を始めました'); Object.assign(reg, next); route(); }
            catch (ex) { e.target.disabled = false; toast(errText(ex), { long: true }); }
          } }, '共有を始める') : h('a', { class: 'btn sm', href: '#/setup' }, '共有の準備をする'))
        : h('div', {}, h('p', {}, 'リンクと合言葉を知っている人が、見たり書いたりできます。'),
          h('button', { type: 'button', class: 'btn pri', onclick: () => shareSheet(false) }, '招待リンクを出す')),

      h('h2', { class: 'sec' }, 'この旅行'),
      h('dl', { class: 'kv' }, h('dt', {}, '名前'), h('dd', {}, info.name), h('dt', {}, '期間'), h('dd', { class: 'num' }, tripDates(info.start, info.end))),
      h('div', { class: 'row wrap' },
        h('button', { type: 'button', class: 'btn', onclick: editInfo }, '名前と期間を変える'),
        h('button', { type: 'button', class: 'btn', onclick: async () => { toast((await copyText(exportText())) ? '文章にしてコピーしました。LINEなどに貼れます' : 'コピーできませんでした'); } }, '予定と決まったことを文章でコピー')),
      h('button', { type: 'button', class: 'btn danger', onclick: async () => {
        if (!(await ask('この端末から外す', local ? 'この旅行はこの端末にしかないため、外すと元に戻せません。' : 'この端末の一覧から外します。リンクと合言葉があれば、また開けます。', '外す', true))) return;
        if (local) { try { await R.localDB.del('trips/' + reg.id); } catch (ex) { /* noop */ } }
        Reg.remove(reg.id); location.hash = '#/';
      } }, 'この端末から外す'));
    main.replaceChildren(list);
    list.scrollTop = keep;
  }

  /* --- 決まったこと --- */
  function editDecision(k) {
    const isNew = !k;
    const d = Object.assign({ title: '', body: '', topic: 'その他', status: 'done' }, k || {});
    const title = h('input', { type: 'text', maxlength: '60', placeholder: '例: 宿は〇〇ホテルに2泊', value: d.title, autocomplete: 'off' });
    const bodyT = h('textarea', { rows: '4', maxlength: '1000', placeholder: 'くわしい内容(料金・時間・予約した人など)' }); bodyT.value = d.body || '';
    const err = h('p', { class: 'err', role: 'alert' });
    sheet(isNew ? '決まったことを書く' : '内容を変える', (body, close) => {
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
        h('div', { class: 'row end' },
          isNew ? null : h('button', { type: 'button', class: 'btn danger', onclick: () => { trip.remove('k', k.id); close(); toast('削除しました', { undo: () => trip.put('k', k) }); } }, '削除'),
          h('span', { class: 'sp' }), h('button', { type: 'submit', class: 'btn pri' }, '保存する')),
        !isNew && k.by ? h('p', { class: 'fine' }, `最後に変えた人: ${k.by}　${fmtStamp(k.at)}`) : null));
    });
  }
  function drawDecisions() {
    const all = st().decisions.slice().sort((a, b) => (b.at || 0) - (a.at || 0));
    const open = all.filter((k) => k.status === 'open'), done = all.filter((k) => k.status !== 'open');
    const topics = ['all'].concat(TOPICS.filter((t) => all.some((k) => k.topic === t)));
    if (!topics.includes(filter)) filter = 'all';
    const hit = (k) => filter === 'all' || k.topic === filter;
    const card = (k) => h('li', { class: 'dcard' },
      h('button', { type: 'button', class: 'hanko' + (k.status === 'open' ? ' open' : ''), 'aria-label': k.status === 'open' ? '検討中。押すと決定にします' : '決定。押すと検討中に戻します', onclick: () => {
        const next = Object.assign({}, k, { status: k.status === 'open' ? 'done' : 'open' });
        trip.put('k', next);
        toast(next.status === 'done' ? '決定にしました' : '検討中に戻しました', { undo: () => trip.put('k', k) });
      } }, k.status === 'open' ? '検討中' : '決定'),
      h('button', { type: 'button', class: 'dbody', onclick: () => editDecision(k) },
        h('b', { class: 'dt' }, k.title), k.body ? h('span', { class: 'dd' }, k.body) : null,
        h('span', { class: 'dm' }, h('span', { class: 'tag' }, k.topic || 'その他'), `${k.by || ''}　${fmtStamp(k.at)}`)));
    const keep = main.querySelector('.list') ? main.querySelector('.list').scrollTop : 0;
    const list = h('div', { class: 'list' },
      h('button', { type: 'button', class: 'btn pri big', onclick: () => editDecision(null) }, '決まったことを書く'),
      topics.length > 2 ? chips(topics.map((t) => ({ id: t, label: t === 'all' ? 'すべて' : t })), filter, (v) => { filter = v; drawDecisions(); }, { wrap: false }) : null,
      !all.length ? h('p', { class: 'empty' }, '宿、集合時間、費用の分け方など、決まったことをここに残しておくと、あとで聞き直さずに済みます。') : null,
      open.filter(hit).length ? h('section', {}, h('h2', { class: 'sec' }, 'まだ決まっていないこと'), h('ul', { class: 'dlist' }, open.filter(hit).map(card))) : null,
      done.filter(hit).length ? h('section', {}, h('h2', { class: 'sec' }, '決まったこと'), h('ul', { class: 'dlist' }, done.filter(hit).map(card))) : null);
    main.replaceChildren(list);
    list.scrollTop = keep;
  }

  trip.on(refresh);
  drawHead(); drawNav(); drawMain(true);
  trip.start().then(() => {
    refresh();
    if (sessionStorage.getItem('ryoko.fresh') === reg.id) { sessionStorage.removeItem('ryoko.fresh'); if (reg.db !== 'local') shareSheet(true); else toast('この端末だけの旅行として作りました'); }
  }).catch((e) => { console.error(e); main.replaceChildren(h('p', { class: 'wait' }, 'この旅行を開けませんでした。一覧に戻って、もう一度ためしてください。')); });
  return { el, trip, destroy() { dead = true; cancelAnimationFrame(raf); if (chart) chart.destroy(); trip.stop(); } };
}

/* ---------- 画面の切り替え ---------- */
let current = null;
function route() {
  const raw = location.hash.replace(/^#\/?/, '');
  const qi = raw.indexOf('?');
  const segs = (qi < 0 ? raw : raw.slice(0, qi)).split('/').filter(Boolean);
  const q = new URLSearchParams(qi < 0 ? '' : raw.slice(qi + 1));
  closeSheets();
  if (current && current.destroy) current.destroy();
  let scr;
  if (segs[0] === 'new') scr = newScreen();
  else if (segs[0] === 'join') scr = joinScreen(null, null);
  else if (segs[0] === 'setup') scr = setupScreen();
  else if (segs[0] === 't' && segs[1]) {
    const id = segs[1].toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 24);
    const reg = Reg.get(id);
    scr = reg ? tripScreen(reg, segs[2]) : joinScreen(id, q.get('db'));
  } else scr = homeScreen();
  current = scr;
  app.replaceChildren(scr.el);
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);
R.screen = () => current;

// キーボードが出たとき、下から出るシートが隠れないようにする
if (window.visualViewport) {
  const vv = window.visualViewport;
  const fit = () => document.documentElement.style.setProperty('--kb', Math.max(0, window.innerHeight - vv.height - vv.offsetTop) + 'px');
  vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit);
}
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});

if (!window.crypto || !crypto.subtle) app.replaceChildren(h('p', { class: 'wait' }, 'このブラウザでは開けません。https のページとして、新しめのブラウザで開いてください。'));
else route();
})();
