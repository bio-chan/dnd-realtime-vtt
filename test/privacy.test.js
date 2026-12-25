// ความลับของผู้เล่น: เพื่อนในโต๊ะเห็นแค่ที่มองเห็นด้วยตา ไม่เห็นท่า ค่าพลัง ของในกระเป๋า จนกว่าจะใช้จริง
process.exitCode = 1;
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { spawn } = require('child_process'); const { io } = require('socket.io-client');
const PORT = 4200 + Math.floor(Math.random() * 90), DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dnd-test-')), URL0 = `http://localhost:${PORT}`;
const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT, DATA_DIR, DM_USERNAME: 'dm', DM_PASSWORD: 'test-only-pw' }, stdio: ['ignore', 'pipe', 'inherit'] });
const wait = (ms) => new Promise(r => setTimeout(r, ms)); let n = 0; const pass = (t) => { n++; console.log('  ✓', t); };
class P {
  constructor(solo) { this.s = io(URL0); this.raw = []; this.got = 0; if (!solo) ALL.push(this); this.s.onAny((ev, v) => this.raw.push(JSON.stringify([ev, v]))); this.s.on('room', v => { this.room = v.lib === 'same' ? { ...v, spells: this.room.spells, bestiary: this.room.bestiary, tales: this.room.tales } : v; this.got++; }); }
  call(ev, d) { return new Promise(r => this.s.emit(ev, /^(createRoom|joinRoom|watch)$/.test(ev) ? { ...d, lite: true } : d, r)); }
  async ok(type, d = {}) { const at = ALL.map(p => p.got); const r = await this.call('act', { type, ...d }); assert(!r.error, `${type}: ${r.error}`); await until(() => ALL.every((p, i) => p.got > at[i]), 1500).catch(() => { }); return r; }
}
const ALL = [], until = async (f, ms = 15000) => { for (const end = Date.now() + ms; Date.now() < end; await wait(10)) { try { if (f()) return; } catch { } } throw new Error('รอนานเกินไป: ' + f); };
const hero = (name, classKey) => ({ name, classKey, raceKey: 'human', charClass: classKey, stats: { STR: 16, DEX: 14, CON: 14, INT: 16, WIS: 8, CHA: 10 }, maxHp: 60, maxSp: 20, ac: 14, speed: '30ft', startWeapon: { name: 'ดาบยาว', damage: '1d8' } });
const SECRET = ['skills', 'ultimate', 'background', 'pros', 'cons', 'stats', 'statsBase', 'sp', 'maxSp', 'xp', 'feats', 'skillsOn', 'attacks', 'book', 'armed', 'alt', 'path', 'echo', 'conc', 'inventory', 'gold', 'cards'];

