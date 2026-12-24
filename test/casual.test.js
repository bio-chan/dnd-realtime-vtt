// โหมดสบาย ๆ, DM วางอิสระ, รูปตัวละคร และการอัปรูป: เล่นผ่านเซิร์ฟเวอร์จริงบนฐานข้อมูลชั่วคราว
process.exitCode = 1;      // ถ้าเซิร์ฟเวอร์ล้มก่อนจบ ต้องนับว่าไม่ผ่าน
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { spawn } = require('child_process'); const { io } = require('socket.io-client');
const PORT = 4100 + Math.floor(Math.random() * 90), DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dnd-test-')), URL0 = `http://localhost:${PORT}`;
const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT, DATA_DIR, DM_USERNAME: 'dm', DM_PASSWORD: 'test-only-pw' }, stdio: ['ignore', 'pipe', 'inherit'] });
const wait = (ms) => new Promise(r => setTimeout(r, ms)); let n = 0; const pass = (t) => { n++; console.log('  ✓', t); };
class P {
  constructor() { this.s = io(URL0); this.fx = []; this.s.on('room', v => { this.room = v.lib === 'same' ? { ...v, spells: this.room.spells, bestiary: this.room.bestiary, tales: this.room.tales } : v; this.fx.push(...(v.fx || [])); }); }
  call(ev, d) { return new Promise(r => this.s.emit(ev, /^(createRoom|joinRoom|watch)$/.test(ev) ? { ...d, lite: true } : d, r)); }
  async ok(type, d = {}) { const r = await this.call('act', { type, ...d }); assert(!r.error, `${type}: ${r.error}`); await wait(12); return r; }
  async bad(type, d, re) { const r = await this.call('act', { type, ...d }); assert(r.error && re.test(r.error), `${type} ควรถูกปฏิเสธ ได้: ${JSON.stringify(r)}`); }
}
const hero = (name, classKey) => ({ name, classKey, raceKey: 'human', charClass: classKey, stats: { STR: 16, DEX: 14, CON: 14, INT: 16, WIS: 8, CHA: 10 }, maxHp: 200, maxSp: 20, ac: 14, speed: '30ft', startWeapon: { name: 'ดาบยาว', damage: '1d8' } });
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const upload = async (token, body) => { const r = await fetch(URL0 + '/upload', { method: 'POST', headers: { 'x-token': token || '', 'Content-Type': 'application/octet-stream' }, body }); return { status: r.status, ...(await r.json()) }; };

