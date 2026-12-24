// หาเส้นตารางในรูปแมพ และลบพื้นหลังรูปตัวละคร: ใช้รูปสังเคราะห์ที่รู้คำตอบอยู่แล้ว
const assert = require('assert'), P = require('../public/picture.js'), Grid = require('../public/grid.js');
let n = 0; const pass = (t) => { n++; console.log('  ✓', t); };
{ const jobs = new Set(require('../public/jobs.js').LIST.map(j => j.k)), fs = require('fs'), path = require('path'), dir = path.join(__dirname, '..', 'public'), src = fs.readFileSync(path.join(dir, 'upload.js'), 'utf8'), list = src.slice(src.indexOf('const ART = ['), src.indexOf(']];', src.indexOf('const ART = [')) + 2), miss = fs.readdirSync(path.join(dir, 'art')).filter(f => f.endsWith('.svg') && !f.startsWith('map-') && !list.includes(`'${f.slice(0, -4)}'`) && !(list.includes('...Jobs.LIST.map(j => [j.k, j.n])') && jobs.has(f.slice(0, -4)))); assert.deepEqual(miss, []); pass('ตัวละครที่วาดไว้มีให้เลือกครบทุกตัว'); }

// พื้นลายหินปนสัญญาณรบกวน แล้ววาดเส้นตารางทับ
function map(w, h, size, ox, oy, o = {}) {
  const R = Grid.rng(o.seed || 7), g = new Float32Array(w * h), blobs = Array.from({ length: 40 }, () => [R() * w, R() * h, 15 + R() * 60, (R() - .5) * 70]);
  for (let i = 0; i < g.length; i++) g[i] = 120 + (R() - .5) * (o.noise ?? 26);
  for (const [bx, by, r, a] of blobs) for (let y = Math.max(0, Math.ceil(by - r)); y < Math.min(h, by + r); y++) for (let x = Math.max(0, Math.ceil(bx - r)); x < Math.min(w, bx + r); x++) g[y * w + x] += a;
  const line = o.line ?? -38; if (size) { for (let k = ox; k < w; k += size) { const x = Math.round(k); if (x >= 0 && x < w) for (let y = 0; y < h; y++) g[y * w + x] += line; } for (let k = oy; k < h; k += size) { const y = Math.round(k); if (y >= 0 && y < h) for (let x = 0; x < w; x++) g[y * w + x] += line; } }
  return g.map(v => Math.max(0, Math.min(255, v)));
}
const off = (a, b, s) => { const d = Math.abs(a - b) % s; return Math.min(d, s - d); };
let hit = 0; const cases = [[800, 600, 40, 0, 0], [800, 600, 33.3, 12, 7], [700, 900, 50, 25, 10], [1000, 640, 28, 3, 20], [900, 900, 64.5, 30, 41], [600, 800, 22, 5, 9, { line: -25 }], [800, 600, 40, 11, 3, { line: 45 }]];
for (const [w, h, s, ox, oy, o] of cases) { const r = P.detectGrid(map(w, h, s, ox, oy, o), w, h); assert(r, `ไม่เจอตาราง ${s}px`); assert(Math.abs(r.size - s) < s * .012, `ขนาด ${r.size} ควรเป็น ${s}`); assert(off(r.ox, ox, s) < 2.5 && off(r.oy, oy, s) < 2.5, `จุดเริ่ม ${r.ox},${r.oy} ควรเป็น ${ox},${oy}`); hit++; }
pass(`หาเส้นตารางเจอและตรงทั้ง ${hit} แบบ (เส้นเข้ม เส้นอ่อน เส้นสว่าง ช่องขนาดเศษ)`);
let wrong = 0; for (let i = 1; i <= 12; i++) if (P.detectGrid(map(800, 600, 0, 0, 0, { seed: i * 13 }), 800, 600)) wrong++; assert.equal(wrong, 0); pass('รูปที่ไม่มีเส้นตาราง 12 รูป ไม่เดามั่วสักรูป');

let f = P.fitGrid(2000, 1000, 100); assert.deepEqual(f, { w: 20, h: 10, bgFit: { x: 0, y: 0, w: 20, h: 10 } }); f = P.fitGrid(2000, 1000, 100, 50, 10); assert.deepEqual([f.w, f.h, f.bgFit.x, f.bgFit.y], [21, 10, .5, -.1]); f = P.fitGrid(6000, 200, 10); assert(f.w === 60 && f.h === 4 && Math.abs(f.bgFit.w - 60) < 1e-6); pass('คำนวณขนาดแมพและตำแหน่งรูปถูก ไม่เกิน 60 ช่อง');
for (const [iw, ih, s, ox, oy] of [[1234, 987, 37.4, 20, 3], [500, 2400, 60, 59.9, 30]]) { const q = P.fitGrid(iw, ih, s, ox, oy), size = iw / q.bgFit.w, first = q.bgFit.x * size; assert(off(-first, ox, size) < 1.5 || off(first, -ox, size) < 1.5); assert(q.bgFit.x + q.bgFit.w >= q.w - .85); } pass('เส้นตารางของเกมทับเส้นตารางในรูปพอดี');

// ตัวละครสมมติ: วงกลมแดงมีจุดขาวตรงกลาง บนพื้นขาวไม่เรียบสนิท
const W = 120, H = 160, R = Grid.rng(3), d = new Uint8ClampedArray(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, r = Math.hypot(x - 60, y - 90), c = r < 8 ? [250, 250, 250] : r < 40 ? [180, 40, 40] : [246 + R() * 9, 246 + R() * 9, 246 + R() * 9]; d.set([...c, 255], i); }
const A = (x, y) => d[(y * W + x) * 4 + 3]; assert(P.isPlain(d, W, H) && !P.hasAlpha(d)); const b = P.cutout(d, W, H); assert(A(2, 2) === 0 && A(118, 158) === 0 && A(60, 70) === 255); assert.equal(A(60, 90), 255); assert(P.hasAlpha(d)); assert(Math.abs(b.w - 80) < 4 && Math.abs(b.h - 80) < 4 && Math.abs(b.x - 20) < 3); pass('ลบพื้นหลังเรียบ เก็บสีขาวที่อยู่กลางตัว และตัดขอบว่างให้');
const busy = new Uint8ClampedArray(W * H * 4); for (let i = 0; i < W * H; i++) busy.set([R() * 255, R() * 255, R() * 255, 255], i * 4); assert(!P.isPlain(busy, W, H)); pass('รูปถ่ายพื้นหลังรกไม่ถูกลบมั่ว'); assert.equal(P.bounds(new Uint8ClampedArray(400), 10, 10), null); pass('รูปโปร่งใสทั้งใบไม่พัง');
{      // รูปวิวที่โทนสีใกล้กันทั้งภาพ ต้องไม่โดนตัดพื้นหลัง
  const w = 160, h = 110, v = new Uint8ClampedArray(w * h * 4); let r = 7; const rnd = () => (r = r * 16807 % 2147483647) / 2147483647; for (let i = 0; i < w * h; i++) { const n = rnd() * 60 - 30; v[i * 4] = 90 + n; v[i * 4 + 1] = 125 + n; v[i * 4 + 2] = 70 + n * .8; v[i * 4 + 3] = 255; }
  assert(!P.isPlain(v, w, h)); pass('รูปวิวไม่โดนเข้าใจผิดว่ามีพื้นหลังเรียบ');
}
console.log(`picture: ผ่าน ${n} ชุด`);