(async () => {
  await new Promise(r => srv.stdout.on('data', d => /พร้อมใช้งาน/.test(d) && r()));
  const dm = new P(), a = new P(), b = new P(); assert((await dm.call('login', { username: 'dm', password: 'test-only-pw' })).ok);
  for (const [p, u, c] of [[a, 'aaa', 'fighter'], [b, 'bbb', 'wizard']]) { assert((await p.call('register', { username: u, password: 'pw-' + u })).ok); assert((await p.call('saveCharacter', hero(u, c))).ok); }
  const { code } = await dm.call('createRoom', { name: 't' }); for (const p of [a, b]) assert((await p.call('joinRoom', { code })).ok); await until(() => ALL.every(p => p.room?.party.length === 2));
  const of = (p, k) => p.room.party.find(x => x.key === k).char, A = 'p:aaa', B = 'p:bbb';

  // ---- ตัวละครของเพื่อน
  const seen = of(b, 'aaa'); for (const k of SECRET) assert(!(k in seen), `เพื่อนไม่ควรเห็น ${k}`); assert.equal(seen.name, 'aaa'); assert(seen.maxHp > 0 && seen.ac > 0 && seen.peek); pass('เพื่อนเห็นหน้า เลือด เกราะ แต่ไม่เห็นท่า ค่าพลัง SP และกระเป๋า');
  const own = of(a, 'aaa'); for (const k of ['stats', 'sp', 'inventory', 'skills']) assert(k in own, `เจ้าตัวต้องเห็น ${k}`); const god = of(dm, 'aaa'); for (const k of ['stats', 'sp', 'inventory', 'skills']) assert(k in god, `DM ต้องเห็น ${k}`); pass('เจ้าตัวกับ DM เห็นครบทุกอย่าง');

  // ---- การ์ดท่าที่คิดเอง: ชื่อท่าต้องไม่ไปถึงเครื่องเพื่อนเลยแม้แต่ในข้อความระบบ
  const NAME = 'หมัดลับสุดยอดห้ามบอก'; b.raw.length = 0;
  await a.ok('CARD_ASK', { card: { n: NAME, desc: 'ต่อยแล้วศัตรูเซ', kind: 'atk', cost: 1, dmg: '1d6' } }); assert.equal(dm.room.wishes.length, 1); await dm.ok('CARD_OK', { id: dm.room.wishes[0].id }); assert(of(a, 'aaa').cards.some(c => c.n === NAME));
  await dm.ok('CARD_GIVE', { key: 'aaa', card: { n: NAME + '2', desc: 'x', kind: 'atk', cost: 0, dmg: '1d4' } });
  assert(!b.raw.some(r => r.includes(NAME)), 'ชื่อท่าหลุดไปถึงเพื่อน'); assert(a.room.logs.some(l => l.text?.includes(NAME)) && dm.room.logs.some(l => l.text?.includes(NAME))); pass('ท่าที่คิดเองกับท่าที่ DM ให้ ไม่มีชื่อท่าหลุดไปเครื่องเพื่อน');

  // ---- ประกาศทำอะไรก็ได้: ระหว่างรอ เพื่อนรู้ว่ามีคนพูด แต่ไม่เห็นการ์ดที่แนบ
  const cid = of(a, 'aaa').cards.find(c => c.n === NAME).id; b.raw.length = 0; await a.ok('TRY', { text: 'พุ่งเข้าไปใส่ผนัง', card: cid }).catch(() => a.ok('TRY', { text: 'พุ่งเข้าไปใส่ผนัง' }));
  const q = b.room.asks.find(x => x.key === 'aaa'); assert(q && !q.card && !q.eff); assert(!b.raw.some(r => r.includes(NAME))); await dm.ok('TRY_CANCEL', { id: dm.room.asks[0].id }); pass('ตอนรอ DM ตัดสิน เพื่อนไม่เห็นการ์ดท่าที่แนบมา');

  // ---- กำลังโจมตี: เพื่อนรู้ว่าเล็งใคร ไม่รู้ว่าด้วยอะไร จนทอยออกมา
  await dm.ok('SET_OPT', { k: 'autoRules', v: false }); await dm.ok('SUMMON', { custom: { name: 'หุ่นฟาง', icon: '👹', hp: 60, ac: 5, atk: 1, dmg: '1d4', speed: 30, range: 5 }, x: 6, y: 6 });
  const mid = dm.room.monsters[0].id; await dm.ok('PLACE', { id: A, x: 5, y: 6 }); await dm.ok('PLACE', { id: B, x: 4, y: 9 }); await dm.ok('COMBAT_START');
  for (let i = 0; i < 6 && dm.room.combat.order[dm.room.combat.turn].id !== 'aaa'; i++) await dm.ok('COMBAT_NEXT'); b.raw.length = 0; await a.ok('ATK_DECLARE', { target: mid, using: 'ดาบยาว' });
  const act = b.room.action; assert(act && act.targetName, 'เพื่อนต้องรู้ว่ากำลังเล็งใคร'); assert.equal(act.stage, 'pending'); for (const k of ['bonus', 'why', 'spell', 'xd', 'xt', 'using', 'dmg']) assert(!(k in act), `เพื่อนไม่ควรเห็น ${k}`); assert(!b.raw.some(r => r.includes('"using"'))); assert('using' in a.room.action && 'using' in dm.room.action); pass('ระหว่างเพื่อนเล็ง คนอื่นรู้แค่ว่าเล็งใคร ไม่เห็นว่าด้วยอะไร');

  // ---- จอกลางของโต๊ะ และ DM ดูแบบผู้เล่น
  const tv = new P(true); assert((await tv.call('login', { username: 'dm', password: 'test-only-pw' })).ok); assert((await tv.call('watch', { code, as: '*' })).ok); await until(() => tv.room);
  const w = tv.room.party.find(x => x.key === 'aaa').char; for (const k of SECRET) assert(!(k in w), `จอกลางไม่ควรเห็น ${k}`); pass('จอกลางของโต๊ะไม่โชว์ท่าของใคร');
  assert((await tv.call('watch', { code, as: 'aaa' })).ok); await until(() => 'stats' in tv.room.party.find(x => x.key === 'aaa').char); assert('stats' in tv.room.party.find(x => x.key === 'aaa').char && !('stats' in tv.room.party.find(x => x.key === 'bbb').char)); pass('DM ดูแบบผู้เล่น เห็นเท่าที่ผู้เล่นคนนั้นเห็นจริง');

  console.log(`privacy: ผ่าน ${n} ชุด`); done(0);
})().catch(e => { console.error(e); done(1); });
function done(c) { srv.kill(); setTimeout(() => { fs.rmSync(DATA_DIR, { recursive: true, force: true }); process.exit(c); }, 200); }
