// "ทำอะไรก็ได้": คำขอของผู้เล่น -> DM ตัดสิน -> ทอย -> ผลบนแมพ, DM ขอให้ทอย, การ์ดที่คิดเอง, จอผู้เล่น, ห้องสร้างแมพ
process.exitCode = 1;      // ถ้าเซิร์ฟเวอร์ล้มก่อนจบ ต้องนับว่าไม่ผ่าน
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { spawn } = require('child_process'); const { io } = require('socket.io-client');
const PORT = 4000 + Math.floor(Math.random() * 90), DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dnd-free-'));
const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT, DATA_DIR, DM_USERNAME: 'dm', DM_PASSWORD: 'test-only-pw' }, stdio: ['ignore', 'pipe', 'inherit'] });
const wait = (ms) => new Promise(r => setTimeout(r, ms)); let n = 0; const pass = (t) => { n++; console.log('  ✓', t); };
class P {
  constructor() { this.s = io(`http://localhost:${PORT}`); this.fx = []; this.rolls = []; this.s.on('room', v => { this.room = v.lib === 'same' ? { ...v, spells: this.room.spells, bestiary: this.room.bestiary, tales: this.room.tales } : v; this.fx.push(...(v.fx || [])); }); this.s.on('rolled', r => this.rolls.push(r)); }
  call(ev, d) { return new Promise(r => this.s.emit(ev, /^(createRoom|joinRoom|watch)$/.test(ev) ? { ...d, lite: true } : d, r)); }
  async ok(type, d = {}) { const r = await this.call('act', { type, ...d }); assert(!r.error, `${type}: ${r.error}`); await wait(12); return r; }
  async bad(type, d, re) { const r = await this.call('act', { type, ...d }); assert(r.error && re.test(r.error), `${type} ควรถูกปฏิเสธ ได้: ${JSON.stringify(r)}`); }
}
const hero = (name, classKey) => ({ name, classKey, raceKey: 'human', charClass: classKey, stats: { STR: 16, DEX: 14, CON: 14, INT: 16, WIS: 14, CHA: 10 }, maxHp: 80, maxSp: 20, ac: 14, speed: '30ft', startWeapon: { name: 'ดาบยาว', damage: '1d8' } });
(async () => {
  await new Promise(r => srv.stdout.on('data', d => /พร้อมใช้งาน/.test(d) && r()));
  const dm = new P(), a = new P(), b = new P(), tok = (await dm.call('login', { username: 'dm', password: 'test-only-pw' })).token; assert(tok);
  for (const [p, u, c] of [[a, 'aaa', 'fighter'], [b, 'bbb', 'wizard']]) { assert((await p.call('register', { username: u, password: 'pw-' + u })).ok); assert((await p.call('saveCharacter', hero(u, c))).ok); }
  const { code } = await dm.call('createRoom', { name: 't' }); await dm.ok('SET_OPT', { k: 'casual', v: false }); for (const p of [a, b]) assert((await p.call('joinRoom', { code })).ok); await wait(30);
  await dm.ok('MAP_GEN', { theme: 'blank', w: 24, h: 14 }); await dm.ok('PLACE', { id: 'p:aaa', x: 4, y: 6 }); await dm.ok('PLACE', { id: 'p:bbb', x: 4, y: 9 });
  await dm.ok('SUMMON', { custom: { name: 'ยาม', icon: 'ogre', hp: 100, ac: 5, atk: 1, dmg: '1d4', speed: 30, range: 5 }, x: 6, y: 6 }); await wait(30);
  const M = 'm:' + dm.room.monsters[0].id, hp = () => dm.room.monsters[0].hp, T = (id) => dm.room.map.tokens[id], ask = (p = dm) => p.room.asks.at(-1), me = (p, k) => p.room.party.find(x => x.key === k).char;
  assert.equal(dm.room.monsters[0].icon, 'ogre'); assert(!dm.room.logs.some(l => /ogre/.test(l.text || ''))); pass('ไอคอนแบบชื่อภาพใช้ได้และไม่โผล่ในบันทึก');

  // --- ทำอะไรก็ได้ นอกการต่อสู้
  await a.bad('TRY', { text: '' }, /พิมพ์/); await dm.bad('TRY', { text: 'x y' }, /DM/); await a.ok('TRY', { text: 'ถีบยามให้กระเด็นตกโต๊ะ', target: M }); assert.equal(ask().stage, 'ask'); assert.equal(ask().targetName, 'ยาม'); assert.equal(ask().when, 'explore');
  await a.bad('RULE', { id: ask().id, verdict: 'yes' }, /DM/); await b.bad('TRY_ROLL', {}, /ยังไม่มี/); pass('ผู้เล่นขอทำอะไรก็ได้ แต่ตัดสินเองไม่ได้');
  await dm.ok('RULE', { id: ask().id, verdict: 'yes', eff: { dmg: '1d6', push: 2, status: 'ล้ม (Prone)', fx: 'slash' } }); assert(hp() < 100); assert.equal(T(M).x, 8); assert(dm.room.monsters[0].statuses.includes('ล้ม (Prone)')); assert(a.fx.some(f => f.k === 'hit')); assert.equal(ask().stage, 'done'); assert(ask(a).result.lines.length >= 3); pass('"ได้เลย": ดาเมจ ผลัก และสถานะเกิดบนแมพจริง');
  await a.ok('TRY', { text: 'บินขึ้นฟ้า' }); assert.equal(dm.room.asks.length, 1); await dm.ok('RULE', { id: ask().id, verdict: 'no', reason: 'ไม่มีปีก' }); assert(ask(a).result.no); assert(a.room.logs.some(l => /ไม่มีปีก/.test(l.text))); pass('"ทำไม่ได้": ผู้เล่นเห็นเหตุผล');

  // --- ให้ทอย: DC แน่นอน + ผลเมื่อพลาด + SP + ซ่อน DC
  await b.ok('TRY', { text: 'เสกน้ำแข็งให้พื้นลื่น', x: 8, y: 6 }); await dm.bad('RULE', { id: ask().id, verdict: 'roll', stat: 'INT', dc: 1, eff: { sp: 99 } }, /SP/);
  const sp0 = me(dm, 'bbb').sp, h0 = hp(); await dm.ok('RULE', { id: ask().id, verdict: 'roll', stat: 'INT', dc: 1, mode: 'ADV', prof: true, hide: true, eff: { sp: 3, dmg: '2d6', size: 10, fx: 'ice' }, fail: { dmg: '1d4' } });
  assert.equal(ask(b).stage, 'roll'); assert.equal(ask(b).rule.dc, null); assert.equal(ask(b).eff, undefined); assert.equal(ask().rule.bonus, 5); await b.bad('TRY', { text: 'เปลี่ยนใจ' }, /ทอย/); assert.equal(me(dm, 'bbb').sp, sp0 - 3); b.fx = []; await b.ok('TRY_ROLL');
  const r = ask().result; if (r.ok) { assert(hp() < h0); assert(b.fx.some(f => f.k === 'aoe' && f.style === 'ice')); } else assert(me(dm, 'bbb').hp < 80); assert(b.rolls.at(-1).rolls.length === 2); pass(`ให้ทอย: ทอยได้ ${r.total} ${r.ok ? 'สำเร็จ ลงพื้นที่จริง' : 'พลาด โดนผลเสีย'} และหัก SP`);
  await a.ok('TRY', { text: 'งัดข้อกับยาม', target: M }); await dm.ok('RULE', { id: ask().id, verdict: 'roll', stat: 'STR', contest: true }); assert.equal(ask(a).rule.contest, 'ยาม'); await a.ok('TRY_ROLL'); assert(/ยาม ทอยได้/.test(ask(a).result.vs)); pass('ทอยสู้กันได้ (contest)');
  await a.ok('TRY', { text: 'กระโดดข้ามไปบนระเบียง', x: 12, y: 3 }); await dm.ok('RULE', { id: ask().id, verdict: 'yes', eff: { move: true } }); assert.deepEqual([T('p:aaa').x, T('p:aaa').y], [12, 3]); assert(b.fx.some(f => f.leap)); pass('ย้ายตัวไปจุดที่บอกได้');

  // --- ในเทิร์น: ใช้แอ็กชัน / นอกเทิร์นก็ขอได้
  await dm.ok('COMBAT_START'); const cur = () => { const c = dm.room.combat, o = c.order[c.turn]; return o.id; }; for (let i = 0; i < 5 && cur() !== 'aaa'; i++) await dm.ok('COMBAT_NEXT');
  await b.ok('TRY', { text: 'ตะโกนเตือนเพื่อน' }); assert.equal(dm.room.asks.find(x => x.key === 'bbb').when, 'off'); await dm.ok('RULE', { id: dm.room.asks.find(x => x.key === 'bbb').id, verdict: 'yes' }); assert.equal(dm.room.combat.res.acted, false);
  await a.ok('TRY', { text: 'คว้าโคมไฟขว้าง', target: M }); await dm.ok('RULE', { id: dm.room.asks.find(x => x.key === 'aaa').id, verdict: 'yes', eff: { dmg: '1d4', fx: 'fire' } }); assert.equal(dm.room.combat.res.acted, true); await a.bad('DASH', {}, /แอ็กชัน/); pass('ทำในเทิร์นตัวเองใช้แอ็กชัน นอกเทิร์นไม่กินของใคร'); await dm.ok('COMBAT_END');

  // --- DM ขอให้ทอย
  await a.bad('CALL', { keys: ['bbb'], stat: 'DEX', dc: 40 }, /DM/); await dm.ok('PLAYER', { key: 'aaa', hpDelta: 99 }); await dm.ok('PLAYER', { key: 'bbb', hpDelta: 99 }); await dm.ok('CALL', { keys: ['aaa', 'bbb'], stat: 'DEX', dc: 40, reason: 'หินถล่ม', fail: { dmg: '2d6', half: true } }); const c = a.room.calls[0]; assert.equal(c.dc, 40); await a.ok('CALL_ROLL', { id: c.id }); await a.bad('CALL_ROLL', { id: c.id }, /ไม่มี/); assert(me(dm, 'aaa').hp < 80); assert.equal(me(dm, 'bbb').hp, 80); await b.ok('CALL_ROLL', { id: c.id }); assert(me(dm, 'bbb').hp < 80); await dm.ok('CALL_END', { id: c.id }); assert(!a.room.calls.length); pass('DM ขอให้ทอยพร้อมกันหลายคน พลาดแล้วโดนผล');
  await dm.ok('PLAYER', { key: 'aaa', hpDelta: -10 }); const hA = me(dm, 'aaa').hp; await dm.ok('DM_DO', { text: 'น้ำพุศักดิ์สิทธิ์', eff: { heal: '2d4', size: 15 }, ...T('p:aaa') }); assert(me(dm, 'aaa').hp > hA); await dm.bad('DM_DO', { eff: { dmg: '1d6' } }, /เลือกเป้า/); pass('DM ทำให้เกิดเรื่องบนแมพได้เอง');

  // --- การ์ดท่าที่คิดเอง
  await a.bad('CARD_ASK', { card: { n: 'หมัดมังกร' } }, /อธิบาย/); await a.ok('CARD_ASK', { card: { n: 'หมัดมังกร', desc: 'ต่อยจนไฟลุก', kind: 'attack', range: 5, dmg: '9d9', fx: 'fire', icon: 'punch', cost: 1 } }); assert.equal(dm.room.wishes.length, 1); assert.equal(b.room.wishes.length, 0); await a.bad('CARD_OK', { id: dm.room.wishes[0].id }, /DM/);
  await dm.ok('CARD_OK', { id: dm.room.wishes[0].id, card: { dmg: '1d10' } }); const card = me(a, 'aaa').cards[0]; assert.equal(card.dmg, '1d10'); assert.equal(card.n, 'หมัดมังกร'); assert.equal(me(b, 'aaa').cards, undefined); await dm.ok('PLACE', { id: 'p:aaa', x: T(M).x - 1, y: T(M).y }); await dm.ok('COMBAT_START'); for (let i = 0; i < 5 && cur() !== 'aaa'; i++) await dm.ok('COMBAT_NEXT');
  await a.ok('CAST', { spell: card.id, target: M }); assert.equal(a.room.action.using, 'หมัดมังกร'); await a.ok('ATK_HIT'); await dm.ok('COMBAT_END'); pass('ท่าที่ผู้เล่นคิด DM ปรับแล้วใช้ในการต่อสู้ได้จริง');
  await dm.ok('CARD_GIVE', { key: 'bbb', card: { n: 'พูดกับหิน', desc: 'ถามหินว่าเห็นอะไร', kind: 'free', cost: 2 } }); const free = me(b, 'bbb').cards[0]; await b.bad('CAST', { spell: free.id }, /DM ตัดสิน/); await b.ok('TRY', { card: free.id, text: 'ถามกำแพงว่าใครผ่านมา' }); assert.equal(dm.room.asks.find(x => x.key === 'bbb').card.cost, 2); await b.ok('CARD_DROP', { id: free.id }); assert.equal(me(b, 'bbb').cards.length, 0); pass('การ์ดแบบอิสระส่งให้ DM ตัดสินทุกครั้ง');

  // --- จอผู้เล่นที่ DM เปิดดู: เห็นเท่าผู้เล่นและสั่งอะไรไม่ได้
  await dm.ok('MAP_SET', { fog: true, light: 'bright' }); await dm.ok('TOKEN_HIDE', { id: M }); const w = new P(); assert((await w.call('resume', { token: tok })).me); assert((await w.call('watch', { code, as: 'aaa' })).ok); await wait(30); assert.equal(w.room.watch, 'aaa'); assert.equal(w.room.isDM, false); assert.equal(w.room.monsters.length, 0); assert(!JSON.stringify(w.room).includes('"spawn"')); assert.equal(w.room.bestiary, undefined);
  assert(/ดูได้อย่างเดียว/.test((await w.call('act', { type: 'MAP_GEN', theme: 'cave' })).error)); assert(/ดูได้อย่างเดียว/.test((await w.call('roll', { sides: 20 })).error)); assert(/เฉพาะ DM/.test((await a.call('watch', { code, as: 'bbb' })).error)); await dm.call('roll', { sides: 20, secret: true }); await wait(20); assert.equal(w.rolls.length, 0); assert((await w.call('watch', { code, as: '*' })).ok); await wait(20); assert.equal(w.room.watch, '*'); assert(w.room.party.every(p => p.char.gold === undefined)); pass('DM ดูจอผู้เล่นได้ เห็นเท่าที่ผู้เล่นเห็น และสั่งอะไรไม่ได้'); w.s.close();

  // --- ห้องสร้างแมพ: แก้อีกแผ่นโดยผู้เล่นไม่รู้
  const live = dm.room.map.id, g = await dm.ok('MAP_GEN', { theme: 'dungeon', w: 30, h: 20, stay: true, name: 'ห้องลับ', seed: 3 }); assert(g.id); assert.equal(a.room.map.id, live); await dm.call('editScene', { id: g.id }); for (let i = 0; i < 100 && dm.room.map.id !== g.id; i++) await wait(20); assert.equal(dm.room.map.id, g.id); assert.equal(dm.room.map.live, false); assert.equal(a.room.map.id, live); const cells = dm.room.map.cells;
  await dm.ok('MAP_PAINT', { scene: g.id, list: [{ t: '#', cells: [[2, 2], [3, 2]] }, { t: 'L', cells: [[4, 4]] }] }); assert.equal(dm.room.map.cells[4 * 30 + 4], 'L'); await dm.ok('MAP_PROP', { scene: g.id, x: 5, y: 5, ic: 'table', tx: 'โต๊ะประชุม', note: 'มีจดหมายซ่อนอยู่' }); await dm.ok('MAP_PROP', { scene: g.id, x: 6, y: 5, tx: 'ลับ', hide: true }); await dm.ok('SUMMON', { scene: g.id, custom: { name: 'บอส', hp: 9 }, x: 10, y: 8 }); assert.equal(dm.room.map.props.length, 2); assert(!JSON.stringify(a.room).includes('บอส') && !JSON.stringify(a.room).includes('โต๊ะประชุม')); assert(Object.keys(dm.room.map.tokens).length === 1);
  await dm.ok('MAP_UNDO', { scene: g.id }); await dm.ok('MAP_UNDO', { scene: g.id }); await dm.ok('MAP_UNDO', { scene: g.id }); assert.equal(dm.room.map.cells, cells); assert.equal(dm.room.map.props.length, 0); await dm.ok('MAP_REDO', { scene: g.id }); await dm.ok('MAP_REDO', { scene: g.id }); await dm.ok('MAP_REDO', { scene: g.id }); assert.equal(dm.room.map.props.length, 2); pass('แก้แมพแผ่นอื่นล่วงหน้า พร้อมของตกแต่ง โน้ตลับ ย้อนและทำซ้ำ');
  await dm.ok('MAP_RESIZE', { scene: g.id, w: 20, h: 12 }); assert.equal(dm.room.map.cells.length, 240); const cp = await dm.ok('MAP_COPY', { id: g.id }); assert(dm.room.map.scenes.some(s => s.id === cp.id)); const im = await dm.ok('MAP_IMPORT', { data: { name: 'นำเข้า', theme: 'cave', w: 10, h: 8, cells: '.'.repeat(80), props: [{ ic: 'barrel', x: 2, y: 2 }] } }); assert(im.id); await dm.bad('MAP_IMPORT', { data: { w: 10, h: 8, cells: '<script>' } }, /ไม่ใช่แมพ/); await a.bad('MAP_PROP', { x: 1, y: 1, tx: 'x' }, /DM/); pass('ย่อขยาย ทำสำเนา และนำเข้าแมพ');
  await dm.call('editScene', { id: null }); await dm.ok('MAP_SWITCH', { id: g.id }); await dm.ok('MAP_FOG', { all: true, on: false }); assert.equal(a.room.map.id, g.id); assert(a.room.map.props.some(p => p.tx === 'โต๊ะประชุม')); assert(!JSON.stringify(a.room.map.props).includes('จดหมาย') && !JSON.stringify(a.room.map.props).includes('ลับ')); pass('พาปาร์ตี้ไปแผ่นใหม่: เห็นของตกแต่ง ไม่เห็นโน้ตลับ');
  await a.ok('TINT', { i: 5 }); assert.equal(b.room.tint.aaa, 5); await b.bad('TINT', { i: 5 }, /ใช้สีนี้/); pass('เลือกสีประจำตัวไม่ซ้ำกัน');
  console.log(`freeplay: ผ่าน ${n} ชุด`); done(0);
})().catch(e => { console.error(e); done(1); });
function done(c) { srv.kill(); setTimeout(() => { fs.rmSync(DATA_DIR, { recursive: true, force: true }); process.exit(c); }, 200); }
