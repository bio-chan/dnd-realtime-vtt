// กำแพงบางบนเส้นตาราง: เดิน มองเห็น ยิง ประตู และการหากำแพงจากรูปแมพเทียบกับเฉลย
process.exitCode = 1;      // ถ้าเซิร์ฟเวอร์ล้มก่อนจบ ต้องนับว่าไม่ผ่าน
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'); const { spawn } = require('child_process'); const { io } = require('socket.io-client');
const G = require('../public/grid.js'), Pic = require('../public/picture.js'), Maps = require('./map-pictures.js');
let n = 0; const pass = (t) => { n++; console.log('  ✓', t); }, wait = (ms) => new Promise(r => setTimeout(r, ms));
const map = (w, h, list) => { const m = { w, h, cells: '.'.repeat(w * h), walls: '0'.repeat(w * h) }; for (const [x, y, s, v] of list) m.walls = G.setEdge(m, x, y, s, v); return m; };

// ---- กติกา
{ const m = map(6, 4, [0, 1, 2, 3].map(y => [2, y, 'r', 1])); const r = G.reach(m, { x: 0, y: 1 }, 40); assert(r.cost.has(2) && !r.cost.has(3)); m.walls = G.setEdge(m, 2, 1, 'r', 2); assert(!G.reach(m, { x: 0, y: 1 }, 40).cost.has(3)); m.walls = G.setEdge(m, 2, 1, 'r', 3); assert(G.reach(m, { x: 0, y: 1 }, 40).cost.has(3)); pass('กำแพงบางกั้นการเดิน ประตูปิดกั้น ประตูเปิดผ่านได้'); }
{ for (const seed of [3, 4, 5]) { const h = Maps.house(seed), m = { w: h.w, h: h.h, cells: h.cells, walls: h.walls }, see = []; for (let i = 0; i < m.w * m.h; i++) { const s = new Set(); G.fov(m, i % m.w, i / m.w | 0, 60, (x, y) => s.add(y * m.w + x)); see.push(s); } let odd = 0, all = 0; for (let a = 0; a < see.length; a++) for (const b of see[a]) { all++; if (!see[b].has(a)) odd++; } assert(odd / all < .02, `seed ${seed}: ${odd}/${all}`); } pass('มองทะลุกำแพงบางไม่ได้ และเห็นกันทั้งสองฝ่าย'); }

// ---- หากำแพงจากรูป: รูปชุดนี้ไม่ได้ใช้ตอนปรับสูตร
{
  const run = (kind, seeds) => { let see = 0, found = 0, grid = 0; for (const i of seeds) { const m = Maps[kind](i, {}), R = G.rng(i), g = Pic.readGrid(m.d, m.iw, m.ih), f = Pic.fitGrid(m.iw, m.ih, g ? g.size : m.S, g?.ox || 0, g?.oy || 0), r = Pic.findWalls(m.d, m.iw, m.ih, f, { loose: !g }); if (r.found) found++; if (g && Math.abs(g.size - m.S) < m.S * .02) grid++;
    const s = m.iw / f.bgFit.w, D = { w: f.w, h: f.h, cells: r.cells, walls: r.walls }, T = { w: m.w, h: m.h, cells: m.cells, walls: m.walls }; let a = 0, u = 0;
    for (let q = 0; q < 14; q++) { const X = R() * m.iw, Y = R() * m.ih, tx = X / m.S | 0, ty = Y / m.S | 0, dx = Math.floor(X / s + f.bgFit.x), dy = Math.floor(Y / s + f.bgFit.y); if (G.at(T, tx, ty) !== '.') continue; const A = new Set(), B = new Set(); G.fov(T, tx, ty, 60, (x, y) => A.add(y * T.w + x)); if (G.inside(D, dx, dy) && G.at(D, dx, dy) !== '#') G.fov(D, dx, dy, 60, (x, y) => B.add(y * D.w + x));
      for (let z = 0; z < 200; z++) { const x = R() * m.iw, y = R() * m.ih; if (G.at(T, x / m.S | 0, y / m.S | 0) === '#') continue; const p = A.has((y / m.S | 0) * T.w + (x / m.S | 0)), w = B.has(Math.floor(y / s + f.bgFit.y) * D.w + Math.floor(x / s + f.bgFit.x)); a += p && w ? 1 : 0; u += p || w ? 1 : 0; } } see += a / (u || 1); }
    return { found, see: see / seeds.length, grid, n: seeds.length }; };
  const seeds = [401, 402, 403, 404, 405, 406, 407, 408], d = run('dungeon', seeds), h = run('house', seeds), k = run('cabin', seeds), o = run('outdoor', seeds);
  assert(d.found === 8 && d.see > .85, JSON.stringify(d)); assert(h.found >= 7 && h.see > .8, JSON.stringify(h)); assert(k.found >= 7 && k.see > .8, JSON.stringify(k)); assert(o.found === 0, JSON.stringify(o)); pass(`บ้านผนังหนาเห็นตรงกับเฉลย ${(k.see * 100).toFixed(0)}%`); pass(`หากำแพงเองจากรูป: ดันเจี้ยนเห็นตรงกับเฉลย ${(d.see * 100).toFixed(0)}% บ้าน ${(h.see * 100).toFixed(0)}% ป่าไม่เจอกำแพงผี`);
}

