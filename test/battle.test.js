// เปิดเซิร์ฟเวอร์จริงบนฐานข้อมูลชั่วคราว แล้วเล่นผ่าน socket เหมือนผู้เล่น
process.exitCode = 1;      // ถ้าเซิร์ฟเวอร์ล้มก่อนจบ ต้องนับว่าไม่ผ่าน
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { spawn } = require('child_process'); const { io } = require('socket.io-client'); const Grid = require('../public/grid.js');
const PORT = 3900 + Math.floor(Math.random() * 90), DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dnd-test-'));
const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT, DATA_DIR, DM_USERNAME: 'dm', DM_PASSWORD: 'test-only-pw' }, stdio: ['ignore', 'pipe', 'inherit'] });
const wait = (ms) => new Promise(r => setTimeout(r, ms)); let n = 0; const pass = (t) => { n++; console.log('  ✓', t); };
class P {
  constructor() { this.s = io(`http://localhost:${PORT}`); this.fx = []; this.s.on('room', v => { this.room = v.lib === 'same' ? { ...v, spells: this.room.spells, bestiary: this.room.bestiary, tales: this.room.tales } : v; this.fx.push(...(v.fx || [])); }); }
  call(ev, d) { return new Promise(r => this.s.emit(ev, /^(createRoom|joinRoom|watch)$/.test(ev) ? { ...d, lite: true } : d, r)); }
  async act(type, d = {}) { const r = await this.call('act', { type, ...d }); return r; }
  async ok(type, d) { const r = await this.act(type, d); assert(!r.error, `${type}: ${r.error}`); await wait(15); }
  async bad(type, d, re) { const r = await this.act(type, d); assert(r.error && re.test(r.error), `${type} ควรถูกปฏิเสธ ได้: ${JSON.stringify(r)}`); }
}
const hero = (name, classKey, extra = {}) => ({ name, classKey, raceKey: 'human', charClass: classKey, stats: { STR: 16, DEX: 14, CON: 14, INT: 16, WIS: 14, CHA: 10 }, maxHp: 200, maxSp: 20, ac: 14, speed: '30ft', startWeapon: { name: 'ดาบยาว', damage: '1d8' }, ...extra });

