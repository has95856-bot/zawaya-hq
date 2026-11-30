// Section renderers. Every user/Sanad string goes through esc() before reaching innerHTML.
import {S, $, $$, esc, write, tasks, entities, plans, events, inbox, logs, ent, PEOPLE, COLS, STAGES, stageOf, PLAN_ST, COUNTRY,
  todayISO, addDays, dayDiff, dayName, shortDay, dayMonth, monthYear, relDay, ago, agoStamp, fmtTime, scoreSum, planProgress, colOf, personChip, hydrateBlobs, calm, uid, nowISO, toast} from './core.js';
import {GEO, project} from './geo.js';
import {setLinks, burst} from './fx.js';
import {celebrate, shock, pose, say} from './stage.js';

export const UI = {view: localStorage.getItem('zhq.view') || 'board', owner: 'all', stage: 'all', q: '', country: 'all', sector: 'all', cal: null, mapView: 'oman', mapEdit: false};
const I = {
  plus: '<svg class="ico" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  phone: '<svg class="ico" viewBox="0 0 24 24"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg>',
  mail: '<svg class="ico" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
  cal: '<svg class="ico" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>',
  dl: '<svg class="ico" viewBox="0 0 24 24"><path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14"/></svg>',
  chev: d => `<svg class="ico" viewBox="0 0 24 24"><path d="${d > 0 ? 'm15 6-6 6 6 6' : 'm9 6 6 6-6 6'}"/></svg>`,
  path: '<svg class="ico" viewBox="0 0 24 24"><circle cx="5" cy="18" r="2"/><circle cx="19" cy="6" r="2"/><path d="M7 18h6a4 4 0 0 0 0-8h-2a4 4 0 0 1 0-8h6"/></svg>',
  cols: '<svg class="ico" viewBox="0 0 24 24"><rect x="3" y="4" width="5" height="16" rx="1"/><rect x="10" y="4" width="5" height="11" rx="1"/><rect x="17" y="4" width="4" height="7" rx="1"/></svg>',
  zoom: '<svg class="ico" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4M11 8v6M8 11h6"/></svg>',
  robot: '<svg class="ico" viewBox="0 0 24 24"><rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01M9 16h6"/></svg>',
  wand: '<svg class="ico" viewBox="0 0 24 24"><path d="m4 20 11-11M14 4l1 2 2 1-2 1-1 2-1-2-2-1 2-1zM19 11l.6 1.4L21 13l-1.4.6L19 15l-.6-1.4L17 13l1.4-.6z"/></svg>',
  ext: '<svg class="ico" viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
};
export {I};
const chk = (on, act, id, extra = '') => `<button class="chk" role="checkbox" aria-checked="${on ? 'true' : 'false'}" data-act="${act}" data-id="${esc(id)}" ${extra} aria-label="${on ? 'إلغاء الإنجاز' : 'تم'}"><svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></button>`;
const imgOf = id => S.state.images?.[id];
const blobImg = (imgId, cls = '', alt = '') => {
  const im = imgOf(imgId);
  if (!im) return '';
  return `<img ${cls ? `class="${cls}"` : ''} data-blob="${esc(im.blob)}" alt="${esc(alt || im.caption || '')}" loading="lazy" decoding="async">`;
};
const isTsv = id => imgOf(id)?.generated;
const dueTag = t => {
  if (t.status === 'done') return t.done_at ? `<span class="tag" style="--c:var(--done)">✔ ${esc(relDay(t.done_at.slice(0, 10)))}</span>` : '';
  if (t.due) {const late = dayDiff(todayISO(), t.due) < 0; return `<span class="tag due${late ? ' is-late' : ''}">${I.cal.replace('ico', 'ico" style="width:13px;height:13px')} ${esc(relDay(t.due))}</span>`;}
  if (t.due_label) return `<span class="tag due" style="--c:var(--idea)">⏳ ${esc(t.due_label)}</span>`;
  return '';
};
const people = o => o ? (PEOPLE[o]?.name || o) : 'غير مسند';

/* =============== Z1 NOW =============== */
export function renderNow() {
  const el = $('#now-body'); const st = S.state; if (!el || !st) return;
  const meta = st.meta || {}, ph = meta.phase || {};
  const t = tasks();
  const phaseT = t.filter(x => ['today', 'phase'].includes(x.column) || (x.status === 'done' && x.done_at && ph.started_at && x.done_at >= ph.started_at && x.branch !== 'phase'));
  const pd = phaseT.filter(x => x.status === 'done').length, pn = phaseT.length || 1;
  const pct = Math.round(pd / pn * 100), C = 2 * Math.PI * 36;
  const prev = ph.prev && st.tasks[ph.prev];
  const next = t.filter(x => x.status !== 'done' && ['today', 'phase', 'next_week'].includes(x.column))
    .sort((a, b) => COLS.findIndex(c => c.id === a.column) - COLS.findIndex(c => c.id === b.column) || (a.rank || 99) - (b.rank || 99)).slice(0, 5);
  const wf = Object.entries(meta.weekly_focus || {}).sort();
  const doneL = t.filter(x => x.status === 'done').sort((a, b) => String(b.done_at).localeCompare(String(a.done_at))).slice(0, 6);
  el.innerHTML = `
  <div class="phase">
    <div class="ring" aria-label="تقدم المرحلة ${pct}%"><svg viewBox="0 0 84 84"><circle class="bgc" cx="42" cy="42" r="36"/><circle class="fgc" cx="42" cy="42" r="36" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - pct / 100)}"/></svg><b class="num">${pct}%</b></div>
    <div><span class="tag" style="--c:var(--gold)">المرحلة الحالية</span><h3>${esc(ph.title || '—')}</h3>
    <p>${pd} من ${phaseT.length} خطوات${prev ? ` · بعد «${esc(prev.title)}» ✔` : ''}</p></div>
  </div>
  <div class="sub-h">الخطوات القادمة</div>
  <ul class="steps">${next.map(x => `<li class="step" style="--c:${colOf(x.column).c}" data-act="task" data-id="${esc(x.id)}" data-task="${esc(x.id)}">
     ${chk(false, 'done', x.id)}<span class="step__t">${esc(x.title)}<span class="step__m"> · ${esc(colOf(x.column).t)}</span></span>${x.owner ? personChip(x.owner) : ''}${dueTag(x)}</li>`).join('') || '<li class="empty">لا خطوات مفتوحة — ممتاز!</li>'}</ul>
  <div class="sub-h">تركيز الأسبوع</div>
  <ul class="focus">${wf.map(([k, f]) => `<li>${chk(f.done, 'focus', k)}<input type="text" value="${esc(f.text)}" data-focus="${esc(k)}" aria-label="تركيز الأسبوع"></li>`).join('')}
    ${wf.length < 5 ? `<li><button class="btn btn--sm btn--ghost" data-act="focus-add">${I.plus} نقطة تركيز</button></li>` : ''}</ul>
  <div class="donebox"><h4>✔ المنجز <span class="tag" style="--c:var(--done)">${t.filter(x => x.status === 'done').length}</span></h4>
  <ul>${doneL.map(x => `<li data-act="task" data-id="${esc(x.id)}" style="cursor:pointer">✔ ${esc(x.title)}</li>`).join('') || '<li>أول تك ✔ بانتظاركم</li>'}</ul></div>`;
}

