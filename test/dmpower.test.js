// DM กำหนดผลเองได้หมด: แจกของ ย้ายของ ใส่ผลหลังทอย และจุดบนแมพที่แตะแล้วเกิดเรื่อง
process.exitCode = 1;
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { spawn } = require('child_process'); const { io } = require('socket.io-client');
const PORT = 4300 + Math.floor(Math.random() * 90), DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dnd-test-')), URL0 = `http://localhost:${PORT}`;
const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT, DATA_DIR, DM_USERNAME: 'dm', DM_PASSWORD: 'test-only-pw' }, stdio: ['ignore', 'pipe', 'inherit'] });
const wait = (ms) => new Promise(r => setTimeout(r, ms)); let n = 0; const pass = (t) => { n++; console.log('  ✓', t); };
class P {
  constructor(solo) { this.s = io(URL0); this.raw = []; this.got = 0; if (!solo) ALL.push(this); this.s.onAny((ev, v) => this.raw.push(JSON.stringify([ev, v]))); this.s.on('room', v => { this.room = v.lib === 'same' ? { ...v, spells: this.room.spells, bestiary: this.room.bestiary, tales: this.room.tales } : v; this.got++; }); }
  call(ev, d) { return new Promise(r => this.s.emit(ev, /^(createRoom|joinRoom|watch)$/.test(ev) ? { ...d, lite: true } : d, r)); }
  async ok(type, d = {}) { const at = ALL.map(p => p.got); const r = await this.call('act', { type, ...d }); assert(!r.error, `${type}: ${r.error}`); await until(() => ALL.every((p, i) => p.got > at[i]), 1500).catch(() => { }); return r; }
}
const ALL = [], until = async (f, ms = 15000) => { for (const end = Date.now() + ms; Date.now() < end; await wait(10)) { try { if (f()) return; } catch { } } throw new Error('รอนานเกินไป: ' + f); };
const hero = (name, classKey) => ({ name, classKey, raceKey: 'human', charClass: classKey, stats: { STR: 16, DEX: 14, CON: 14, INT: 16, WIS: 8, CHA: 10 }, maxHp: 60, maxSp: 20, ac: 14, speed: '30ft', startWeapon: { name: 'ดาบยาว', damage: '1d8' } });

