// วาดรูปแมพจำลองที่รู้เฉลยทุกช่อง ใช้วัดว่าเกมหากำแพงจากรูปได้แม่นแค่ไหน
// มี 3 พวก: ดันเจี้ยนกำแพงหนา, บ้านกำแพงบาง, กลางแจ้งที่ไม่มีกำแพง แต่ละใบสุ่มสี พื้นผิว แสงเงา เฟอร์นิเจอร์ และเส้นตาราง
const Grid = require('../public/grid.js');
const PAL = {
  void: [[12, 12, 14], [38, 36, 40], [58, 52, 48], [28, 30, 38], [70, 66, 62]],
  stone: [[150, 144, 134], [122, 118, 112], [176, 166, 146], [104, 108, 112], [196, 184, 158]],
  wood: [[146, 100, 62], [170, 122, 78], [120, 82, 54]], wall: [[48, 38, 32], [22, 22, 24], [84, 80, 78], [62, 44, 30]], grass: [[96, 128, 70], [116, 140, 82], [78, 108, 62]], door: [[150, 88, 40], [176, 112, 52], [132, 70, 34]], paper: [[238, 230, 210], [250, 250, 250]],
};
function canvas(w, h) { return { w, h, d: new Float32Array(w * h * 3) }; }
function px(c, x, y, col, a = 1) { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= c.w || y >= c.h) return; const i = (y * c.w + x) * 3; for (let k = 0; k < 3; k++) c.d[i + k] += (col[k] - c.d[i + k]) * a; }
function box(c, x, y, w, h, col, a = 1) { for (let j = Math.round(y); j < Math.round(y + h); j++) for (let i = Math.round(x); i < Math.round(x + w); i++) px(c, i, j, col, a); }
function disc(c, x, y, r, col, a = 1) { for (let j = Math.floor(y - r); j <= y + r; j++) for (let i = Math.floor(x - r); i <= x + r; i++) if (Math.hypot(i - x, j - y) <= r) px(c, i, j, col, a); }
const mul = (col, k) => col.map(v => v * k);
function finish(c, R, o) {      // แสงเงา สัญญาณรบกวน แล้วแปลงเป็น RGBA
  const L = Array.from({ length: 5 }, () => [R() * c.w, R() * c.h, (.25 + R() * .5) * c.w, (R() - .5) * o.shade]), out = new Uint8ClampedArray(c.w * c.h * 4);
  for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) { let k = 1; for (const [lx, ly, r, a] of L) k += a * Math.exp(-((x - lx) ** 2 + (y - ly) ** 2) / (r * r)); const n = (R() - .5) * o.noise, i = y * c.w + x; for (let q = 0; q < 3; q++) out[i * 4 + q] = c.d[i * 3 + q] * k + n; out[i * 4 + 3] = 255; }
  return out;
}
function floor(c, x, y, S, col, R, kind) {
  if (kind === 'wood') { for (let i = 0; i < 4; i++) { const m = mul(col, .86 + R() * .26); box(c, x, y + i * S / 4, S, S / 4, m); box(c, x, y + i * S / 4, S, 1, mul(col, .62), .7); } return; }
  if (kind === 'tile') { box(c, x, y, S, S, mul(col, .92 + R() * .16)); box(c, x, y, S, 1, mul(col, .7), .5); box(c, x, y, 1, S, mul(col, .7), .5); return; }
  box(c, x, y, S, S, mul(col, .95 + R() * .1)); for (let i = 0; i < 5; i++) disc(c, x + R() * S, y + R() * S, S * (.04 + R() * .1), mul(col, .78 + R() * .4), .5);
}
function furniture(c, X, Y, S, R) {
  const k = R(); if (k < .3) { box(c, X + S * .12, Y + S * .18, S * (R() < .4 ? 1.7 : .76), S * .62, [112, 72, 40]); box(c, X + S * .18, Y + S * .24, S * .6, S * .5, [142, 96, 58]); } else if (k < .55) disc(c, X + S / 2, Y + S / 2, S * .33, [96, 62, 36]); else if (k < .7) box(c, X + S * .05, Y + S * .05, S * .9, S * .9, [138, 44, 40], .8);
  else if (k < .85) { box(c, X + S * .1, Y + S * .06, S * .8, S * .24, [74, 46, 26]); } else disc(c, X + S * .5, Y + S * .5, S * .24, [168, 168, 160]);
}
const gridLines = (c, W, H, S, R, o) => { if (!o.grid) return; const col = R() < .75 ? [0, 0, 0] : [255, 255, 255], a = .18 + R() * .35; for (let x = 0; x <= W; x++) box(c, x * S, 0, 1, c.h, col, a); for (let y = 0; y <= H; y++) box(c, 0, y * S, c.w, 1, col, a); };