/* =============== Z2 TASKS =============== */
function cardHTML(x) {
  const e = x.entity && ent(x.entity);
  const c = x.branch === 'phase' ? 'var(--gold)' : x.branch === 'plan' ? 'var(--plan)' : x.branch === 'learn' ? 'var(--learn)' : colOf(x.column).c;
  const ckl = (x.checklist || []).length ? `<span class="tag" style="--c:var(--done)">☑ ${x.checklist.filter(c => c.done).length}/${x.checklist.length}</span>` : '';
  return `<article class="card${x.status === 'done' ? ' is-done' : ''}" style="--c:${c}" data-id="${esc(x.id)}" data-task="${esc(x.id)}" tabindex="0" aria-label="${esc(x.title)}">
    <div class="card__top"><span class="idchip" style="--c:${c}">${esc(x.id)}</span>${x.off_board ? '<span class="tag" style="--c:var(--plan)">من المقر</span>' : ''}${chk(x.status === 'done', 'done', x.id)}</div>
    <h4 class="card__t">${esc(x.title)}</h4>
    ${e ? `<div class="card__ent">🏛 ${esc(e.name)}</div>` : ''}
    <div class="card__meta">${personChip(x.owner)}${dueTag(x)}${ckl}</div></article>`;
}
export function renderTasks() {
  const body = $('#tasks-body'); if (!body || !S.state) return;
  if (S.dragging) return;
  const all = tasks().filter(x => UI.owner === 'all' || (UI.owner === 'none' ? !x.owner : x.owner === UI.owner));
  const active = tasks().filter(x => x.status !== 'done' && x.column !== 'backlog');
  const load = ['hassan', 'yaqeen', 'sanad', null].map(o => ({o, n: active.filter(x => (x.owner || null) === o).length}));
  const mx = Math.max(1, ...load.map(l => l.n));
  $('#tasks-load').innerHTML = load.map(l => `<span class="load__i" style="--c:${l.o ? PEOPLE[l.o].c : 'var(--deferred)'}">${l.o ? `<img src="${PEOPLE[l.o].av}" alt="" style="width:22px;height:22px;border-radius:50%;object-fit:cover;object-position:50% 8%">` : '⚪'} ${people(l.o)} <span class="load__bar"><i style="width:${l.n / mx * 100}%"></i></span><b class="num">${l.n}</b></span>`).join('');
  $$('#tasks [data-view]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === UI.view)));
  $$('#tasks [data-owner]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.owner === UI.owner)));
  if (UI.view === 'path') {body.innerHTML = pathHTML(all); requestAnimationFrame(drawPaths); return;}
  body.innerHTML = `<div class="kb">${COLS.map(c => {
    const list = all.filter(x => (x.column || 'backlog') === c.id).sort((a, b) => c.id === 'done' ? String(b.done_at).localeCompare(String(a.done_at)) : (a.rank || 99) - (b.rank || 99));
    return `<section class="col" style="--c:${c.c}" data-col="${c.id}" aria-label="${c.t}">
      <header class="col__h"><span class="dot"></span><h3>${c.t}</h3><span class="n">${list.length}</span></header>
      <div class="col__b">${list.map(cardHTML).join('') || '<div class="empty" style="padding:12px;font-size:12px">اسحب هنا</div>'}</div>
      ${c.id !== 'done' ? `<button class="col__add" data-act="task-new" data-col="${c.id}">${I.plus} مهمة</button>` : ''}</section>`;
  }).join('')}</div>`;
}
function pathHTML(all) {
  const owners = ['hassan', 'yaqeen', 'sanad', null];
  return `<div class="path"><div class="path__hd"><span></span>${COLS.map(c => `<span style="color:${c.c}">${c.t}</span>`).join('')}</div>
  ${owners.map(o => {
    const mine = all.filter(x => (x.owner || null) === o);
    if (!mine.length && o === 'sanad') return '';
    const c = o ? PEOPLE[o].c : 'var(--deferred)';
    return `<div class="lane" style="--c:${c}" data-lane="${o || 'none'}"><svg aria-hidden="true"></svg>
      <div class="lane__who">${o ? `<img src="${PEOPLE[o].av}" alt="">` : '<span class="av">؟</span>'}${people(o)}<span class="tag" style="--c:${c}">${mine.filter(x => x.status !== 'done').length} مفتوحة</span></div>
      ${COLS.map(col => `<div class="lane__cell" data-col="${col.id}">${mine.filter(x => (x.column || 'backlog') === col.id).sort((a, b) => (a.rank || 99) - (b.rank || 99)).slice(0, 6)
        .map(x => `<button class="node" style="--c:${col.c}" data-act="task" data-id="${esc(x.id)}" data-task="${esc(x.id)}"><span class="dot"></span>${esc(x.title)}</button>`).join('')}</div>`).join('')}
    </div>`;
  }).join('')}</div>`;
}
export function drawPaths() {
  for (const lane of $$('.lane')) {
    const svg = lane.querySelector('svg'); const r = lane.getBoundingClientRect();
    const pts = $$('.node', lane).map(n => {const b = n.getBoundingClientRect(); return [b.left - r.left + b.width / 2, b.top - r.top + b.height / 2];})
      .sort((a, b) => b[0] - a[0]); // RTL: right → left
    svg.setAttribute('viewBox', `0 0 ${r.width} ${r.height}`);
    if (pts.length < 2) {svg.innerHTML = ''; continue;}
    let d = `M${pts[0][0]},${pts[0][1]}`;
    for (let i = 1; i < pts.length; i++) {const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; const mx = (x0 + x1) / 2; d += ` C${mx},${y0} ${mx},${y1} ${x1},${y1}`;}
    svg.innerHTML = `<path d="${d}"/>`;
  }
}

/* ---- task ops ---- */
export function setDone(id, on, at) {
  const t = S.state.tasks[id]; if (!t) return;
  if (on) {
    write([[['tasks', id, 'status'], 'done'], [['tasks', id, 'column'], 'done'], [['tasks', id, 'prev_column'], t.column === 'done' ? (t.prev_column || 'today') : t.column], [['tasks', id, 'done_at'], nowISO()], [['tasks', id, 'updated_at'], nowISO()], [['tasks', id, 'updated_by'], S.me]],
      [], `أنجز ✔ «${t.title}»`, 'done');
    celebrate();
    if (at) burst(at.x, at.y);
  } else {
    const col = t.prev_column && t.prev_column !== 'done' ? t.prev_column : 'today';
    write([[['tasks', id, 'status'], colOf(col).st], [['tasks', id, 'column'], col], [['tasks', id, 'done_at'], null], [['tasks', id, 'updated_at'], nowISO()], [['tasks', id, 'updated_by'], S.me]], [], `أعاد فتح «${t.title}»`, 'reopen');
    shock();
  }
}
export function moveTask(id, col, orderIds, at) {
  const t = S.state.tasks[id]; if (!t) return;
  const from = t.column;
  if (col === 'done' && from !== 'done') {
    setDone(id, true, at);
  } else if (from === 'done' && col !== 'done') {
    write([[['tasks', id, 'status'], colOf(col).st], [['tasks', id, 'column'], col], [['tasks', id, 'done_at'], null]], [], `أعاد «${t.title}» إلى ${colOf(col).t}`, 'move');
    shock();
  } else if (from !== col) {
    write([[['tasks', id, 'column'], col], [['tasks', id, 'status'], colOf(col).st], [['tasks', id, 'updated_at'], nowISO()], [['tasks', id, 'updated_by'], S.me]], [], `نقل «${t.title}» إلى ${colOf(col).t}`, 'move');
    if (col === 'today') {pose('hassan', 2, 1800); say('hassan', 'تمام، أتصل اليوم 📞', 1800);}
  }
  if (orderIds && col !== 'done') {
    const sets = [];
    orderIds.forEach((tid, i) => {if (S.state.tasks[tid] && S.state.tasks[tid].rank !== i + 1) sets.push([['tasks', tid, 'rank'], i + 1]);});
    if (sets.length) write(sets);
  }
}

/* ---- drag (pointer events; long-press on touch) ---- */
export function initDrag() {
  let d = null;
  const kb = () => $('.kb');
  document.addEventListener('pointerdown', e => {
    const card = e.target.closest('.kb .card'); if (!card || e.target.closest('button,a,input') || S.readonly) return;
    if (e.button && e.button !== 0) return;
    d = {card, id: card.dataset.id, x0: e.clientX, y0: e.clientY, pid: e.pointerId, touch: e.pointerType !== 'mouse', active: false, t: setTimeout(() => {if (d && d.touch) start(e);}, 280)};
  });
  document.addEventListener('pointermove', e => {
    if (!d || e.pointerId !== d.pid) return;
    const dx = e.clientX - d.x0, dy = e.clientY - d.y0;
    if (!d.active) {
      if (d.touch) {if (Math.hypot(dx, dy) > 10) {clearTimeout(d.t); d = null;} return;}
      if (Math.hypot(dx, dy) > 6) start(e); else return;
    }
    e.preventDefault();
    move(e);
  }, {passive: false});
  const end = e => {
    if (!d) return;
    clearTimeout(d.t);
    if (d.active) drop(e); else d = null;
  };
  document.addEventListener('pointerup', end);
  document.addEventListener('pointercancel', e => {if (d?.active) cancel(); d = null;});
  document.addEventListener('keydown', e => {if (e.key === 'Escape' && d?.active) cancel();});
  document.addEventListener('touchmove', e => {if (d?.active) e.preventDefault();}, {passive: false});

  function start(e) {
    const r = d.card.getBoundingClientRect();
    d.active = true; S.dragging = true;
    d.ox = d.x0 - r.left; d.oy = d.y0 - r.top;
    d.ghost = d.card.cloneNode(true); d.ghost.classList.add('is-ghost'); d.ghost.style.setProperty('--w', r.width + 'px');
    document.body.append(d.ghost);
    d.card.classList.add('is-placeholder');
    d.fromCol = d.card.closest('.col').dataset.col;
    if (navigator.vibrate) navigator.vibrate(12);
    if (window.gsap) gsap.fromTo(d.ghost, {rotation: 0, scale: 1}, {rotation: -3, scale: 1.04, duration: .2});
    d.card.releasePointerCapture?.(d.pid);
    move(e);
  }
  function move(e) {
    d.lx = e.clientX; d.ly = e.clientY;
    d.ghost.style.left = (e.clientX - d.ox) + 'px'; d.ghost.style.top = (e.clientY - d.oy) + 'px';
    const under = document.elementFromPoint(e.clientX, e.clientY);
    const col = under?.closest('.kb .col');
    $$('.col.is-over').forEach(c => c !== col && c.classList.remove('is-over'));
    if (col) {
      col.classList.add('is-over');
      const body = col.querySelector('.col__b');
      const cards = $$('.card:not(.is-placeholder)', body);
      const after = cards.find(c => {const b = c.getBoundingClientRect(); return e.clientY < b.top + b.height / 2;});
      const state = window.Flip ? Flip.getState($$('.kb .card:not(.is-ghost)')) : null;
      const emptyHint = body.querySelector('.empty'); if (emptyHint) emptyHint.remove();
      if (after) {if (after.previousElementSibling !== d.card) body.insertBefore(d.card, after);} else if (body.lastElementChild !== d.card) body.append(d.card);
      if (state && !calm()) Flip.from(state, {duration: .22, ease: 'power2.out'});
      // auto-scroll inside column
      const br = body.getBoundingClientRect();
      if (e.clientY > br.bottom - 30) body.scrollTop += 10; else if (e.clientY < br.top + 30) body.scrollTop -= 10;
    }
    // auto-scroll page + horizontal board
    if (e.clientY > innerHeight - 60) scrollBy(0, 14); else if (e.clientY < 60) scrollBy(0, -14);
    const k = kb(); if (k) {const kr = k.getBoundingClientRect(); if (e.clientX < kr.left + 40) k.scrollLeft -= 14; else if (e.clientX > kr.right - 40) k.scrollLeft += 14;}
  }
  function drop() {
    const col = d.card.closest('.col');
    const toCol = col?.dataset.col || d.fromCol;
    const order = $$('.card', col).map(c => c.dataset.id);
    const target = d.card.getBoundingClientRect();
    const ghost = d.ghost, card = d.card, id = d.id;
    $$('.col.is-over').forEach(c => c.classList.remove('is-over'));
    const finish = () => {ghost.remove(); card.classList.remove('is-placeholder'); S.dragging = false;
      moveTask(id, toCol, order, {x: target.left + target.width / 2, y: target.top + target.height / 2});
      if (S.pendingRemote) {S.pendingRemote = false; import('./core.js').then(m => m.loadAll().then(() => m.emit({remote: true})));}
      card.classList.add('is-hit');
    };
    if (window.gsap && !calm()) gsap.to(ghost, {left: target.left, top: target.top, rotation: 0, scale: 1, duration: .2, ease: 'power2.out', onComplete: finish});
    else finish();
    d = null;
  }
  function cancel() {
    d.ghost.remove(); d.card.classList.remove('is-placeholder'); S.dragging = false; d = null;
    $$('.col.is-over').forEach(c => c.classList.remove('is-over'));
    renderTasks();
  }
}

/* suggest a balanced distribution of unowned active tasks */
export function autoAssign() {
  const open = tasks().filter(x => x.status !== 'done' && x.column !== 'backlog');
  const loads = {hassan: open.filter(x => x.owner === 'hassan').length, yaqeen: open.filter(x => x.owner === 'yaqeen').length};
  const free = open.filter(x => !x.owner).sort((a, b) => COLS.findIndex(c => c.id === a.column) - COLS.findIndex(c => c.id === b.column));
  if (!free.length) {toast('كل المهام النشطة موزّعة ✔', 'yaqeen-3'); return;}
  const sets = [], undo = [];
  for (const x of free) {
    // calls/meetings → Hassan, files/sending/research → Yaqeen, then balance
    let o = /اتصال|تواصل|اجتماع|زيارة|موعد/.test(x.title) ? 'hassan' : /ملف|إرسال|ارسال|بحث|تصميم|عرض/.test(x.title) ? 'yaqeen' : null;
    if (!o || loads[o] - Math.min(loads.hassan, loads.yaqeen) > 1) o = loads.hassan <= loads.yaqeen ? 'hassan' : 'yaqeen';
    loads[o]++; sets.push([['tasks', x.id, 'owner'], o]); undo.push([['tasks', x.id, 'owner'], null]);
  }
  write(sets, [], `وزّع ${free.length} مهام بين حسن ويقين`, 'assign');
  toast(`وزّعت ${free.length} مهام بالتوازن`, 'robot-3', {label: 'تراجع', fn: () => write(undo, [], 'تراجع عن التوزيع', 'assign')});
}

/* =============== Z3 CALENDAR =============== */
function calItems() {
  const out = [];
  for (const e of events()) out.push({date: e.date, time: e.time, title: e.title, c: e.kind === 'deadline' ? 'var(--task)' : e.kind === 'visit' ? 'var(--learn)' : 'var(--plan)', act: 'event', id: e.id, sub: e.entity ? ent(e.entity)?.name : (e.place || '')});
  for (const t of tasks()) if (t.due && t.status !== 'done') out.push({date: t.due, title: t.title, c: 'var(--task)', act: 'task', id: t.id, sub: 'مهمة'});
  for (const p of plans()) for (const ph of p.phases || []) for (const s of ph.steps || []) if (s.due && !s.done) out.push({date: s.due, title: s.text, c: 'var(--gold)', act: 'plan', id: p.id, sub: p.title});
  return out.sort((a, b) => (a.date + (a.time || '99')).localeCompare(b.date + (b.time || '99')));
}
export function renderCalendar() {
  const el = $('#cal-body'); if (!el || !S.state) return;
  const today = todayISO();
  if (!UI.cal) UI.cal = {y: +today.slice(0, 4), m: +today.slice(5, 7) - 1};
  const {y, m} = UI.cal;
  const first = new Date(Date.UTC(y, m, 1)), startDow = first.getUTCDay(); // 0 = Sunday
  const items = calItems(), by = {};
  for (const it of items) (by[it.date] ||= []).push(it);
  const cells = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(Date.UTC(y, m, 1 - startDow + i)), iso = d.toISOString().slice(0, 10), dow = d.getUTCDay();
    const its = by[iso] || [];
    cells.push(`<button class="day${d.getUTCMonth() !== m ? ' is-out' : ''}${iso === today ? ' is-today' : ''}${dow >= 5 ? ' is-wknd' : ''}" data-act="day" data-date="${iso}" aria-label="${dayMonth(iso)}${its.length ? ` — ${its.length} مواعيد` : ''}">
      <b>${d.getUTCDate()}</b>${its.slice(0, 2).map(it => `<i style="--c:${it.c}">${esc(it.title)}</i>`).join('')}${its.length > 2 ? `<i style="--c:var(--deferred)">+${its.length - 2}</i>` : ''}</button>`);
    if (i >= 34 && d.getUTCMonth() !== m) break;
  }
  const upto = addDays(today, 14);
  const ag = items.filter(it => it.date >= today && it.date <= upto);
  const tray = tasks().filter(t => t.status !== 'done' && !t.due && (t.due_label || t.column === 'today'));
  el.innerHTML = `
  <div class="cal__nav"><button class="btn btn--sm" data-act="cal-prev" aria-label="الشهر السابق">${I.chev(-1)}</button><h3>${monthYear(y, m)}</h3>
    <button class="btn btn--sm" data-act="cal-today">اليوم</button><button class="btn btn--sm" data-act="cal-next" aria-label="الشهر التالي">${I.chev(1)}</button></div>
  <div class="cal__grid">${['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'].map(d => `<span class="cal__dow">${d}</span>`).join('')}${cells.join('')}</div>
  ${tray.length ? `<div class="sub-h">⏳ بانتظار تحديد موعد</div><div class="tray">${tray.map(t => `<div class="tray__i"><span>${esc(t.title)}${t.due_label ? ` <small style="color:var(--text-2)">(${esc(t.due_label)})</small>` : ''}</span>
    <input type="date" data-due="${esc(t.id)}" aria-label="حدد التاريخ" ${S.readonly ? 'disabled' : ''}></div>`).join('')}</div>` : ''}
  <div class="sub-h">الأجندة · 14 يوماً</div>
  <ul class="agenda">${ag.map(it => `<li class="ag" style="--c:${it.c}" data-act="${it.act}" data-id="${esc(it.id)}" role="button" tabindex="0">
     <div class="ag__d"><b>${+it.date.slice(8)}</b><span>${shortDay(it.date)}</span></div>
     <div class="ag__t">${esc(it.title)}<small>${it.time ? `<span class="num">${esc(fmtTime(it.time))}</span> · ` : ''}${esc(it.sub || '')}</small></div>
     ${it.act === 'event' ? `<button class="qbtn" data-act="ics-one" data-id="${esc(it.id)}" title="أضف لتقويم الهاتف" aria-label="أضف لتقويم الهاتف">${I.dl}</button>` : '<span></span>'}</li>`).join('') || '<li class="empty">لا مواعيد خلال أسبوعين — اضغط أي يوم لإضافة موعد</li>'}</ul>`;
}

/* .ics */
function icsDate(date, time) {
  if (!time) return {v: `;VALUE=DATE:${date.replace(/-/g, '')}`, allDay: true};
  const t = new Date(`${date}T${time}:00+04:00`);
  return {v: ':' + t.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, ''), t};
}
const icsEsc = s => String(s || '').replace(/[\\;,]/g, m => '\\' + m).replace(/\n/g, '\\n');
export function icsFor(list) {
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Zawaya HQ//Sanad//AR', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:مقر الزوايا', 'X-WR-TIMEZONE:Asia/Muscat'];
  for (const e of list) {
    const s = icsDate(e.date, e.time);
    L.push('BEGIN:VEVENT', `UID:${e.id}@zawaya-hq`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')}`, `DTSTART${s.v}`);
    if (s.allDay) L.push(`DTEND;VALUE=DATE:${addDays(e.date, 1).replace(/-/g, '')}`);
    else L.push(`DTEND:${new Date(s.t.getTime() + (e.dur || 60) * 60e3).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')}`);
    const en = e.entity && ent(e.entity);
    L.push(`SUMMARY:${icsEsc(e.title)}`, `DESCRIPTION:${icsEsc([en?.name, e.note].filter(Boolean).join(' — '))}`);
    if (e.place) L.push(`LOCATION:${icsEsc(e.place)}`);
    L.push('BEGIN:VALARM', 'TRIGGER:-PT30M', 'ACTION:DISPLAY', 'DESCRIPTION:تذكير', 'END:VALARM', 'END:VEVENT');
  }
  L.push('END:VCALENDAR');
  return L.join('\r\n');
}
export function download(name, text, type = 'text/calendar') {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], {type: type + ';charset=utf-8'})); a.download = name;
  document.body.append(a); a.click(); setTimeout(() => {URL.revokeObjectURL(a.href); a.remove();}, 1000);
}

