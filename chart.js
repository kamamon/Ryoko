/* Ryoko chart — バー工程表 */
(() => {
'use strict';
const R = window.R;
const { h, LS, DAY, WD, clamp, rid, dateToDay, dayToDate, minToDt, dayParts, fmtDay, fmtClock, fmtSpan, nowMin, barRange, CATS, catOf, MEMBER_COLORS } = R;

const Z_TIME = [20, 28, 36, 44, 56, 72];
const Z_DAY = [36, 48, 64, 88, 120];
const NAME_W = 78;
const HEAD_H = 46;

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

class Chart {
  constructor(opts) {
    Object.assign(this, opts); // trip, onEdit, onCopy, onMember, onAddMember
    this.view = Object.assign({ mode: null, zDay: 64, zTime: 56, hidden: [], night: false, stampOn: false, stamp: 'ng' }, LS.get('ryoko.view.' + this.trip.id, {}) || {});
    this.sel = null; this.drag = null; this.pd = null; this.ghost = null; this.first = true; this.c = null;
    this.tools = h('div', { class: 'ctools' });
    this.stamps = h('div', { class: 'stamps' });
    this.sc = h('div', { class: 'cscroll', tabindex: '0', role: 'group', 'aria-label': 'バー工程表' });
    this.foot = h('div', { class: 'cfoot' });
    this.el = h('div', { class: 'chart' }, this.tools, this.stamps, this.sc, this.foot);
    const sc = this.sc;
    sc.addEventListener('pointerdown', (e) => this.onDown(e));
    sc.addEventListener('pointermove', (e) => this.onMove(e));
    sc.addEventListener('pointerup', (e) => this.onUp(e));
    sc.addEventListener('pointercancel', (e) => this.onCancel(e));
    sc.addEventListener('touchmove', (e) => { if (this.drag) e.preventDefault(); }, { passive: false });
    sc.addEventListener('contextmenu', (e) => { if (e.target.closest('.bar')) e.preventDefault(); });
    sc.addEventListener('keydown', (e) => this.onKey(e));
    this.lastW = 0;
    this.ro = new ResizeObserver(() => { const w = sc.clientWidth; if (w && Math.abs(w - this.lastW) > 8) { this.lastW = w; this.render(); } });
    this.ro.observe(sc);
  }
  destroy() { this.ro.disconnect(); cancelAnimationFrame(this.raf); }
  saveView() { LS.set('ryoko.view.' + this.trip.id, this.view); }

  /* ---------- 計算 ---------- */
  compute() {
    const st = this.trip.state, info = st.info || {};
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
    const mode = this.view.mode || (nDays <= 5 ? 'time' : 'day');
    let h0 = 6;
    if (this.view.night) h0 = 0;
    else for (const x of bars) {
      if (x.b.allDay) continue;
      const ds = Math.floor(x.sm / DAY), de = Math.floor((x.em - 1) / DAY);
      if (de > ds) { h0 = 0; break; }
      h0 = Math.min(h0, Math.floor((x.sm - ds * DAY) / 60));
    }
    const avail = Math.max(200, (this.sc.clientWidth || 360) - NAME_W);
    let scale;
    if (mode === 'day') {
      let dayW = this.view.zDay;
      if (nDays * dayW < avail) dayW = Math.min(170, Math.floor(avail / nDays));
      const t = (x) => d0 * DAY + (x / dayW) * DAY;
      scale = { mode, dayW, W: nDays * dayW, x: (m) => ((m - d0 * DAY) / DAY) * dayW, t, tEnd: t };
    } else {
      const hourW = this.view.zTime, span = 24 - h0, dayW = span * hourW;
      const at = (x, di) => (d0 + di) * DAY + h0 * 60 + ((x - di * dayW) / hourW) * 60;
      scale = {
        mode, hourW, dayW, h0, W: nDays * dayW,
        x(m) { const day = Math.floor(m / DAY); const mm = clamp(m - day * DAY - h0 * 60, 0, span * 60); return (day - d0) * dayW + (mm / 60) * hourW; },
        t(x) { return at(x, clamp(Math.floor(x / dayW), 0, nDays - 1)); },
        tEnd(x) { return at(x, clamp(Math.floor((x - 0.01) / dayW), 0, nDays - 1)); },
      };
    }
    const hidden = new Set(this.view.hidden || []);
    const rows = [{ id: 'all', name: 'みんな', all: true }].concat(st.members.filter((m) => !hidden.has(m.id)).map((m) => ({ id: m.id, name: m.name, member: m })));
    this.c = { d0, d1, nDays, mode, h0, scale, bars, today, tripD0, tripD1, rows, hiddenCount: st.members.length - (rows.length - 1) };
  }
  snapMin() { const w = this.c.scale.hourW || 44; return w >= 44 ? 15 : w >= 28 ? 30 : 60; }

  /** 全員の空き(時間表示用): 区切りごとに、予定が入っていない人数を数える */
  freeSegments() {
    const c = this.c, members = c.rows.filter((r) => !r.all);
    const N = members.length;
    if (!N) return [];
    const R0 = c.d0 * DAY, R1 = (c.d1 + 1) * DAY;
    const shared = c.bars.filter((x) => x.b.who === 'all' && blocks(x));
    const cuts = new Set([R0, R1]);
    const per = members.map((m) => {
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
  /** ある時点で、だれが空いていてだれに予定があるか */
  whoAt(a, z) {
    const c = this.c, free = [], busy = [];
    const shared = c.bars.filter((x) => x.b.who === 'all' && blocks(x) && x.sm < z && x.em > a);
    for (const r of c.rows) {
      if (r.all) continue;
      const hit = c.bars.filter((x) => x.b.who === r.id && blocks(x) && x.sm < z && x.em > a).concat(shared);
      if (hit.length) busy.push(`${r.name}(${hit[0].b.title || catOf(hit[0].b.cat).label})`); else free.push(r.name);
    }
    return { free, busy };
  }
  dayStatus(day) {
    const c = this.c, a = day * DAY, z = a + DAY;
    let busy = 0, part = 0, N = 0;
    const sharedAll = c.bars.some((x) => x.b.who === 'all' && x.b.allDay && blocks(x) && x.sm < z && x.em > a);
    const sharedPart = c.bars.some((x) => x.b.who === 'all' && !x.b.allDay && x.sm < z && x.em > a);
    for (const r of c.rows) {
      if (r.all) continue;
      N++;
      const mine = c.bars.filter((x) => x.b.who === r.id && x.sm < z && x.em > a);
      if (sharedAll || mine.some((x) => x.b.allDay && blocks(x))) busy++;
      else if (sharedPart || mine.length) part++;
    }
    return { N, busy, part, free: N - busy - part };
  }

  /* ---------- 描画 ---------- */
  render() {
    if (this.drag) { this.dirty = true; return; }
    const sc = this.sc;
    const old = this.c;
    const anchor = old && !this.first ? old.scale.t(sc.scrollLeft) : null;
    const oldKey = old ? `${old.mode}/${old.scale.dayW}/${old.d0}/${old.h0}` : '';
    this.compute();
    const c = this.c, s = c.scale, st = this.trip.state;
    if (this.sel && !c.bars.some((x) => x.b.id === this.sel)) this.sel = null;
    this.renderTools();

    const names = h('div', { class: 'cnames', style: { width: NAME_W + 'px' } });
    const tl = h('div', { class: 'ctl', style: { width: s.W + 'px' } });
    names.append(h('div', { class: 'corner', style: { height: HEAD_H + 'px' } }, c.mode === 'day' ? this.monthLabel() : null));
    tl.append(this.renderHead());
    tl.append(this.renderCols());

    // 全員の空き
    if (c.rows.length > 1) {
      const H = 26;
      names.append(h('div', { class: 'nm nm-sum', style: { height: H + 'px' } }, '全員の空き'));
      const tr = h('div', { class: 'track track-sum', data: { row: 'sum' }, style: { height: H + 'px' } });
      if (c.mode === 'time') {
        for (const g of this.freeSegments()) {
          if (!g.free) continue;
          const L = s.x(g.a), W = s.x(g.z) - L;
          if (W < 1) continue;
          const allFree = g.free === g.N;
          tr.append(h('div', { class: 'sumseg' + (allFree ? ' all' : ''), style: { left: L + 'px', width: W + 'px', '--k': String(g.free / g.N) } },
            W >= 64 ? (allFree ? '全員あいてる' : `${g.free}人あいてる`) : W >= 26 && allFree ? '◎' : ''));
        }
      } else {
        for (let i = 0; i < c.nDays; i++) {
          const q = this.dayStatus(c.d0 + i);
          const cls = q.busy === 0 && q.part === 0 ? ' all' : q.busy === 0 ? ' most' : '';
          const txt = q.busy === 0 && q.part === 0 ? '◎' : q.busy === 0 ? '○' : s.dayW >= 52 ? `${q.N - q.busy}/${q.N}人` : `${q.N - q.busy}/${q.N}`;
          tr.append(h('div', { class: 'sumday' + cls, style: { left: i * s.dayW + 'px', width: s.dayW + 'px', '--k': String((q.N - q.busy) / q.N) } }, txt));
        }
      }
      tl.append(tr);
    }

    // 行
    for (const r of c.rows) {
      const mine = c.bars.filter((x) => x.b.who === r.id);
      const ghost = this.ghost && this.ghost.who === r.id ? Object.assign({ b: Object.assign({ id: '' }, this.ghost), ghost: true }, barRange(this.ghost)) : null;
      const tr = h('div', { class: 'track' + (r.all ? ' track-all' : ''), data: { row: r.id } });
      let H;
      if (c.mode === 'time') {
        const A = mine.filter((x) => x.b.allDay), T = mine.filter((x) => !x.b.allDay);
        if (ghost) (ghost.b.allDay ? A : T).push(ghost);
        const nA = assignLanes(A), nT = Math.max(1, assignLanes(T));
        const AH = 20, TH = 36, top0 = 5;
        for (const x of A) tr.append(this.barEl(x, s.x(x.sm) + 1, top0 + x.lane * (AH + 2), Math.max(10, s.x(x.em) - s.x(x.sm) - 2), AH, 'allday'));
        const tTop = top0 + nA * (AH + 2);
        for (const x of T) { const L = s.x(x.sm), W = s.x(x.em) - L; tr.append(this.barEl(x, L + 1, tTop + x.lane * (TH + 3), Math.max(10, W - 2), TH, '')); }
        H = tTop + nT * (TH + 3) + 4;
      } else {
        const A = mine.filter((x) => x.b.allDay), T = mine.filter((x) => !x.b.allDay);
        if (ghost && ghost.b.allDay) A.push(ghost);
        const nA = Math.max(1, assignLanes(A));
        const AH = 30, top0 = 5;
        for (const x of A) tr.append(this.barEl(x, s.x(x.sm) + 2, top0 + x.lane * (AH + 3), Math.max(10, s.x(x.em) - s.x(x.sm) - 4), AH, ''));
        const mTop = top0 + nA * (AH + 3);
        for (const x of T) {
          const L = s.x(clamp(x.sm, c.d0 * DAY, (c.d1 + 1) * DAY)), W = Math.max(3, s.x(clamp(x.em, c.d0 * DAY, (c.d1 + 1) * DAY)) - L);
          tr.append(h('div', { class: 'mini c-' + catOf(x.b.cat).id, data: { sm: String(x.sm) }, title: `${x.b.title} ${fmtSpan(x.sm, x.em, false)}`, style: { left: L + 'px', width: W + 'px', top: mTop + 'px' } }));
        }
        H = mTop + 12;
      }
      tr.style.height = H + 'px';
      tl.append(tr);
      const nm = h('button', { class: 'nm' + (r.all ? ' nm-all' : '') + (r.member && r.member.id === this.trip.reg.me ? ' nm-me' : ''), type: 'button', style: { height: H + 'px' }, onclick: () => { if (r.member) this.onMember(r.member); } },
        r.all ? h('span', { class: 'dot dot-all' }) : h('span', { class: 'dot', style: { background: MEMBER_COLORS[(r.member.color || 0) % MEMBER_COLORS.length] } }),
        h('span', { class: 'nm-t' }, r.name));
      if (r.all) nm.disabled = true;
      names.append(nm);
    }
    names.append(h('button', { class: 'nm nm-add', type: 'button', style: { height: '44px' }, onclick: () => this.onAddMember() }, '＋ メンバー'));
    tl.append(h('div', { class: 'track track-pad', style: { height: '44px' } },
      c.hiddenCount ? h('span', { class: 'pad-note' }, `${c.hiddenCount}人をかくしています`) : null));

    const grid = h('div', { class: 'cgrid mode-' + c.mode, style: { width: NAME_W + s.W + 'px', '--unit': (c.mode === 'day' ? s.dayW : s.hourW) + 'px', '--dayw': s.dayW + 'px' } }, names, tl);
    const keepTop = sc.scrollTop;
    sc.replaceChildren(grid);
    const newKey = `${c.mode}/${s.dayW}/${c.d0}/${c.h0}`;
    if (this.first) {
      this.first = false;
      let target = c.tripD0 * DAY + (c.mode === 'time' ? c.h0 * 60 : 0);
      if (c.today >= c.d0 && c.today <= c.d1) target = c.mode === 'time' ? Math.max(c.today * DAY + c.h0 * 60, nowMin() - 60) : c.today * DAY;
      sc.scrollLeft = Math.max(0, s.x(target) - 4);
    } else if (anchor != null && newKey !== oldKey) {
      sc.scrollLeft = Math.max(0, s.x(clamp(anchor, c.d0 * DAY, (c.d1 + 1) * DAY)));
    }
    sc.scrollTop = keepTop;
    this.renderFoot();
  }

  monthLabel() {
    const p = dayParts(this.c.tripD0);
    return h('span', { class: 'corner-t' }, h('b', { class: 'num' }, String(p.m)), '月');
  }

  renderHead() {
    const c = this.c, s = c.scale;
    const head = h('div', { class: 'head', style: { height: HEAD_H + 'px' } });
    for (let i = 0; i < c.nDays; i++) {
      const day = c.d0 + i, p = dayParts(day);
      const inTrip = day >= c.tripD0 && day <= c.tripD1;
      const cls = (p.w === 0 ? ' sun' : p.w === 6 ? ' sat' : '') + (inTrip ? '' : ' out') + (day === c.today ? ' today' : '');
      const nth = inTrip && c.tripD1 > c.tripD0 ? `${day - c.tripD0 + 1}日目` : '';
      if (c.mode === 'day') {
        head.append(h('div', { class: 'hd' + cls, style: { left: i * s.dayW + 'px', width: s.dayW + 'px' } },
          h('span', { class: 'hd-d' }, (i === 0 || p.d === 1) && s.dayW >= 44 ? h('small', { class: 'num' }, p.m + '/') : null, h('b', { class: 'num' }, String(p.d)), h('span', { class: 'wd' }, WD[p.w])),
          s.dayW >= 44 && nth ? h('span', { class: 'nth' }, nth) : null));
      } else {
        const hours = h('div', { class: 'hours' });
        const every = s.hourW >= 36 ? 1 : s.hourW >= 24 ? 2 : 3;
        for (let hr = c.h0; hr < 24; hr++) if ((hr - c.h0) % every === 0) hours.append(h('span', { class: 'hh num', style: { left: (hr - c.h0) * s.hourW + 'px' } }, String(hr)));
        head.append(h('div', { class: 'hday' + cls, style: { left: i * s.dayW + 'px', width: s.dayW + 'px' } },
          h('div', { class: 'hday-l' }, h('b', { class: 'num' }, `${p.m}/${p.d}`), h('span', { class: 'wd' }, `(${WD[p.w]})`), nth ? h('span', { class: 'nth' }, nth) : null),
          hours));
      }
    }
    return head;
  }

  renderCols() {
    const c = this.c, s = c.scale;
    const cols = h('div', { class: 'cols', style: { top: HEAD_H + 'px' } });
    for (let i = 0; i < c.nDays; i++) {
      const day = c.d0 + i, p = dayParts(day);
      const inTrip = day >= c.tripD0 && day <= c.tripD1;
      const cls = (inTrip ? '' : ' out') + (c.mode === 'day' && (p.w === 0 || p.w === 6) ? ' we' : '') + (c.mode === 'day' && day === c.today ? ' today' : '');
      cols.append(h('div', { class: 'col' + cls, style: { left: i * s.dayW + 'px', width: s.dayW + 'px' } }));
    }
    const now = nowMin();
    if (c.mode === 'time' && now >= c.d0 * DAY && now < (c.d1 + 1) * DAY && now - c.today * DAY >= c.h0 * 60) cols.append(h('div', { class: 'nowline', style: { left: s.x(now) + 'px' } }));
    return cols;
  }

  barEl(x, left, top, width, height, extra) {
    const b = x.b, cat = catOf(b.cat);
    const label = b.title || cat.label;
    const el = h('div', {
      class: `bar c-${cat.id}${extra ? ' ' + extra : ''}${x.ghost ? ' ghost' : ''}${b.id && b.id === this.sel ? ' sel' : ''}${width < 26 ? ' tiny' : ''}`,
      data: x.ghost ? {} : { id: b.id }, title: x.ghost ? null : `${label} ${fmtSpan(x.sm, x.em, b.allDay)}`,
      style: { left: left + 'px', top: top + 'px', width: width + 'px', height: height + 'px' },
    }, h('span', { class: 'bl' }, cat.id === 'ng' ? h('span', { class: 'ngx', 'aria-hidden': 'true' }, '✕') : null, label));
    if (!x.ghost) el.append(h('i', { class: 'hl' }), h('i', { class: 'hr' }));
    return el;
  }

  renderTools() {
    const c = this.c, v = this.view;
    const seg = (mode, label) => h('button', { type: 'button', class: 'segb' + (c.mode === mode ? ' on' : ''), 'aria-pressed': String(c.mode === mode), onclick: () => { v.mode = mode; this.saveView(); this.render(); } }, label);
    const zl = c.mode === 'day' ? Z_DAY : Z_TIME, zk = c.mode === 'day' ? 'zDay' : 'zTime';
    const zi = Math.max(0, zl.indexOf(v[zk]));
    const zoom = (d) => { v[zk] = zl[clamp(zi + d, 0, zl.length - 1)]; this.saveView(); this.render(); };
    const page = (d) => { this.sc.scrollBy({ left: d * (c.mode === 'time' ? c.scale.dayW : c.scale.dayW * 7), behavior: 'smooth' }); };
    this.tools.replaceChildren(
      h('div', { class: 'seg', role: 'group', 'aria-label': '表示の単位' }, seg('day', '日'), seg('time', '時間')),
      h('button', { type: 'button', class: 'tb ic', 'aria-label': c.mode === 'time' ? '前の日へ' : '前の週へ', onclick: () => page(-1) }, '‹'),
      h('button', { type: 'button', class: 'tb ic', 'aria-label': c.mode === 'time' ? '次の日へ' : '次の週へ', onclick: () => page(1) }, '›'),
      h('button', { type: 'button', class: 'tb' + (c.hiddenCount ? ' on' : ''), onclick: () => this.onCompare() }, '比べる', c.hiddenCount ? h('span', { class: 'badge num' }, String(c.rows.length - 1)) : null),
      h('button', { type: 'button', class: 'tb' + (v.stampOn ? ' on' : ''), 'aria-pressed': String(!!v.stampOn), onclick: () => { v.stampOn = !v.stampOn; this.saveView(); this.select(null); this.render(); } }, '連続入力'),
      h('span', { class: 'sp' }),
      h('button', { type: 'button', class: 'tb ic', 'aria-label': '縮める', disabled: zi <= 0, onclick: () => zoom(-1) }, '−'),
      h('button', { type: 'button', class: 'tb ic', 'aria-label': '広げる', disabled: zi >= zl.length - 1, onclick: () => zoom(1) }, '＋'),
    );
    if (v.stampOn) {
      this.stamps.hidden = false;
      this.stamps.replaceChildren(
        h('span', { class: 'stamps-t' }, 'あいた所をタップすると入ります'),
        h('div', { class: 'chips' }, CATS.map((k) => h('button', { type: 'button', class: `chip c-${k.id}` + (v.stamp === k.id ? ' on' : ''), 'aria-pressed': String(v.stamp === k.id), onclick: () => { v.stamp = k.id; this.saveView(); this.renderTools(); } }, h('i', { class: 'sw' }), k.label))));
    } else { this.stamps.hidden = true; this.stamps.replaceChildren(); }
  }

  renderFoot(live) {
    const c = this.c;
    if (!c) return;
    const x = this.sel ? c.bars.find((v) => v.b.id === this.sel) : null;
    if (!x && this.note) {
      this.foot.className = 'cfoot has-sel';
      this.foot.replaceChildren(h('div', { class: 'noteinfo' },
        h('div', { class: 'note-t' }, h('b', { class: 'sels' }, this.note.label), h('span', {}, this.note.text)),
        h('button', { type: 'button', class: 'btn sm ghost', 'aria-label': '閉じる', onclick: () => { this.note = null; this.renderFoot(); } }, '×')));
      return;
    }
    if (!x) {
      this.foot.className = 'cfoot';
      this.foot.replaceChildren(h('div', { class: 'legend', 'aria-label': '色の見方' }, CATS.map((k) => h('span', { class: 'lg c-' + k.id }, h('i', { class: 'sw' }), k.label))));
      return;
    }
    const b = x.b;
    const sm = live ? live.sm : x.sm, em = live ? live.em : x.em, who = live ? live.row : b.who;
    const row = c.rows.find((r) => r.id === who);
    this.foot.className = 'cfoot has-sel';
    this.foot.replaceChildren(
      h('div', { class: 'selinfo' },
        h('b', { class: 'selt' }, b.title || catOf(b.cat).label),
        h('span', { class: 'sels' }, `${row ? row.name : ''}　${fmtSpan(sm, em, b.allDay)}`)),
      h('div', { class: 'selbtns' },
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
  editSel() { const x = this.c.bars.find((v) => v.b.id === this.sel); if (x) this.onEdit(x.b, false); }
  deleteSel() {
    const x = this.c.bars.find((v) => v.b.id === this.sel);
    if (!x) return;
    const b = x.b;
    this.sel = null;
    this.trip.remove('b', b.id);
    R.toast('削除しました', { undo: () => this.trip.put('b', b) });
  }
  setGhost(g) { this.ghost = g; this.render(); }
  /** ほかの画面へ切り替える前後で、スクロール位置を覚えておく */
  stash() { this.kept = { l: this.sc.scrollLeft, t: this.sc.scrollTop }; }
  unstash() { if (this.kept) { this.sc.scrollLeft = this.kept.l; this.sc.scrollTop = this.kept.t; this.kept = null; } }
  /** 指定の時刻が見える所までスクロールする */
  reveal(min) {
    const s = this.c.scale, x = s.x(min), sc = this.sc, view = sc.clientWidth - NAME_W;
    if (x < sc.scrollLeft + 8 || x > sc.scrollLeft + view - 40) sc.scrollLeft = Math.max(0, x - 24);
  }
  /** 時間表示に切り替えて、その時刻の少し手前から見せる */
  showAt(min) { this.view.mode = 'time'; this.saveView(); this.render(); this.sc.scrollLeft = Math.max(0, this.c.scale.x(min) - 28); }

  createAt(row, x) {
    const c = this.c, s = c.scale, v = this.view;
    const cat = v.stampOn ? v.stamp : (LS.get('ryoko.lastcat', 'play') || 'play');
    let d;
    if (c.mode === 'day') {
      const day = dayToDate(c.d0 + clamp(Math.floor(x / s.dayW), 0, c.nDays - 1));
      d = { allDay: true, s: day, e: day };
    } else {
      const t0 = Math.floor(s.t(clamp(x, 0, s.W - 1)) / 30) * 30;
      d = { allDay: false, s: minToDt(t0), e: minToDt(t0 + 60) };
    }
    Object.assign(d, { who: row, cat, title: '', memo: '' });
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
      if (before && after) { this.trip.put('b', Object.assign({}, before.b, { e: after.b.e })); this.trip.remove('b', after.b.id); this.sel = before.b.id; return; }
      if (before) { this.trip.put('b', Object.assign({}, before.b, { e: d.s })); this.sel = before.b.id; return; }
      if (after) { this.trip.put('b', Object.assign({}, after.b, { s: d.s })); this.sel = after.b.id; return; }
    }
    const id = rid(10);
    this.sel = id;
    this.trip.put('b', Object.assign({ id }, d));
  }

  sumInfo(pd) {
    const c = this.c, s = c.scale;
    const x = pd.x - pd.track.getBoundingClientRect().left;
    let a, z, label;
    if (c.mode === 'day') {
      const day = c.d0 + clamp(Math.floor(x / s.dayW), 0, c.nDays - 1);
      a = day * DAY; z = a + DAY; label = fmtDay(day);
    } else {
      const t = s.t(clamp(x, 0, s.W - 1));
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
    if (this.pd) return;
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
    if (this.note && !(pd.track && pd.track.dataset.row === 'sum')) { this.note = null; this.renderFoot(); if (!pd.bar) return; }
    if (pd.bar) { const id = pd.bar.dataset.id; if (this.sel === id) this.editSel(); else this.select(id); return; }
    if (pd.mini) { this.showAt(Number(pd.mini.dataset.sm)); return; }
    if (pd.track) {
      const row = pd.track.dataset.row;
      if (row === 'sum') { this.sumInfo(pd); return; }
      if (this.sel && !this.view.stampOn) { this.select(null); return; }
      this.createAt(row, pd.x - pd.track.getBoundingClientRect().left);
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
    if (!this.sel) return;
    const x = this.c.bars.find((v) => v.b.id === this.sel);
    if (!x) return;
    if (e.key === 'Escape') { this.select(null); return; }
    if (e.key === 'Enter') { e.preventDefault(); this.editSel(); return; }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); this.deleteSel(); return; }
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const b = x.b, u = b.allDay ? DAY : this.snapMin(), d = e.key === 'ArrowLeft' ? -u : u;
    const sm = e.shiftKey ? x.sm : x.sm + d, em = Math.max(sm + u, x.em + d);
    this.trip.put('b', Object.assign({}, b, b.allDay ? { s: dayToDate(sm / DAY), e: dayToDate(em / DAY - 1) } : { s: minToDt(sm), e: minToDt(em) }));
  }

  startDrag(pd, id, kind) {
    const x = this.c.bars.find((v) => v.b.id === id);
    const el = this.findBar(id);
    if (!x || !el) return;
    this.select(id);
    this.drag = { id, kind, x, el, track: el.closest('.track'), sx: pd.x, sy: pd.y, sl: this.sc.scrollLeft, st: this.sc.scrollTop, nsm: x.sm, nem: x.em, row: x.b.who, rowEl: null, pad: x.b.allDay || this.c.mode === 'day' ? (this.c.mode === 'day' ? 2 : 1) : 1 };
    el.classList.add('dragging');
    this.sc.classList.add('is-dragging');
    try { this.sc.setPointerCapture(pd.pid); } catch (e) { /* noop */ }
    const tick = () => {
      if (!this.drag) return;
      const p = this.pd;
      if (p && p.moved) {
        const r = this.sc.getBoundingClientRect(), edge = 40, left = r.left + NAME_W;
        let vx = 0, vy = 0;
        if (p.lx < left + edge) vx = -Math.ceil((left + edge - p.lx) / 5); else if (p.lx > r.right - edge) vx = Math.ceil((p.lx - (r.right - edge)) / 5);
        if (p.ly < r.top + HEAD_H + 24) vy = -5; else if (p.ly > r.bottom - 24) vy = 5;
        if (vx || vy) {
          const bl = this.sc.scrollLeft, bt = this.sc.scrollTop;
          this.sc.scrollLeft += clamp(vx, -10, 10); this.sc.scrollTop += vy;
          if (this.sc.scrollLeft !== bl || this.sc.scrollTop !== bt) this.moveDrag();
        }
      }
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }
  moveDrag() {
    const d = this.drag, pd = this.pd, c = this.c, s = c.scale, sc = this.sc;
    if (!d || !pd) return;
    const dx = (pd.lx - d.sx) + (sc.scrollLeft - d.sl);
    const R0 = c.d0 * DAY, R1 = (c.d1 + 1) * DAY, b = d.x.b, dur = d.x.em - d.x.sm;
    let nsm = d.x.sm, nem = d.x.em;
    if (b.allDay) {
      const step = Math.round(dx / s.dayW) * DAY;
      if (d.kind === 'move') { nsm = clamp(d.x.sm + step, R0, Math.max(R0, R1 - dur)); nem = nsm + dur; }
      else if (d.kind === 'l') nsm = clamp(d.x.sm + step, R0, d.x.em - DAY);
      else nem = clamp(d.x.em + step, d.x.sm + DAY, R1);
    } else {
      const u = this.snapMin(), sn = (v) => Math.round(v / u) * u;
      const X0 = s.x(d.x.sm), X1 = s.x(d.x.em);
      if (d.kind === 'move') { nsm = clamp(sn(s.t(clamp(X0 + dx, 0, s.W - 1))), R0, Math.max(R0, R1 - dur)); nem = nsm + dur; }
      else if (d.kind === 'l') nsm = clamp(sn(s.t(clamp(X0 + dx, 0, s.W - 1))), R0, d.x.em - u);
      else nem = clamp(sn(s.tEnd(clamp(X1 + dx, 1, s.W))), d.x.sm + u, R1);
    }
    if (d.kind === 'move') {
      const r = sc.getBoundingClientRect();
      const hit = document.elementsFromPoint(clamp(pd.lx, r.left + NAME_W + 2, r.right - 2), clamp(pd.ly, r.top + HEAD_H + 2, r.bottom - 2))
        .find((n) => n.classList && n.classList.contains('track') && n.dataset.row && n.dataset.row !== 'sum');
      if (hit && hit !== d.rowEl) {
        if (d.rowEl) d.rowEl.classList.remove('drop');
        d.rowEl = hit; d.row = hit.dataset.row;
        if (hit !== d.track) hit.classList.add('drop');
      }
    }
    d.nsm = nsm; d.nem = nem;
    const L = s.x(nsm), W = s.x(nem) - L;
    d.el.style.left = L + d.pad + 'px';
    d.el.style.width = Math.max(10, W - d.pad * 2) + 'px';
    const dy = d.rowEl && d.rowEl !== d.track ? d.rowEl.getBoundingClientRect().top - d.track.getBoundingClientRect().top : 0;
    d.el.style.transform = dy ? `translateY(${dy}px)` : '';
    this.renderFoot({ sm: nsm, em: nem, row: d.row });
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