// ---- รูปที่ AI เจนจริง (จัตุรัสเมือง) เทียบกับกำแพงที่วางมือไว้ในเรื่อง ลองทั้งขนาดช่องที่ตรงและที่เกมเดาเอง
{
  const { d, w, h } = require('./png.js')(path.join(__dirname, 'pictures', 'town.png')), t = require('../content/maps.js').townPic(), T = { w: 36, h: 24, cells: t.rows.join('').replace(/[^#X]/g, '.').replace(/X/g, '+'), walls: t.walls }, S = w / 36, out = [];
  for (const size of [36, 26, 30]) {
    const f = Pic.fitGrid(w, h, w / size, 0, 0), r = Pic.findWalls(d, w, h, f, { loose: true }), D = { w: f.w, h: f.h, cells: r.cells, walls: r.walls }, s = w / f.w, R = G.rng(size); assert(r.found && r.mode === 'ink', 'ต้องเจอกำแพงแบบภาพวาด'); assert.equal(r.doors, 4, `ที่ ${size} ช่อง ต้องเจอประตูบ้าน 4 บาน`);
    let see = 0, k = 0; while (k < 40) { const X = R() * w, Y = R() * h, tx = X / S | 0, ty = Y / S | 0; if (G.at(T, tx, ty) !== '.') continue; k++; const A = new Set(), B = new Set(); G.fov(T, tx, ty, 60, (x, y) => A.add(y * 36 + x)); const dx = X / s | 0, dy = Y / s | 0; if (G.inside(D, dx, dy) && G.at(D, dx, dy) !== '#') G.fov(D, dx, dy, 60, (x, y) => B.add(y * D.w + x)); let a = 0, u = 0; for (let z = 0; z < 400; z++) { const x = R() * w, y = R() * h; if (G.at(T, x / S | 0, y / S | 0) === '#') continue; const p = A.has((y / S | 0) * 36 + (x / S | 0)), q = B.has((y / s | 0) * D.w + (x / s | 0)); a += p && q ? 1 : 0; u += p || q ? 1 : 0; } see += a / (u || 1); }
    out.push([size, see / k]);
  }
  assert(out.every(o => o[1] > .7), JSON.stringify(out)); pass(`รูปที่ AI เจนจริง: เจอประตูครบ 4 บาน เห็นตรงกับที่วางมือ ${out.map(o => `${(o[1] * 100).toFixed(0)}% ที่ ${o[0]} ช่อง`).join(' ')}`);
}

// ---- เล่นจริงผ่านเซิร์ฟเวอร์
(async () => {
  const PORT = 4300 + Math.floor(Math.random() * 90), DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dnd-test-')), srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT, DATA_DIR, DM_USERNAME: 'dm', DM_PASSWORD: 'test-only-pw' }, stdio: ['ignore', 'pipe', 'inherit'] });
  try {
    await new Promise(r => srv.stdout.on('data', d => /พร้อมใช้งาน/.test(d) && r()));
    const mk = () => { const s = io(`http://localhost:${PORT}`), p = { s, fx: [] }; s.on('room', v => { p.room = v.lib === 'same' ? { ...v, spells: p.room.spells, bestiary: p.room.bestiary, tales: p.room.tales } : v; p.fx.push(...(v.fx || [])); }); p.call = (ev, d) => new Promise(r => s.emit(ev, /^(createRoom|joinRoom|watch)$/.test(ev) ? { ...d, lite: true } : d, r)); p.ok = async (type, d = {}) => { const r = await p.call('act', { type, ...d }); assert(!r.error, `${type}: ${r.error}`); await wait(15); }; p.bad = async (type, d, re) => { const r = await p.call('act', { type, ...d }); assert(r.error && re.test(r.error), `${type} ควรถูกปฏิเสธ: ${JSON.stringify(r)}`); }; return p; };
    const dm = mk(), a = mk(); assert((await dm.call('login', { username: 'dm', password: 'test-only-pw' })).ok); await a.call('register', { username: 'aaa', password: 'pw-aaa' });
    await a.call('saveCharacter', { name: 'เอ', classKey: 'fighter', raceKey: 'human', charClass: 'fighter', stats: { STR: 16, DEX: 14, CON: 14, INT: 10, WIS: 14, CHA: 10 }, maxHp: 60, maxSp: 0, ac: 14, speed: '30ft' });
    const { code } = await dm.call('createRoom', { name: 'w' }); await dm.ok('SET_OPT', { k: 'casual', v: false }); await dm.ok('SET_OPT', { k: 'askUse', v: false }); await a.call('joinRoom', { code }); await wait(30);
    await dm.ok('MAP_GEN', { theme: 'blank', w: 16, h: 10 }); await dm.ok('PLACE', { id: 'p:aaa', x: 5, y: 5 }); const col = Array.from({ length: 10 }, (_, y) => ({ x: 7, y, side: 'r', v: 1 }));
    await a.bad('MAP_EDGE', { list: col }, /DM/); await dm.ok('MAP_EDGE', { list: col }); await dm.ok('MAP_SET', { fog: true, light: 'bright' }); await dm.ok('SUMMON', { custom: { name: 'ซ่อนอยู่', icon: '👹', hp: 30, ac: 5, atk: 9, dmg: '1d4', speed: 30, range: 5 }, x: 9, y: 5 }); await wait(30);
    const M = 'm:' + dm.room.monsters[0].id; assert(dm.room.map.tokens[M] && !a.room.map.tokens[M]); assert(!JSON.stringify(a.room).includes('ซ่อนอยู่')); await a.bad('MOVE', { x: 9, y: 4 }, /ไม่ได้/); pass('มอนสเตอร์หลังกำแพงบางไม่หลุดไปถึงผู้เล่น และเดินทะลุไม่ได้');
    await dm.ok('MAP_EDGE', { list: [{ x: 7, y: 5, side: 'r', v: 2 }] }); await a.bad('INTERACT', { x: 7, y: 5, side: 'r' }, /ติดกัน/); await a.ok('MOVE', { x: 7, y: 5 }); await a.ok('INTERACT', { x: 7, y: 5, side: 'r' }); await wait(30); assert(a.room.map.tokens[M]); assert(a.fx.some(f => f.k === 'door')); pass('ผู้เล่นเปิดประตูบางแล้วเห็นอีกฝั่ง');
    const was = dm.room.map.walls; await dm.ok('MAP_EDGE', { list: [{ x: 3, y: 3, side: 'b', v: 1 }] }); assert.notEqual(dm.room.map.walls, was); await dm.ok('MAP_UNDO'); assert.equal(dm.room.map.walls, was); pass('ย้อนการวาดกำแพงได้');
    await dm.ok('SET_OPT', { k: 'casual', v: true }); await a.ok('MOVE', { x: 6.4, y: 5.2 }); const t = a.room.map.tokens['p:aaa']; assert(Math.abs(t.x + (t.ox || 0) - 6.4) < .3); await dm.ok('MAP_EDGE', { list: [{ x: 7, y: 5, side: 'r', v: 2 }] }); const r = await a.call('act', { type: 'MOVE', x: 10, y: 5 }); await wait(20); const q = a.room.map.tokens['p:aaa']; assert(r.error || q.x <= 7, 'เดินอิสระต้องไม่ทะลุประตูปิด'); pass('โหมดสบาย ๆ เดินอิสระได้แต่ไม่ทะลุกำแพงบาง');
    dm.s.close(); a.s.close(); console.log(`walls: ผ่าน ${n} ชุด`); srv.kill(); process.exit(0);
  } catch (e) { console.error(e); srv.kill(); process.exit(1); }
})();
