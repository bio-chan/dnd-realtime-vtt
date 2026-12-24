// แมพสำเร็จรูป: ภาพกับกฎต้องตรงกันทุกที่ เปิดใช้ได้จริง แก้แล้วเห็น และไม่บอกผู้เล่นเกินที่ควรรู้
process.exitCode = 1;
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), { spawn, spawnSync } = require('child_process'), { io } = require('socket.io-client');
const Grid = require('../public/grid.js'), Places = require('../content/places.js'), Rules = require('../public/rules.js'), STORIES = require('../content/stories.js'), ROOT = path.join(__dirname, '..');
const PORT = 7000 + Math.floor(Math.random() * 90), DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dnd-place-')), wait = (ms) => new Promise(r => setTimeout(r, ms)); let n = 0; const pass = (t) => { n++; console.log('  ✓', t); };

// ---------- ไม่ต้องเปิดเซิร์ฟเวอร์
const c = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'paint', 'check.js')], { encoding: 'utf8' }); assert.equal(c.status, 0, c.stdout + c.stderr); pass(c.stdout.trim() + ' และภาพวาดจากผังล่าสุดทุกที่');
const size = (f) => { const b = fs.readFileSync(f); assert.equal(b.toString('latin1', 8, 12), 'WEBP', f); const k = b.toString('latin1', 12, 16); return k === 'VP8 ' ? [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff] : k === 'VP8L' ? [(b.readUInt32LE(21) & 0x3fff) + 1, (b.readUInt32LE(21) >> 14 & 0x3fff) + 1] : [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1]; };
let mb = 0; for (const p of Places.list) { const f = path.join(ROOT, 'public', 'art', p.bg.slice(4)), s = f.replace('.webp', '.s.webp'), [w, h] = size(f); assert(Math.abs(w / h - p.w / p.h) < .01, `${p.id} สัดส่วนภาพ ${w}x${h} ไม่ตรงกับ ${p.w}x${p.h} ช่อง`); assert(w / p.w >= 40, `${p.id} ภาพละเอียดไม่พอ`); assert(fs.statSync(f).size < 600 * 1024, `${p.id} ไฟล์ใหญ่`); assert(fs.statSync(s).size < 60 * 1024 && size(s)[0] === 360, `${p.id} รูปย่อ`); mb += fs.statSync(f).size / 1048576; }
assert.equal(new Set(Places.list.map(p => p.n)).size, Places.list.length); pass(`ภาพครบ ${Places.list.length} ที่พร้อมรูปย่อ รวม ${mb.toFixed(1)} MB สัดส่วนตรงกับตาราง`);
for (const d of STORIES) for (const s of d.scenes) assert(/^art:(place|map)-/.test(s.map.bg || ''), `${d.name} / ${s.name} ยังไม่มีภาพ`); pass(`ทุกฉากของ ${STORIES.length} เรื่องมีภาพแมพ (${STORIES.reduce((a, d) => a + d.scenes.length, 0)} ฉาก)`);

