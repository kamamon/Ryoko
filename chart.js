/* Ryoko chart — バー工程表(横・縦)と一覧 */
(() => {
'use strict';
const R = window.R;
const { h, LS, DAY, WD, clamp, rid, dateToDay, dayToDate, minToDt, dayParts, fmtDay, fmtClock, fmtSpan, nowMin, barRange, CATS, catOf, MEMBER_COLORS } = R;

// 1時間(時間表示)・1日(日表示)あたりの大きさ。h=横 v=縦
const ZOOM = { hTime: [20, 28, 36, 44, 56, 72], hDay: [36, 48, 64, 88, 120], vTime: [24, 32, 40, 52, 68, 88], vDay: [28, 36, 46, 60, 80] };
const ZDEF = { hTime: 56, hDay: 64, vTime: 52, vDay: 46 };
const NAME_W = 78, HEAD_H = 46;            // 横: 名前の列の幅 / 日付の帯の高さ
const GUT = 46, NAMES_H = 44, BAND = 24;   // 縦: 時刻の列の幅 / 名前の帯の高さ / 日の見出しの高さ
const LEAD = 20;                            // 時間の軸の両端のあき(端にあるバーのつまみが、名前の列にかくれないように)

/** 「全員の空き」で、その時間をふさぐ予定かどうか。
 *  時間の決まった予定と「都合が悪い」はふさぐ。終日の宿泊と、みんなの行の終日予定は背景として数えない */
const blocks = (x) => x.b.cat === 'ng' || !x.b.allDay || (x.b.who !== 'all' && x.b.cat !== 'stay');

function assignLanes(list) {
  const ends = [];
  list.sort((a, b) => a.sm - b.sm || b.em - a.em);
  for (const it of list) {
    let i = ends.findIndex((e) => e <= it.sm);
    if (i < 0) { i = ends.length; ends.push(0); }
    ends[i] = it.em; it.lane = i;
  }
  return ends.length;
}
const memberColor = (m) => MEMBER_COLORS[((m && m.color) || 0) % MEMBER_COLORS.length];
const touchGap = (ts) => Math.hypot(ts[0].clientX - ts[1].clientX, ts[0].clientY - ts[1].clientY);

class Chart {
  constructor(opts) {
    Object.assign(this, opts); // trip, onEdit, onCopy, onMember, onAddMember, onCompare, onOptions
    this.view = Object.assign({ form: 'h', mode: null, group: 'who', z: {}, hidden: [], night: false, stampOn: false, stamp: 'ng' }, LS.get('ryoko.view.' + this.trip.id, {}) || {});
    if (!this.view.z || typeof this.view.z !== 'object') this.view.z = {};
    this.sel = null; this.drag = null; this.pd = null; this.ghost = null; this.note = null; this.pinch = null; this.first = true; this.c = null;
    this.tools = h('div', { class: 'ctools' });
    this.stamps = h('div', { class: 'stamps' });
    this.sc = h('div', { class: 'cscroll', tabindex: '0', role: 'group', 'aria-label': '工程表' });
    this.foot = h('div', { class: 'cfoot' });
    this.fab = h('button', { type: 'button', class: 'fab', 'aria-label': '予定を入れる', onclick: () => this.addHere() }, h('span', { class: 'fab-p', 'aria-hidden': 'true' }, '＋'), '予定');
    this.el = h('div', { class: 'chart' }, this.tools, this.stamps, h('div', { class: 'cbody' }, this.sc, this.fab), this.foot);
    const sc = this.sc;
    sc.addEventListener('pointerdown', (e) => this.onDown(e));
    sc.addEventListener('pointermove', (e) => this.onMove(e));
    sc.addEventListener('pointerup', (e) => this.onUp(e));
    sc.addEventListener('pointercancel', (e) => this.onCancel(e));
    sc.addEventListener('click', () => this.onClick());
    sc.addEventListener('contextmenu', (e) => { if (e.target.closest('.bar')) e.preventDefault(); });
    sc.addEventListener('keydown', (e) => this.onKey(e));
    // 2本指でつまむと、時間の軸の大きさを変える
    sc.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 2 || !this.c || this.c.form === 'list' || this.drag) return;
      if (this.pd) { clearTimeout(this.pd.lp); this.pd = null; }
      this.pinch = { d0: touchGap(e.touches), k: 1 };
    }, { passive: true });
    sc.addEventListener('touchmove', (e) => {
      if (this.drag) { e.preventDefault(); return; }
      if (!this.pinch || e.touches.length !== 2) return;
      e.preventDefault();
      const k = clamp(touchGap(e.touches) / this.pinch.d0, 0.4, 2.5);
      this.pinch.k = k;
      const tl = sc.querySelector('.ctl');
      if (tl) { tl.style.transformOrigin = '0 0'; tl.style.transform = this.c.vert ? `scaleY(${k})` : `scaleX(${k})`; }
    }, { passive: false });
    const endPinch = () => {
      const p = this.pinch;
      if (!p) return;
      this.pinch = null;
      const tl = sc.querySelector('.ctl');
      if (tl) tl.style.transform = '';
      const steps = p.k >= 1.7 ? 2 : p.k >= 1.22 ? 1 : p.k <= 0.58 ? -2 : p.k <= 0.82 ? -1 : 0;
      if (steps) this.zoomStep(steps);
    };
    sc.addEventListener('touchend', endPinch);
    sc.addEventListener('touchcancel', endPinch);
    this.lastW = 0; this.lastH = 0;
    this.ro = new ResizeObserver(() => {
      const w = sc.clientWidth, hh = sc.clientHeight;
      if (w && (Math.abs(w - this.lastW) > 8 || (this.c && this.c.vert && Math.abs(hh - this.lastH) > 60))) { this.lastW = w; this.lastH = hh; this.render(); }
    });
    this.ro.observe(sc);
  }
  destroy() { this.ro.disconnect(); cancelAnimationFrame(this.raf); }
  saveView() { LS.set('ryoko.view.' + this.trip.id, this.view); }

  /* ---------- 計算 ---------- */
  compute() {
    const st = this.trip.state, info = st.info || {}, v = this.view, sc = this.sc;
    const today = Math.floor(nowMin() / DAY);
    let d0 = info.start ? dateToDay(info.start) : today;
    let d1 = info.end ? dateToDay(info.end) : d0;
    if (!(d1 >= d0)) d1 = d0;
    const tripD0 = d0, tripD1 = d1;
    const memberIds = new Set(st.members.map((m) => m.id));
    const bars = st.bars.filter((b) => b.who === 'all' || memberIds.has(b.who)).map((b) => Object.assign({ b }, barRange(b)));
    for (const x of bars) { d0 = Math.min(d0, Math.floor(x.sm / DAY)); d1 = Math.max(d1, Math.floor((x.em - 1) / DAY)); }
    if (d1 - d0 > 200) d1 = d0 + 200;
    const nDays = d1 - d0 + 1;
    const form = ['h', 'v', 'list'].includes(v.form) ? v.form : 'h';
    const vert = form === 'v';
    const mode = v.mode || (nDays <= 5 ? 'time' : 'day');
    let h0 = 6;
    if (v.night) h0 = 0;
    else for (const x of bars) {
      if (x.b.allDay) continue;
      const ds = Math.floor(x.sm / DAY), de = Math.floor((x.em - 1) / DAY);
      if (de > ds) { h0 = 0; break; }
      h0 = Math.min(h0, Math.floor((x.sm - ds * DAY) / 60));
    }
    const zkey = (vert ? 'v' : 'h') + (mode === 'day' ? 'Day' : 'Time');
    const unit = Number(v.z[zkey]) || ZDEF[zkey];
    // 時間の軸に沿って見えている長さ
    const viewT = vert ? Math.max(200, (sc.clientHeight || 520) - NAMES_H) : Math.max(200, (sc.clientWidth || 360) - NAME_W);
    let scale;
    if (mode === 'day') {
      let dayLen = unit;
      if (!vert && nDays * dayLen < viewT - LEAD * 2) dayLen = Math.min(170, Math.floor((viewT - LEAD * 2) / nDays));
      const t = (p) => d0 * DAY + ((p - LEAD) / dayLen) * DAY;
      const pos = (m) => LEAD + ((m - d0 * DAY) / DAY) * dayLen;
      scale = { mode, dayLen, pitch: dayLen, pad: 0, unit: dayLen, L: nDays * dayLen + LEAD * 2, pos, posEnd: pos, t, tEnd: t };
    } else {
      const hourLen = unit, span = 24 - h0, dayLen = span * hourLen, pad = vert ? BAND : 0, pitch = dayLen + pad;
      const at = (q, di) => (d0 + di) * DAY + h0 * 60 + (clamp(q - di * pitch - pad, 0, dayLen) / hourLen) * 60;
      const pos = (m) => { const day = Math.floor(m / DAY); const mm = clamp(m - day * DAY - h0 * 60, 0, span * 60); return LEAD + (day - d0) * pitch + pad + (mm / 60) * hourLen; };
      scale = {
        mode, hourLen, dayLen, pad, pitch, unit: hourLen, L: nDays * pitch + LEAD * 2, pos,
        // 終わりがちょうど0時なら、前の日のいちばん端に置く
        posEnd(m) { const day = Math.floor(m / DAY); return m - day * DAY === 0 ? LEAD + (day - d0) * pitch : pos(m); },
        t(p) { return at(p - LEAD, clamp(Math.floor((p - LEAD) / pitch), 0, nDays - 1)); },
        tEnd(p) { return at(p - LEAD, clamp(Math.floor((p - LEAD - 0.01) / pitch), 0, nDays - 1)); },
      };
    }
    scale.day0 = (i) => LEAD + i * scale.pitch;                                              // i日目のはじまりの位置
    scale.dayAt = (p) => clamp(Math.floor((p - LEAD) / scale.pitch), 0, nDays - 1);        // その位置が何日目か
    const hidden = new Set(v.hidden || []);
    const members = st.members.filter((m) => !hidden.has(m.id));
    const shown = bars.filter((x) => x.b.who === 'all' || !hidden.has(x.b.who));
    const group = v.group === 'cat' ? 'cat' : 'who';
    const rows = group === 'cat'
      ? CATS.map((k) => ({ id: 'cat:' + k.id, name: k.label, cat: k.id, items: shown.filter((x) => catOf(x.b.cat).id === k.id) }))
      : [{ id: 'all', name: 'みんな', all: true, items: bars.filter((x) => x.b.who === 'all') }].concat(members.map((m) => ({ id: m.id, name: m.name, member: m, items: bars.filter((x) => x.b.who === m.id) })));
    const colBase = clamp(Math.floor(((sc.clientWidth || 360) - GUT - (members.length ? 26 : 0) - 56) / rows.length), 76, 170);
    this.c = { d0, d1, nDays, form, vert, mode, group, h0, unit, zkey, viewT, scale, bars, shown, members, allMembers: st.members, today, tripD0, tripD1, rows, colBase,
      hiddenCount: st.members.length - members.length, key: `${form}/${mode}/${scale.unit}/${d0}/${h0}` };
  }
  snapMin() { const w = this.c.scale.hourLen || 44; return w >= 44 ? 15 : w >= 28 ? 30 : 60; }
  /** 時間の軸に沿ったスクロール位置 */
  get scrollT() { return this.c.vert ? this.sc.scrollTop : this.sc.scrollLeft; }
  set scrollT(v) { if (this.c.vert) this.sc.scrollTop = v; else this.sc.scrollLeft = v; }
  whoName(id) { if (id === 'all') return 'みんな'; const m = this.c.allMembers.find((x) => x.id === id); return m ? m.name : ''; }

  /** 全員の空き(時間表示用): 区切りごとに、予定が入っていない人数を数える */
  freeSegments() {
    const c = this.c, N = c.members.length;
    if (!N) return [];
    const R0 = c.d0 * DAY, R1 = (c.d1 + 1) * DAY;
    const shared = c.bars.filter((x) => x.b.who === 'all' && blocks(x));
    const cuts = new Set([R0, R1]);
    const per = c.members.map((m) => {
      const list = c.bars.filter((x) => x.b.who === m.id && blocks(x)).concat(shared);
      for (const x of list) { cuts.add(clamp(x.sm, R0, R1)); cuts.add(clamp(x.em, R0, R1)); }
      return list;
    });
    const pts = [...cuts].sort((a, b) => a - b);
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], z = pts[i + 1];
      let free = 0;
      for (const list of per) if (!list.some((x) => x.sm < z && x.em > a)) free++;
      const last = out[out.length - 1];
      if (last && last.free === free) last.z = z; else out.push({ a, z, free, N });
    }
    return out;
  }
  /** ある時間帯に、だれが空いていてだれに予定があるか */
  whoAt(a, z) {
    const c = this.c, free = [], busy = [];
    const shared = c.bars.filter((x) => x.b.who === 'all' && blocks(x) && x.sm < z && x.em > a);
    for (const m of c.members) {
      const hit = c.bars.filter((x) => x.b.who === m.id && blocks(x) && x.sm < z && x.em > a).concat(shared);
      if (hit.length) busy.push(`${m.name}(${hit[0].b.title || catOf(hit[0].b.cat).label})`); else free.push(m.name);
    }
    return { free, busy };
  }
  dayStatus(day) {
    const c = this.c, a = day * DAY, z = a + DAY;
    let busy = 0, part = 0;
    const sharedAll = c.bars.some((x) => x.b.who === 'all' && x.b.allDay && blocks(x) && x.sm < z && x.em > a);
    const sharedPart = c.bars.some((x) => x.b.who === 'all' && !x.b.allDay && x.sm < z && x.em > a);
    for (const m of c.members) {
      const mine = c.bars.filter((x) => x.b.who === m.id && x.sm < z && x.em > a);
      if (sharedAll || mine.some((x) => x.b.allDay && blocks(x))) busy++;
      else if (sharedPart || mine.length) part++;
    }
    const N = c.members.length;
    return { N, busy, part, free: N - busy - part };
  }

  /* ---------- 行(横)・列(縦)の中の並べ方 ---------- */
  ghostFor(r) {
    const g = this.ghost;
    if (!g) return null;
    const mine = this.c.group === 'cat' ? catOf(g.cat).id === r.cat : g.who === r.id;
    return mine ? Object.assign({ b: Object.assign({ id: '' }, g), ghost: true }, barRange(g)) : null;
  }
  layout(r) {
    const c = this.c, V = c.vert, items = [], minis = [];
    const A = r.items.filter((x) => x.b.allDay), T = r.items.filter((x) => !x.b.allDay);
    const g = this.ghostFor(r);
    if (g) (g.b.allDay ? A : T).push(g);
    if (c.mode === 'time') {
      const nA = assignLanes(A), nT = Math.max(1, assignLanes(T)), AS = 20, c0 = V ? 4 : 5;
      for (const x of A) items.push({ x, c: c0 + x.lane * (AS + 2), s: AS, cls: 'allday', inset: 1 });
      const tC = c0 + nA * (AS + 2);
      const TS = V ? Math.max(54, Math.floor((c.colBase - tC - 4) / nT) - 3) : 36;
      for (const x of T) items.push({ x, c: tC + x.lane * (TS + 3), s: TS, cls: '', inset: 1 });
      const S = tC + nT * (TS + 3) + (V ? 3 : 4);
      return { S: V ? Math.max(c.colBase, S) : S, items, minis };
    }
    const nA = Math.max(1, assignLanes(A)), c0 = V ? 4 : 5;
    const AS = V ? Math.max(44, Math.floor((c.colBase - c0 - 12) / nA) - 3) : 30;
    for (const x of A) items.push({ x, c: c0 + x.lane * (AS + 3), s: AS, cls: '', inset: 2 });
    const mC = c0 + nA * (AS + 3);
    for (const x of T) minis.push({ x, c: mC });
    return { S: V ? Math.max(c.colBase, mC + 10) : mC + 12, items, minis };
  }

  /* ---------- 描画 ---------- */
  render() {
    if (this.drag) { this.dirty = true; return; }
    const sc = this.sc, old = this.c;
    const wasChart = old && old.form !== 'list';
    const anchor = wasChart && !this.first ? old.scale.t((old.vert ? sc.scrollTop : sc.scrollLeft) + LEAD + (old.vert && old.mode === 'time' ? BAND : 0)) : null;
    const keep = { l: sc.scrollLeft, t: sc.scrollTop };
    this.compute();
    const c = this.c, s = c.scale, V = c.vert;
    if (this.sel && !c.bars.some((x) => x.b.id === this.sel)) this.sel = null;
    this.renderTools();
    if (c.form === 'list') { this.sel = null; this.note = null; this.renderList(old && old.form === 'list' ? keep.t : 0); this.renderFoot(); return; }
    if (old && old.form === 'list') this.first = true;

    const names = h('div', { class: 'cnames' });
    const tl = h('div', { class: 'ctl' });
    names.append(h('div', { class: 'corner' }, c.mode === 'day' ? h('span', { class: 'corner-t' }, h('b', { class: 'num' }, String(dayParts(c.tripD0).m)), '月') : null));
    tl.append(this.renderHead(), this.renderCols());

    if (c.members.length) {
      names.append(h('div', { class: 'nm nm-sum', style: { '--s': 26 } }, V ? '空き' : '全員の空き'));
      tl.append(this.renderSum());
    }
    for (const r of c.rows) {
      const lay = this.layout(r);
      const tr = h('div', { class: 'track' + (r.all ? ' track-all' : ''), data: { row: r.id }, style: { '--s': lay.S } });
      for (const it of lay.items) tr.append(this.barEl(it));
      for (const mi of lay.minis) {
        const x = mi.x, a = clamp(x.sm, c.d0 * DAY, (c.d1 + 1) * DAY), z = clamp(x.em, c.d0 * DAY, (c.d1 + 1) * DAY);
        tr.append(h('div', { class: 'mini pt c-' + catOf(x.b.cat).id, data: { sm: String(x.sm) }, title: `${x.b.title} ${fmtSpan(x.sm, x.em, false)}`, style: { '--t': s.pos(a), '--l': Math.max(3, s.posEnd(z) - s.pos(a)), '--x': mi.c } }));
      }
      tl.append(tr);
      let mark;
      if (r.cat) mark = h('i', { class: 'sw c-' + r.cat });
      else if (r.all) mark = h('span', { class: 'dot dot-all' });
      else mark = h('span', { class: 'dot', style: { background: memberColor(r.member) } });
      const nm = h('button', { class: 'nm' + (r.all ? ' nm-all' : '') + (r.cat ? ' nm-cat c-' + r.cat : '') + (r.member && r.member.id === this.trip.reg.me ? ' nm-me' : ''), type: 'button', style: { '--s': lay.S }, onclick: () => { if (r.member) this.onMember(r.member); } }, mark, h('span', { class: 'nm-t' }, r.name));
      if (!r.member) nm.disabled = true;
      names.append(nm);
    }
    const padS = V ? 56 : 44;
    names.append(h('button', { class: 'nm nm-add', type: 'button', style: { '--s': padS }, onclick: () => this.onAddMember() }, V ? '＋追加' : '＋ メンバー'));
    tl.append(h('div', { class: 'track track-pad', style: { '--s': padS } }, !V && c.hiddenCount ? h('span', { class: 'pad-note' }, `${c.hiddenCount}人をかくしています`) : null));
    if (V && c.mode === 'time') tl.append(this.renderBands());

    const grid = h('div', { class: `cgrid o-${V ? 'v' : 'h'} mode-${c.mode} group-${c.group}`, style: { '--tl': s.L, '--unit': s.unit } }, names, tl);
    sc.replaceChildren(grid);
    if (this.first) {
      this.first = false;
      let target = c.tripD0 * DAY + (c.mode === 'time' ? c.h0 * 60 : 0);
      if (c.today >= c.d0 && c.today <= c.d1) target = c.mode === 'time' ? Math.max(c.today * DAY + c.h0 * 60, nowMin() - 60) : c.today * DAY;
      sc.scrollLeft = 0; sc.scrollTop = 0;
      this.scrollT = Math.max(0, s.pos(target) - LEAD - (V && c.mode === 'time' ? BAND : 0));
    } else if (!old || old.key !== c.key) {
      if (old && old.vert !== V) { sc.scrollLeft = 0; sc.scrollTop = 0; } else { sc.scrollLeft = keep.l; sc.scrollTop = keep.t; }
      if (anchor != null) this.scrollT = Math.max(0, s.pos(clamp(anchor, c.d0 * DAY, (c.d1 + 1) * DAY)) - LEAD - (V && c.mode === 'time' ? BAND : 0));
    } else { sc.scrollLeft = keep.l; sc.scrollTop = keep.t; }
    this.renderFoot();
  }

  renderHead() {
    const c = this.c, s = c.scale, V = c.vert;
    const head = h('div', { class: 'head' });
    for (let i = 0; i < c.nDays; i++) {
      const day = c.d0 + i, p = dayParts(day);
      const inTrip = day >= c.tripD0 && day <= c.tripD1;
      const cls = (p.w === 0 ? ' sun' : p.w === 6 ? ' sat' : '') + (inTrip ? '' : ' out') + (day === c.today ? ' today' : '');
      const nth = inTrip && c.tripD1 > c.tripD0 ? `${day - c.tripD0 + 1}日目` : '';
      if (c.mode === 'day') {
        const roomy = s.dayLen >= (V ? 40 : 44);
        head.append(h('div', { class: 'hd pt' + cls, style: { '--t': s.day0(i), '--l': s.dayLen } },
          h('span', { class: 'hd-d' }, !V && (i === 0 || p.d === 1) && roomy ? h('small', { class: 'num' }, p.m + '/') : null, h('b', { class: 'num' }, String(p.d)), h('span', { class: 'wd' }, WD[p.w])),
          roomy && nth ? h('span', { class: 'nth' }, nth) : null));
      } else {
        const hours = h('div', { class: 'hours' });
        const every = s.hourLen >= 36 ? 1 : s.hourLen >= 24 ? 2 : s.hourLen >= 16 ? 3 : 6;
        for (let hr = c.h0; hr < 24; hr++) if ((hr - c.h0) % every === 0) hours.append(h('span', { class: 'hh pt num', style: { '--t': (hr - c.h0) * s.hourLen, '--l': s.hourLen * every } }, String(hr)));
        head.append(h('div', { class: 'hday pt' + cls, style: { '--t': s.day0(i) + s.pad, '--l': s.dayLen } },
          V ? null : h('div', { class: 'hday-l' }, h('b', { class: 'num' }, `${p.m}/${p.d}`), h('span', { class: 'wd' }, `(${WD[p.w]})`), nth && s.dayLen > 150 ? h('span', { class: 'nth' }, nth) : null),
          hours));
      }
    }
    return head;
  }
  renderCols() {
    const c = this.c, s = c.scale;
    const cols = h('div', { class: 'cols' });
    for (let i = 0; i < c.nDays; i++) {
      const day = c.d0 + i, p = dayParts(day);
      const inTrip = day >= c.tripD0 && day <= c.tripD1;
      const cls = (inTrip ? '' : ' out') + (c.mode === 'day' && (p.w === 0 || p.w === 6) ? ' we' : '') + (c.mode === 'day' && day === c.today ? ' today' : '');
      cols.append(h('div', { class: 'col pt' + cls, style: { '--t': s.day0(i) + s.pad, '--l': s.dayLen } }));
    }
    const now = nowMin();
    if (c.mode === 'time' && now >= c.d0 * DAY && now < (c.d1 + 1) * DAY && now - c.today * DAY >= c.h0 * 60) cols.append(h('div', { class: 'nowline pt', style: { '--t': s.pos(now) - 1, '--l': 2 } }));
    return cols;
  }
  /** 縦の時間表示で、日ごとに入れる見出しの帯 */
  renderBands() {
    const c = this.c, s = c.scale;
    const over = h('div', { class: 'over' });
    for (let i = 0; i < c.nDays; i++) {
      const day = c.d0 + i, p = dayParts(day);
      const inTrip = day >= c.tripD0 && day <= c.tripD1;
      const cls = (p.w === 0 ? ' sun' : p.w === 6 ? ' sat' : '') + (day === c.today ? ' today' : '');
      over.append(h('div', { class: 'vday pt', style: { '--t': s.day0(i), '--l': s.pitch } },
        h('div', { class: 'vday-l' + cls }, h('span', { class: 'vday-t' }, h('b', { class: 'num' }, `${p.m}/${p.d}`), h('span', { class: 'wd' }, `(${WD[p.w]})`),
          inTrip && c.tripD1 > c.tripD0 ? h('span', { class: 'nth' }, `${day - c.tripD0 + 1}日目`) : null))));
    }
    return over;
  }
  renderSum() {
    const c = this.c, s = c.scale, V = c.vert;
    const tr = h('div', { class: 'track track-sum', data: { row: 'sum' }, style: { '--s': 26 } });
    if (c.mode === 'time') {
      for (const g of this.freeSegments()) {
        if (!g.free) continue;
        const P = s.pos(g.a), L = s.posEnd(g.z) - P;
        if (L < 1) continue;
        const allFree = g.free === g.N, roomy = L >= (V ? 92 : 64);
        tr.append(h('div', { class: 'sumseg pt' + (allFree ? ' all' : ''), style: { '--t': P, '--l': L, '--k': String(g.free / g.N) } },
          roomy ? (allFree ? '全員あいてる' : `${g.free}人あいてる`) : L >= 26 && allFree ? '◎' : ''));
      }
    } else {
      for (let i = 0; i < c.nDays; i++) {
        const q = this.dayStatus(c.d0 + i);
        const cls = q.busy === 0 && q.part === 0 ? ' all' : q.busy === 0 ? ' most' : '';
        const txt = q.busy === 0 && q.part === 0 ? '◎' : q.busy === 0 ? '○' : !V && s.dayLen >= 52 ? `${q.N - q.busy}/${q.N}人` : `${q.N - q.busy}/${q.N}`;
        tr.append(h('div', { class: 'sumday pt' + cls, style: { '--t': s.day0(i), '--l': s.dayLen, '--k': String((q.N - q.busy) / q.N) } }, txt));
      }
    }
    return tr;
  }

  barEl(it) {
    const c = this.c, s = c.scale, x = it.x, b = x.b, cat = catOf(b.cat);
    const label = b.title || cat.label, lk = !x.ghost && this.locked(b);
    const P = s.pos(x.sm), L = Math.max(10, s.posEnd(x.em) - P - it.inset * 2);
    const tiny = c.vert ? L < 16 : L < 26;
    let who = null;
    if (c.group === 'cat') {
      const m = b.who === 'all' ? null : c.allMembers.find((v) => v.id === b.who);
      who = m ? h('span', { class: 'dot', style: { background: memberColor(m) } }) : h('span', { class: 'dot dot-all' });
    }
    const el = h('div', {
      class: `bar pt c-${cat.id}${it.cls ? ' ' + it.cls : ''}${x.ghost ? ' ghost' : ''}${b.id && b.id === this.sel ? ' sel' : ''}${tiny ? ' tiny' : ''}${lk ? ' lk' : ''}`,
      data: x.ghost ? {} : { id: b.id }, title: x.ghost ? null : `${label}(${this.whoName(b.who)}) ${fmtSpan(x.sm, x.em, b.allDay)}`,
      style: { '--t': P + it.inset, '--l': L, '--x': it.c, '--s': it.s },
    }, h('span', { class: 'bl' }, who, cat.id === 'ng' ? h('span', { class: 'ngx', 'aria-hidden': 'true' }, '✕') : null, label));
    if (!x.ghost && !lk) el.append(h('i', { class: 'hl' }), h('i', { class: 'hr' }));
    return el;
  }

  /* ---------- 一覧 ---------- */
  renderList(scrollTop) {
    const c = this.c, sc = this.sc;
    const byDay = new Map();
    const push = (day, it) => { if (!byDay.has(day)) byDay.set(day, []); byDay.get(day).push(it); };
    // 同じ内容・同じ時間の予定は、1行にまとめて名前を並べる
    const merged = new Map();
    for (const x of c.shown) {
      const k = `${x.b.allDay ? 'a' : 't'}|${x.sm}|${x.em}|${catOf(x.b.cat).id}|${x.b.title || ''}`;
      if (!merged.has(k)) merged.set(k, { x, list: [] });
      merged.get(k).list.push(x);
    }
    for (const g of merged.values()) {
      const x = g.x, ds = Math.floor(x.sm / DAY), de = Math.floor((x.em - 1) / DAY);
      if (x.b.allDay) for (let d = Math.max(ds, c.d0); d <= Math.min(de, c.d1); d++) push(d, g);
      else push(ds, g);
    }
    const order = (m) => (m.b.who === 'all' ? -1 : c.allMembers.findIndex((v) => v.id === m.b.who));
    const box = h('div', { class: 'clist' });
    for (let day = c.d0; day <= c.d1; day++) {
      const p = dayParts(day), inTrip = day >= c.tripD0 && day <= c.tripD1;
      const list = (byDay.get(day) || []).sort((a, b) => (a.x.b.allDay ? 0 : 1) - (b.x.b.allDay ? 0 : 1) || a.x.sm - b.x.sm || a.x.em - b.x.em);
      if (!list.length && !inTrip) continue;
      const date = dayToDate(day);
      const sec = h('section', { class: 'ld' },
        h('div', { class: 'ld-h' + (p.w === 0 ? ' sun' : p.w === 6 ? ' sat' : '') + (day === c.today ? ' today' : '') },
          h('b', { class: 'num' }, `${p.m}/${p.d}`), h('span', { class: 'wd' }, `(${WD[p.w]})`),
          inTrip && c.tripD1 > c.tripD0 ? h('span', { class: 'nth' }, `${day - c.tripD0 + 1}日目`) : null, h('span', { class: 'sp' }),
          h('button', { type: 'button', class: 'btn sm', 'aria-label': `${fmtDay(day)}に予定を入れる`, onclick: () => this.onEdit({ allDay: false, s: `${date}T09:00`, e: `${date}T10:00`, who: this.trip.me() ? this.trip.reg.me : 'all', cat: LS.get('ryoko.lastcat', 'play') || 'play', title: '', memo: '' }, true) }, '＋ 入れる')));
      if (!list.length) sec.append(h('p', { class: 'ld-none' }, 'まだ予定がありません'));
      for (const g of list) {
        const x = g.x, b = x.b, cat = catOf(b.cat);
        let when;
        if (b.allDay) when = h('span', { class: 'li-t' }, '終日', Math.floor((x.em - 1) / DAY) > Math.floor(x.sm / DAY) ? h('small', { class: 'num' }, `${fmtDay(Math.floor(x.sm / DAY), false)}〜${fmtDay(Math.floor((x.em - 1) / DAY), false)}`) : null);
        else {
          const ds = Math.floor(x.sm / DAY);
          let de = Math.floor(x.em / DAY), te = x.em - de * DAY;
          if (te === 0 && de > ds) { de -= 1; te = DAY; }
          when = h('span', { class: 'li-t num' }, fmtClock(x.sm - ds * DAY), h('small', {}, `〜${de > ds ? '翌' : ''}${fmtClock(te)}`));
        }
        const whos = g.list.slice().sort((a, b2) => order(a) - order(b2));
        const mine = whos.find((m) => m.b.who === this.trip.reg.me) || whos[0];
        sec.append(h('button', { type: 'button', class: 'li c-' + cat.id, onclick: () => this.onEdit(mine.b, false) },
          when, h('i', { class: 'li-c' }),
          h('span', { class: 'li-m' },
            h('b', { class: 'li-title' }, b.title || cat.label),
            h('span', { class: 'li-who' }, whos.map((m) => {
              const mem = m.b.who === 'all' ? null : c.allMembers.find((v) => v.id === m.b.who);
              return h('span', {}, mem ? h('i', { class: 'dot', style: { background: memberColor(mem) } }) : h('i', { class: 'dot dot-all' }), this.whoName(m.b.who));
            })),
            b.memo ? h('span', { class: 'li-memo' }, b.memo) : null)));
      }
      box.append(sec);
    }
    if (c.hiddenCount) box.append(h('p', { class: 'ld-none' }, `${c.hiddenCount}人をかくしています(「比べる」で変えられます)`));
    sc.replaceChildren(box);
    sc.scrollLeft = 0; sc.scrollTop = scrollTop || 0;
  }

  /* ---------- 道具の帯 ---------- */
  zoomInfo() { const c = this.c, list = ZOOM[c.zkey]; return { min: c.unit <= list[0], max: c.unit >= list[list.length - 1] }; }
  zoomStep(d) {
    const c = this.c, list = ZOOM[c.zkey];
    let i = 0;
    for (let k = 1; k < list.length; k++) if (Math.abs(list[k] - c.unit) < Math.abs(list[i] - c.unit)) i = k;
    if (d > 0 && list[i] <= c.unit) i += d; else if (d < 0 && list[i] >= c.unit) i += d;
    this.view.z[c.zkey] = list[clamp(i, 0, list.length - 1)]; this.saveView(); this.render();
  }
  /** 1日(日表示では全期間)が画面にちょうど収まる大きさにする */
  zoomFit() {
    const c = this.c;
    const span = c.mode === 'time' ? 24 - c.h0 : c.nDays;
    const room = c.viewT - LEAD * 2 - (c.vert && c.mode === 'time' ? BAND : 0);
    this.view.z[c.zkey] = clamp(Math.floor(room / span), c.mode === 'time' ? 12 : 18, 170);
    this.saveView(); this.render();
  }
  renderTools() {
    const c = this.c, v = this.view;
    const seg = (on, label, fn, aria) => h('button', { type: 'button', class: 'segb' + (on ? ' on' : ''), 'aria-pressed': String(on), 'aria-label': aria || null, onclick: fn }, label);
    const setForm = (f) => () => { if (v.form === f) return; this.select(null); v.form = f; this.saveView(); this.render(); };
    const setMode = (m) => () => { v.mode = m; this.saveView(); this.render(); };
    const isList = c.form === 'list', canStamp = !isList && c.group === 'who';
    this.tools.replaceChildren(...[
      h('div', { class: 'seg', role: 'group', 'aria-label': '見方' }, seg(c.form === 'h', '横', setForm('h'), '横の工程表'), seg(c.form === 'v', '縦', setForm('v'), '縦の工程表'), seg(isList, '一覧', setForm('list'))),
      isList ? null : h('div', { class: 'seg', role: 'group', 'aria-label': '表示の単位' }, seg(c.mode === 'day', '日', setMode('day')), seg(c.mode === 'time', '時間', setMode('time'))),
      h('span', { class: 'sp' }),
      h('button', { type: 'button', class: 'tb' + (c.hiddenCount ? ' on' : ''), onclick: () => this.onCompare() }, '比べる', c.hiddenCount ? h('span', { class: 'badge num' }, String(c.members.length)) : null),
      isList ? null : h('button', { type: 'button', class: 'tb' + (c.group === 'cat' || v.night || (v.stampOn && canStamp) ? ' on' : ''), onclick: () => this.onOptions() }, '表示'),
    ].filter(Boolean));
    if (v.stampOn && canStamp) {
      this.stamps.hidden = false;
      this.stamps.replaceChildren(
        h('div', { class: 'stamps-h' }, h('span', { class: 'stamps-t' }, '連続入力: あいた所をタップすると入ります'),
          h('button', { type: 'button', class: 'btn sm', onclick: () => { v.stampOn = false; this.saveView(); this.render(); } }, 'おわる')),
        h('div', { class: 'chips' }, CATS.map((k) => h('button', { type: 'button', class: `chip c-${k.id}` + (v.stamp === k.id ? ' on' : ''), 'aria-pressed': String(v.stamp === k.id), onclick: () => { v.stamp = k.id; this.saveView(); this.renderTools(); } }, h('i', { class: 'sw' }), k.label))));
    } else { this.stamps.hidden = true; this.stamps.replaceChildren(); }
  }

  renderFoot(live) {
    const c = this.c;
    if (!c) return;
    const x = this.sel ? c.bars.find((v) => v.b.id === this.sel) : null;
    this.el.classList.toggle('has-pick', !!(x || this.note));
    if (!x && this.note) {
      this.foot.className = 'cfoot has-sel';
      this.foot.replaceChildren(h('div', { class: 'noteinfo' },
        h('div', { class: 'note-t' }, h('b', { class: 'sels' }, this.note.label), h('span', {}, this.note.text)),
        h('button', { type: 'button', class: 'btn sm ghost', 'aria-label': '閉じる', onclick: () => { this.note = null; this.renderFoot(); } }, '×')));
      return;
    }
    if (!x) {
      this.foot.className = 'cfoot';
      if (!c.bars.length && c.form !== 'list') this.foot.replaceChildren(h('p', { class: 'hint' }, 'あいた所をタップするか、右下の「＋予定」で入れられます。'));
      else this.foot.replaceChildren(h('div', { class: 'legend', 'aria-label': '色の見方' }, CATS.map((k) => h('span', { class: 'lg c-' + k.id }, h('i', { class: 'sw' }), k.label))));
      return;
    }
    const b = x.b;
    const sm = live ? live.sm : x.sm, em = live ? live.em : x.em, who = live && live.who ? live.who : b.who;
    this.foot.className = 'cfoot has-sel';
    this.foot.replaceChildren(
      h('div', { class: 'selinfo' },
        h('b', { class: 'selt' }, b.title || catOf(b.cat).label),
        h('span', { class: 'sels' }, `${this.whoName(who)}　${fmtSpan(sm, em, b.allDay)}`)),
      this.locked(b) ? h('div', { class: 'selbtns' },
        h('button', { type: 'button', class: 'btn sm', onclick: () => this.editSel() }, 'チケットを開く'),
        h('button', { type: 'button', class: 'btn sm ghost', 'aria-label': '選択をやめる', onclick: () => this.select(null) }, '×'))
      : h('div', { class: 'selbtns' },
        h('button', { type: 'button', class: 'btn sm', onclick: () => this.editSel() }, '編集'),
        h('button', { type: 'button', class: 'btn sm', onclick: () => this.onCopy(b) }, 'コピー'),
        h('button', { type: 'button', class: 'btn sm danger', onclick: () => this.deleteSel() }, '削除'),
        h('button', { type: 'button', class: 'btn sm ghost', 'aria-label': '選択をやめる', onclick: () => this.select(null) }, '×')));
  }

  /* ---------- 選択・編集 ---------- */
  findBar(id) { return id ? this.sc.querySelector(`.bar[data-id="${id}"]`) : null; }
  select(id) {
    if (id) this.note = null;
    if (this.sel === id) { if (id) this.renderFoot(); return; }
    const old = this.sc.querySelector('.bar.sel');
    if (old) old.classList.remove('sel');
    this.sel = id || null;
    const el = this.findBar(this.sel);
    if (el) el.classList.add('sel');
    this.renderFoot();
  }
  /** チケットから入った予定か(時刻や人はチケットの画面で変える) */
  locked(b) { return !!(b && b.tk && this.isLocked && this.isLocked(b)); }
  editSel() { const x = this.c.bars.find((v) => v.b.id === this.sel); if (x) this.onEdit(x.b, false); }
  deleteSel() {
    const x = this.c.bars.find((v) => v.b.id === this.sel);
    if (!x || this.locked(x.b)) return;
    const b = x.b;
    this.sel = null;
    this.trip.remove('b', b.id);
    R.toast('削除しました', { undo: () => this.trip.put('b', b) });
  }
  setGhost(g) { this.ghost = g; if (this.c && this.c.form !== 'list') this.render(); }
  /** ほかの画面へ切り替える前後で、スクロール位置を覚えておく */
  stash() { this.kept = { l: this.sc.scrollLeft, t: this.sc.scrollTop }; }
  unstash() { if (this.kept) { this.sc.scrollLeft = this.kept.l; this.sc.scrollTop = this.kept.t; this.kept = null; } }
  /** 指定の時刻が見える所までスクロールする */
  reveal(min) {
    const c = this.c;
    if (!c || c.form === 'list') return;
    const p = c.scale.pos(min), cur = this.scrollT;
    if (p < cur + 8 || p > cur + c.viewT - 60) this.scrollT = Math.max(0, p - 40);
  }
  /** 時間表示に切り替えて、その時刻の少し手前から見せる */
  showAt(min) { this.view.mode = 'time'; this.saveView(); this.render(); this.scrollT = Math.max(0, this.c.scale.pos(min) - 40); }
  /** 「＋予定」: いま見えているあたりの時刻で入力をはじめる */
  addHere() {
    const c = this.c;
    if (!c) return;
    const base = { who: this.trip.me() ? this.trip.reg.me : 'all', cat: LS.get('ryoko.lastcat', 'play') || 'play', title: '', memo: '' };
    if (c.form === 'list') {
      const t0 = clamp(c.today, c.tripD0, c.tripD1) * DAY + 9 * 60;
      this.onEdit(Object.assign({ allDay: false, s: minToDt(t0), e: minToDt(t0 + 60) }, base), true);
    } else if (c.mode === 'time') {
      const t0 = Math.floor(c.scale.t(clamp(this.scrollT + c.viewT * 0.3, LEAD, c.scale.L - LEAD - 1)) / 30) * 30;
      this.onEdit(Object.assign({ allDay: false, s: minToDt(t0), e: minToDt(t0 + 60) }, base), true);
    } else {
      const day = dayToDate(c.d0 + c.scale.dayAt(this.scrollT + c.viewT * 0.3));
      this.onEdit(Object.assign({ allDay: true, s: day, e: day }, base), true);
    }
  }

  createAt(rowId, p) {
    const c = this.c, s = c.scale, v = this.view;
    const row = c.rows.find((r) => r.id === rowId);
    if (!row) return;
    let d;
    if (c.mode === 'day') {
      const day = dayToDate(c.d0 + s.dayAt(p));
      d = { allDay: true, s: day, e: day };
    } else {
      const t0 = Math.floor(s.t(clamp(p, LEAD, s.L - LEAD - 1)) / 30) * 30;
      d = { allDay: false, s: minToDt(t0), e: minToDt(t0 + 60) };
    }
    if (row.cat) { Object.assign(d, { who: this.trip.me() ? this.trip.reg.me : 'all', cat: row.cat, title: '', memo: '' }); this.onEdit(d, true); return; }
    Object.assign(d, { who: row.id, cat: v.stampOn ? v.stamp : (LS.get('ryoko.lastcat', 'play') || 'play'), title: '', memo: '' });
    if (v.stampOn) this.stampCreate(d); else this.onEdit(d, true);
  }
  stampCreate(d) {
    const c = this.c, label = catOf(d.cat).label;
    d.title = label;
    if (d.allDay) {
      // となりに同じ予定があれば、つなげて伸ばす
      const day = dateToDay(d.s);
      const same = c.bars.filter((x) => x.b.allDay && x.b.who === d.who && x.b.cat === d.cat && (x.b.title || '') === label);
      const before = same.find((x) => x.em === day * DAY), after = same.find((x) => x.sm === (day + 1) * DAY);
      if (before && after) { this.trip.put('b', Object.assign({}, before.b, { e: after.b.e })); this.trip.remove('b', after.b.id); return; }
      if (before) { this.trip.put('b', Object.assign({}, before.b, { e: d.s })); return; }
      if (after) { this.trip.put('b', Object.assign({}, after.b, { s: d.s })); return; }
    }
    // 連続入力では選んだ状態にしない(つまみが、となりのマスのタップをじゃましないように)
    this.sel = null;
    this.trip.put('b', Object.assign({ id: rid(10) }, d));
  }

  /** トラックの中で、時間の軸に沿った位置 */
  along(pd) { const r = pd.track.getBoundingClientRect(); return this.c.vert ? pd.y - r.top : pd.x - r.left; }
  sumInfo(pd) {
    const c = this.c, s = c.scale, p = this.along(pd);
    let a, z, label;
    if (c.mode === 'day') {
      const day = c.d0 + s.dayAt(p);
      a = day * DAY; z = a + DAY; label = fmtDay(day);
    } else {
      const t = s.t(clamp(p, LEAD, s.L - LEAD - 1));
      const g = this.freeSegments().find((v) => v.a <= t && t < v.z);
      if (!g) return;
      a = g.a; z = g.z; label = fmtSpan(a, z, false);
    }
    const w = this.whoAt(a, z);
    const parts = [];
    if (w.free.length) parts.push('あいてる: ' + w.free.join('・'));
    if (w.busy.length) parts.push('予定あり: ' + w.busy.join('・'));
    if (this.sel) this.select(null);
    this.note = { label, text: parts.join(' ／ ') };
    this.renderFoot();
  }

  /* ---------- 指とマウスの操作 ---------- */
  onDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (this.pd || this.pinch || !this.c || this.c.form === 'list') return;
    if (e.target.closest('.cnames')) return;
    const bar = e.target.closest('.bar[data-id]');
    const track = e.target.closest('.track[data-row]');
    const mini = e.target.closest('.mini');
    const pd = this.pd = { pid: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, t: performance.now(), bar, track, mini, moved: false };
    if (!bar) return;
    const id = bar.dataset.id;
    const hd = e.target.closest('.hl,.hr');
    if (hd && this.sel === id) this.startDrag(pd, id, hd.classList.contains('hl') ? 'l' : 'r');
    else if (this.sel === id || e.pointerType === 'mouse') pd.arm = id;
    else pd.lp = setTimeout(() => {
      pd.lp = null;
      if (this.pd !== pd || pd.moved) return;
      if (navigator.vibrate) { try { navigator.vibrate(8); } catch (err) { /* noop */ } }
      this.startDrag(pd, id, 'move');
    }, 420);
  }
  onMove(e) {
    const pd = this.pd;
    if (!pd || e.pointerId !== pd.pid) return;
    pd.lx = e.clientX; pd.ly = e.clientY;
    if (this.drag) { pd.moved = true; this.moveDrag(); return; }
    if (Math.hypot(e.clientX - pd.x, e.clientY - pd.y) > 6) {
      pd.moved = true;
      if (pd.lp) { clearTimeout(pd.lp); pd.lp = null; }
      if (pd.arm) { const id = pd.arm; pd.arm = null; this.startDrag(pd, id, 'move'); if (this.drag) this.moveDrag(); }
    }
  }
  onUp(e) {
    const pd = this.pd;
    if (!pd || e.pointerId !== pd.pid) return;
    this.pd = null;
    if (pd.lp) clearTimeout(pd.lp);
    if (this.drag) { this.endDrag(true); return; }
    if (pd.moved || performance.now() - pd.t > 700) return;
    // タップの中身は、このあと届く click で実行する。ここですぐシートを開くと、
    // 同じ指の click が開いたばかりのシートのボタンに当たってしまうため
    const p = this.pendingTap = { run: () => this.tapped(pd) };
    setTimeout(() => { if (this.pendingTap === p) { this.pendingTap = null; p.run(); } }, 350);
  }
  onClick() {
    const p = this.pendingTap;
    if (!p) return;
    this.pendingTap = null;
    p.run();
  }
  tapped(pd) {
    if (!this.c || this.c.form === 'list' || this.drag) return;
    if (this.note && !(pd.track && pd.track.dataset.row === 'sum')) { this.note = null; this.renderFoot(); if (!pd.bar) return; }
    if (pd.bar) { const id = pd.bar.dataset.id; if (this.sel === id) this.editSel(); else this.select(id); return; }
    if (pd.mini) { this.showAt(Number(pd.mini.dataset.sm)); return; }
    if (pd.track && pd.track.isConnected) {
      const row = pd.track.dataset.row;
      if (row === 'sum') { this.sumInfo(pd); return; }
      if (this.sel && !this.view.stampOn) { this.select(null); return; }
      this.createAt(row, this.along(pd));
      return;
    }
    if (this.sel) this.select(null);
  }
  onCancel(e) {
    const pd = this.pd;
    if (!pd || e.pointerId !== pd.pid) return;
    this.pd = null;
    if (pd.lp) clearTimeout(pd.lp);
    if (this.drag) this.endDrag(false);
  }
  onKey(e) {
    if (!this.sel || !this.c || this.c.form === 'list') return;
    const x = this.c.bars.find((v) => v.b.id === this.sel);
    if (!x) return;
    if (e.key === 'Escape') { this.select(null); return; }
    if (e.key === 'Enter') { e.preventDefault(); this.editSel(); return; }
    if (this.locked(x.b)) return;
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); this.deleteSel(); return; }
    const back = this.c.vert ? 'ArrowUp' : 'ArrowLeft', fwd = this.c.vert ? 'ArrowDown' : 'ArrowRight';
    if (e.key !== back && e.key !== fwd) return;
    e.preventDefault();
    const b = x.b, u = b.allDay ? DAY : this.snapMin(), d = e.key === back ? -u : u;
    const sm = e.shiftKey ? x.sm : x.sm + d, em = Math.max(sm + u, x.em + d);
    this.trip.put('b', Object.assign({}, b, b.allDay ? { s: dayToDate(sm / DAY), e: dayToDate(em / DAY - 1) } : { s: minToDt(sm), e: minToDt(em) }));
  }

  startDrag(pd, id, kind) {
    const c = this.c, V = c.vert;
    const x = c.bars.find((v) => v.b.id === id);
    const el = this.findBar(id);
    if (!x || !el) return;
    this.select(id);
    if (this.locked(x.b)) return;
    const inset = c.mode === 'day' ? 2 : 1;
    this.drag = { id, kind, x, el, track: el.closest('.track'), p0: V ? pd.y : pd.x, sc0: this.scrollT, nsm: x.sm, nem: x.em, row: x.b.who, rowEl: null, inset };
    el.classList.add('dragging');
    this.sc.classList.add('is-dragging');
    try { this.sc.setPointerCapture(pd.pid); } catch (e) { /* noop */ }
    const tick = () => {
      if (!this.drag) return;
      const p = this.pd;
      if (p && p.moved) {
        const r = this.sc.getBoundingClientRect(), edge = 40;
        // 時間の軸の端に近づいたら、その向きへ少しずつ送る
        const lo = V ? r.top + NAMES_H : r.left + NAME_W, hi = V ? r.bottom : r.right, at = V ? p.ly : p.lx;
        let vt = 0, vc = 0;
        if (at < lo + edge) vt = -Math.ceil((lo + edge - at) / 5); else if (at > hi - edge) vt = Math.ceil((at - (hi - edge)) / 5);
        const clo = V ? r.left + GUT : r.top + HEAD_H, chi = V ? r.right : r.bottom, cat = V ? p.lx : p.ly;
        if (cat < clo + 24) vc = -5; else if (cat > chi - 24) vc = 5;
        if (vt || vc) {
          const bl = this.sc.scrollLeft, bt = this.sc.scrollTop;
          vt = clamp(vt, -10, 10);
          if (V) { this.sc.scrollTop += vt; this.sc.scrollLeft += vc; } else { this.sc.scrollLeft += vt; this.sc.scrollTop += vc; }
          if (this.sc.scrollLeft !== bl || this.sc.scrollTop !== bt) this.moveDrag();
        }
      }
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }
  moveDrag() {
    const d = this.drag, pd = this.pd, c = this.c, s = c.scale, sc = this.sc, V = c.vert;
    if (!d || !pd) return;
    const dT = ((V ? pd.ly : pd.lx) - d.p0) + (this.scrollT - d.sc0);
    const R0 = c.d0 * DAY, R1 = (c.d1 + 1) * DAY, b = d.x.b, dur = d.x.em - d.x.sm;
    let nsm = d.x.sm, nem = d.x.em;
    if (b.allDay) {
      const step = Math.round(dT / s.pitch) * DAY;
      if (d.kind === 'move') { nsm = clamp(d.x.sm + step, R0, Math.max(R0, R1 - dur)); nem = nsm + dur; }
      else if (d.kind === 'l') nsm = clamp(d.x.sm + step, R0, d.x.em - DAY);
      else nem = clamp(d.x.em + step, d.x.sm + DAY, R1);
    } else {
      const u = this.snapMin(), sn = (v) => Math.round(v / u) * u;
      const P0 = s.pos(d.x.sm), P1 = s.posEnd(d.x.em);
      if (d.kind === 'move') { nsm = clamp(sn(s.t(clamp(P0 + dT, LEAD, s.L - LEAD - 1))), R0, Math.max(R0, R1 - dur)); nem = nsm + dur; }
      else if (d.kind === 'l') nsm = clamp(sn(s.t(clamp(P0 + dT, LEAD, s.L - LEAD - 1))), R0, d.x.em - u);
      else nem = clamp(sn(s.tEnd(clamp(P1 + dT, LEAD + 1, s.L - LEAD))), d.x.sm + u, R1);
    }
    if (d.kind === 'move' && c.group === 'who') {
      const r = sc.getBoundingClientRect();
      const px = clamp(pd.lx, r.left + (V ? GUT : NAME_W) + 2, r.right - 2), py = clamp(pd.ly, r.top + (V ? NAMES_H : HEAD_H) + 2, r.bottom - 2);
      const hit = document.elementsFromPoint(px, py).find((n) => n.classList && n.classList.contains('track') && n.dataset.row && n.dataset.row !== 'sum');
      if (hit && hit !== d.rowEl) {
        if (d.rowEl) d.rowEl.classList.remove('drop');
        d.rowEl = hit; d.row = hit.dataset.row;
        if (hit !== d.track) hit.classList.add('drop');
      }
    }
    d.nsm = nsm; d.nem = nem;
    const P = s.pos(nsm), L = s.posEnd(nem) - P;
    d.el.style.setProperty('--t', P + d.inset);
    d.el.style.setProperty('--l', Math.max(10, L - d.inset * 2));
    let shift = 0;
    if (d.rowEl && d.rowEl !== d.track) { const a = d.rowEl.getBoundingClientRect(), z = d.track.getBoundingClientRect(); shift = V ? a.left - z.left : a.top - z.top; }
    d.el.style.transform = shift ? (V ? `translateX(${shift}px)` : `translateY(${shift}px)`) : '';
    this.renderFoot({ sm: nsm, em: nem, who: d.row });
  }
  endDrag(commit) {
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    cancelAnimationFrame(this.raf);
    this.sc.classList.remove('is-dragging');
    if (d.rowEl) d.rowEl.classList.remove('drop');
    const b = d.x.b;
    const changed = commit && (d.nsm !== d.x.sm || d.nem !== d.x.em || d.row !== b.who);
    if (changed) {
      const nb = Object.assign({}, b, { who: d.row }, b.allDay ? { s: dayToDate(d.nsm / DAY), e: dayToDate(d.nem / DAY - 1) } : { s: minToDt(d.nsm), e: minToDt(d.nem) });
      this.trip.put('b', nb);
      R.toast(d.kind === 'move' ? '動かしました' : '長さを変えました', { undo: () => this.trip.put('b', b) });
    }
    this.dirty = false;
    this.render();
  }
}

R.Chart = Chart;
})();
