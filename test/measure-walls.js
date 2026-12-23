// วัดว่าเกมหากำแพงจากรูปแมพได้แม่นแค่ไหน ใช้แค่ตัวรูป แล้วเทียบกับเฉลย
// npm run measure            วัดชุดที่ใช้ในรายงาน (รูปเลข 500 ถึง 509)
// npm run measure -- 900 20  วัดชุดใหม่ เริ่มที่เลข 900 จำนวน 20 รูปต่อแบบ
const G = require('../public/grid.js'), P = require('../public/picture.js'), M = require('./map-pictures.js');
const [from = 500, count = 10] = process.argv.slice(2).filter(v => /^\d+$/.test(v)).map(Number), kind = process.env.KIND;
const NAME = { dungeon: 'ดันเจี้ยน', house: 'บ้านผนังบาง', cabin: 'บ้านผนังหนา', outdoor: 'กลางแจ้ง ไม่มีกำแพง' };

// ให้คะแนนหนึ่งรูป: สุ่มยืนหลายจุด แล้วดูว่าพื้นที่ที่มองเห็นตรงกับเฉลยกี่ส่วน (ส่วนที่เห็นตรงกัน หารด้วยส่วนที่ฝ่ายใดฝ่ายหนึ่งเห็น)
function score(m, seed) {
  const R = G.rng(seed), t0 = Date.now(), g = P.readGrid(m.d, m.iw, m.ih), f = P.fitGrid(m.iw, m.ih, g ? g.size : Math.max(m.iw, m.ih) / 26, g?.ox || 0, g?.oy || 0), r = P.findWalls(m.d, m.iw, m.ih, f, { loose: !g }), ms = Date.now() - t0;
  const s = m.iw / f.bgFit.w, D = { w: f.w, h: f.h, cells: r.cells, walls: r.walls }, T = { w: m.w, h: m.h, cells: m.cells, walls: m.walls }, cl = (v, n) => Math.min(n - 1, Math.max(0, v)); let sum = 0, n = 0;
  for (let q = 0; q < 25; q++) {
    const X = R() * m.iw, Y = R() * m.ih, tx = X / m.S | 0, ty = Y / m.S | 0, dx = Math.floor(X / s + f.bgFit.x), dy = Math.floor(Y / s + f.bgFit.y); if (G.at(T, tx, ty) !== '.') continue;
    const A = new Uint8Array(m.w * m.h), B = new Uint8Array(D.w * D.h); G.fov(T, tx, ty, 60, (a, b) => { A[b * m.w + a] = 1; }); if (G.inside(D, dx, dy) && G.at(D, dx, dy) !== '#') G.fov(D, dx, dy, 60, (a, b) => { B[b * D.w + a] = 1; });
    let same = 0, any = 0; for (let z = 0; z < 300; z++) { const x = R() * m.iw, y = R() * m.ih; if (G.at(T, x / m.S | 0, y / m.S | 0) === '#') continue; const p = A[(y / m.S | 0) * m.w + (x / m.S | 0)], w = B[cl(Math.floor(y / s + f.bgFit.y), D.h) * D.w + cl(Math.floor(x / s + f.bgFit.x), D.w)]; if (p && w) same++; if (p || w) any++; } sum += same / (any || 1); n++;
  }
  return { see: sum / n, found: r.found, grid: !!g && Math.abs(g.size - m.S) < m.S * .02, ms };
}
if (kind) for (const grid of [true, false]) {
  const all = []; for (let i = from; i < from + count; i++) all.push(score(M[kind](i, { grid }), i)); const avg = (k) => all.reduce((a, v) => a + v[k], 0) / all.length, yes = (k) => all.filter(v => v[k]).length;
  console.log(`${NAME[kind]} | ${grid ? 'มีเส้นตาราง' : 'ไม่มีเส้น'} | ตารางถูก ${yes('grid')}/${count} | บอกว่าเจอกำแพง ${yes('found')}/${count} | เห็นตรงเฉลย ${(avg('see') * 100).toFixed(0)}% ต่ำสุด ${(Math.min(...all.map(v => v.see)) * 100).toFixed(0)}% | ${(avg('ms') / 1000).toFixed(2)} วินาที`);
} else {
  const { spawn } = require('child_process'); console.log(`รูปเลข ${from} ถึง ${from + count - 1} แบบละ ${count} รูป`);
  Promise.all(Object.keys(NAME).map(k => new Promise(r => { let out = ''; const c = spawn(process.execPath, [__filename, from, count], { env: { ...process.env, KIND: k } }); c.stdout.on('data', d => { out += d; }); c.stderr.pipe(process.stderr); c.on('close', () => r(out)); }))).then(l => process.stdout.write(l.join('')));
}