// ---------- เล่นจริงผ่านเซิร์ฟเวอร์
const srv = spawn(process.execPath, [path.join(ROOT, 'server.js')], { env: { ...process.env, PORT, DATA_DIR, DM_USERNAME: 'dm', DM_PASSWORD: 'test-only-pw' }, stdio: ['ignore', 'pipe', 'inherit'] });
class P {
  constructor() { this.s = io(`http://localhost:${PORT}`); this.s.on('room', v => { this.room = v.lib === 'same' ? { ...v, spells: this.room.spells, bestiary: this.room.bestiary, tales: this.room.tales } : v; }); }
  call(ev, d) { return new Promise(r => this.s.emit(ev, /^(createRoom|joinRoom|watch)$/.test(ev) ? { ...d, lite: true } : d, r)); }
  async ok(type, d = {}) { const r = await this.call('act', { type, ...d }); assert(!r.error, `${type}: ${r.error}`); await wait(12); return r; }
  async bad(type, d, re) { const r = await this.call('act', { type, ...d }); assert(r.error && re.test(r.error), `${type} ควรถูกปฏิเสธ ได้: ${JSON.stringify(r)}`); }
}
(async () => {
  await new Promise(r => srv.stdout.on('data', d => /พร้อมใช้งาน/.test(d) && r()));
  const dm = new P(), a = new P(); assert((await dm.call('login', { username: 'dm', password: 'test-only-pw' })).token); await a.call('register', { username: 'aaa', password: 'pw-aaa' });
  await a.call('saveCharacter', { name: 'aaa', classKey: 'fighter', raceKey: 'human', charClass: 'fighter', stats: { STR: 16, DEX: 14, CON: 14, INT: 10, WIS: 10, CHA: 10 }, maxHp: 40, maxSp: 5, ac: 14, speed: '30ft', startWeapon: { name: 'ดาบยาว', damage: '1d8' } });
  const { code } = await dm.call('createRoom', { name: 't' }); await dm.ok('SET_OPT', { k: 'askUse', v: false }); assert((await a.call('joinRoom', { code })).ok); for (let i = 0; i < 250 && !(dm.room && a.room); i++) await wait(20); await wait(30); const map = () => dm.room.map;
  assert.equal(dm.room.tales.places.length, Places.list.length); assert.equal(a.room.tales, undefined); await a.bad('MAP_PLACE', { id: 'inn' }, /DM/); await dm.bad('MAP_PLACE', { id: 'nope' }, /ไม่พบ/); pass('รายการแมพส่งให้ DM เท่านั้น');

  let foes = 0, hid = 0; const fits = {}; for (const p of Places.list) {
    if (map().scenes.length > 30) for (const s of map().scenes.slice(0, 10)) if (s.id !== map().liveId) await dm.ok('MAP_DELETE', { id: s.id });
    const before = new Set(dm.room.monsters.map(m => m.id)), { id } = await dm.ok('MAP_PLACE', { id: p.id, fog: true, dark: p.light === 'dark', foes: true }), M = map(); assert.equal(M.id, id); assert.equal(M.bg, p.bg); assert.deepEqual(M.fresh, [], `${p.id} มีช่องที่ไม่ตรงกับภาพ`); assert.equal(M.lines, false);
    const t = M.tokens['p:aaa'], open = { ...M, cells: M.cells.replace(/[+X]/g, '/') }, go = Grid.reach(open, { ...M.spawn, size: 1 }, 9999, {}).cost; assert(t && Grid.canStand(M, t.x, t.y, 1), `${p.id} ผู้เล่นยืนไม่ได้`); assert(go.size > 60, `${p.id} เดินได้แค่ ${go.size} ช่อง`);
    const fit = Rules.gauge([1], dm.room.monsters.filter(m => !before.has(m.id)).reduce((s, m) => s + m.xp, 0)); fits[fit.n] = (fits[fit.n] || 0) + 1; assert(fit.i >= 1 && fit.i <= 3, `${p.id} วางมอนสเตอร์แล้ว${fit.n}`);
    for (const m of dm.room.monsters) if (!before.has(m.id)) { const k = M.tokens['m:' + m.id]; assert(k && Grid.canStand(M, k.x, k.y, m.size || 1), `${p.id} ${m.name} ยืนในกำแพง`); foes++; }
    // ที่โล่งไม่มีอะไรบัง ผู้เล่นเห็นหมดได้ ที่อื่นต้องยังมีส่วนที่ไม่เห็น
    const seen = a.room.map.cells; assert.equal(M.cells.length, seen.length); if (/[#TO+X]/.test(M.cells)) { hid++; assert(seen.includes('?'), `${p.id} ผู้เล่นเห็นทั้งแมพตั้งแต่แรก`); }
  } assert(foes > Places.list.length); assert(hid >= Places.list.length - 2, 'hid ' + hid); pass(`เปิดได้จริงทั้ง ${Places.list.length} ที่ ผู้เล่นและมอนสเตอร์ ${foes} ตัวยืนถูกที่ทุกตัว`); pass('มอนสเตอร์ที่วางให้ รวมทั้งแมพไม่เกิน "พอดี": ' + Object.entries(fits).map(([k, v]) => `${k} ${v}`).join(' '));

  await dm.ok('MAP_PLACE', { id: 'jail', fog: true, dark: true }); const at = (x, y) => y * map().w + x;
  await dm.ok('PLACE', { id: 'p:aaa', x: 3, y: 8 }); await a.ok('INTERACT', { x: 3, y: 7 }); assert.equal(map().cells[at(3, 7)], '/'); assert.deepEqual(map().fresh, []); pass('ผู้เล่นเปิดประตูได้ และเกมไม่วาดทับภาพ');
  await dm.ok('MAP_PAINT', { t: '*', cells: [[8, 9]] }); await dm.ok('MAP_PAINT', { t: '#', cells: [[24, 9]] }); await dm.ok('MAP_PAINT', { t: '.', cells: [[27, 7]] }); await dm.ok('MAP_PAINT', { t: 'o', cells: [[8, 15]] });        // ช่องสุดท้ายอยู่ในห้องขังที่ยังปิด
  const up = (l) => [...l].sort((x, y) => x - y); assert.deepEqual(up(map().fresh), up([-1 - at(8, 9), at(27, 7), at(24, 9), -1 - at(8, 15)]));
  const far = a.room.map.fresh; assert.deepEqual(up(far), up([-1 - at(8, 9), at(27, 7), at(24, 9)]), 'ผู้เล่นรู้ช่องที่แก้ทั้งที่ยังไม่เห็น'); assert.equal(a.room.map.cells[at(8, 15)], '?'); pass('DM แก้ช่องไหน เกมวาดทับช่องนั้น ผู้เล่นรู้เฉพาะส่วนที่เห็นแล้ว');
  await dm.ok('MAP_UNDO'); assert.equal(map().fresh.length, 3); await dm.ok('MAP_RESIZE', { w: 36, h: 20 }); assert.equal(map().fresh.length, 3 + 4 * 20); pass('ย้อนการแก้ได้ และขยายแมพแล้วส่วนเพิ่มถูกวาดเอง');
  // โต๊ะที่เล่นมานานมีมอนสเตอร์ค้างเยอะ บอสของเรื่องต้องยังโผล่
  while (dm.room.monsters.length < 85) { await dm.ok('MAP_PLACE', { id: 'arena', foes: true }); if (map().scenes.length > 30) for (const s of map().scenes.filter(s => !s.live && s.id !== map().liveId).slice(0, 1)) await dm.ok('MAP_DELETE', { id: s.id }); }
  const many = dm.room.monsters.length; await dm.ok('STORY_START', { id: 'toll' }); await dm.ok('STORY_GO', { to: 'tower' }); assert(Object.keys(map().tokens).filter(k => k.startsWith('m:')).length >= 3); pass(`มีมอนสเตอร์ค้าง ${many} ตัวแล้วบอสของเรื่องยังโผล่`);

  const live = map().id, r = await dm.ok('MAP_PLACE', { id: 'harbor', stay: true }); assert.equal(map().id, live); assert(map().scenes.some(s => s.id === r.id)); await dm.ok('MAP_COPY', { id: r.id }); pass('เปิดแก้ก่อนได้โดยปาร์ตี้ยังอยู่ที่เดิม');
  await dm.call('editScene', { id: r.id }); await dm.ok('MAP_FIT', { scene: r.id, w: 30, h: 20, bgFit: { x: 1, y: 1, w: 28, h: 18 } }); await wait(20); assert.equal(map().fresh, undefined); await dm.call('editScene', { id: null }); await wait(20); pass('จัดตารางใหม่เองแล้ว เกมเลิกเทียบกับภาพเดิม');

  dm.s.close(); a.s.close(); srv.kill(); console.log(`places: ผ่าน ${n} ชุด`); process.exitCode = 0;
})().catch(e => { console.error(e); srv.kill(); process.exit(1); });
