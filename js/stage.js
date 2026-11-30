// Stage: Hassan · Yaqeen · Sanad with pose swaps, idle bob, comic bubbles and gag scenes; hub clock; KPIs.
import {S, $, $$, calm, quiet, noGags, hijri, todayISO, tasks, events, entities, plans, planProgress, esc, dayName, TZ, t12, clockHTML} from './core.js';
import {measureBeams} from './fx.js';

const POSES = {hassan: 4, yaqeen: 4, robot: 4};
const LINES = {
  hassan: [
    'يلا يا جماعة… الفرص ما تنتظر!', 'لحظة… الخط مشغول 😅', 'عندي فكرة! بس خلوني أكمل القهوة ☕', 'منو حرّك الكرت؟!',
    'اليوم نخلّص، باچر نحتفل 🎉', 'سند، ذكّرني بالموعد… مرتين 😂',
  ],
  yaqeen: [
    'الملف جاهز من أمس 😌', 'حسن، الموعد الساعة كم بالضبط؟', 'رتّبت الجدول… لا تخرّبه!', 'تك ✔ وحدة ثانية… أحب هالصوت',
    'خلّنا نرسل الإيميل قبل لا ننسى', 'شوف الخريطة… الإمارات قريبة 👀',
  ],
  robot: [
    'بيب بوب… لقيت رقم تواصل جديد!', 'قول لي «راجع اللوحة» وأنا أحدّث كل شي 🤖', 'رتّبت لكم الجهات حسب الأولوية', 'أنا ما أنام… بس أشحن 🔋',
  ],
};
const actors = {};
let gagBusy = false, idleT = null, booted = false;

function buildActor(el, who) {
  const n = POSES[who];
  el.innerHTML = `<div class="actor__body"><img class="actor__ghost" src="assets/trio/${who}-1.webp" alt="">${
    Array.from({length: n}, (_, i) => `<img class="actor__pose${i === 0 ? ' on' : ''}" data-p="${i + 1}" src="assets/trio/${who}-${i + 1}.webp" alt="" ${i ? 'loading="lazy"' : ''}>`).join('')
  }<span class="shadow"></span></div><span class="actor__tag">${el.dataset.name}</span><div class="bubble" aria-live="polite"></div>`;
  actors[who] = {el, body: el.querySelector('.actor__body'), pose: 1, bubbleT: null};
}

export function pose(who, p, hold = 0) {
  const a = actors[who]; if (!a || a.pose === p) return;
  const imgs = a.el.querySelectorAll('.actor__pose');
  imgs.forEach(i => i.classList.toggle('on', +i.dataset.p === p));
  a.pose = p;
  if (!calm() && window.gsap) gsap.fromTo(a.body, {scaleY: .9, scaleX: 1.06}, {scaleY: 1, scaleX: 1, duration: .45, ease: 'elastic.out(1.1,.45)'});
  if (hold) {clearTimeout(a.holdT); a.holdT = setTimeout(() => pose(who, 1), hold);}
}

// the hero window is only on Today; elsewhere the cast stays quiet
export const heroOn = () => {const w = $('.win'); return !!w && !w.closest('[hidden]') && w.getBoundingClientRect().bottom > 0;};
export function say(who, text, ms = 3200) {
  const a = actors[who]; if (!a || !heroOn()) return;
  const b = a.el.querySelector('.bubble');
  b.textContent = text;
  clearTimeout(a.bubbleT);
  if (window.gsap) {
    gsap.killTweensOf(b);
    gsap.fromTo(b, {opacity: 0, y: 10, scale: .7}, {opacity: 1, y: 0, scale: 1, duration: calm() ? 0 : .42, ease: 'back.out(2.2)'});
  } else b.style.opacity = 1;
  a.bubbleT = setTimeout(() => window.gsap ? gsap.to(b, {opacity: 0, y: -6, duration: .3}) : (b.style.opacity = 0), ms);
}

function ctxLine(who) {
  const t = tasks(), today = t.filter(x => x.column === 'today' && x.status !== 'done').length;
  const ev = events().filter(e => e.date >= todayISO()).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')))[0];
  const ready = entities().filter(e => e.stage === 'ready').length;
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  if (who === 'robot') {
    const opts = [...LINES.robot, `عندكم ${today} مهام اليوم. أنا جاهز!`, `${ready} جهات جاهزة للتواصل… مين يبدأ؟`];
    if (ev) opts.push(`أقرب موعد: ${ev.title} — ${dayName(ev.date)}`);
    return pick(opts);
  }
  return pick(LINES[who]);
}