(async () => {
  await new Promise(r => srv.stdout.on('data', d => /พร้อมใช้งาน/.test(d) && r()));
  const dm = new P(), a = new P(), b = new P();
  assert((await dm.call('login', { username: 'dm', password: 'test-only-pw' })).ok);
  for (const [p, u, c] of [[a, 'aaa', 'fighter'], [b, 'bbb', 'wizard']]) { assert((await p.call('register', { username: u, password: 'pw-' + u })).ok); assert((await p.call('saveCharacter', hero(u, c))).ok); }
  const { code } = await dm.call('createRoom', { name: 't' }); await dm.act('SET_OPT', { k: 'casual', v: false }); await dm.act('SET_OPT', { k: 'askUse', v: false }); for (const p of [a, b]) assert((await p.call('joinRoom', { code })).ok); await wait(30);
  const T = (p, id) => p.room.map.tokens[id], A = 'p:aaa', B = 'p:bbb';

  // แมพเปล่าเพื่อคุมสถานการณ์
  await dm.ok('MAP_GEN', { theme: 'blank', w: 24, h: 14 }); assert(T(a, A) && T(a, B)); pass('ปาร์ตี้ถูกวางบนแมพใหม่อัตโนมัติ');
  await a.bad('MAP_PAINT', { cells: [[3, 3]], t: '#' }, /DM/); await a.bad('PLACE', { id: A, x: 9, y: 9 }, /DM/); pass('ผู้เล่นแก้แมพหรือวาร์ปตัวเองไม่ได้');
  await dm.ok('PLACE', { id: A, x: 2, y: 6 }); await dm.ok('PLACE', { id: B, x: 2, y: 9 });
  await a.ok('MOVE', { x: 6, y: 6 }); assert.deepEqual([T(b, A).x, T(b, A).y], [6, 6]); assert(b.fx.some(f => f.k === 'move' && f.path.length === 5)); pass('เดินแล้วทุกคนเห็นเส้นทางเดียวกัน');
  // โหมดจริงจังนอกการต่อสู้: เดินได้ช่วงละสองเท่าของความเร็ว แล้วรอ DM ให้เดินต่อ
  assert.equal(a.room.trek[A.slice(2)], 8); await a.ok('MOVE', { x: 14, y: 6 }); assert.equal(a.room.trek[A.slice(2)], 0); assert.equal(b.room.trek[B.slice(2)], 12); await a.bad('MOVE', { x: 13, y: 6 }, /รอ DM ให้เดินต่อ/); await a.bad('WALK_ON', {}, /DM/); await dm.ok('WALK_ON'); assert.equal(a.room.trek[A.slice(2)], 12);
  await a.bad('MOVE', { x: 1, y: 11 }, /ไกลเกินไป/); await a.ok('MOVE', { x: 6, y: 6 }); pass('โหมดจริงจัง: เดินได้เป็นช่วง ครบแล้วรอ DM ให้เดินต่อ');
  await dm.ok('SET_OPT', { k: 'roam', v: true }); assert.equal(a.room.trek, null); await a.ok('MOVE', { x: 14, y: 6 }); await a.ok('MOVE', { x: 6, y: 6 }); pass('DM เปิดเดินอิสระได้');
  await a.bad('MOVE', { x: 0, y: 6 }, /ไม่ได้/); await a.bad('MOVE', { x: 2, y: 9 }, /ไม่ได้/); pass('เดินเข้ากำแพงหรือทับเพื่อนไม่ได้');

  // หมอก + ผนังกั้นทั้งแผ่น: มอนสเตอร์อีกฝั่งต้องไม่หลุดไปถึงผู้เล่น
  await dm.ok('MAP_PAINT', { cells: Array.from({ length: 14 }, (_, y) => [12, y]), t: '#' }); await dm.ok('MAP_FOG', { all: true, on: true }); await dm.ok('MAP_SET', { fog: true, light: 'bright' });
  await dm.ok('SUMMON', { custom: { name: 'จอมหลบซ่อน', icon: '👹', hp: 60, ac: 5, atk: 20, dmg: '1d4', speed: 30, range: 5 }, x: 16, y: 6 }); await wait(30);
  const mid = dm.room.monsters[0].id, M = 'm:' + mid; assert(T(dm, M)); assert(!T(a, M) && !a.room.monsters.length && !JSON.stringify(a.room).includes('จอมหลบซ่อน')); assert(a.room.map.cells.includes('?')); pass('ศัตรูหลังกำแพงไม่ถูกส่งไปหาผู้เล่นเลย (การ์ด บันทึก แมพ)');
  await dm.ok('MAP_PAINT', { cells: [[12, 6]], t: '+' }); assert(!T(a, M)); await a.bad('INTERACT', { x: 12, y: 6 }, /ติดกัน/); await a.ok('MOVE', { x: 11, y: 6 }); await a.ok('INTERACT', { x: 12, y: 6 }); assert(T(a, M)); pass('เปิดประตูแล้วเห็นศัตรู');

  // ต่อสู้
  await dm.ok('COMBAT_START'); const turnOf = () => { const c = dm.room.combat, o = c.order[c.turn]; return (o.type === 'player' ? 'p:' : 'm:') + o.id; };
  const until = async (id) => { for (let i = 0; i < 9 && turnOf() !== id; i++) await dm.ok('COMBAT_NEXT'); assert.equal(turnOf(), id); };
  await until(A); await b.bad('MOVE', { x: 3, y: 9 }, /ยังไม่ถึงตา/); await a.bad('ATK_DECLARE', { target: mid, using: 'ดาบยาว' }, /ไกลเกินไป/); await a.bad('MOVE', { x: 4, y: 12 }, /ไกลเกินไป/); pass('นอกตา นอกระยะ และเดินเกินความเร็วถูกปฏิเสธ');
  await a.ok('MOVE', { x: 15, y: 6 }); assert.equal(a.room.combat.res.moved, 4);
  await a.ok('ATK_DECLARE', { target: mid, using: 'ดาบยาว' }); assert.equal(a.room.action.stage, 'roll_hit'); assert.equal(a.room.action.dmg, '1d8+3'); assert.equal(a.room.action.bonus, 5); assert.equal(a.room.action.dc, 5); pass('กติกาอัตโนมัติ: ใช้ AC ดาเมจอาวุธ และโบนัสจริง');
  await a.ok('ATK_HIT'); if (a.room.action.stage === 'roll_dmg') { const hp = dm.room.monsters[0].hp; await a.ok('ATK_DMG'); assert.equal(dm.room.monsters[0].hp, hp - a.room.action.dmgResult.total); }
  await a.bad('ATK_DECLARE', { target: mid, using: 'ดาบยาว' }, /แอ็กชัน/); await a.bad('DASH', {}, /แอ็กชัน/); pass('หนึ่งเทิร์นหนึ่งแอ็กชัน');
  a.fx = []; await a.ok('MOVE', { x: 14, y: 6 }); assert.equal(T(a, A).x, 15); assert.equal(a.room.combat.warn.who.length, 1); assert.equal(b.room.combat.warn, undefined); assert.equal(dm.room.combat.warn, undefined); pass('จะโดนตีฉวยโอกาส: เตือนก่อน ยังไม่เดิน');
  const OA = () => dm.room.combat.oa; await a.ok('MOVE', { x: 14, y: 6, sure: true }); assert.equal(OA().mine, true); assert.equal(a.room.combat.oa.mine, false); assert(!a.fx.some(f => f.k === 'hit' && f.label === 'ฉวยโอกาส')); await a.bad('END_TURN', {}, /ฉวยโอกาส/); await a.bad('OA', { id: OA().id, yes: false }, /./);
  await dm.ok('OA', { id: OA().id, yes: true }); assert.equal(OA(), undefined); assert(a.fx.some(f => f.k === 'hit' && f.label === 'ฉวยโอกาส')); assert.equal(T(a, A).x, 14); pass('ฝั่งที่ได้จังหวะเป็นคนเลือกตีฉวยโอกาส ไม่มีการตีเองทันที');
  await until(M); await until(A); a.fx = []; await a.ok('MOVE', { x: 15, y: 6 }); await a.ok('MOVE', { x: 14, y: 6, sure: true }); await dm.ok('OA', { id: OA().id, yes: false }); assert(!a.fx.some(f => f.label === 'ฉวยโอกาส')); assert.equal(T(a, A).x, 14); pass('ปล่อยไปก็ได้ แล้วเดินต่อจนถึงที่หมาย');
  await until(M); await until(A); a.fx = []; await a.ok('MOVE', { x: 15, y: 6 }); await a.ok('DISENGAGE'); await a.ok('MOVE', { x: 13, y: 6 }); assert(!a.fx.some(f => f.label === 'ฉวยโอกาส')); pass('Disengage ถอยได้ปลอดภัย');

  await until(M); const before = T(dm, M).x; await dm.ok('MON_AUTO'); assert(T(dm, M).x < before && dm.room.action?.hit); pass('AI มอนสเตอร์เดินเข้าหาและโจมตีเอง');
  await dm.bad('MON_AUTO', {}, /ลงมือไปแล้ว/);

  // คาถา
  await until(B); await dm.ok('PLACE', { id: B, x: 13, y: 9 }); await dm.ok('PLACE', { id: A, x: 13, y: 2 }); await dm.ok('PLACE', { id: M, x: 18, y: 9 });
  await b.bad('CAST', { spell: 'fireball', x: 18, y: 9 }, /เลเวล 5/); await b.bad('CAST', { spell: 'curewounds', target: B }, /ใช้ท่านี้ไม่ได้/);
  await dm.ok('RESET_ACTION'); const hp1 = dm.room.monsters[0].hp; const sp1 = b.room.party.find(p => p.key === 'bbb').char.sp;
  await b.ok('CAST', { spell: 'missile', target: M }); assert(dm.room.monsters[0].hp <= hp1 - 6); assert.equal(b.room.party.find(p => p.key === 'bbb').char.sp, sp1 - 2); pass('Magic Missile โดนแน่นอนและหัก SP');
  await dm.ok('GIVE_XP', { key: '*', amount: 7000 }); await dm.ok('RESET_ACTION'); await dm.ok('PLACE', { id: A, x: 17, y: 11 }); const ha = a.room.party[0].char.hp, hm = dm.room.monsters[0].hp;
  await b.ok('CAST', { spell: 'fireball', x: 18, y: 9 }); assert(dm.room.monsters[0].hp < hm); assert(a.room.party[0].char.hp < ha); assert(b.fx.some(f => f.k === 'aoe' && f.hits.length === 2)); pass('Fireball โดนทั้งศัตรูและเพื่อนในวง');
  await dm.ok('RESET_ACTION'); await b.ok('CAST', { spell: 'mistystep', x: 14, y: 3 }); assert.equal(T(b, B).y, 3); pass('Misty Step วาร์ปได้');

  // สถานะที่มีเวลาหมดอายุ, กับดัก, ลาวา
  await dm.ok('COMBAT_END'); await dm.ok('PLACE', { id: A, x: 4, y: 3 }); await dm.ok('MAP_TRAP', { x: 6, y: 3, dmg: '1d4', dc: 30 }); assert(!JSON.stringify(a.room.map.traps).includes('6')); const h0 = a.room.party[0].char.hp; await a.ok('MOVE', { x: 9, y: 3 }); assert.equal(T(a, A).x, 6); assert(a.room.party[0].char.hp < h0); pass('กับดักซ่อนจากผู้เล่น และหยุดการเดินเมื่อเหยียบ');
  await dm.ok('MAP_PAINT', { cells: [[7, 3]], t: 'C' }); const g0 = a.room.party[0].char.gold; await a.ok('INTERACT', { x: 7, y: 3 }); assert(a.room.party[0].char.gold > g0); await a.bad('INTERACT', { x: 7, y: 3 }, /ว่าง/); pass('หีบเปิดได้ครั้งเดียว');
  await dm.ok('MAP_UNDO'); assert.equal(dm.room.map.cells[3 * 24 + 7], '.');

  // มอนสเตอร์เล่นเอง + รางวัล
  await dm.ok('MONSTER', { id: mid, hpDelta: 999 }); await dm.ok('SET_OPT', { k: 'autoMon', v: true }); await dm.ok('COMBAT_START'); await until(M); const r0 = dm.room.combat.round + ':' + dm.room.combat.turn; await wait(5600); assert.notEqual(dm.room.combat.round + ':' + dm.room.combat.turn, r0); pass('โหมดมอนสเตอร์อัตโนมัติเล่นและจบเทิร์นเอง');
  a.fx = []; await dm.ok('MONSTER', { id: mid, hpDelta: -9999 }); await dm.ok('REWARD_ALL'); assert.equal(dm.room.monsters.length, 0); assert(!T(dm, M)); pass('แจกรางวัลรวมแล้วเก็บศพออกจากแมพ');
  await dm.ok('MAP_GEN', { theme: 'dungeon', w: 34, h: 24, populate: true, seed: 5 }); assert(dm.room.monsters.length > 1 && dm.room.map.traps.length); assert.equal(a.room.map.traps.length, 0); pass('สร้างดันเจี้ยนพร้อมมอนสเตอร์และกับดัก');
  await dm.ok('MAP_SWITCH', { id: dm.room.map.scenes[0].id }); assert.equal(a.room.monsters.length, 0); pass('สลับแมพ: มอนสเตอร์อยู่กับแมพของมัน');
  // กลุ่มที่ยังไม่เจอไม่ถูกดึงเข้ามาสู้ แต่เข้าร่วมทันทีที่ถูกพบ
  await dm.ok('MAP_GEN', { theme: 'blank', w: 24, h: 14 }); const sid = dm.room.map.id; await dm.ok('MAP_SET', { fog: true, light: 'bright' }); await dm.ok('PLACE', { id: A, x: 3, y: 5 }); await dm.ok('PLACE', { id: B, x: 3, y: 8 }); await dm.ok('MAP_PAINT', { cells: Array.from({ length: 14 }, (_, y) => [12, y]), t: '#' });
  const foe = (name, x) => dm.ok('SUMMON', { custom: { name, icon: '👹', hp: 60, ac: 5, atk: 1, dmg: '1d4', speed: 30, range: 5 }, x, y: 5 }); await foe('ใกล้', 8); await foe('ไกล', 21);
  await dm.ok('COMBAT_START'); const foes = () => dm.room.combat.order.filter(o => o.type === 'monster').map(o => o.name); assert.deepEqual(foes(), ['ใกล้']); pass('เริ่มสู้เฉพาะศัตรูที่เจอแล้ว');
  await dm.ok('MAP_PAINT', { cells: [[12, 5]], t: '.' }); assert.deepEqual(foes().sort(), ['ใกล้', 'ไกล'].sort()); pass('ศัตรูที่เพิ่งพบเข้าร่วมการต่อสู้');
  await dm.ok('COMBAT_END'); await dm.ok('MAP_DELETE', { id: sid }); assert(!dm.room.monsters.some(m => ['ใกล้', 'ไกล'].includes(m.name))); pass('ลบแมพแล้วมอนสเตอร์บนแมพหายไปด้วย');
  console.log(`battle: ผ่าน ${n} ชุด`); done(0);
})().catch(e => { console.error(e); done(1); });
function done(c) { srv.kill(); setTimeout(() => { fs.rmSync(DATA_DIR, { recursive: true, force: true }); process.exit(c); }, 200); }
