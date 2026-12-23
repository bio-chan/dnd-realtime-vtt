// คณิตศาสตร์ของแมพ: เส้นทาง การมองเห็น ที่กำบัง พื้นที่คาถา และการสุ่มแมพ
const assert = require('assert');
const G = require('../public/grid.js');
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('  ✓', name); };
const map = (...rows) => ({ w: rows[0].length, h: rows.length, cells: rows.join('') });

ok('เดินทแยงนับ 1 ช่อง แต่ตัดมุมกำแพงไม่ได้', () => {
  const m = map('.....', '..#..', '.....');
  assert.equal(G.reach(m, { x: 0, y: 0 }, 9).cost.get(2 * 5 + 1), 2);
  const r = G.reach(m, { x: 1, y: 1 }, 1); assert(!r.cost.has(0 * 5 + 2)); // (2,0) ต้องอ้อมมุม
});
ok('พื้นขรุขระเสีย 2 ช่อง และ Dijkstra เลือกทางถูกกว่า', () => {
  const m = map('.~~~.', '.....'); const r = G.reach(m, { x: 0, y: 0 }, 20);
  assert.equal(r.cost.get(4), 4); assert.equal(r.cost.get(1), 2);
});
ok('ผ่านเพื่อนได้แต่หยุดทับไม่ได้ ผ่านศัตรูไม่ได้', () => {
  const m = map('....'); let r = G.reach(m, { x: 0, y: 0 }, 9, { soft: new Set([1]) }); assert(r.cost.has(2) && !r.stops.has(1));
  r = G.reach(m, { x: 0, y: 0 }, 9, { solid: new Set([1]) }); assert(!r.cost.has(2));
});
ok('ตัวใหญ่ 2x2 ลอดช่องกว้าง 1 ไม่ได้', () => {
  const m = map('..#..', '.....', '..#..'); assert(!G.reach(m, { x: 0, y: 0, size: 2 }, 30).cost.has(3));
});
ok('การมองเห็นสมมาตร: A เห็น B ก็ต่อเมื่อ B เห็น A', () => {
  for (const seed of [1, 2, 3]) {
    const m = G.generate('dungeon', 26, 20, seed), floor = []; for (let i = 0; i < m.cells.length; i++) if (!G.TILES[m.cells[i]].sight) floor.push(i);
    const see = new Map(floor.map(i => { const s = new Set(); G.fov(m, i % m.w, Math.floor(i / m.w), 60, (x, y) => s.add(y * m.w + x)); return [i, s]; }));
    for (const a of floor) for (const b of see.get(a)) if (see.has(b)) assert(see.get(b).has(a), `seed ${seed}: ${a} -> ${b}`);
  }
});
ok('ที่กำบัง: โล่ง / ลังบัง / กำแพงมิด', () => {
  assert.equal(G.cover(map('.....'), { x: 0, y: 0 }, { x: 4, y: 0 }).ac, 0);
  assert.equal(G.cover(map('...o.'), { x: 0, y: 0 }, { x: 4, y: 0 }).ac, 2);
  assert(G.cover(map('..#..'), { x: 0, y: 0 }, { x: 4, y: 0 }).total);
});
ok('พื้นที่คาถา: กำแพงกั้นระเบิด, เส้นตรงหยุดที่กำแพง, กรวยไม่โดนด้านหลัง', () => {
  const m = map('.........', '.........', '####.####', '.........', '.........');
  const c = G.area(m, { shape: 'circle', size: 3 }, { x: 0, y: 0 }, { x: 1, y: 0 }); assert(c.length > 5 && !c.some(([, y]) => y > 2));
  assert.deepEqual(G.area(map('...#..'), { shape: 'line', size: 6 }, { x: 0, y: 0 }, { x: 5, y: 0 }), [[1, 0], [2, 0]]);
  assert(!G.area(m, { shape: 'cone', size: 3 }, { x: 4, y: 0 }, { x: 8, y: 0 }).some(([x]) => x <= 4));
});
ok('แมพสุ่มทุกธีม 40 seed: ขอบปิด จุดเกิดยืนได้ และเดินถึงกันหมดเมื่อเปิดประตู', () => {
  for (const t of Object.keys(G.THEMES)) for (let s = 1; s <= 40; s++) {
    const m = G.generate(t, 20 + s % 20, 16 + s % 12, s * 7919), id = `${t} ${s}`;
    assert.equal(m.cells.length, m.w * m.h, id); assert(G.walkable(m, m.spawn.x, m.spawn.y), id + ' spawn'); assert(m.spots.length > 20, id + ' spots');
    const o = { ...m, cells: m.cells.replace(/[+X]/g, '/') }, r = G.reach(o, m.spawn, 9999); let walk = 0;
    for (let i = 0; i < o.cells.length; i++) if (G.TILES[o.cells[i]].move) walk++;
    assert(r.cost.size / walk > .93, `${id}: เดินถึง ${r.cost.size}/${walk}`);
  }
});
console.log(`grid: ผ่าน ${n} ชุด`);
