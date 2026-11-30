// Canvas layers: hex field + drifting sparks + stage energy beams, hover connectors, done-bursts.
import {calm, $} from './core.js';

const DPR = () => Math.min(2, window.devicePixelRatio || 1);
let W = 0, H = 0, hexPat = null;
const bg = $('#bg-fx'), lk = $('#links-fx'), bu = $('#burst-fx');
const bx = bg.getContext('2d'), lx = lk.getContext('2d'), ux = bu.getContext('2d');
const sparks = [];
let beams = [], linkPairs = [], bursts = [], running = true, tLast = 0, mouse = {x: .5, y: .5};

function makeHex() {
  const r = 26, w = Math.sqrt(3) * r, h = 2 * r;
  const c = document.createElement('canvas');
  const d = DPR();
  c.width = Math.round(w * d); c.height = Math.round(h * 1.5 * d);
  const g = c.getContext('2d'); g.scale(d, d);
  g.strokeStyle = 'rgba(120,140,255,.075)'; g.lineWidth = 1;
  const hex = (cx, cy) => {g.beginPath(); for (let i = 0; i < 6; i++) {const a = Math.PI / 3 * i + Math.PI / 6; g.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a));} g.closePath(); g.stroke();};
  hex(w / 2, r); hex(0, r * 2.5); hex(w, r * 2.5);
  hexPat = bx.createPattern(c, 'repeat');
}
function resize() {
  W = innerWidth; H = innerHeight; const d = DPR();
  for (const [c, x] of [[bg, bx], [lk, lx], [bu, ux]]) {c.width = W * d; c.height = H * d; x.setTransform(d, 0, 0, d, 0, 0);}
  makeHex();
  const n = W < 768 ? 46 : W > 2200 ? 96 : 74;
  sparks.length = 0;
  for (let i = 0; i < n; i++) sparks.push(spawn(true));
  measureBeams();
}
function spawn(any) {
  const gold = Math.random() < .55;
  return {x: Math.random() * W, y: any ? Math.random() * H : H + 10, r: Math.random() * 1.7 + .4, vy: -(Math.random() * .18 + .05), vx: (Math.random() - .5) * .08,
    a: Math.random() * .55 + .15, c: gold ? '245,184,65' : (Math.random() < .5 ? '34,211,197' : '167,123,255'), tw: Math.random() * 6.28, z: Math.random() * .8 + .2};
}

export function measureBeams() {
  const hub = $('.hub'), stage = $('.stage');
  beams = [];
  if (!hub || !stage) return;
  const s = stage.getBoundingClientRect();
  if (s.bottom < 0) return;
  const h = hub.getBoundingClientRect();
  const hc = {x: h.left + h.width / 2, y: h.top + h.height / 2};
  for (const k of document.querySelectorAll('.kpi')) {
    const r = k.getBoundingClientRect();
    if (r.width === 0 || r.right < 0 || r.left > W) continue;
    const col = getComputedStyle(k).getPropertyValue('--c').trim() || '#F5B841';
    beams.push({a: hc, b: {x: r.left + r.width / 2, y: r.top + 4}, col, t: Math.random()});
  }
}