export function poke(who) {
  if (gagBusy) return;
  const nextPose = {hassan: [2, 3, 4, 1], yaqeen: [2, 3, 4, 1], robot: [2, 3, 1, 4]}[who];
  const a = actors[who];
  const p = nextPose[(nextPose.indexOf(a.pose) + 1) % nextPose.length];
  pose(who, p, 2600);
  say(who, ctxLine(who));
  if (!calm() && window.gsap) gsap.fromTo(a.el, {y: 0}, {y: -14, duration: .18, yoyo: true, repeat: 1, ease: 'power2.out'});
}

/* ---- gags ---- */
const GAGS = [
  {img: 'gagA-1', hide: ['hassan', 'robot'], line: ['hassan', 'كفو يا سند! 👊']},
  {img: 'gagA-2', hide: ['robot', 'yaqeen'], line: ['yaqeen', 'ملف ذهبي؟ أخيراً أحد يقدّر 😌']},
  {img: 'gagB-1', hide: ['hassan', 'yaqeen', 'robot'], line: null},
  {img: 'gagB-2', hide: ['hassan', 'yaqeen', 'robot'], line: null},
];
export function gag(name) {
  if (gagBusy || noGags() || !window.gsap || !heroOn()) return;
  const g = name ? GAGS.find(x => x.img === name) : GAGS[Math.floor(Math.random() * 3)];
  if (!g) return;
  gagBusy = true;
  const img = $(`.gag[data-g="${g.img}"]`);
  const hub = $('.hub');
  const hidden = g.hide.map(w => actors[w].el);
  const tl = gsap.timeline({onComplete: () => {gagBusy = false;}});
  tl.to(hidden, {opacity: 0, scale: .85, duration: .25, ease: 'power2.in', stagger: .05})
    .to(hub, {opacity: .18, scale: .92, duration: .3}, '<')
    .fromTo(img, {opacity: 0, scale: .6, y: 30}, {opacity: 1, scale: 1, y: 0, duration: .55, ease: 'back.out(1.8)'}, '-=.05')
    .to(img, {rotation: -2.5, duration: .18, yoyo: true, repeat: 5, ease: 'sine.inOut', transformOrigin: '50% 100%'})
    .to(img, {opacity: 0, scale: .9, y: 16, duration: .3, ease: 'power2.in'}, '+=.9')
    .to(hidden, {opacity: 1, scale: 1, duration: .45, ease: 'back.out(2)', stagger: .06})
    .to(hub, {opacity: 1, scale: 1, duration: .4}, '<');
  if (g.line) tl.call(() => say(g.line[0], g.line[1], 2600));
}
export function celebrate() {
  if (noGags()) {pose('yaqeen', 4, 2000); return;}
  if (!gagBusy && Math.random() < .55) gag('gagB-2');
  else {pose('yaqeen', 4, 2400); pose('robot', 4, 2400); pose('hassan', 1, 2400); say('yaqeen', 'تك ✔ أحسنتوا!', 2200);}
}
export function shock() {pose('hassan', 4, 2000); say('hassan', 'رجّعناها؟! 😱', 1800);}
export function busy(on) {pose('robot', on ? 3 : 1);}

function idleLoop() {
  if (!window.gsap || quiet()) return;
  for (const [who, a] of Object.entries(actors)) {
    gsap.to(a.body, {y: -3, duration: 1.4 + Math.random() * .6, yoyo: true, repeat: -1, ease: 'sine.inOut', delay: Math.random()});
  }
  const tick = () => {
    idleT = setTimeout(() => {
      if (!document.hidden && !gagBusy && heroOn()) {
        const r = Math.random();
        if (r < .22 && !noGags()) gag();
        else {
          const who = ['hassan', 'yaqeen', 'robot'][Math.floor(Math.random() * 3)];
          const p = 1 + Math.floor(Math.random() * 4);
          pose(who, p, 1800 + Math.random() * 1400);
          if (Math.random() < .35) say(who, ctxLine(who), 2800);
        }
      }
      tick();
    }, 3200 + Math.random() * 3600);
  };
  tick();
}

