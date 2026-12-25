'use strict';
// เอฟเฟกต์บนจอสู้: วาดเป็นเม็ดพิกเซลให้เข้ากับตัวละคร แต่ละธาตุมีท่าของตัวเอง และมีสถานะติดตัว เช่น ไฟลุก หรือพิษ
const DuFx = (() => {
  const C = {
    fire: ['#fff6c8', '#ffcf5a', '#ff8a2e', '#e0431c', '#7a2a1c'], ice: ['#ffffff', '#d6f4ff', '#8fd6f7', '#4b9bd0'], lightning: ['#ffffff', '#fff7b0', '#a9c8ff', '#6d8ff0'], thunder: ['#ffffff', '#cfe0ec', '#8fa9c0'],
    holy: ['#ffffff', '#fff3b0', '#ffd95e', '#e0a63a'], necro: ['#d9b6f2', '#8d5bbd', '#4c2a72', '#1f1230'], arcane: ['#ffeaff', '#e0a6ff', '#a168f2', '#6a3fc0'], poison: ['#eaffa0', '#b0dc4c', '#6fa52f', '#3f6a22'],
    nature: ['#e4fab4', '#93cc62', '#4f9440', '#7d5a2c'], heal: ['#ffffff', '#c9ffb8', '#6fdc78', '#38a85a'], slash: ['#ffffff', '#ffe9c8', '#ff7a5a', '#c8322b'], arrow: ['#ffffff', '#f0dcae', '#c9a25a'], bullet: ['#ffffff', '#ffe08a', '#ff9d3a', '#8a8078'], trap: ['#ffffff', '#d6dad2', '#9aa39c'],
  };
  let cv, g, W = 0, H = 0, parts = [], shapes = [], raf = 0, last = 0, beat = 0; const aura = { me: [], foe: [] };
  const R = (a, b) => a + Math.random() * (b - a), one = (a) => a[Math.random() * a.length | 0], calm = () => calmNow(), wait = (ms) => new Promise(r => setTimeout(r, ms));
  // พิกัดของตัวละครบนผืนวาด
  function at(side) {
    const el = $('#duel'), c = el && $(`.du-pic.${side} canvas`, el); if (!c) return null; const B = el.getBoundingClientRect(), r = c.getBoundingClientRect(), k = W / (B.width || 1);
    return { x: (r.left + r.width / 2 - B.left) * k, y: (r.top + r.height * .52 - B.top) * k, w: Math.max(12, r.width * k * .8), h: Math.max(16, r.height * k), foot: Math.min(H - 2, (r.bottom - B.top) * k) };
  }
  function fit() {
    const el = $('#duel'); if (!el || el.classList.contains('hidden') || !el.clientHeight) return false; if (!cv || cv.parentNode !== el) { cv = document.createElement('canvas'); cv.className = 'du-fx'; cv.setAttribute('aria-hidden', 'true'); el.append(cv); g = cv.getContext('2d'); W = 0; }
    const px = Math.max(2, Math.round(el.clientHeight / 190)), w = Math.ceil(el.clientWidth / px), h = Math.ceil(el.clientHeight / px); if (w !== W || h !== H) { W = cv.width = w; H = cv.height = h; } return true;
  }
  const go = () => { if (!raf && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(loop); } };
  const add = (n, f) => { for (let i = 0; i < n && parts.length < 800; i++) parts.push({ t: 0, life: .6, vx: 0, vy: 0, ay: 0, s: 1, k: '', ...f(i) }); go(); };
  const shape = (dur, fn, delay = 0) => { shapes.push({ t0: performance.now() + delay, dur, fn }); go(); };
  const px = (x, y, s, c) => { g.fillStyle = c; g.fillRect(Math.round(x - s / 2), Math.round(y - s / 2), Math.max(1, Math.round(s)), Math.max(1, Math.round(s))); };
  function line(x0, y0, x1, y1, c, s = 1) { const n = Math.max(1, Math.hypot(x1 - x0, y1 - y0) / Math.max(1, s * .7) | 0); for (let i = 0; i <= n; i++) px(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, s, c); }
  function loop(t) {
    raf = 0; if (!fit()) { parts = []; shapes = []; return; } const dt = Math.min(.05, (t - last) / 1000); last = t; g.clearRect(0, 0, W, H); g.globalAlpha = 1;
    shapes = shapes.filter(s => t < s.t0 + s.dur); for (const s of shapes) if (t >= s.t0) { g.save(); s.fn((t - s.t0) / s.dur, t); g.restore(); }
    parts = parts.filter(p => (p.t += dt) < p.life);
    for (const p of parts) {
      p.vy += p.ay * dt; p.x += p.vx * dt; p.y += p.vy * dt; const q = p.t / p.life, c = p.c[Math.min(p.c.length - 1, q * p.c.length | 0)], s = p.s * (p.grow ? 1 + q * p.grow : q > .6 ? 1 - (q - .6) * 1.6 : 1); g.globalAlpha = p.a ? p.a * (1 - q) : 1;
      if (p.k === 'plus') { px(p.x, p.y, 1, c); px(p.x - 1, p.y, 1, c); px(p.x + 1, p.y, 1, c); px(p.x, p.y - 1, 1, c); px(p.x, p.y + 1, 1, c); } else if (p.k === 'star') { const f = (p.t * 12 | 0) % 2; px(p.x, p.y, 1, c); if (f) { px(p.x - 1, p.y, 1, c); px(p.x + 1, p.y, 1, c); px(p.x, p.y - 1, 1, c); px(p.x, p.y + 1, 1, c); } }
      else if (p.k === 'bub') { const r = Math.max(1, Math.round(s)); for (const [a, b] of [[0, -r], [0, r], [-r, 0], [r, 0]]) px(p.x + a, p.y + b, 1, c); if (r > 1) for (const [a, b] of [[-1, -1], [1, 1], [-1, 1], [1, -1]]) px(p.x + a * (r - 1), p.y + b * (r - 1), 1, c); }
      else if (p.k === 'leaf') { const f = Math.sin(p.t * 9 + p.x); px(p.x + f * 2, p.y, 2, c); px(p.x + f * 2 + (f > 0 ? 1 : -1), p.y - 1, 1, c); } else px(p.x, p.y, s, c);
    }
    g.globalAlpha = 1; if (!calm() && t > beat) { beat = t + 70; for (const s of ['me', 'foe']) if (aura[s].length) { const b = at(s); if (b) for (const k of aura[s]) AURA[k]?.(b, t); } }
    if (parts.length || shapes.length || (!calm() && (aura.me.length || aura.foe.length))) raf = requestAnimationFrame(loop); else g.clearRect(0, 0, W, H);
  }
  // สถานะที่ติดตัวอยู่ ขยับเบา ๆ ตลอดจนกว่าจะหาย
  const AURA = {
    burn: (b) => add(6, () => ({ x: b.x + R(-.5, .5) * b.w, y: b.foot - R(0, b.h * .5), vy: R(-42, -18), life: R(.35, .85), c: C.fire, s: R(1, 4) })),
    poison: (b) => Math.random() < .5 && add(1, () => ({ x: b.x + R(-.45, .45) * b.w, y: b.foot - R(b.h * .2, b.h * .8), vy: R(-16, -8), life: R(.6, 1.1), c: C.poison, s: R(1, 3), k: 'bub' })),
    ice: (b) => Math.random() < .5 && add(1, () => ({ x: b.x + R(-.5, .5) * b.w, y: b.foot - R(b.h * .1, b.h * .9), vy: R(4, 12), life: R(.6, 1.1), c: C.ice, k: 'star' })),
    stun: (b, t) => { for (let i = 0; i < 3; i++) { const a = t / 260 + i * 2.1; add(1, () => ({ x: b.x + Math.cos(a) * b.w * .42, y: b.foot - b.h * .97 + Math.sin(a) * 3, life: .1, c: C.lightning.slice(1, 2), k: 'plus' })); } },
    bless: (b) => Math.random() < .45 && add(1, () => ({ x: b.x + R(-.5, .5) * b.w, y: b.foot - R(0, b.h * .4), vy: R(-22, -12), life: R(.6, 1), c: C.holy, k: 'star' })),
    root: (b) => Math.random() < .3 && add(1, () => ({ x: b.x + R(-.5, .5) * b.w, y: b.foot - R(0, 6), vy: R(-8, -3), life: .7, c: C.nature, k: 'leaf' })),
  };
  const KIND = [[/Burning/, 'burn'], [/Poisoned/, 'poison'], [/Slowed|Frozen/, 'ice'], [/Stunned|Paralyzed/, 'stun'], [/Blessed|Shielded/, 'bless'], [/Restrained|Grappled/, 'root']];
  function setAura(side, list) {
    const l = KIND.filter(([re]) => (list || []).some(s => re.test(s))).map(k => k[1]), el = $(`#duel .du-pic.${side}`); if (el) for (const k of ['burn', 'poison', 'ice']) el.classList.toggle('s-' + k, l.includes(k)); if (el) el.classList.toggle('s-stone', (list || []).some(s => /Petrified/.test(s)));
    aura[side] = l; if (l.length && !calm()) go();
  }
  // ---------- ชิ้นส่วนที่ใช้ร่วมกัน
  const tint = (c, a, dur = 260) => shape(dur, (p) => { g.globalAlpha = a * (1 - p); g.fillStyle = c; g.fillRect(0, 0, W, H); });
  const burst = (b, n, c, o = {}) => add(n, () => { const an = R(0, 6.283), v = R(.25, 1) * (o.v || 80); return { x: b.x, y: b.y, vx: Math.cos(an) * v, vy: Math.sin(an) * v * .85, ay: o.ay ?? 60, life: R(.3, o.life || .7), c, s: R(1, o.s || 3), k: o.k || '' }; });
  const ring = (b, c, r, dur = 420, delay = 0, w = 2) => shape(dur, (p) => { const q = r * (1 - (1 - p) ** 2), n = Math.max(12, q * 5 | 0); g.globalAlpha = 1 - p; for (let i = 0; i < n; i++) px(b.x + Math.cos(i / n * 6.283) * q, b.y + Math.sin(i / n * 6.283) * q * .7, w, c); }, delay);
  function fly(a, b, dur, draw, lift = 0) { shape(dur, (p) => draw(a.x + (b.x - a.x) * p, a.y + (b.y - a.y) * p - Math.sin(p * Math.PI) * lift, p)); return wait(dur); }
  const orb = (c, r = 4) => (x, y) => { px(x, y, r * 2 + 2, c[2]); px(x, y, r * 2 - 1, c[1]); px(x, y, r, c[0]); add(3, () => ({ x: x + R(-2, 2), y: y + R(-2, 2), vx: R(-12, 12), vy: R(-14, 10), life: R(.2, .45), c, s: R(1, 3) })); };
  const quake = () => { const el = $('#duel'); if (!el || calm()) return; el.classList.remove('quake'); void el.offsetWidth; el.classList.add('quake'); setTimeout(() => el.classList.remove('quake'), 420); };
  const repeat = (n, gap, fn) => { for (let i = 0; i < n; i++) setTimeout(fn, i * gap, i); };
  function bolt(x0, y0, x1, y1, c, dur = 300) { const mk = () => { const n = 9, l = [[x0, y0]]; for (let i = 1; i < n; i++) l.push([x0 + (x1 - x0) * i / n + R(-9, 9), y0 + (y1 - y0) * i / n + R(-4, 4)]); l.push([x1, y1]); return l; }; let l = mk(), k = -1; shape(dur, (p) => { const f = p * 5 | 0; if (f !== k) { k = f; l = mk(); } if (f % 2 && p < .8) return; for (const [w, i] of [[4, 2], [2, 0]]) for (let j = 1; j < l.length; j++) line(l[j - 1][0], l[j - 1][1], l[j][0], l[j][1], c[i], w); }); }
  // ---------- ท่าของแต่ละธาตุ: รอจนถึงจังหวะที่โดน แล้วส่วนที่เหลือเล่นต่อเอง
  // เปลวไฟเป็นลิ้น ๆ ลุกจากเท้า
  const flame = (b, ms, k) => {
    const N = 9, T = Array.from({ length: N }, (_, i) => ({ x: b.x + (i - 4) * b.w * .15, h: b.h * R(.6, 1.1) * (1 - Math.abs(i - 4) * .13) * k, w: b.w * R(.2, .32), f: R(0, 9) }));
    shape(ms, (p) => {
      const q = Math.min(1, p * 6) * (p > .7 ? (1 - p) / .3 : 1), t = performance.now() / 70;
      [[1, 3], [.78, 2], [.52, 1], [.28, 0]].forEach(([n, c]) => { g.fillStyle = C.fire[c]; for (const s of T) { const hh = s.h * q * n * (.82 + .18 * Math.sin(t + s.f)); for (let y = 0; y < hh; y++) { const u = y / hh, w = s.w * n * (1 - u) ** .7; g.fillRect(Math.round(s.x + Math.sin(t * .8 + s.f + y * .22) * 2.2 * u - w / 2), Math.round(b.foot - y), Math.max(1, Math.round(w)), 1); } } });
    });
  };
  // ควันพิษหรือเงามืดพองขึ้นมาคลุมตัว
  const puff = (b, ms, cols) => {
    const T = Array.from({ length: 11 }, (_, i) => ({ x: b.x + R(-.5, .5) * b.w, y: b.foot - R(.05, .8) * b.h, r: b.w * R(.14, .3), c: cols[i % cols.length], d: R(0, .25), v: R(4, 12) }));
    shape(ms, (p) => { for (const s of T) { const u = (p - s.d) / (1 - s.d); if (u <= 0) continue; g.globalAlpha = .62 * (u > .6 ? (1 - u) / .4 : 1); g.fillStyle = s.c; g.beginPath(); g.arc(Math.round(s.x), Math.round(s.y - s.v * u), s.r * Math.min(1, u * 4 + .2), 0, 7); g.fill(); } g.globalAlpha = 1; });
  };
  // วงเวทหมุนรอบตัว
  const sigil = (b, ms, cols) => shape(ms, (p) => {
    const q = Math.min(1, p * 5), r = b.h * .5 * q, t = p * 5; g.globalAlpha = p > .65 ? (1 - p) / .35 : 1; g.lineWidth = 1; for (const [k, c] of [[1, cols[1] || cols[0]], [.72, cols[2] || cols[0]]]) { g.strokeStyle = c; g.beginPath(); g.arc(b.x, b.y, r * k, 0, 7); g.stroke(); }
    g.strokeStyle = cols[0]; for (const o of [0, Math.PI / 3]) { g.beginPath(); for (let i = 0; i < 4; i++) { const a = t + o + i * Math.PI * 2 / 3; g[i ? 'lineTo' : 'moveTo'](b.x + Math.cos(a) * r, b.y + Math.sin(a) * r); } g.stroke(); } g.globalAlpha = 1;
  });
  const CAST = {
    async fire(a, b, o) { await fly(a, b, 340, orb(C.fire, 5)); if (!o.ok) return; flame(b, 1150, o.crit ? 1.3 : 1); tint('#ff8a2e', .3); burst(b, o.crit ? 70 : 46, C.fire, { v: 95, ay: -40, life: .8, s: 4 }); repeat(10, 70, () => add(9, () => ({ x: b.x + R(-.55, .55) * b.w, y: b.foot - R(0, b.h * .2), vx: R(-5, 5), vy: R(-95, -40), life: R(.3, .75), c: C.fire, s: R(1, 4) }))); repeat(5, 130, () => add(3, () => ({ x: b.x + R(-.3, .3) * b.w, y: b.y - b.h * .3, vy: R(-26, -14), life: 1.1, c: ['#5b5048', '#3a332f'], s: 3, grow: 1.4, a: .6 }))); },
    async ice(a, b, o) { repeat(3, 60, (i) => fly({ x: a.x, y: a.y + (i - 1) * 7 }, { x: b.x, y: b.y + (i - 1) * 9 }, 260, (x, y) => { line(x - 5, y + 2, x + 5, y - 2, C.ice[2], 3); line(x - 3, y + 1, x + 4, y - 1, C.ice[0], 1); })); await wait(360); if (!o.ok) return; tint('#bfe9ff', .3); burst(b, 34, C.ice, { v: 80, k: 'star', life: .8 });
      const sp = Array.from({ length: 7 }, (_, i) => ({ x: b.x + (i - 3) * b.w * .19, h: b.h * R(.35, .75) * (1 - Math.abs(i - 3) * .13), w: R(5, 9), l: (i - 3) * 1.6 })); shape(1100, (p) => { const q = Math.min(1, p * 7), f = p > .75 ? (1 - p) * 4 : 1; g.globalAlpha = f; for (const s of sp) { const hh = s.h * q; for (let y = 0; y < hh; y++) { const w = s.w * (1 - y / hh); g.fillStyle = C.ice[2]; g.fillRect(Math.round(s.x + s.l * y / hh * 2 - w / 2), Math.round(b.foot - y), Math.ceil(w), 1); g.fillStyle = C.ice[0]; g.fillRect(Math.round(s.x + s.l * y / hh * 2 - w / 2), Math.round(b.foot - y), Math.max(1, w * .3 | 0), 1); } } }); },
    async lightning(a, b, o) { add(16, () => ({ x: a.x + R(-8, 8), y: a.y + R(-10, 10), vy: R(-30, 30), life: .25, c: C.lightning, k: 'star' })); await wait(150); const x = o.ok ? b.x : b.x + b.w; bolt(x + R(-20, 20), 0, x, b.foot, C.lightning, 420); tint('#ffffff', .5, 180); setTimeout(() => tint('#dfe9ff', .3, 160), 190); if (o.ok) { quake(); burst({ x, y: b.foot - 3 }, 40, C.lightning, { v: 110, k: 'star' }); } },
    async thunder(a, b, o) { ring(a, C.thunder[1], 26, 300); for (let i = 0; i < 3; i++) shape(300, (p) => { const x = a.x + (b.x - a.x) * p, y = a.y + (b.y - a.y) * p; g.globalAlpha = 1 - p * .5; for (let k = -6; k <= 6; k++) px(x + Math.cos(k / 6) * 5 * (b.x > a.x ? 1 : -1), y + k * (1.2 + p * 2), 2, C.thunder[1]); }, i * 70); await wait(300); if (!o.ok) return; quake(); ring(b, C.thunder[0], b.w * 1.5, 420, 0, 3); ring(b, C.thunder[1], b.w * 1.1, 420, 90, 2); burst(b, 26, C.thunder, { v: 100 }); },
    async holy(a, b, o) { add(18, () => ({ x: a.x + R(-9, 9), y: a.y + R(-6, 10), vy: R(-50, -20), life: .4, c: C.holy, k: 'star' })); await wait(230); const w = b.w * (o.ok ? 1 : .4), x = o.ok ? b.x : b.x + b.w; shape(780, (p) => { const q = p < .18 ? p / .18 : 1, f = p > .5 ? (1 - p) * 2 : 1; for (const [k, c, al] of [[1, C.holy[2], .3], [.66, C.holy[1], .45], [.3, C.holy[0], .75]]) { g.globalAlpha = al * f; g.fillStyle = c; g.fillRect(Math.round(x - w * k / 2), 0, Math.round(w * k), Math.round(b.foot * q)); } }); if (o.ok) { tint('#fff3b0', .25, 340); repeat(6, 80, () => add(6, () => ({ x: b.x + R(-.6, .6) * b.w, y: b.foot - R(0, b.h), vy: R(-46, -18), life: R(.5, .9), c: C.holy, k: 'star' }))); } },
    async necro(a, b, o) { const pt = o.ok ? b : { ...b, x: b.x + b.w }; shape(620, (p) => { g.globalAlpha = .34 * Math.sin(p * Math.PI); g.fillStyle = '#1f1230'; g.fillRect(0, 0, W, H); }); add(44, () => { const an = R(0, 6.283), r = R(b.w * .9, b.w * 1.7); return { x: pt.x + Math.cos(an) * r, y: pt.y + Math.sin(an) * r * .8, vx: -Math.cos(an) * r * 2.6, vy: -Math.sin(an) * r * 2.1, life: .36, c: C.necro, s: R(2, 4) }; }); await wait(350); if (!o.ok) return; puff(b, 1000, ['#241433', '#4a2a6b', '#8a5cc0']); ring(b, C.necro[1], b.w, 460, 0, 3); burst(b, 40, C.necro, { v: 70, ay: -50, life: .9, s: 4 }); },
    async arcane(a, b, o) { repeat(3, 80, (i) => fly(a, b, 300, orb(C.arcane, 3), (i - 1) * 26)); await wait(320); if (!o.ok) return; sigil(b, 800, C.arcane); ring(b, C.arcane[1], b.w * .9, 420); repeat(3, 80, () => burst(b, 18, C.arcane, { v: 85, ay: 0, k: 'star' })); },
    async poison(a, b, o) { await fly(a, b, 380, orb(C.poison, 4), 34); if (!o.ok) return; puff(b, 1300, ['#3f6d1f', '#6fa52c', '#a9d84a']); tint('#8fbf3a', .16, 420); burst(b, 26, C.poison, { v: 60, ay: 120 }); repeat(8, 90, () => add(4, () => ({ x: b.x + R(-.6, .6) * b.w, y: b.foot - R(0, b.h * .6), vy: R(-26, -10), life: R(.6, 1.1), c: C.poison, s: R(1, 4), k: 'bub' }))); },
    async nature(a, b, o) { repeat(6, 45, () => add(4, () => ({ x: a.x, y: a.y + R(-10, 10), vx: (b.x - a.x) * 2.6 + R(-20, 20), vy: (b.y - a.y) * 2.6 + R(-30, 30), life: .4, c: C.nature, k: 'leaf' }))); await wait(330); if (!o.ok) return; shape(900, (p) => { const q = Math.min(1, p * 4), f = p > .75 ? (1 - p) * 4 : 1; g.globalAlpha = f; for (let v = -1; v <= 1; v++) for (let y = 0; y < b.h * .8 * q; y += 1) { const x = b.x + v * b.w * .32 + Math.sin(y / 6 + v * 2) * 5; px(x, b.foot - y, 3, C.nature[2]); if (y % 9 === 0) px(x + 3, b.foot - y, 3, C.nature[1]); } }); burst(b, 24, C.nature, { v: 60, k: 'leaf', ay: 40, life: .9 }); },
    async slash(a, b, o) { const cut = (dir, d) => shape(230, (p) => { const L = b.h * .62, x0 = b.x + L * .7 * dir, y0 = b.y - L * .8, x1 = b.x - L * .7 * dir, y1 = b.y + L * .7, e = Math.min(1, p * 2.2), s = Math.max(0, p * 2.2 - 1.1); for (let i = s; i < e; i += .02) { const w = Math.sin(i * Math.PI) * 6 + 1, k = Math.sin(i * Math.PI) * 7 * dir; px(x0 + (x1 - x0) * i + k, y0 + (y1 - y0) * i + 2, w + 2, C.slash[2]); px(x0 + (x1 - x0) * i + k, y0 + (y1 - y0) * i, w, C.slash[0]); } }, d); if (!o.ok) { shape(200, (p) => { g.globalAlpha = .5; const x = b.x + b.w * .8; for (let i = 0; i < 1; i += .04) if (Math.abs(i - p) < .3) px(x - i * 10, b.y - b.h * .4 + i * b.h * .8, 2, C.slash[1]); }); return; } cut(1, 0); if (o.crit) { cut(-1, 110); quake(); } await wait(70); burst(b, o.crit ? 34 : 18, C.slash, { v: o.crit ? 110 : 80, ay: 160 }); },
    async arrow(a, b, o) { const t = o.ok ? b : { x: b.x + (b.x > a.x ? 60 : -60), y: b.y - 26 }, d = Math.hypot(t.x - a.x, t.y - a.y) || 1, ux = (t.x - a.x) / d, uy = (t.y - a.y) / d; await fly(a, t, 260, (x, y) => { line(x - ux * 16, y - uy * 16, x, y, C.arrow[2], 2); line(x, y, x + ux * 5, y + uy * 5, C.arrow[0], 3); px(x - ux * 16, y - uy * 16, 4, '#c75a45'); }); if (o.ok) burst(b, 18, C.arrow, { v: 70, ay: 140, s: 2 }); },
    async bullet(a, b, o) { burst({ x: a.x + (b.x > a.x ? 14 : -14), y: a.y }, 14, C.bullet, { v: 60, life: .2, ay: 0, s: 4 }); const t = o.ok ? b : { x: b.x + (b.x > a.x ? 60 : -60), y: b.y - 20 }; await fly(a, t, 130, (x, y) => line(x - (t.x - a.x) * .1, y - (t.y - a.y) * .1, x, y, C.bullet[1], 2)); if (o.ok) burst(b, 24, C.bullet, { v: 100, ay: 120, s: 2 }); },
    async heal(a, b) { ring({ x: b.x, y: b.foot - 3 }, C.heal[2], b.w * .8, 600); repeat(7, 80, () => add(4, () => ({ x: b.x + R(-.6, .6) * b.w, y: b.foot - R(0, b.h * .6), vy: R(-40, -18), life: R(.6, 1), c: C.heal, k: 'plus' }))); await wait(200); },
    async trap(a, b) { shape(520, (p) => { const q = Math.min(1, p * 5); g.globalAlpha = p > .7 ? (1 - p) / .3 : 1; for (let i = -2; i <= 2; i++) for (let y = 0; y < b.h * .4 * q; y++) px(b.x + i * b.w * .22, b.foot - y, 5 * (1 - y / (b.h * .4)) + 1, C.trap[1]); }); burst(b, 18, C.slash, { v: 70 }); },
  };
  const MELEE = new Set(['slash', 'trap', 'heal']);
  /** เล่นท่าของธาตุ from/to เป็นฝั่ง 'me' หรือ 'foe' คืนค่าเมื่อถึงจังหวะที่โดน */
  async function cast(style, from, to, o = {}) {
    if (!fit() || document.hidden) return; const a = at(from), b = at(to), k = CAST[style] ? style : 'arcane'; if (!a || !b) return;
    if (calm()) { if (o.ok) { tint((C[k] || C.slash)[2], .18, 200); ring(b, C[k][1], b.w * .7, 260); } return wait(60); }
    return CAST[k](a, o.ok ? b : { ...b, x: b.x + (b.x > a.x ? 1 : -1) * b.w * .9, y: b.y - b.h * .2 }, o);
  }
  return { cast, setAura, far: (s) => !!CAST[s] && !MELEE.has(s), stop() { parts = []; shapes = []; aura.me = []; aura.foe = []; if (g) g.clearRect(0, 0, W, H); } };
})();