function dungeon(seed, o = {}) {
  const R = Grid.rng(seed * 7919 + 1), pick = (l) => l[Math.floor(R() * l.length)], theme = pick(['dungeon', 'temple', 'dungeon', 'cave']), m = Grid.generate(theme, 26, 20, seed), S = o.S || 28 + Math.floor(R() * 12), c = canvas(m.w * S, m.h * S);
  const vo = pick(PAL.void); let st = pick(PAL.stone); if (st[0] < vo[0] * 1.9) st = PAL.stone[4]; const kind = pick(['tile', 'rough', 'wood']), door = pick(PAL.door), T = (x, y) => Grid.at(m, x, y) ?? '#';
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const t = T(x, y), X = x * S, Y = y * S; if (t === '#') { box(c, X, Y, S, S, mul(vo, .94 + R() * .12)); if (R() < .5) disc(c, X + R() * S, Y + R() * S, S * .12, mul(vo, 1.35), .6); continue; }
    floor(c, X, Y, S, st, R, kind); if ('+X/'.includes(t)) { const v = T(x, y - 1) === '#'; if (v) box(c, X + S * .34, Y, S * .3, S, door); else box(c, X, Y + S * .34, S, S * .3, door); } else if (t !== '.' && R() < .8) furniture(c, X, Y, S, R);
  }
  const edge = mul(vo, 1.7); for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (T(x, y) === '#') { if (T(x, y + 1) !== '#') { box(c, x * S, (y + 1) * S - S * .16, S, S * .16, edge); box(c, x * S, (y + 1) * S, S, S * .18, [0, 0, 0], .35); } if (T(x + 1, y) !== '#') box(c, (x + 1) * S, y * S, S * .12, S, [0, 0, 0], .25); }
  gridLines(c, m.w, m.h, S, R, { grid: o.grid ?? R() < .7 });
  const cells = [...m.cells].map(t => t === '#' ? '#' : '+X/'.includes(t) ? '+' : '.').join(''); return { kind: 'dungeon', w: m.w, h: m.h, S, iw: c.w, ih: c.h, d: finish(c, R, { shade: .5, noise: 14 }), cells, walls: null };
}
function house(seed, o = {}) {      // แบ่งบ้านเป็นห้องด้วยกำแพงบาง แล้วเจาะประตูให้ทุกห้องถึงกัน
  const R = Grid.rng(seed * 104729 + 3), pick = (l) => l[Math.floor(R() * l.length)], W = 24, H = 18, S = o.S || 30 + Math.floor(R() * 12), m = { w: W, h: H, cells: '.'.repeat(W * H), walls: '0'.repeat(W * H) }, c = canvas(W * S, H * S);
  const x0 = 2 + Math.floor(R() * 3), y0 = 2 + Math.floor(R() * 2), x1 = W - 2 - Math.floor(R() * 3), y1 = H - 2 - Math.floor(R() * 2), set = (x, y, s, v) => { m.walls = Grid.setEdge(m, x, y, s, v); };
  const rooms = []; (function split(a, b, w, h, d) { const canV = w >= 7, canH = h >= 7; if (d && (canV || canH) && (d > 2 || R() < .8)) { if (canV && (!canH || w > h)) { const k = 3 + Math.floor(R() * (w - 5)); split(a, b, k, h, d - 1); split(a + k, b, w - k, h, d - 1); } else { const k = 3 + Math.floor(R() * (h - 5)); split(a, b, w, k, d - 1); split(a, b + k, w, h - k, d - 1); } } else rooms.push([a, b, w, h]); })(x0, y0, x1 - x0, y1 - y0, 4);
  const id = new Int16Array(W * H).fill(-1); rooms.forEach(([a, b, w, h], i) => { for (let y = b; y < b + h; y++) for (let x = a; x < a + w; x++) id[y * W + x] = i; });
  const links = new Map(); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (const [s, X, Y] of [['r', x + 1, y], ['b', x, y + 1]]) { if (X >= W || Y >= H) continue; const a = id[y * W + x], b = id[Y * W + X]; if (a === b) continue; set(x, y, s, 1); const k = Math.min(a, b) + ',' + Math.max(a, b); (links.get(k) || links.set(k, []).get(k)).push([x, y, s]); }
  const group = [...Array(rooms.length + 1).keys()], find = (a) => group[a] === a ? a : (group[a] = find(group[a])); let gaps = 0;
  for (const [k, list] of [...links].sort(() => R() - .5)) { const [a, b] = k.split(',').map(v => +v + 1), e = list[Math.floor(R() * list.length)], end = list.length < 3; if (end || (find(a) === find(b) && R() < .75)) continue; group[find(a)] = find(b); const mid = list.slice(1, -1), q = mid[Math.floor(R() * mid.length)]; const open = R() < .3; if (open) gaps++; set(q[0], q[1], q[2], open ? 0 : 2); }
  const wall = pick(PAL.wall), th = .13 + R() * .16, door = pick(PAL.door), out = R() < .65 ? 'grass' : 'paper', oc = pick(PAL[out]), kinds = rooms.map(() => { const k = pick(['wood', 'wood', 'tile', 'rough']); return [k, k === 'wood' ? pick(PAL.wood) : pick(PAL.stone)]; });
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = id[y * W + x]; if (i < 0) { if (out === 'grass') { box(c, x * S, y * S, S, S, mul(oc, .95 + R() * .1)); for (let k = 0; k < 8; k++) disc(c, x * S + R() * S, y * S + R() * S, S * .06, mul(oc, .75 + R() * .5), .6); } else box(c, x * S, y * S, S, S, oc); } else floor(c, x * S, y * S, S, kinds[i][1], R, kinds[i][0]); }
  gridLines(c, W, H, S, R, { grid: o.grid ?? R() < .7 });
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (id[y * W + x] >= 0 && R() < .22) furniture(c, x * S, y * S, S, R);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (const s of ['r', 'b']) { const v = Grid.edge(m, x, y, s); if (!v) continue; const t = th * S, e = t * .5, dt = v === 2 ? t * .75 : t, col = v === 2 ? door : mul(wall, .95 + R() * .1); if (v === 1) box(c, s === 'r' ? (x + 1) * S + t / 2 : x * S, s === 'r' ? y * S : (y + 1) * S + t / 2, s === 'r' ? S * .1 : S, s === 'r' ? S : S * .1, [0, 0, 0], .28); if (s === 'r') box(c, (x + 1) * S - dt / 2, y * S - (v === 1 ? e : 0), dt, S + (v === 1 ? t : 0), col); else box(c, x * S - (v === 1 ? e : 0), (y + 1) * S - dt / 2, S + (v === 1 ? t : 0), dt, col); }
  return { kind: 'house', w: W, h: H, S, iw: c.w, ih: c.h, d: finish(c, R, { shade: .4, noise: 14 }), cells: m.cells, walls: m.walls, gaps };
}
function cabin(seed, o = {}) {      // บ้านผนังหนาเต็มช่อง ตั้งอยู่กลางสนามหญ้าหรือกระดาษเปล่า
  const R = Grid.rng(seed * 32452843 + 9), pick = (l) => l[Math.floor(R() * l.length)], W = 26, H = 18, S = o.S || 28 + Math.floor(R() * 12), c = canvas(W * S, H * S), g = Array(W * H).fill(' '), x0 = 3 + Math.floor(R() * 3), y0 = 2 + Math.floor(R() * 2), x1 = W - 4 - Math.floor(R() * 3), y1 = H - 3 - Math.floor(R() * 2), at = (x, y) => g[y * W + x], put = (x, y, v) => { g[y * W + x] = v; };
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, x === x0 || x === x1 || y === y0 || y === y1 ? '#' : '.');
  (function split(a, b, e, f, d) { if (!d) return; if (e - a > f - b && e - a >= 7) { const k = a + 3 + Math.floor(R() * (e - a - 5)); if (at(k, b - 1) !== '#' || at(k, f + 1) !== '#') return; for (let y = b; y <= f; y++) put(k, y, '#'); put(k, b + Math.floor(R() * (f - b + 1)), R() < .7 ? '+' : '.'); split(a, b, k - 1, f, d - 1); split(k + 1, b, e, f, d - 1); } else if (f - b >= 7) { const k = b + 3 + Math.floor(R() * (f - b - 5)); if (at(a - 1, k) !== '#' || at(e + 1, k) !== '#') return; for (let x = a; x <= e; x++) put(x, k, '#'); put(a + Math.floor(R() * (e - a + 1)), k, R() < .7 ? '+' : '.'); split(a, b, e, k - 1, d - 1); split(a, k + 1, e, f, d - 1); } })(x0 + 1, y0 + 1, x1 - 1, y1 - 1, 3);
  put(x0 + 2 + Math.floor(R() * (x1 - x0 - 4)), y1, '+');
  const wall = pick(PAL.wall), door = pick(PAL.door), out = R() < .75 ? 'grass' : 'paper', oc = pick(PAL[out]), kind = pick(['wood', 'wood', 'tile', 'rough']), fl = kind === 'wood' ? pick(PAL.wood) : pick(PAL.stone);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const t = at(x, y), X = x * S, Y = y * S; if (t === ' ') { box(c, X, Y, S, S, out === 'grass' ? mul(oc, .95 + R() * .1) : oc); if (out === 'grass') for (let k = 0; k < 8; k++) disc(c, X + R() * S, Y + R() * S, S * .06, mul(oc, .75 + R() * .5), .6); } else if (t === '#') { box(c, X, Y, S, S, mul(wall, .92 + R() * .16)); if (R() < .5) box(c, X, Y + S * .5, S, 1, mul(wall, .7), .6); } else { floor(c, X, Y, S, fl, R, kind); if (t === '+') { if (at(x, y - 1) === '#') box(c, X + S * .32, Y, S * .34, S, door); else box(c, X, Y + S * .32, S, S * .34, door); } } }
  if (out === 'grass') for (let i = 0; i < 9; i++) { const x = R() * c.w, y = R() * c.h, r = S * (.5 + R() * .6), cx = x / S, cy = y / S; if (cx > x0 - 1.5 && cx < x1 + 2.5 && cy > y0 - 1.5 && cy < y1 + 2.5) continue; disc(c, x + 5, y + 6, r, [0, 0, 0], .3); disc(c, x, y, r, [44, 78, 40]); disc(c, x - r * .25, y - r * .25, r * .6, [66, 104, 52]); }
  gridLines(c, W, H, S, R, { grid: o.grid ?? R() < .7 }); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (at(x, y) === '.' && R() < .16) furniture(c, x * S, y * S, S, R);
  return { kind: 'cabin', w: W, h: H, S, iw: c.w, ih: c.h, d: finish(c, R, { shade: .4, noise: 14 }), cells: g.map(t => t === ' ' ? '.' : t).join(''), walls: null };
}
function outdoor(seed, o = {}) {
  const R = Grid.rng(seed * 15485863 + 5), pick = (l) => l[Math.floor(R() * l.length)], W = 24, H = 18, S = o.S || 32, c = canvas(W * S, H * S), g = pick(PAL.grass);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { box(c, x * S, y * S, S, S, mul(g, .95 + R() * .1)); for (let k = 0; k < 8; k++) disc(c, x * S + R() * S, y * S + R() * S, S * .06, mul(g, .75 + R() * .5), .6); }
  let ry = R() * c.h, rs = (R() - .5) * 2; for (let x = 0; x < c.w; x++) { rs += (R() - .5) * .2; rs *= .98; ry += rs; box(c, x, ry - S * .8, 1, S * 1.6, [70, 112, 132]); } let py = R() * c.h; for (let x = 0; x < c.w; x++) { py += Math.sin(x / 90) * .5; box(c, x, py - S * .5, 1, S, [150, 124, 88]); }
  for (let i = 0; i < 26; i++) { const x = R() * c.w, y = R() * c.h, r = S * (.5 + R() * .8); disc(c, x + 5, y + 6, r, [0, 0, 0], .3); disc(c, x, y, r, [44, 78, 40]); disc(c, x - r * .25, y - r * .25, r * .6, [66, 104, 52]); }
  gridLines(c, W, H, S, R, { grid: o.grid ?? R() < .7 }); return { kind: 'outdoor', w: W, h: H, S, iw: c.w, ih: c.h, d: finish(c, R, { shade: .3, noise: 14 }), cells: '.'.repeat(W * H), walls: null };
}
module.exports = { dungeon, house, cabin, outdoor };