function drawBg(dt, t) {
  bx.clearRect(0, 0, W, H);
  const sy = scrollY;
  bx.save();
  bx.translate(-(mouse.x - .5) * 10, -((sy * .15) % 78) - (mouse.y - .5) * 10);
  bx.fillStyle = hexPat; bx.fillRect(-40, -80, W + 80, H + 160);
  bx.restore();
  // vignette glow at gold hub
  for (const p of sparks) {
    p.y += p.vy * dt * .06 * (1 + p.z); p.x += p.vx * dt * .06; p.tw += dt * .002;
    if (p.y < -10) Object.assign(p, spawn(false));
    const a = p.a * (.6 + .4 * Math.sin(p.tw));
    bx.beginPath(); bx.fillStyle = `rgba(${p.c},${a})`;
    bx.arc(p.x + (mouse.x - .5) * 18 * p.z, p.y - (sy * .05 * p.z) % H, p.r, 0, 6.283); bx.fill();
  }
  // stage beams
  for (const b of beams) {
    const mx = (b.a.x + b.b.x) / 2, my = Math.min(b.a.y, b.b.y) + 30;
    bx.lineWidth = 1.4; bx.strokeStyle = colA(b.col, .22);
    bx.beginPath(); bx.moveTo(b.a.x, b.a.y); bx.quadraticCurveTo(mx, my + 60, b.b.x, b.b.y); bx.stroke();
    b.t = (b.t + dt * .00035) % 1;
    const p = qpt(b.a, {x: mx, y: my + 60}, b.b, b.t);
    const g = bx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 9);
    g.addColorStop(0, colA(b.col, .95)); g.addColorStop(1, colA(b.col, 0));
    bx.fillStyle = g; bx.beginPath(); bx.arc(p.x, p.y, 9, 0, 6.283); bx.fill();
  }
}
const qpt = (a, c, b, t) => ({x: (1 - t) ** 2 * a.x + 2 * (1 - t) * t * c.x + t * t * b.x, y: (1 - t) ** 2 * a.y + 2 * (1 - t) * t * c.y + t * t * b.y});
function colA(c, a) {
  if (c.startsWith('#')) {const n = parseInt(c.slice(1), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`;}
  const m = c.match(/[\d.]+/g); return m ? `rgba(${m[0]},${m[1]},${m[2]},${a})` : `rgba(245,184,65,${a})`;
}

/* ---- hover connectors: card -> related cards ---- */
export function setLinks(fromEl, toEls) {
  linkPairs = (toEls || []).filter(Boolean).map(el => ({from: fromEl, to: el, t: 0}));
}
function drawLinks(dt) {
  lx.clearRect(0, 0, W, H);
  for (const L of linkPairs) {
    const a = L.from.getBoundingClientRect(), b = L.to.getBoundingClientRect();
    if (b.bottom < 0 || b.top > H || a.bottom < 0 || a.top > H) continue;
    const p0 = {x: a.left + a.width / 2, y: a.top + a.height / 2}, p1 = {x: b.left + b.width / 2, y: b.top + b.height / 2};
    const c = {x: (p0.x + p1.x) / 2, y: Math.min(p0.y, p1.y) - 80};
    L.t = Math.min(1, L.t + dt * .004);
    lx.save();
    lx.setLineDash([7, 7]); lx.lineDashOffset = -performance.now() / 40;
    lx.strokeStyle = `rgba(255,217,120,${.85 * L.t})`; lx.lineWidth = 2; lx.shadowColor = '#F5B841'; lx.shadowBlur = 12;
    lx.beginPath(); lx.moveTo(p0.x, p0.y); lx.quadraticCurveTo(c.x, c.y, p1.x, p1.y); lx.stroke();
    lx.setLineDash([]);
    for (const p of [p0, p1]) {lx.fillStyle = '#FFD978'; lx.beginPath(); lx.arc(p.x, p.y, 4.5, 0, 6.283); lx.fill();}
    lx.restore();
    lx.save(); lx.strokeStyle = `rgba(255,217,120,${.5 * L.t})`; lx.lineWidth = 2;
    lx.strokeRect(b.left - 3, b.top - 3, b.width + 6, b.height + 6); lx.restore();
  }
}

/* ---- bursts ---- */
export function burst(x, y, colors = ['#3DDC84', '#FFD978', '#22D3C5', '#F5B841']) {
  if (calm()) return;
  const parts = [];
  for (let i = 0; i < 26; i++) {
    const a = Math.random() * 6.283, s = Math.random() * 5 + 2.5;
    parts.push({x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 2.5, r: Math.random() * 3 + 2, c: colors[i % colors.length], rot: Math.random() * 6, life: 1, sq: Math.random() < .5});
  }
  bursts.push({parts, ring: {x, y, r: 4, a: 1}});
}
function drawBursts(dt) {
  ux.clearRect(0, 0, W, H);
  const k = dt / 16.7;
  bursts = bursts.filter(b => {
    let alive = false;
    if (b.ring.a > 0) {
      b.ring.r += 4.2 * k; b.ring.a -= .035 * k;
      ux.strokeStyle = `rgba(61,220,132,${Math.max(0, b.ring.a)})`; ux.lineWidth = 3;
      ux.beginPath(); ux.arc(b.ring.x, b.ring.y, b.ring.r, 0, 6.283); ux.stroke(); alive = true;
    }
    for (const p of b.parts) {
      if (p.life <= 0) continue;
      p.vy += .18 * k; p.x += p.vx * k; p.y += p.vy * k; p.life -= .016 * k; p.rot += .2 * k; alive = true;
      ux.save(); ux.globalAlpha = Math.max(0, p.life); ux.fillStyle = p.c; ux.translate(p.x, p.y); ux.rotate(p.rot);
      if (p.sq) ux.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); else {ux.beginPath(); ux.arc(0, 0, p.r, 0, 6.283); ux.fill();}
      ux.restore();
    }
    return alive;
  });
}

function loop(t) {
  const dt = Math.min(50, t - (tLast || t)); tLast = t;
  if (running) {
    drawBg(calm() ? 0 : dt, t);
    if (linkPairs.length) drawLinks(dt); else if (lx._dirty !== false) {lx.clearRect(0, 0, W, H); lx._dirty = false;}
    if (linkPairs.length) lx._dirty = true;
    if (bursts.length) drawBursts(dt); else if (ux._dirty !== false) {ux.clearRect(0, 0, W, H); ux._dirty = false;}
    if (bursts.length) ux._dirty = true;
  }
  requestAnimationFrame(loop);
}

export function initFx() {
  resize();
  let rt; addEventListener('resize', () => {clearTimeout(rt); rt = setTimeout(resize, 120);});
  addEventListener('scroll', () => measureBeams(), {passive: true});
  addEventListener('pointermove', e => {mouse.x = e.clientX / W; mouse.y = e.clientY / H;}, {passive: true});
  document.addEventListener('visibilitychange', () => {running = !document.hidden;});
  requestAnimationFrame(loop);
}