/* ---- clocks (12-hour, Muscat) ---- */
const fD = new Intl.DateTimeFormat('ar-OM-u-nu-latn', {timeZone: TZ, day: 'numeric', month: 'long'});
let lastMin = '';
function clock() {
  const now = new Date(), t = t12(now), key = t.h + t.m + t.ap;
  if (key === lastMin) return; lastMin = key;
  const day = `${dayName(todayISO())} · ${fD.format(now)}`;
  const hc = $('#clock'); if (hc) {hc.innerHTML = clockHTML(now); hc.setAttribute('datetime', now.toISOString());}
  const hd = $('#clock-date'); if (hd) hd.textContent = day;
  const hh = $('#clock-hij'); if (hh) hh.textContent = hijri(now);
  const ht = $('#hub-time'); if (ht) ht.innerHTML = clockHTML(now);
  const hdy = $('#hub-day'); if (hdy) hdy.textContent = day;
  const hj = $('#hub-hij'); if (hj) hj.textContent = hijri(now);
  // window mood follows Muscat time (CSS classes only)
  const H24 = (t.h % 12) + (t.ap === 'م' ? 12 : 0) + (+t.m) / 60;
  const mood = H24 >= 16.5 && H24 < 18.5 ? 'golden' : (H24 >= 18.5 || H24 < 5.5) ? 'dusk' : 'day';
  const w = $('.win'); if (w && w.dataset.mood !== mood) w.dataset.mood = mood;
}
/* ---- scene layer: loads after first data render, fades in; gradient stays if missing ---- */
let sceneDone = false;
export function loadScene() {
  if (sceneDone) return; sceneDone = true;
  const sc = $('.win__scene'); if (!sc) return;
  const src = innerWidth < 768 ? 'assets/img/scene-s.webp' : 'assets/img/scene.webp';
  const im = new Image(); im.decoding = 'async';
  im.onload = () => {sc.style.backgroundImage = `url(${src})`; requestAnimationFrame(() => sc.classList.add('on'));};
  im.src = src;
}

/* ---- KPIs ---- */
export function renderKpis() {
  if (!S.state) return;
  const t = tasks(), now = t.filter(x => ['today', 'phase'].includes(x.column) && x.status !== 'done').length;
  const today = todayISO(), wk = []; for (let i = 0; i < 7; i++) {const d = new Date(Date.parse(today + 'T12:00:00Z') + i * 864e5); wk.push(d.toISOString().slice(0, 10));}
  const evs = events().filter(e => wk.includes(e.date)).length + t.filter(x => x.due && wk.includes(x.due) && x.status !== 'done').length;
  const ready = entities().filter(e => ['ready', 'contacted', 'meeting', 'proposal', 'negotiation'].includes(e.stage)).length;
  const act = plans().filter(p => !['done', 'paused'].includes(p.status)).length;
  const done = t.filter(x => x.status === 'done').length;
  const vals = [now, evs, ready, act, done];
  $$('.kpi').forEach((k, i) => {
    const b = k.querySelector('b'); const v = vals[i];
    const from = Number(b.dataset.v || 0); b.dataset.v = v;
    if (window.gsap && !calm() && from !== v) {const o = {v: from}; gsap.to(o, {v, duration: .9, ease: 'power2.out', onUpdate: () => b.textContent = Math.round(o.v)});}
    else b.textContent = v;
  });
  if ($('#hub-sum')) $('#hub-sum').textContent = `${now} الآن · ${t.filter(x => x.column === 'today' && x.status !== 'done').length} اليوم`;
}

export function initStage() {
  for (const el of $$('.actor')) buildActor(el, el.dataset.who);
  for (const el of $$('.actor')) {
    el.addEventListener('click', () => poke(el.dataset.who));
    el.addEventListener('keydown', e => {if (e.key === 'Enter' || e.key === ' ') {e.preventDefault(); poke(el.dataset.who);}});
  }
  clock(); setInterval(clock, 5000);
  document.addEventListener('visibilitychange', () => {if (!document.hidden) clock();});
}

export function intro() {
  if (booted) return; booted = true;
  const done = () => {measureBeams(); idleLoop();};
  if (!window.gsap || calm()) {done(); return;}
  const tl = gsap.timeline({onComplete: done});
  tl.from('.win__sky', {opacity: 0, duration: .6, ease: 'power2.out'})
    .from('.actor--yaqeen', {x: -80, opacity: 0, duration: .7, ease: 'back.out(1.4)'}, .15)
    .from('.actor--hassan', {x: 80, opacity: 0, duration: .7, ease: 'back.out(1.4)'}, .2)
    .from('.actor--robot', {y: -120, opacity: 0, duration: .8, ease: 'bounce.out'}, .32);
  if ($('.hub') && getComputedStyle($('.hub')).display !== 'none') tl.from('.hub', {scale: .5, opacity: 0, duration: .6, ease: 'back.out(1.6)'}, .3);
  tl.from('.kpi', {y: 14, opacity: 0, stagger: .05, duration: .35, ease: 'power2.out'}, .4)
    .call(() => {say('robot', `أهلاً ${S.me === 'yaqeen' ? 'يقين' : 'حسن'}! المقر محدّث من لوحة ${S.state?.meta?.board?.version || ''} ✔`, 3400); pose('hassan', 1, 2200);}, null, 1.1);
  // safety: if rAF is throttled (background tab / low-power), never leave the cast or chips invisible
  setTimeout(() => {if (tl.progress() < 1) tl.progress(1);}, 2600);
  document.addEventListener('visibilitychange', () => {if (!document.hidden && tl.progress() < 1) tl.progress(1);}, {once: true});
}