(async () => {
  await new Promise(r => srv.stdout.on('data', d => /พร้อมใช้งาน/.test(d) && r()));
  const dm = new P(), a = new P(), b = new P(); assert((await dm.call('login', { username: 'dm', password: 'test-only-pw' })).ok);
  for (const [p, u, c] of [[a, 'aaa', 'fighter'], [b, 'bbb', 'wizard']]) { assert((await p.call('register', { username: u, password: 'pw-' + u })).ok); assert((await p.call('saveCharacter', hero(u, c))).ok); }
  const { code } = await dm.call('createRoom', { name: 't' }); for (const p of [a, b]) assert((await p.call('joinRoom', { code })).ok); await until(() => ALL.every(p => p.room?.party.length === 2));
  const of = (p, k) => p.room.party.find(x => x.key === k).char, A = 'p:aaa', B = 'p:bbb';

  const no = async (p, type, d, re) => { const r = await p.call('act', { type, ...d }); assert(r.error && re.test(r.error), `${type} ควรถูกปฏิเสธ ได้ ${JSON.stringify(r).slice(0, 120)}`); };
  const bag = (k, name) => of(dm, k).inventory.find(i => i.name === name), mine = (p, k) => p.room.asks.find(x => x.key === k);
  await dm.ok('SET_OPT', { k: 'casual', v: true }); await dm.ok('MAP_PAINT', { cells: Array.from({ length: 120 }, (_, i) => [2 + i % 12, 4 + Math.floor(i / 12)]), t: '.' });   // แมพสุ่ม: ปูพื้นก่อน ไม่งั้นอาจยืนในกำแพง
  await dm.ok('PLACE', { id: A, x: 5, y: 6 }); await dm.ok('PLACE', { id: B, x: 5, y: 9 });

  // ---- แจกของ
  const gold = of(dm, 'aaa').gold; await no(a, 'HAND', { keys: ['aaa'], gold: 999 }, /DM/); await no(dm, 'HAND', { keys: [], gold: 5 }, /เลือกคน/); await no(dm, 'HAND', { keys: ['aaa'] }, /เลือกของ/);
  await dm.ok('PLAYER', { key: 'bbb', hpDelta: -20 }); await dm.ok('HAND', { keys: ['aaa', 'bbb'], items: [{ name: 'ลูกแก้วไฟ', qty: 2 }, { name: 'ยาแดง', heal: '2d4+2', type: 'potion' }], gold: 30, hp: 'full', text: 'รางวัลจากพระราชา' });
  assert.equal(bag('aaa', 'ลูกแก้วไฟ').qty, 2); assert.equal(bag('bbb', 'ยาแดง').heal, '2d4+2'); assert.equal(of(dm, 'aaa').gold, gold + 30); assert.equal(of(dm, 'bbb').hp, of(dm, 'bbb').maxHp); assert(b.room.logs.some(l => /รางวัลจากพระราชา/.test(l.text))); pass('DM แจกของ เงิน และเติม HP ให้หลายคนพร้อมกัน ผู้เล่นแจกเองไม่ได้');

  // ---- ย้ายของ
  await dm.ok('MOVE_ITEM', { from: 'aaa', to: 'bbb', uid: bag('aaa', 'ลูกแก้วไฟ').uid, qty: 1 }); assert.equal(bag('aaa', 'ลูกแก้วไฟ').qty, 1); assert.equal(bag('bbb', 'ลูกแก้วไฟ').qty, 3);
  await a.ok('MOVE_ITEM', { to: 'bbb', uid: bag('aaa', 'ลูกแก้วไฟ').uid }); assert(!bag('aaa', 'ลูกแก้วไฟ')); assert.equal(bag('bbb', 'ลูกแก้วไฟ').qty, 4);
  await no(a, 'MOVE_ITEM', { from: 'bbb', to: 'aaa', uid: bag('bbb', 'ลูกแก้วไฟ').uid }, /ไม่มีของ|เลือกคนรับ/); assert.equal(bag('bbb', 'ลูกแก้วไฟ').qty, 4); pass('DM ย้ายของใครก็ได้ ผู้เล่นให้ได้แค่ของตัวเอง หยิบของเพื่อนไม่ได้');

  // ---- DM ใส่ผลเองหลังทอยหรืออนุญาตแล้ว
  await dm.ok('SUMMON', { custom: { name: 'หุ่นฟาง', icon: '👹', hp: 60, ac: 5, atk: 1, dmg: '1d4', speed: 30, range: 5 }, x: 6, y: 6 }); const mid = dm.room.monsters[0].id, hp = () => dm.room.monsters.find(m => m.id === mid)?.hp;
  await a.ok('TRY', { text: 'ถีบโต๊ะใส่หุ่น', target: 'm:' + mid }); await dm.ok('RULE', { id: mine(dm, 'aaa').id, verdict: 'yes', gift: { gold: 7 } }); assert(!a.room.asks.some(x => x.gift)); assert(/7 G/.test(mine(a, 'aaa').result.got));
  await no(a, 'OUTCOME', { id: mine(a, 'aaa').id, eff: { dmg: '9' } }, /DM/); await no(dm, 'OUTCOME', { id: mine(dm, 'aaa').id }, /พิมพ์ผล/);
  await dm.ok('OUTCOME', { id: mine(dm, 'aaa').id, say: 'โต๊ะพลิกทับหุ่นทั้งตัว', eff: { dmg: '9', fx: 'fire' }, gift: { items: [{ name: 'ขาโต๊ะ' }] } }); assert.equal(hp(), 51); assert(bag('aaa', 'ขาโต๊ะ')); assert(b.raw.some(r => r.startsWith('["punch"') && r.includes('โต๊ะพลิก')));
  const was = of(dm, 'aaa').hp; await dm.ok('OUTCOME', { id: mine(dm, 'aaa').id, eff: { dmg: '3' }, target: A }); assert.equal(of(dm, 'aaa').hp, was - 3); assert.equal(hp(), 51); pass('DM ใส่ผลเพิ่มได้เองทุกอย่าง: เล่า ดาเมจใส่เป้า ใส่คนทำเอง และให้ของ');

  // ---- จุดที่มีเรื่องรออยู่: ผู้เล่นไม่รู้ล่วงหน้า ไม่แตะก็ไม่มีอะไรเกิด
  b.raw.length = 0; a.raw.length = 0; await dm.ok('MAP_PROP', { ic: 'chest', tx: 'หีบเก่า', x: 6, y: 7, ev: { say: 'ในหีบมีแหวนลับสุดยอด', gift: { items: [{ name: 'แหวนลับสุดยอด' }], gold: 50 }, gone: true } });
  await dm.ok('MAP_PROP', { ic: 'chest', tx: 'ช่องลับใต้พื้น', x: 4, y: 6, hide: true, ev: { say: 'กระดาษเขียนว่าระวังพ่อบ้าน', dc: 12 } }); await dm.ok('MAP_PROP', { ic: 'chest', tx: 'หีบไกล', x: 14, y: 12, ev: { say: 'ไกลจัง' } });
  const box = a.room.map.props.find(q => q.tx === 'หีบเก่า'), far = a.room.map.props.find(q => q.tx === 'หีบไกล'); assert(box?.can && !box.ev && !box.note); assert(!a.room.map.props.some(q => q.tx === 'ช่องลับใต้พื้น')); for (const p of [a, b]) assert(!p.raw.some(r => /แหวนลับสุดยอด|ระวังพ่อบ้าน|ช่องลับ/.test(r)), 'เรื่องที่ซ่อนหลุดไปถึงผู้เล่น');
  const all = dm.room.map.props; assert(all.find(q => q.tx === 'ช่องลับใต้พื้น')?.hide && all.find(q => q.tx === 'หีบเก่า').ev.gift.gold === 50); assert(!bag('aaa', 'แหวนลับสุดยอด')); pass('DM เห็นจุดและของที่ซ่อนครบ ผู้เล่นไม่ได้รับข้อมูลเลย และไม่แตะก็ไม่มีอะไรเกิดขึ้น');

  if (far) await no(a, 'TRY', { quick: true, use: { prop: far.id }, text: 'เปิดหีบไกล' }, /ใกล้/);
  const g2 = of(dm, 'aaa').gold; await a.ok('TRY', { quick: true, use: { prop: box.id }, text: 'เปิดหีบเก่า' }); assert(bag('aaa', 'แหวนลับสุดยอด')); assert.equal(of(dm, 'aaa').gold, g2 + 50); assert(/แหวนลับ/.test(mine(a, 'aaa').result.say) && mine(a, 'aaa').result.spot); assert(b.raw.some(r => r.startsWith('["punch"') && r.includes('แหวนลับ'))); assert(!dm.room.map.props.some(q => q.tx === 'หีบเก่า')); pass('แตะแล้วเกิดเลย ได้ของจริง ทุกคนเห็นเรื่อง ของที่หยิบไปหายจากแมพ อยู่ไกลแตะไม่ถึง');

  // ---- สำรวจรอบตัว
  const f = await a.call('act', { type: 'SEARCH' }); assert.deepEqual(f.found, ['ช่องลับใต้พื้น']); await until(() => a.room.map.props.some(q => q.tx === 'ช่องลับใต้พื้น' && q.can)); const slit = a.room.map.props.find(q => q.tx === 'ช่องลับใต้พื้น'); await a.ok('TRY', { quick: true, use: { prop: slit.id }, text: 'ดู' }); assert(/พ่อบ้าน/.test(mine(a, 'aaa').result.say));
  await a.ok('TRY', { quick: true, use: { prop: slit.id }, text: 'ดูอีกที' }); assert.equal(mine(dm, 'aaa').stage, 'ask'); await dm.ok('TRY_CANCEL', { id: mine(dm, 'aaa').id }); assert.deepEqual((await a.call('act', { type: 'SEARCH' })).found, []); pass('สำรวจรอบตัวเจอของที่ซ่อน เรื่องเกิดครั้งเดียว ครั้งต่อไปเป็นคำขอถึง DM ตามปกติ');

  // ---- เหยียบแล้วเกิด และมอนสเตอร์ที่ซุ่มอยู่โผล่ออกมา
  await dm.ok('SUMMON', { custom: { name: 'โจรซุ่ม', icon: '👹', hp: 20, ac: 10, atk: 1, dmg: '1d4', speed: 30, range: 5 }, x: 9, y: 12 }); const thief = dm.room.monsters.find(m => m.name === 'โจรซุ่ม').id; await dm.ok('TOKEN_HIDE', { id: 'm:' + thief }); assert(!b.room.map.tokens['m:' + thief]);
  const now = () => dm.room.map.tokens[B], home = { ...now() }; let to = null;   // แมพสุ่มทุกครั้ง จึงลองเดินดูก่อนว่าช่องไหนเดินได้ แล้วค่อยวางหลุมตรงนั้น
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]]) { await b.call('act', { type: 'MOVE', id: B, x: home.x + dx, y: home.y + dy }); await until(() => now().x !== home.x || now().y !== home.y, 600).catch(() => {}); await wait(60); if (now().x === home.x + dx && now().y === home.y + dy) { to = { ...now() }; break; } }
  assert(to, 'ไม่มีช่องว่างข้าง ๆ เลย'); await dm.ok('PLACE', { id: B, x: home.x, y: home.y }); await dm.ok('MAP_PROP', { tx: 'พื้นหลุม', x: to.x, y: to.y, hide: true, ev: { say: 'พื้นยุบ โจรกระโดดออกมา', eff: { dmg: '4', fx: 'fire' }, on: 'step', foes: true, gone: true } }); const h0 = of(dm, 'bbb').hp;
  await b.ok('MOVE', { id: B, x: to.x, y: to.y }); await until(() => mine(b, 'bbb')?.result); assert.equal(of(dm, 'bbb').hp, h0 - 4); assert(/โจรกระโดด/.test(mine(b, 'bbb').result.say)); assert(!dm.room.map.tokens['m:' + thief].hidden); assert(!dm.room.map.props.some(q => q.tx === 'พื้นหลุม')); pass('เดินเหยียบจุดที่ซ่อนไว้แล้วเกิดเรื่อง โดนดาเมจ และศัตรูที่ซุ่มอยู่โผล่ออกมา');

  // ---- จุดที่ต้องถาม DM ก่อน และ DM กดให้เกิดเอง
  const p2 = b.room.map.tokens[B]; await dm.ok('MAP_PROP', { ic: 'chest', tx: 'รูปปั้น', x: p2.x, y: p2.y + 1, ev: { say: 'รูปปั้นลืมตา', gift: { sp: 'full' }, ask: true } }); const st = b.room.map.props.find(q => q.tx === 'รูปปั้น');
  await b.ok('TRY', { quick: true, use: { prop: st.id }, text: 'ลูบหน้ารูปปั้น' }); assert.equal(mine(dm, 'bbb').stage, 'ask'); assert.equal(mine(dm, 'bbb').use.ev.say, 'รูปปั้นลืมตา'); assert(!b.raw.some(r => r.includes('รูปปั้นลืมตา'))); await dm.ok('RULE', { id: mine(dm, 'bbb').id, verdict: 'yes', plan: true }); assert.equal(mine(b, 'bbb').result.say, 'รูปปั้นลืมตา');
  await dm.ok('MAP_PROP', { ic: 'chest', tx: 'ระฆัง', x: 6, y: 5, ev: { say: 'ระฆังดังเอง' } }); await dm.ok('SPOT', { id: dm.room.map.props.find(q => q.tx === 'ระฆัง').id }); assert(dm.room.asks.some(x => x.result?.say === 'ระฆังดังเอง')); await no(a, 'SPOT', { id: 'x' }, /DM/); pass('จุดที่ตั้งให้ถาม DM ก่อนจะไม่เกิดเอง และ DM สั่งให้เกิดเองได้ทุกเมื่อ');

  assert.equal(n, 8); process.exitCode = 0; console.log(`ผ่านทั้งหมด ${n} ข้อ`);
})().catch(e => { console.error('ไม่ผ่าน:', e.message, (e.stack || '').split('\n').slice(1, 3).join(' ')); process.exitCode = 1; }).finally(() => { for (const p of ALL) p.s.close(); srv.kill(); setTimeout(() => process.exit(), 200); });