/* =============== Z4 CRM =============== */
export function renderCRM() {
  const el = $('#crm-body'); if (!el || !S.state) return;
  const E = entities();
  const counts = Object.fromEntries(STAGES.map(s => [s.id, E.filter(e => e.stage === s.id).length]));
  const sectors = [...new Set(E.map(e => e.sector).filter(Boolean))].sort();
  const countries = [...new Set(E.map(e => e.country).filter(Boolean))];
  const q = UI.q.trim().toLowerCase();
  const list = E.filter(e => (UI.stage === 'all' || e.stage === UI.stage) && (UI.country === 'all' || e.country === UI.country) && (UI.sector === 'all' || e.sector === UI.sector)
    && (!q || [e.name, e.name_en, e.sector, e.city, e.about].join(' ').toLowerCase().includes(q)))
    .sort((a, b) => STAGES.findIndex(s => s.id === b.stage) - STAGES.findIndex(s => s.id === a.stage) || scoreSum(b.score) - scoreSum(a.score));
  el.innerHTML = `
  <div class="funnel" role="group" aria-label="مراحل التواصل"><button style="--c:var(--gold)" data-stage="all" aria-pressed="${UI.stage === 'all'}"><b class="num">${E.length}</b>الكل</button>
    ${STAGES.map(s => `<button style="--c:${s.c}" data-stage="${s.id}" aria-pressed="${UI.stage === s.id}"><b class="num">${counts[s.id]}</b>${s.t}</button>`).join('')}</div>
  <div class="filters"><input type="search" id="crm-q" placeholder="ابحث عن جهة، قطاع، مدينة…" value="${esc(UI.q)}" aria-label="بحث الجهات">
    <select id="crm-country" aria-label="الدولة"><option value="all">كل الدول</option>${countries.map(c => `<option value="${c}" ${UI.country === c ? 'selected' : ''}>${COUNTRY[c] || c}</option>`).join('')}</select>
    <select id="crm-sector" aria-label="القطاع"><option value="all">كل القطاعات</option>${sectors.map(s => `<option ${UI.sector === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></div>
  <div class="ents">${list.map(entCard).join('') || '<div class="empty">لا جهات بهذا الفلتر</div>'}</div>`;
  hydrateBlobs(el);
}
function entCard(e) {
  const st = stageOf(e.stage), img = (e.images || [])[0];
  const phone = (e.contacts || []).find(c => c.type === 'phone'), mail = (e.contacts || []).find(c => c.type === 'email');
  const sc = scoreSum(e.score);
  const nc = (e.contacts || []).filter(c => c.state === 'needs_check').length;
  return `<article class="ent" style="--c:${st.c}" data-ent="${esc(e.id)}">
    <button class="ent__img skel" data-act="ent" data-id="${esc(e.id)}" aria-label="افتح ${esc(e.name)}">${img ? blobImg(img) : ''}${img && isTsv(img) ? '<span class="tag tsv">تصوّر</span>' : ''}
      <span class="ent__flag">${e.country === 'OM' ? '🇴🇲' : e.country === 'AE' ? '🇦🇪' : e.country === 'SA' ? '🇸🇦' : '🌍'} ${esc(e.city || COUNTRY[e.country] || '')}</span></button>
    <div class="ent__b"><h4 class="ent__n">${esc(e.name)}</h4><span class="ent__s">${esc(e.sector || '')}${e.name_en ? ` · <span class="ltr">${esc(e.name_en)}</span>` : ''}</span>
      <div class="ent__row"><span class="tag" style="--c:${st.c}">${st.t}</span><span class="score" title="ملاءمة ${sc}/12">${Array.from({length: 6}, (_, i) => `<i class="${i < Math.round(sc / 2) ? 'on' : ''}"></i>`).join('')}</span>
        ${nc ? `<span class="tag" style="--c:var(--gold)">⚠ ${nc}</span>` : ''}
        <span class="quick">${phone ? `<a class="qbtn" href="tel:${esc(phone.value.replace(/\s/g, ''))}" aria-label="اتصال">${I.phone}</a>` : ''}${mail ? `<a class="qbtn" href="mailto:${esc(mail.value)}" aria-label="إيميل">${I.mail}</a>` : ''}</span></div></div></article>`;
}

/* =============== Z5 PLANS =============== */
export function renderPlans() {
  const el = $('#plans-body'); if (!el || !S.state) return;
  const P = plans().sort((a, b) => ['active', 'waiting', 'learning', 'explore', 'idea', 'radar', 'paused', 'done'].indexOf(a.status) - ['active', 'waiting', 'learning', 'explore', 'idea', 'radar', 'paused', 'done'].indexOf(b.status));
  el.innerHTML = `<div class="plans">${P.map(p => {
    const st = PLAN_ST[p.status] || PLAN_ST.idea, pr = planProgress(p), img = (p.images || [])[0];
    const c = p.branch === 'learn' ? 'var(--learn)' : st.c;
    return `<button class="plan" style="--c:${c}" data-act="plan" data-id="${esc(p.id)}" data-plan="${esc(p.id)}">
      <div><div style="display:flex;gap:6px;align-items:center;margin-bottom:4px"><span class="tag" style="--c:${st.c}">${st.t}</span>${p.draft ? '<span class="tag draft">مسودة سند</span>' : ''}</div>
      <h4 class="plan__t">${esc(p.title)}</h4><p class="plan__g">${esc(p.goal || '')}</p>
      <div class="bar"><i style="width:${pr.pct}%"></i></div>
      <div class="plan__m"><span class="num">${pr.d}/${pr.n}</span> خطوة · ${(p.phases || []).length} مراحل${(p.entities || []).length ? ` · ${(p.entities || []).length} جهة` : ''}</div></div>
      <div class="plan__img skel">${img ? blobImg(img) : '<img class="emb" src="assets/emblems/e4.webp" alt="">'}</div></button>`;
  }).join('')}
  <button class="plan" style="--c:var(--deferred);border-style:dashed;place-items:center;grid-template-columns:1fr" data-act="plan-new"><span style="font-family:var(--f-display);font-weight:800">${I.plus} خطة جديدة</span></button></div>`;
  hydrateBlobs(el);
}

/* =============== Z6 MAP =============== */
const LABELS = {OM: [57.2, 20.6], AE: [54.3, 23.55], SA: [45, 23.6], QA: [51.2, 25.35], BH: [50.55, 26.1], KW: [47.65, 29.35], YE: [47.5, 15.6], IR: [55, 29.2]};
const VIEWS = {gcc: [34, 32.5, 64, 11.5], oman: [51.2, 27.2, 60.6, 16.2], muscat: [57.75, 24.0, 58.95, 23.25]};
const vbOf = v => {const [l0, a0, l1, a1] = VIEWS[v]; const [x0, y0] = project(l0, a0), [x1, y1] = project(l1, a1); return [x0, y0, x1 - x0, y1 - y0];};
const HQ = [58.405, 23.588];
export function renderMap() {
  const el = $('#map-body'); if (!el || !S.state) return;
  const R = S.state.meta?.regions || {};
  const [hx, hy] = project(...HQ);
  const vb = vbOf(UI.mapView);
  let svg = `<svg id="mapsvg" viewBox="${vb.join(' ')}" role="img" aria-label="خريطة عُمان والخليج والجهات المحتملة">
   <defs><radialGradient id="focus-g" cx="60%" cy="45%"><stop offset="0" stop-color="#FFD978" stop-opacity=".75"/><stop offset="1" stop-color="#F5B841" stop-opacity=".28"/></radialGradient>
   <filter id="glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
   <pattern id="sea" width="46.7" height="50.3" patternUnits="userSpaceOnUse"><path class="sea-grid" d="M46.7 0H0V50.3" fill="none"/></pattern></defs>
   <rect x="-200" y="-400" width="1900" height="1700" fill="url(#sea)"/>`;
  for (const [cc, d] of Object.entries(GEO.paths)) svg += `<path class="land${UI.mapEdit ? ' is-edit' : ''}" data-cc="${cc}" data-r="${R[cc] || ''}" d="${d}"><title>${COUNTRY[cc] || cc}</title></path>`;
  svg += `<g id="arcs"></g><g id="clabs"></g><g id="pins"></g>
   <g class="hq" transform="translate(${hx},${hy})"><circle r="1" fill="#FFD978"><animate attributeName="r" values="4;22;4" dur="2.4s" repeatCount="indefinite"/><animate attributeName="opacity" values=".7;0;.7" dur="2.4s" repeatCount="indefinite"/></circle></g></svg>`;
  const E = entities().filter(e => e.lat != null && e.lon != null);
  const byC = {}; for (const e of entities()) byC[e.country] = (byC[e.country] || 0) + 1;
  const reg = k => Object.entries(R).filter(([, v]) => v === k).map(([c]) => `${COUNTRY[c] || c}${byC[c] ? ` (${byC[c]})` : ''}`).join(' · ') || '—';
  el.innerHTML = `<div class="mapwrap">${svg}
    <div class="maptools"><div class="tabs" role="tablist">${[['gcc', 'الخليج'], ['oman', 'عُمان'], ['muscat', 'مسقط']].map(([k, t]) => `<button role="tab" aria-selected="${UI.mapView === k}" data-mapview="${k}">${t}</button>`).join('')}</div>
      <button class="btn btn--sm" data-act="map-edit" aria-pressed="${UI.mapEdit}" title="اضغط على دولة لتغيير حالتها">✎ التركيز</button></div>
    <div class="maptip" id="maptip"></div>
    <div class="maplegend"><span class="tag" style="--c:var(--gold)">● تركيزنا الآن</span><span class="tag" style="--c:var(--plan)">● طموح قريب</span><span class="tag" style="--c:#b8c0e6">● لاحقاً</span></div></div>
  <div class="maplist">
    <div class="maplist__r"><span class="dot" style="--c:var(--gold)"></span><b style="color:var(--text)">التركيز:</b> ${esc(reg('focus'))}</div>
    <div class="maplist__r"><span class="dot" style="--c:var(--plan)"></span><b style="color:var(--text)">الطموح:</b> ${esc(reg('near'))}</div>
    <div class="maplist__r"><span class="dot" style="--c:var(--deferred)"></span><b style="color:var(--text)">لاحقاً:</b> ${esc(reg('later'))}</div>
    <div class="maplist__r">${STAGES.filter(s => E.some(e => e.stage === s.id)).map(s => `<span class="tag" style="--c:${s.c}">${s.t} ${E.filter(e => e.stage === s.id).length}</span>`).join('')}</div></div>`;
  drawPins();
}
export function drawPins() {
  const svg = $('#mapsvg'); if (!svg) return;
  const vb = svg.viewBox.baseVal, cw = svg.clientWidth || 600;
  const u = vb.width / cw; // svg units per screen px
  const E = entities().filter(e => e.lat != null && e.lon != null);
  const cell = 26 * u; // cluster radius in svg units
  const groups = [];
  for (const e of E) {
    const [x, y] = project(e.lon, e.lat);
    const g = groups.find(g => Math.hypot(g.x - x, g.y - y) < cell);
    if (g) {g.list.push(e); g.x = (g.x * (g.list.length - 1) + x) / g.list.length; g.y = (g.y * (g.list.length - 1) + y) / g.list.length;}
    else groups.push({x, y, list: [e]});
  }
  const [hx, hy] = project(...HQ);
  const sel = UI.mapSel;
  $('#pins', svg).innerHTML = groups.map(g => {
    if (g.list.length === 1) {
      const e = g.list[0], st = stageOf(e.stage);
      return `<g class="pin${sel === e.id ? ' is-on' : ''}" style="--c:${st.c}" data-ent="${esc(e.id)}" transform="translate(${g.x},${g.y}) scale(${u})" tabindex="0" role="button" aria-label="${esc(e.name)}">
        <circle class="h" r="15"/><circle class="c" r="8"/></g>`;
    }
    const best = g.list.reduce((a, e) => STAGES.findIndex(s => s.id === e.stage) > STAGES.findIndex(s => s.id === a.stage) ? e : a, g.list[0]);
    return `<g class="pin" style="--c:${stageOf(best.stage).c}" data-cluster="${g.list.map(e => esc(e.id)).join(',')}" transform="translate(${g.x},${g.y}) scale(${u})" tabindex="0" role="button" aria-label="${g.list.length} جهات">
      <circle class="h" r="22"/><circle class="c" r="14"/><text font-size="13">${g.list.length}</text></g>`;
  }).join('');
  $('#arcs', svg).innerHTML = E.filter(e => e.country !== 'OM').map(e => {
    const [x, y] = project(e.lon, e.lat); const mx = (hx + x) / 2, my = Math.min(hy, y) - Math.hypot(x - hx, y - hy) * .28;
    return `<path class="arc" d="M${hx},${hy} Q${mx},${my} ${x},${y}"/>`;
  }).join('');
  const R = S.state.meta?.regions || {};
  $('#clabs', svg).innerHTML = Object.entries(LABELS).filter(([c]) => UI.mapView !== 'muscat' || c === 'OM').map(([c, [lo, la]]) => {
    const [x, y] = project(lo, la); return `<text class="clab${R[c] === 'focus' ? ' is-focus' : ''}" x="${x}" y="${y}" font-size="${(R[c] === 'focus' ? 19 : 14) * u}" style="stroke-width:${3 * u}px">${COUNTRY[c]}</text>`;
  }).join('') + `<text class="clab is-focus" x="${hx + 10 * u}" y="${hy - 16 * u}" font-size="${12 * u}" text-anchor="start" style="stroke-width:${3 * u}px">★ مقرنا</text>`;
}
export function mapGo(view) {
  UI.mapView = view;
  const svg = $('#mapsvg'); if (!svg) return;
  $$('[data-mapview]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.mapview === view)));
  const vb = vbOf(view).join(' ');
  if (window.gsap && !calm()) {
    $('#pins', svg).style.opacity = 0;
    gsap.to(svg, {attr: {viewBox: vb}, duration: .9, ease: 'power3.inOut', onComplete: () => {drawPins(); gsap.to($('#pins', svg), {opacity: 1, duration: .3});}});
  } else {svg.setAttribute('viewBox', vb); drawPins();}
}

/* =============== GALLERY · PORTFOLIO =============== */
export function renderGallery() {
  const el = $('#gal-body'); if (!el || !S.state) return;
  const imgs = Object.entries(S.state.images || {}).filter(([, im]) => im.kind === 'example' || im.kind === 'upload');
  const owner = id => {const e = entities().find(e => (e.images || []).includes(id)); if (e) return {t: e.name, act: 'ent', id: e.id}; const p = plans().find(p => (p.images || []).includes(id)); return p ? {t: p.title, act: 'plan', id: p.id} : null;};
  el.innerHTML = `<div class="rail">${imgs.map(([id, im]) => {const o = owner(id); return `<button class="shot skel" data-act="lb-blob" data-id="${esc(id)}">
    ${blobImg(id)}${im.generated ? '<span class="tag tsv">تصوّر</span>' : ''}<span class="shot__cap"><b>${esc(o?.t || 'مثال')}</b>${esc((im.caption || '').replace(/^تصوّر:\s*/, ''))}</span></button>`;}).join('')}</div>`;
  hydrateBlobs(el);
  if (window.gsap && !calm() && matchMedia('(hover:hover)').matches) for (const s of $$('.shot', el)) {
    s.addEventListener('pointermove', e => {const r = s.getBoundingClientRect(); gsap.to(s, {rotationY: ((e.clientX - r.left) / r.width - .5) * 10, rotationX: -((e.clientY - r.top) / r.height - .5) * 8, transformPerspective: 700, duration: .4});});
    s.addEventListener('pointerleave', () => gsap.to(s, {rotationY: 0, rotationX: 0, duration: .5}));
  }
}
export function renderPortfolio() {
  const el = $('#port-body'); if (!el || !S.state) return;
  const cl = Object.values(S.state.clients || {}), pr = Object.entries(S.state.projects || {});
  const pot = entities().filter(e => e.stage !== 'paused').sort((a, b) => STAGES.findIndex(s => s.id === b.stage) - STAGES.findIndex(s => s.id === a.stage) || scoreSum(b.score) - scoreSum(a.score)).slice(0, 7);
  const fut = plans().filter(p => p.status !== 'done');
  el.innerHTML = `<div class="lanes">
    <section class="plane" style="--c:var(--done)"><h3>🏆 عملاؤنا الحاليون <span class="n num">${cl.length}</span></h3><div class="logos">${cl.map(c => `<div class="logo"><img src="${esc(c.logo)}" alt="${esc(c.name || 'شعار عميل')}" loading="lazy"></div>`).join('')}</div></section>
    <section class="plane" style="--c:var(--gold)"><h3>🎬 مشاريعنا <span class="n num">${pr.length}</span></h3><div class="works">${pr.map(([id, p]) => `<button class="work" data-act="lb-src" data-src="${esc(p.img)}" data-cap="${esc(p.title + ' — ' + p.client)}" style="text-align:start"><img src="${esc(p.img)}" alt="" loading="lazy"><span><b>${esc(p.title)}</b><small>${esc(p.client)} · <span class="ltr">${esc(p.tag)}</span></small></span></button>`).join('')}</div></section>
    <section class="plane" style="--c:#4FC3FF"><h3>🎯 العملاء المحتملون <span class="n num">${entities().length}</span></h3><div class="works">${pot.map(e => `<button class="mini" style="--c:${stageOf(e.stage).c}" data-act="ent" data-id="${esc(e.id)}"><span class="dot"></span><span>${esc(e.name)}</span><span class="tag" style="--c:${stageOf(e.stage).c}">${stageOf(e.stage).t}</span></button>`).join('')}
      <a class="btn btn--sm btn--ghost" href="#crm">كل الجهات ←</a></div></section>
    <section class="plane" style="--c:var(--plan)"><h3>🚀 الخطط المستقبلية <span class="n num">${fut.length}</span></h3><div class="works">${fut.map(p => {const s = PLAN_ST[p.status] || PLAN_ST.idea; return `<button class="mini" style="--c:${s.c}" data-act="plan" data-id="${esc(p.id)}"><span class="dot"></span><span>${esc(p.title)}</span><span class="tag" style="--c:${s.c}">${s.t}</span></button>`;}).join('')}</div></section>
  </div>`;
}

/* =============== Z8 BOARD =============== */
export function renderBoard() {
  const el = $('#board-body'); if (!el || !S.state) return;
  const b = S.state.meta?.board || {};
  const hist = (b.history || []).slice(-4).reverse();
  el.innerHTML = `<div class="board__grid">
    <button class="boardv skel" data-act="lb-blob-raw" data-blob="${esc(b.blob || '')}" data-cap="لوحة الأفكار ${esc(b.version || '')}" aria-label="تكبير لوحة الأفكار">
      <span class="boardv__badge tag" style="--c:var(--gold);background:rgba(7,11,30,.8)">${esc(b.version || '')} · ${esc(relDay((b.synced_at || '').slice(0, 10)))}</span>
      ${b.blob ? `<img data-blob="${esc(b.blob)}" alt="آخر نسخة من لوحة الأفكار" width="${b.w || 1145}" height="${b.h || 1374}">` : ''}</button>
    <div>
      <div class="sub-h" style="margin-top:0">ما الذي تغيّر في ${esc(b.version || 'آخر نسخة')}</div>
      <ul class="changes">${(b.diff || []).map(x => `<li>✦ <span>${esc(x)}</span></li>`).join('') || '<li>لا تغييرات مسجّلة</li>'}</ul>
      ${hist.length ? `<div class="sub-h">نسخ سابقة</div><ul class="changes">${hist.map(h => `<li>🗂 <span>${esc(h.version)} · ${esc(h.synced_at?.slice(0, 10) || '')}</span></li>`).join('')}</ul>` : ''}
      <div class="howto"><b>🤖 التحديث من اللوحة:</b> قولوا لسند في الجروب:<br><code>@سند راجع لوحة الأفكار وحدّث المقر</code><br>
      يقرأ أحدث نسخة، يضيف الجديد كمهام وخطط وجهات، يجهّز الأرقام والإيميلات من مصادر عامة، ويولّد صور أمثلة — بدون ما يمسح تعديلاتكم اليدوية.</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px"><button class="btn btn--sm" data-act="req" data-req="board_review">${I.robot} اطلب مراجعة اللوحة</button><button class="btn btn--sm" data-act="req" data-req="research">${I.zoom} اطلب بحث جهات جديدة</button></div>
    </div></div>`;
  hydrateBlobs(el);
}

/* =============== Z9 LOG · INBOX =============== */
export function renderLog() {
  const el = $('#log-body'); if (!el || !S.state) return;
  const ib = inbox().filter(i => i.status !== 'done').sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const L = logs().slice(0, 40);
  const av = by => PEOPLE[by] ? `<img src="${PEOPLE[by].av}" alt="${PEOPLE[by].name}">` : '<span class="av">•</span>';
  el.innerHTML = `
  <form class="capture" data-form="capture"><input id="cap" placeholder="＋ التقاط سريع: فكرة، رقم، جهة…  (N)" aria-label="التقاط سريع" maxlength="300"><button class="btn btn--gold" type="submit">${I.plus}</button></form>
  ${ib.length ? `<div class="sub-h" style="margin-top:4px">📥 الوارد <span class="tag" style="--c:var(--gold)">${ib.length}</span></div>
  <ul class="inbox">${ib.map(i => `<li>${i.kind === 'request' ? '🤖' : '💡'}<span>${esc(i.text)} <small style="color:var(--text-3)">· ${esc(PEOPLE[i.by]?.name || '')} ${esc(agoStamp(i.at))}</small></span>
    ${i.kind === 'request' ? '<span class="tag tsv">بانتظار سند</span>' : `<button class="btn btn--sm" data-act="inbox-task" data-id="${esc(i.id)}">→ مهمة</button><button class="btn btn--sm" data-act="inbox-note" data-id="${esc(i.id)}">→ ورقة</button>`}
    <button class="qbtn" data-act="inbox-done" data-id="${esc(i.id)}" aria-label="إغلاق">✕</button></li>`).join('')}</ul>` : ''}
  <div class="sub-h" style="margin-top:4px">سجل النشاط</div>
  <ul class="feed">${L.map(l => `<li>${av(l.by)}<div><p>${esc(l.text)}</p><time datetime="${esc(l.at)}">${esc(PEOPLE[l.by]?.name || l.by || '')} · ${esc(agoStamp(l.at))}</time></div></li>`).join('')}</ul>`;
}

/* =============== TODAY composites (v2) =============== */
const SEEN0 = (() => {const v = localStorage.getItem('zhq.seen'); if (!v) localStorage.setItem('zhq.seen', new Date().toISOString()); return v || new Date().toISOString();})();
let seenT = null, newDismissed = false;
const isoMs = s => Date.parse(s) || 0;
export function renderToday() {
  if (!S.state) return;
  const mine = $('#today-mine'), nxt = $('#today-next'), nw = $('#today-new');
  if (mine) {
    const L = tasks().filter(t => t.column === 'today' && t.status !== 'done' && (t.owner === S.me || !t.owner))
      .sort((a, b) => (a.owner === S.me ? 0 : 1) - (b.owner === S.me ? 0 : 1) || (a.rank ?? 0) - (b.rank ?? 0)).slice(0, 6);
    mine.innerHTML = L.length ? `<ul class="mylist">${L.map(t => `<li class="myrow">${chk(false, 'done', t.id)}
      <button class="myrow__t" data-act="task" data-id="${esc(t.id)}"><span>${esc(t.title)}</span><small>${t.owner ? '' : 'غير مسند · '}${t.entity ? esc(ent(t.entity)?.name || '') : esc(colOf(t.column).t)}</small></button>${dueTag(t)}</li>`).join('')}</ul>`
      : `<div class="empty">ما عندك مهام لليوم ✔ <button class="btn btn--sm" data-act="task-new" data-col="today">＋ مهمة</button></div>`;
  }
  if (nxt) {
    const today = todayISO(), nowT = new Intl.DateTimeFormat('en-GB', {timeZone: 'Asia/Muscat', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'}).format(new Date());
    const L = calItems().filter(it => it.date > today || (it.date === today && (!it.time || it.time >= nowT))).slice(0, 3);
    nxt.innerHTML = L.length ? `<ul class="agenda agenda--mini">${L.map(it => `<li class="ag" style="--c:${it.c}" data-act="${it.act}" data-id="${esc(it.id)}" role="button" tabindex="0">
      <div class="ag__d"><b>${+it.date.slice(8)}</b><span>${shortDay(it.date)}</span></div>
      <div class="ag__t">${esc(it.title)}<small>${esc(relDay(it.date))}${it.time ? ` · <span class="num">${esc(fmtTime(it.time))}</span>` : ''}${it.sub ? ' · ' + esc(it.sub) : ''}</small></div><span></span></li>`).join('')}</ul>`
      : '<div class="empty">لا شيء قادم — <button class="btn btn--sm" data-act="event-new">＋ موعد</button></div>';
  }
  if (nw) {
    const L = newDismissed ? [] : logs().filter(l => l.by && l.by !== S.me && isoMs(l.at) > isoMs(SEEN0)).slice(0, 5);
    nw.hidden = !L.length; nw.dataset.empty = L.length ? '' : '1'; // shell re-unhides tab sections; CSS keeps empty one hidden
    if (L.length) {
      nw.innerHTML = `<div class="newc__h"><h2>✨ الجديد منذ آخر زيارة <span class="badge num">${L.length}</span></h2><button class="btn btn--sm" data-act="seen">تمام، شفتها</button></div>
      <ul class="feed feed--mini">${L.map(l => `<li>${PEOPLE[l.by] ? `<img src="${PEOPLE[l.by].av}" alt="">` : '<span class="av">•</span>'}<div><p>${esc(l.text)}</p><time datetime="${esc(l.at)}">${esc(PEOPLE[l.by]?.name || l.by || '')} · ${esc(agoStamp(l.at))}</time></div></li>`).join('')}</ul>`;
      // viewed for a few seconds on Today → next visit starts from now
      if (!seenT && !nw.closest('[hidden]')) seenT = setTimeout(() => localStorage.setItem('zhq.seen', new Date().toISOString()), 4000);
    }
  }
}
export function dismissNew() {newDismissed = true; localStorage.setItem('zhq.seen', new Date().toISOString()); renderToday();}

/* =============== visible-only rendering =============== */
const R = {now: renderNow, tasks: renderTasks, calendar: renderCalendar, crm: renderCRM, plans: renderPlans, map: renderMap,
  gallery: renderGallery, portfolio: renderPortfolio, board: renderBoard, log: renderLog, today: renderToday};
const dirty = new Set(Object.keys(R));
const shown = id => {const el = document.getElementById(id === 'today' ? 'today-extra' : id); return !!el && !el.closest('[hidden]');};
export function renderVisible() {
  for (const id of Object.keys(R)) {
    if (shown(id)) {dirty.delete(id); try {R[id]();} catch (e) {console.warn('render', id, e);}}
    else dirty.add(id);
  }
}
// called by the shell when a tab/segment becomes visible
export function renderDirty() {
  for (const id of [...dirty]) if (shown(id)) {dirty.delete(id); try {R[id]();} catch (e) {console.warn('render', id, e);}}
}
export function renderAll() {
  renderNow(); renderTasks(); renderCalendar(); renderCRM(); renderPlans(); renderMap(); renderGallery(); renderPortfolio(); renderBoard(); renderLog(); renderToday();
  dirty.clear();
}