(async () => {
  await new Promise(r => srv.stdout.on('data', d => /พร้อมใช้งาน/.test(d) && r()));
  const dm = new P(), a = new P(), b = new P(); const D = await dm.call('login', { username: 'dm', password: 'test-only-pw' }); assert(D.ok); let A1;
  for (const [p, u, c] of [[a, 'aaa', 'fighter'], [b, 'bbb', 'wizard']]) { const r = await p.call('register', { username: u, password: 'pw-' + u }); assert(r.ok); if (p === a) A1 = r.token; assert((await p.call('saveCharacter', hero(u, c))).ok); }
  const { code } = await dm.call('createRoom', { name: 't' }); for (const p of [a, b]) assert((await p.call('joinRoom', { code })).ok); await wait(30);
  const A = 'p:aaa', B = 'p:bbb', T = (p, id) => p.room.map.tokens[id], at = (p, id) => { const t = T(p, id); return [t.x + (t.ox || 0), t.y + (t.oy || 0)]; };
  const near = (g, w, d = .011) => assert(Math.hypot(g[0] - w[0], g[1] - w[1]) <= d, `อยู่ที่ ${g} ควรอยู่ที่ ${w}`);

  // ---- อัปรูป
  assert.equal((await upload('', PNG)).status, 401); assert.equal((await upload('__proto__', PNG)).status, 401); pass('อัปรูปโดยไม่ล็อกอินไม่ได้');
  assert.equal((await upload(A1, Buffer.from('<svg onload=alert(1)></svg> not an image'))).status, 400); pass('ไฟล์ที่ไม่ใช่รูปถูกปฏิเสธ แม้ตั้งชื่อว่ารูป');
  assert.equal((await upload(A1, Buffer.alloc(13 * 1024 * 1024, 1))).status, 413); pass('รูปเกิน 12 MB ถูกปฏิเสธ');
  const mapImg = (await upload(D.token, PNG)).id, hero1 = (await upload(A1, PNG)).id; assert(mapImg && hero1); const got = await fetch(`${URL0}/img/${hero1}`); assert.equal(got.headers.get('content-type'), 'image/png'); assert.deepEqual(Buffer.from(await got.arrayBuffer()), PNG);
  assert.equal((await fetch(`${URL0}/img/__proto__`)).status, 404); assert.equal((await fetch(`${URL0}/img/..%2fdb.json`)).status, 404); await wait(500); assert(!fs.readFileSync(path.join(DATA_DIR, 'db.json'), 'utf8').includes('iVBOR')); pass('รูปเก็บเป็นไฟล์ ไม่ยัดในฐานข้อมูล และเปิดดูได้ตรงเดิม');

  // ---- แมพจากรูป + จัดตาราง
  assert.equal(dm.room.casual, true); pass('ห้องใหม่เริ่มที่โหมดสบาย ๆ');
  await dm.ok('MAP_GEN', { theme: 'blank', w: 20, h: 30, bg: mapImg, bgFit: { x: -.4, y: -.25, w: 20.8, h: 31.2 }, lines: false, name: 'แมพรูป' });
  assert.deepEqual([a.room.map.w, a.room.map.h, a.room.map.bg, a.room.map.lines, a.room.map.fog], [20, 30, mapImg, false, false]); assert.deepEqual(a.room.map.bgFit, { x: -.4, y: -.25, w: 20.8, h: 31.2 }); assert(T(a, A)); pass('รูปแนวตั้งเป็นแมพได้ทันที ผู้เล่นเห็นรูปและยืนบนแมพแล้ว');
  await dm.ok('MAP_FIT', { w: 24, h: 24, bgFit: { x: 0, y: 0, w: 24, h: 36 }, lines: true }); assert.deepEqual([a.room.map.w, a.room.map.h, a.room.map.lines], [24, 24, true]); await dm.ok('MAP_UNDO'); assert.deepEqual([a.room.map.w, a.room.map.h, a.room.map.bgFit.w], [20, 30, 20.8]); pass('จัดตารางใหม่ภายหลังได้ และย้อนได้'); await dm.ok('MAP_REDO');
  await a.bad('MAP_FIT', { w: 9 }, /DM/); await dm.bad('MAP_FIT', { bg: 'imgไม่มีจริง' }, /ไม่พบรูป/); assert.equal((await dm.call('act', { type: 'MAP_FIT', bgFit: { w: 'x' }, w: 24, h: 24 })).error, undefined); assert(!dm.room.map.bgFit); pass('ค่าจัดตารางเพี้ยนไม่ทำให้แมพพัง');
  { const M = dm.room.map, t0 = T(a, A), cells = Array.from({ length: M.w * M.h }, (_, i) => Math.hypot(i % M.w - t0.x, (i / M.w | 0) - t0.y) < 3 ? '#' : '.').join(''); await dm.ok('MAP_FIT', { w: M.w, h: M.h, cells, walls: '0'.repeat(M.w * M.h) }); const t = T(a, A); assert.equal(dm.room.map.cells[t.y * M.w + t.x], '.'); await dm.ok('MAP_UNDO'); assert.equal(dm.room.map.cells[t0.y * M.w + t0.x], '.'); pass('เปลี่ยนรูปแล้วกำแพงใหม่ทับใคร คนนั้นขยับออกเอง ส่วนแมพย้อนได้'); }

  // ---- เดินอิสระ
  await dm.ok('PLACE', { id: A, x: 2, y: 6 }); await dm.ok('PLACE', { id: B, x: 2, y: 20 }); a.fx = []; b.fx = [];
  await a.ok('MOVE', { x: 7.35, y: 9.7 }); near(at(b, A), [7.35, 9.7]); const mv = b.fx.find(f => f.k === 'move' && f.id === A); assert.equal(mv.path.length, 2); near(mv.path[0], [2, 6]); pass('เดินไปกลางช่องไหนก็ได้ เป็นเส้นตรงเส้นเดียว');
  await a.ok('MOVE', { x: 999, y: -50 }); near(at(a, A), [23, 0]); await a.ok('MOVE', { x: 'abc', y: null }); near(at(a, A), [0, 0]); pass('พิกัดเพี้ยนไม่พาตัวละครหลุดแมพ');
  await dm.ok('MAP_PAINT', { cells: Array.from({ length: 23 }, (_, y) => [12, y]), t: '#' }); await a.ok('MOVE', { x: 9.5, y: 10 }); a.fx = [];
  await a.ok('MOVE', { x: 15.5, y: 10.25 }); near(at(a, A), [15.5, 10.25]); const w = a.fx.find(f => f.k === 'move' && f.id === A).path; assert(w.length > 2 && w.some(p => p[1] > 22.4)); pass('มีกำแพงขวางก็เดินอ้อมให้เอง ไม่ทะลุ');
  await dm.ok('MAP_PAINT', { cells: [[12, 23]], t: '#' }); await a.bad('MOVE', { x: 5, y: 5 }, /สิ่งกีดขวาง/); near(at(a, A), [15.5, 10.25]); pass('ห้องปิดตายเดินออกไม่ได้');
  await dm.ok('PLACE', { id: B, x: 18, y: 10 }); await a.ok('MOVE', { x: 18.1, y: 10 }); assert(Math.hypot(at(a, A)[0] - 18, at(a, A)[1] - 10) > .5); pass('เดินไปทับเพื่อนจะเบี่ยงออกให้เห็นทั้งคู่');
  await dm.ok('MAP_TRAP', { x: 20, y: 10, dc: 30, dmg: '1d4' }); await a.ok('MOVE', { x: 23, y: 10.1 }); assert(at(a, A)[0] < 21, 'กับดักต้องหยุดการเดิน'); assert(a.fx.some(f => f.style === 'trap')); pass('กับดักยังทำงานในโหมดสบาย ๆ');

  // ---- DM วางตรงไหนก็ได้
  await dm.ok('PLACE', { id: A, x: 12.2, y: 5.4 }); near(at(a, A), [12.2, 5.4]); pass('DM วางบนกำแพงได้'); await a.ok('MOVE', { x: 14, y: 5 }); near(at(a, A), [14, 5]); pass('ผู้เล่นที่ถูกวางบนกำแพงยังเดินออกมาได้');
  await a.bad('PLACE', { id: A, x: 3, y: 3 }, /DM/); await a.bad('PLACE_MANY', { list: [{ id: B, x: 3, y: 3 }] }, /DM/);
  await dm.ok('PLACE_MANY', { list: [{ id: A, x: 3.25, y: 3 }, { id: B, x: 5.25, y: 3 }, { id: 'm:ไม่มี', x: 1, y: 1 }] }); near(at(b, A), [3.25, 3]); near(at(b, B), [5.25, 3]); pass('ย้ายหลายตัวพร้อมกันได้ ผู้เล่นใช้คำสั่งนี้ไม่ได้');
  await dm.ok('SUMMON', { custom: { name: 'ยักษ์', hp: 60, ac: 5, atk: 20, dmg: '1d4' }, x: 8.4, y: 8.6 }); const mid = dm.room.monsters[0].id, M = 'm:' + mid; near(at(a, M), [8.4, 8.6]);

  // ---- รูปตัวละคร
  await a.ok('LOOK', { look: { img: hero1, style: 'stand', scale: 1.5 } }); const look = (p) => p.room.party.find(x => x.key === 'aaa').char.look; assert.deepEqual(look(b), { img: hero1, style: 'stand', scale: 1.5, flip: false }); pass('ผู้เล่นเปลี่ยนรูปตัวเองได้ ทุกคนเห็นทันที');
  await a.ok('LOOK', { id: B, look: { style: 'stand' } }); assert.equal(b.room.party.find(x => x.key === 'bbb').char.look, null); await a.ok('LOOK', { id: M, look: { style: 'coin' } }); assert(!dm.room.monsters[0].look); pass('ผู้เล่นเปลี่ยนรูปคนอื่นหรือมอนสเตอร์ไม่ได้');
  await dm.ok('LOOK', { id: M, look: { img: 'imgปลอม', style: 'x', scale: 99 }, size: 3 }); const mk = a.room.monsters[0]; assert.deepEqual([mk.look.img, mk.look.style, mk.look.scale, T(a, M).size], [null, 'coin', 2.2, 3]); pass('ค่าหน้าตาที่เพี้ยนถูกจัดให้อยู่ในขอบเขต');
  for (const [k, want] of [['art:duck-viking', 'art:duck-viking'], ['art:../server', null], ['art:ไม่มี', null]]) { await a.ok('LOOK', { look: { img: k } }); assert.equal(look(b).img, want); }
  assert.equal(dm.room.bestiary.find(m => m.name === 'ก็อบลิน').look.img, 'art:goblin'); await dm.ok('LOOK', { id: M, look: { img: mapImg, style: 'stand' } }); await a.ok('LOOK', { look: { img: hero1 } }); pass('ใช้ตัวละครที่แถมมาได้ ชื่อที่ไม่มีจริงไม่ผ่าน และมอนสเตอร์ตั้งต้นมีรูปแล้ว');
  await dm.ok('SUMMON', { custom: { name: 'ยักษ์', hp: 60, ac: 5, atk: 20, dmg: '1d4' }, x: 14, y: 14 }); await dm.ok('LOOK', { id: M, look: { img: mapImg, style: 'stand' }, size: 2, all: true }); assert(dm.room.monsters.every(m => m.look.img === mapImg && m.size === 2)); pass('เปลี่ยนรูปมอนสเตอร์ชื่อเดียวกันทุกตัวในครั้งเดียว');

  // ---- ต่อสู้แบบสบาย ๆ
  await dm.ok('MONSTER_REMOVE', { id: dm.room.monsters[1].id }); await dm.ok('PLACE', { id: A, x: 20, y: 20 }); await dm.ok('COMBAT_START'); const cur = () => { const c = dm.room.combat, o = c.order[c.turn]; return (o.type === 'player' ? 'p:' : 'm:') + o.id; };
  for (let i = 0; i < 4 && cur() !== B; i++) await dm.ok('COMBAT_NEXT'); await a.ok('MOVE', { x: 21.5, y: 2.5 }); near(at(a, A), [21.5, 2.5]); pass('ระหว่างสู้เดินได้โดยไม่ต้องรอตา');
  for (let i = 0; i < 4 && cur() !== A; i++) await dm.ok('COMBAT_NEXT'); await a.ok('ATK_DECLARE', { target: mid, using: 'ดาบยาว' }); assert.equal(a.room.action.dc, 5); pass('โจมตีได้โดยไม่ติดระยะและที่กำบัง'); await a.ok('ATK_HIT'); if (a.room.action?.stage === 'roll_dmg') await a.ok('ATK_DMG');

  // ---- กลับเป็นโหมดจริงจัง
  await a.bad('SET_OPT', { k: 'casual', v: false }, /DM/); await dm.ok('PLACE_MANY', { list: [{ id: A, x: 16.3, y: 16.2 }, { id: B, x: 16.1, y: 15.8 }] }); await dm.ok('SET_OPT', { k: 'casual', v: false });
  const ta = T(a, A), tb = T(a, B); assert(ta.ox === undefined && tb.oy === undefined && (ta.x !== tb.x || ta.y !== tb.y)); pass('เปลี่ยนเป็นจริงจังแล้วทุกตัวเข้าช่อง ไม่ซ้อนกัน');
  await a.bad('MOVE', { x: 2, y: 20 }, /ไกลเกินไป|ไม่ได้/); await dm.ok('PLACE', { id: A, x: 13.4, y: 20.6 }); assert.deepEqual(at(a, A), [13, 21]); await dm.ok('PLACE', { id: A, x: 13.4, y: 20.6, free: true }); near(at(a, A), [13.4, 20.6]); pass('โหมดจริงจัง: ผู้เล่นติดระยะ DM วางเข้าช่อง หรือปล่อยอิสระได้');
  assert(cur() === A); await a.ok('MOVE', { x: 15, y: 20 }); assert.deepEqual(at(a, A), [15, 20]); pass('เดินต่อจากจุดที่ไม่ตรงช่องแล้วกลับเข้าช่องเอง');
  await a.ok('END_TURN'); await dm.ok('PLACE', { id: B, x: 15, y: 20 }); assert.notDeepEqual(at(a, B), [15, 20]); pass('โหมดจริงจังวางทับกันจะเลื่อนไปช่องข้าง ๆ');

  const im = await dm.ok('MAP_IMPORT', { data: { name: 'จากไฟล์', w: 4, h: 4, cells: '.'.repeat(16), bg: mapImg, bgFit: { x: 0, y: 0, w: 4, h: 4 }, lines: false } }); const sc2 = JSON.parse(JSON.stringify(dm.room.map.scenes.find(x => x.id === im.id))); assert.equal(sc2.bg, mapImg); pass('แมพที่เปิดจากไฟล์พกรูปมาด้วย');
  { const dir = path.join(DATA_DIR, 'sweep'), db = { users: { a: { look: 'imgused' } }, rooms: {}, images: { imgused: { f: 'a.png', at: 0 }, imgold: { f: 'b.png', at: 0 }, imgnew: { f: 'c.png', at: Date.now() }, imglegacy: 'data:image/png;base64,AA' } }; fs.mkdirSync(dir); for (const k of 'abc') fs.writeFileSync(path.join(dir, k + '.png'), 'x');
    const I = require('../images.js')({ app: { get() { }, post() { }, use() { } }, db, dir, uid: () => 'x', save() { }, userOf() { } }); assert.equal(I.sweep(), 1); assert.deepEqual(Object.keys(db.images), ['imgused', 'imgnew', 'imglegacy']); await new Promise(r => setTimeout(r, 100)); assert(!fs.existsSync(path.join(dir, 'b.png')) && fs.existsSync(path.join(dir, 'a.png'))); pass('ลบเฉพาะรูปเก่าที่ไม่มีใครใช้'); }

  console.log(`casual: ผ่าน ${n} ชุด`); done(0);
})().catch(e => { console.error(e); done(1); });
function done(c) { srv.kill(); setTimeout(() => { fs.rmSync(DATA_DIR, { recursive: true, force: true }); process.exit(c); }, 200); }
