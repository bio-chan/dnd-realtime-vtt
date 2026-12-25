// DM จัดการผู้เล่นได้เต็มที่ และสร้างเควสเองได้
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

  const act = (t, d) => dm.ok(t, { key: "aaa", ...d }), c = () => of(dm, "aaa"), said = (p, re) => p.room.logs.some(l => re.test(l.text || ""));
  // ---- HP SP เลเวล
  await no(a, "PLAYER", { key: "aaa", hp: "full" }, /DM/); await act("PLAYER", { hp: 7, sp: 3, thp: 9 }); assert.deepEqual([c().hp, c().sp, c().thp], [7, 3, 9]);
  await act("PLAYER", { hp: 0 }); assert(c().statuses.includes("หมดสติ")); await act("PLAYER", { hp: "full", sp: "full" }); assert.deepEqual([c().hp, c().sp, c().statuses.length], [c().maxHp, c().maxSp, 0]); pass("DM ตั้ง HP SP และ HP ชั่วคราวเป็นค่าไหนก็ได้");
  const m0 = [c().maxHp, c().maxSp, c().pick]; await act("PLAYER", { level: 5 }); assert.equal(c().level, 5); assert(c().maxHp > m0[0]); await act("PLAYER", { level: 1 }); assert.equal(c().level, 1); assert.deepEqual([c().maxHp, c().maxSp, c().pick], m0); await dm.ok("UNDO"); assert.equal(c().level, 5); assert(c().maxHp > m0[0]); await dm.ok("UNDO"); assert.equal(c().level, 1); pass("ขึ้นเลเวล ลงเลเวล แล้วค่ากลับมาเท่าเดิม ย้อนได้");
  // ---- สถานะ
  await act("PLAYER", { addStatus: "โดนสาปให้พูดความจริง", rounds: 3 }); await act("PLAYER", { addStatus: "ตาบอด (Blinded)" }); assert.equal(c().timers["โดนสาปให้พูดความจริง"], 3); assert.equal(c().statuses.length, 2);
  await act("PLAYER", { removeStatus: "ตาบอด (Blinded)" }); assert.equal(c().statuses.length, 1); await act("PLAYER", { clearStatus: true }); assert.equal(c().statuses.length, 0); assert(!Object.keys(c().timers || {}).length); pass("ใส่สถานะตั้งชื่อเองพร้อมจำนวนรอบ เอาออกทีละอันหรือล้างหมด");
  // ---- สกิล
  const Sp = require("../public/spells.js"), all = (k) => Sp.allOf(of(dm, k), dm.room.spells), can = (p, k) => Sp.known(of(p, k), p.room.spells);
  const high = all("aaa").find(x => x.lvl > 1), low = all("aaa").find(x => (x.lvl || 0) <= 1 && !x.custom); assert(high && low, "ไม่มีท่าให้ลอง");
  await no(a, "SKILL_SET", { key: "aaa", id: high.id, mode: "early" }, /DM/); await act("SKILL_SET", { id: high.id, mode: "early" }); assert.equal(can(a, "aaa").find(x => x.id === high.id).lvl, 1);
  await act("SKILL_SET", { id: low.id, mode: "off" }); assert(!can(a, "aaa").some(x => x.id === low.id)); assert(all("aaa").some(x => x.id === low.id)); assert(!JSON.stringify(b.room.party.find(x => x.key === "aaa").char).includes(low.id)); assert(!said(b, /DM ปิดท่า/)); assert(said(a, /DM ปิดท่า/));
  await a.call("act", { type: "PLACE", id: A, x: 5, y: 6 }); const cast = await a.call("act", { type: "CAST", spell: low.id, target: "p:aaa" }); assert(cast.error, "ท่าที่ปิดแล้วต้องใช้ไม่ได้");
  await act("SKILL_SET", { id: low.id, mode: "on" }); await act("SKILL_SET", { id: high.id, mode: "on" }); assert(can(a, "aaa").some(x => x.id === low.id)); assert(can(a, "aaa").find(x => x.id === high.id).lvl > 1); pass("DM เห็นทุกท่า ปิดหรือปลดล็อกให้ได้ คนอื่นไม่รู้");
  await act("CARD_GIVE", { card: { n: "หมัดสายฟ้า", kind: "attack", dmg: "2d6", lvl: 9 } }); const cd = c().cards.find(x => x.n === "หมัดสายฟ้า"); assert.equal(cd.lvl, 1); await act("CARD_EDIT", { id: cd.id, card: { n: "หมัดฟ้าผ่า", dmg: "3d6" } }); assert.equal(c().cards[0].dmg, "3d6"); await act("CARD_DROP", { id: cd.id }); assert(!c().cards.length); await dm.ok("UNDO"); assert.equal(c().cards.length, 1); pass("ให้ท่าใหม่ แก้ เอาออก แล้วย้อนได้");
  // ---- ของที่ใส่
  await dm.ok("HAND", { keys: ["aaa"], items: [{ name: "เกราะเงา", type: "armor", acBonus: 5 }] }); const ac = c().ac; await act("EQUIP", { uid: bag("aaa", "เกราะเงา").uid }); assert(c().ac > ac); await act("EQUIP", { uid: bag("aaa", "เกราะเงา").uid }); assert.equal(c().ac, ac);
  await a.ok("EQUIP", { key: "bbb", uid: bag("aaa", "เกราะเงา").uid }); assert(c().ac > ac); await no(a, "EQUIP", { key: "bbb", uid: of(dm, "bbb").inventory[0]?.uid || "x" }, /ไม่พบ/); pass("DM ใส่หรือถอดของให้ผู้เล่นได้ ผู้เล่นแตะของคนอื่นไม่ได้");
  // ---- ผู้ช่วยประจำตัว
  await dm.ok("SUMMON", { custom: { name: "หมาป่าคู่ใจ", hp: 20, ac: 12, atk: 4, dmg: "1d6" }, owner: "aaa" }); const pet = () => dm.room.monsters.find(m => m.name === "หมาป่าคู่ใจ"); assert(pet().ally); assert.equal(pet().owner, A);
  await dm.ok("SUMMON", { custom: { name: "โจร", hp: 9, ac: 5, atk: 1, dmg: "1d4" }, x: 8, y: 8 }); await dm.ok("COMBAT_START"); await dm.ok("COMBAT_NEXT"); await dm.ok("COMBAT_NEXT"); await dm.ok("COMBAT_END"); assert(pet(), "ผู้ช่วยที่ DM ให้ต้องอยู่ต่อหลังจบศึก"); await no(a, "SUMMON", { custom: { name: "x", hp: 1 } }, /DM/); pass("ผู้ช่วยที่ DM เสกให้ อยู่ข้างผู้เล่นจนกว่า DM จะเอาออก");
  // ---- เควส
  const Q = (p) => p.room.quests, one = (id) => Q(dm).find(q => q.id === id); await no(a, "QUEST_SAVE", { quest: { n: "x" } }, /DM/); await no(dm, "QUEST_SAVE", { quest: {} }, /ตั้งชื่อ/);
  const { id } = await dm.ok("QUEST_SAVE", { quest: { n: "ตามหาระฆัง", desc: "ระฆังวัดหายไป", steps: ["ถามหลวงพ่อ", { t: "ลงบ่อ" }, ""], gift: { gold: 50, items: [{ name: "เหรียญวัด", qty: 1 }] }, xp: 40, hidden: true } });
  assert.equal(Q(a).length, 0); assert(!a.raw.some(x => /ตามหาระฆัง/.test(x)), "เควสที่ซ่อนอยู่ต้องไม่ถูกส่งไปหาผู้เล่น"); await dm.ok("QUEST_SHOW", { id, hidden: false }); assert.equal(Q(a)[0].steps.length, 2); assert.equal(Q(a)[0].gift.gold, 50);
  await dm.ok("QUEST_STEP", { id, step: one(id).steps[0].id }); assert(Q(b)[0].steps[0].done); await dm.ok("QUEST_SAVE", { id, quest: { steps: [one(id).steps[0], { t: "ตีระฆัง" }] } }); assert(one(id).steps[0].done); assert.equal(one(id).n, "ตามหาระฆัง");
  const g0 = c().gold, x0 = c().xp; await dm.ok("QUEST_END", { id, st: "done" }); assert.equal(c().gold, g0 + 50); assert.equal(c().xp, x0 + 40); assert(bag("bbb", "เหรียญวัด")); await dm.ok("QUEST_END", { id, st: "open" }); await dm.ok("QUEST_END", { id, st: "done" }); assert.equal(c().gold, g0 + 50, "รางวัลต้องแจกครั้งเดียว");
  for (let i = 0; i < 3; i++) await dm.ok("UNDO"); assert.equal(c().gold, g0); assert.equal(one(id).st, "open"); assert(!bag("bbb", "เหรียญวัด")); pass("สร้างเควส ซ่อน เปิด ติ๊กขั้นตอน จบแล้วได้รางวัลครั้งเดียว ย้อนได้");
  const s = await dm.ok("QUEST_SAVE", { quest: { n: "ภารกิจลับของบี", to: ["bbb"], xp: 5, blind: true, gift: { gold: 9 } } }); assert.equal(Q(b).length, 2); assert.equal(Q(a).length, 1); assert(!a.raw.some(x => /ภารกิจลับของบี/.test(x))); assert(Q(b)[1].blind && !Q(b)[1].gift && Q(b)[1].xp === undefined); await dm.ok("QUEST_END", { id: s.id, st: "done" }); assert(!a.raw.some(x => /ภารกิจลับของบี/.test(x))); assert.equal(c().gold, g0); assert.equal(Q(b)[1].xp, 5); await dm.ok("QUEST_DEL", { id: s.id }); assert.equal(Q(b).length, 1); pass("เควสเฉพาะคน คนอื่นไม่รู้เลย");

  assert.equal(n, 9); process.exitCode = 0; console.log(`ผ่านทั้งหมด ${n} ข้อ`);
})().catch(e => { console.error('ไม่ผ่าน:', e.message, (e.stack || '').split('\n').slice(1, 3).join(' ')); process.exitCode = 1; }).finally(() => { for (const p of ALL) p.s.close(); srv.kill(); setTimeout(() => process.exit(), 200); });
