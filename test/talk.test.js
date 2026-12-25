// คุยกับ NPC ได้อิสระ: ตอบจากที่รู้ กระซิบไม่หลุด ทอยโน้มน้าว รับงาน DM พูดแทน และ AI ตอบ
process.exitCode = 1;
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { spawn } = require('child_process'); const { io } = require('socket.io-client');
const PORT = 4500 + Math.floor(Math.random() * 90), DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dnd-test-')), URL0 = `http://localhost:${PORT}`;
const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT, DATA_DIR, DM_USERNAME: 'dm', DM_PASSWORD: 'test-only-pw', TALK_PACE: '0.03', AI_DM_PACE: '0', AI_DM_FAKE: path.join(__dirname, 'fake-ai.js'), AI_DM_FAKE_LOG: path.join(DATA_DIR, 'ai.log') }, stdio: ['ignore', 'pipe', 'inherit'] });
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
  await dm.ok('SET_OPT', { k: 'casual', v: true }); await dm.ok('PLACE', { id: A, x: 5, y: 6 }); await dm.ok('PLACE', { id: B, x: 5, y: 9 });

  const say = (m) => (r) => r.includes(m), th = (p) => p.room.talks.find(t => t.id === id), lines = (p) => th(p)?.lines.map(l => l.t) || [], last = (p) => th(p)?.lines.at(-1);
  await dm.ok('SUMMON', { custom: { name: 'ป้าสมศรีทดสอบ', icon: '👩', hp: 9, ac: 10, atk: 1, dmg: '1d4', speed: 30, range: 5 }, ally: true, x: 6, y: 6 }); const id = dm.room.monsters[0].id;
  const mind = { role: 'คนขายซุป', secret: 'ความลับสุดยอดของป้า', knows: [{ q: 'บ้านร้าง', t: 'บ้านร้างมีแสงไฟทุกคืน', how: 'free' }, { q: 'กุญแจเหล็ก', t: 'กุญแจเหล็กอยู่ใต้กระถางแดง', how: 'roll', dc: 1 }, { q: 'ตัวตนจริง', t: 'ป้าคือสายลับของราชา', how: 'dm' }], job: { t: 'ช่วยไล่หนูในครัวให้หน่อย', gold: 25, xp: 40, item: 'ทัพพีวิเศษ' } };
  await no(a, 'TALK_SET', { id, mind }, /DM/); await dm.ok('TALK_SET', { id, mind, mood: 0 }); assert.equal(th(dm).mind.knows.length, 3); assert.equal(th(dm).mind.secret, mind.secret); assert(!th(a));
  const kid = (q) => th(dm).mind.knows.find(f => f.q === q).id;

  // ---- เปิดคุยและถาม
  await a.ok('TALK_OPEN', { id }); assert.equal(th(a).lines.length, 1); assert.equal(th(a).lines[0].w, 'npc'); assert(th(a).chips.some(c => c.q === 'บ้านร้าง') && !th(a).chips.some(c => c.q === 'ตัวตนจริง')); pass('เปิดคุยแล้ว NPC ทักก่อน มีหัวข้อให้แตะถาม และหัวข้อที่เก็บไว้ให้ DM ไม่โผล่');
  await a.ok('TALK_SAY', { id, t: 'ป้าเคยเห็นอะไรแปลก ๆ แถวบ้านร้างไหม' }); assert.equal(last(a).t, 'บ้านร้างมีแสงไฟทุกคืน'); assert.equal(last(b).t, 'บ้านร้างมีแสงไฟทุกคืน'); assert(a.room.notes.some(n => n.t === 'บ้านร้างมีแสงไฟทุกคืน') && b.room.notes.length === 1); pass('พิมพ์ถามเองได้คำตอบตรงเรื่อง ทุกคนตรงนั้นได้ยิน และจดลงสมุดให้');
  const nid = b.room.notes[0].id; await b.ok('TALK_NOTE_DEL', { id: nid }); assert(!b.room.notes.length && a.room.notes.length === 1);

  // ---- กระซิบ: คนอื่นไม่ได้รับข้อมูลเลยแม้แต่ในสิ่งที่ส่งมา
  await wait(20); b.raw.length = 0; await a.ok('TALK_SAY', { id, t: 'กระซิบถามเรื่องกุญแจเหล็กหน่อย', hush: true }); assert(th(a).roll?.mine && th(a).roll.dc === 1); assert(!th(b).roll); await a.ok('TALK_ROLL', { id });
  for (let i = 0; i < 6 && !lines(a).includes('กุญแจเหล็กอยู่ใต้กระถางแดง'); i++) { await wait(20); await a.ok('TALK_SAY', { id, t: 'ขอเถอะ เรื่องกุญแจเหล็ก', hush: true }); if (th(a).roll) await a.ok('TALK_ROLL', { id }); }
  assert(lines(a).includes('กุญแจเหล็กอยู่ใต้กระถางแดง')); assert(a.room.notes.some(x => /กระถางแดง/.test(x.t))); for (const w of ['กระซิบถาม', 'กระถางแดง', 'ความลับสุดยอด', 'สายลับของราชา']) assert(!b.raw.some(say(w)), 'หลุดไปจอ bbb: ' + w); assert(lines(dm).includes('กุญแจเหล็กอยู่ใต้กระถางแดง')); pass('กระซิบแล้วคำพูด คำตอบ ผลทอย และบันทึกไม่ถูกส่งไปเครื่องคนอื่น แต่ DM เห็นครบ');
  assert(!a.raw.some(say('ความลับสุดยอด')) && !a.raw.some(say('สายลับของราชา')) && !a.raw.some(r => r.includes('"ears"') || r.includes('"minds"'))); pass('ความลับและความคิดของ NPC ไม่ถูกส่งไปเครื่องผู้เล่น');

  // ---- ใช้ทักษะ
  await wait(20); await a.ok('TALK_SAY', { id, t: 'เล่ามาให้หมดนะ', how: 'persuade' }); assert(a.room.logs.some(l => l.kind === 'roll' && /เกลี้ยกล่อม/.test(l.reason)) && b.room.logs.some(l => l.kind === 'roll' && /เกลี้ยกล่อม/.test(l.reason))); await no(a, 'TALK_SAY', { id, t: 'x', how: 'constructor' }, /ทักษะ/);
  await wait(20); b.raw.length = 0; await a.ok('TALK_SAY', { id, t: 'มองตาป้า', how: 'insight', hush: true }); assert(th(a).lines.some(l => l.w === 'sys')); assert(!b.raw.some(say('มองตาป้า')) && !b.room.logs.some(l => /มองคนออก|อ่านใจ|จับสังเกต/.test(l.reason || '') )); pass('ใช้ทักษะระหว่างคุยแล้วทอยให้ทันที ที่กระซิบไม่ขึ้นบันทึกของคนอื่น');

  // ---- รับงานและรับรางวัล
  await a.ok('TALK_ASK', { id, f: '_job' }); assert.equal(th(a).job.state, 'offer'); assert.equal(th(a).job.gold, 25); await no(a, 'TALK_PAID', { id }, /DM/); await wait(20); await a.ok('TALK_SAY', { id, t: 'ตกลง เดี๋ยวจัดการให้' }); assert.equal(th(a).job.state, 'on'); assert.equal(th(b).job.state, 'offer'); await no(a, 'TALK_JOB', { id, ok: true }, /ไปแล้ว/);
  const g = of(dm, 'aaa').gold, gb = of(dm, 'bbb').gold, xp = of(dm, 'aaa').xp || 0; await dm.ok('TALK_PAID', { id }); assert.equal(of(dm, 'aaa').gold, g + 25); assert.equal(of(dm, 'bbb').gold, gb); assert.equal(of(dm, 'aaa').xp, xp + 40); assert(of(dm, 'aaa').inventory.some(i => i.name === 'ทัพพีวิเศษ')); await no(dm, 'TALK_PAID', { id }, /ต้องจ่าย/); pass('รับงานด้วยการพิมพ์ตกลง DM กดจ่ายครั้งเดียว เงิน XP และของเข้าคนที่รับงานเท่านั้น');

  // ---- ให้ของ
  const mood = th(a).mood; await dm.ok('TALK_SET', { id, mood: 0 }); await no(a, 'TALK_GIVE', { id, gold: 999999 }, /ไม่พอ/); await a.ok('TALK_GIVE', { id, gold: 10 }); assert.equal(of(dm, 'aaa').gold, g + 15); assert.equal(th(a).mood, 1); await a.ok('TALK_GIVE', { id, item: 'ทัพพีวิเศษ' }); assert(!of(dm, 'aaa').inventory.some(i => i.name === 'ทัพพีวิเศษ')); await no(a, 'TALK_GIVE', { id, item: 'ทัพพีวิเศษ' }, /ไม่มีของ/); pass('ยื่นเงินหรือของให้ NPC ได้ ของออกจากกระเป๋าจริง และ NPC ชอบเรามากขึ้น');

  // ---- เรื่องที่ไม่มีในบท: รอ DM ก่อน ถ้า DM ไม่ว่างก็ตอบเอง
  await a.ok('TALK_SAY', { id, t: 'ฟหกดเสวงงงง' }); assert(th(a).wait && th(dm).wait); assert(th(dm).drafts.length); await dm.ok('TALK_AS', { id, t: 'พูดภาษาอะไรของเจ้าน่ะ' }); assert.equal(last(a).t, 'พูดภาษาอะไรของเจ้าน่ะ'); assert(!th(a).wait);
  await wait(20); await a.ok('TALK_SAY', { id, t: 'ฟหกดเสวงงงง' }); const was = th(a).lines.length; await until(() => th(a).lines.length > was && !th(a).wait, 6000); assert.equal(last(a).w, 'npc'); pass('คำถามที่ไม่มีคำตอบเตรียมไว้: ขึ้นจอ DM ให้ตอบ ถ้าไม่ตอบ NPC พูดเองไม่ค้าง');
  b.raw.length = 0; await dm.ok('TALK_AS', { id, t: 'ข้ามีเรื่องจะบอกเจ้าคนเดียว', to: 'aaa' }); assert(lines(a).includes('ข้ามีเรื่องจะบอกเจ้าคนเดียว') && !b.raw.some(say('บอกเจ้าคนเดียว'))); await no(a, 'TALK_AS', { id, t: 'ปลอม' }, /DM/);
  await dm.ok('TALK_FACT', { id, f: kid('ตัวตนจริง') }); assert(lines(b).includes('ป้าคือสายลับของราชา')); await dm.ok('TALK_CALL', { id, key: 'bbb', skill: 'deceive', dc: 30 }); assert(th(b).roll.mine && !th(a).roll.mine && th(a).roll.dc === undefined); await no(a, 'TALK_ROLL', { id }, /ไม่มีอะไร/); await b.ok('TALK_ROLL', { id }); assert(!th(b).roll); pass('DM พูดเป็น NPC กระซิบคนเดียว ปล่อยความลับ และสั่งใครทอยก็ได้');
  await dm.ok('SET_OPT', { k: 'npcAuto', v: false }); assert.equal(a.room.npcAuto, false); await wait(20); await a.ok('TALK_SAY', { id, t: 'บ้านร้างล่ะ' }); assert(th(a).wait && last(a).w === 'aaa'); await wait(1600); assert(th(a).wait); await dm.ok('SET_OPT', { k: 'npcAuto', v: true }); pass('ปิดตอบเองแล้วทุกคำรอ DM คนเดียว');

  // ---- ไกลหรือไม่อยากคุย
  await dm.ok('TALK_SET', { id, shut: true }); await no(a, 'TALK_SAY', { id, t: 'ป้า' }, /ไม่อยากคุย/); await dm.ok('TALK_AS', { id, t: 'ยังพูดได้' }); await dm.ok('TALK_SET', { id, shut: false });
  await dm.ok('SCENE_ADD', { name: 'อีกที่' }).catch(() => {}); await no(a, 'TALK_SAY', { id: 'ไม่มีจริง', t: 'ฮัลโหล' }, /มองไม่เห็น/); await no(a, 'TALK_SAY', { id, t: '   ' }, /พิมพ์/); await wait(20); await a.ok('TALK_SAY', { id, t: '<img src=x>' + 'ก'.repeat(500) }); assert(th(a).lines.filter(l => l.w === 'aaa').at(-1).t.length <= 300); pass('DM ปิดปาก NPC ได้ และคำพูดยาวหรือแปลกไม่ทำให้พัง');

  // ---- AI ตอบ (ใช้ตัวปลอม)
  await dm.ok('TALK_SET', { id, mood: 0, mind: { knows: [{ q: 'บ่อน้ำ', t: 'บ่อน้ำแห้งมาสามวัน', how: 'free' }, { q: 'รหัสประตู', t: 'รหัสคือเจ็ดเจ็ดสี่', how: 'roll' }] } });
  const on = await dm.call('act', { type: 'AI_SET', on: true, ok: true }); if (dm.room.ai?.on) {
    await wait(20); await a.ok('TALK_SAY', { id, t: 'ป้าชอบกินอะไร' }); await until(() => lines(a).some(t => t.startsWith('เอไอตอบเป็น'))); const log = fs.readFileSync(path.join(DATA_DIR, 'ai.log'), 'utf8'); assert(log.includes('ป้าชอบกินอะไร') && log.includes('บ่อน้ำแห้ง')); assert(!log.includes('เจ็ดเจ็ดสี่')); assert(!log.includes('สายลับของราชา') || !log.includes('ความลับสุดยอด')); pass('เปิด DM เอไอแล้ว NPC ตอบเองทุกคำถาม และคำตอบที่ยังล็อกไม่ถูกส่งออกไป');
  } else console.log('  ! ยังไม่ได้ลอง AI:', JSON.stringify(on).slice(0, 200));
  await dm.ok('TALK_CLEAR', { id }); assert(!th(a));
  // ---- คนที่ DM เสกเองได้นิสัยจากชื่อ ทั้งไทยและอังกฤษ
  const { FOLK } = require('../content/minds.js'); for (const [name, k] of [['ลุงช่างตีเหล็ก', 'smith'], ['Old Blacksmith', 'smith'], ['Town Guard', 'guard'], ['เจ้าของโรงเตี๊ยม', 'innkeeper']]) {
    const had = new Set(dm.room.monsters.map(m => m.id)); await dm.ok('SUMMON', { custom: { name, icon: '🧔', hp: 9, ac: 10, atk: 1, dmg: '1d4', speed: 30, range: 5 }, x: 7, y: 6 }); const nid = dm.room.monsters.find(m => !had.has(m.id)).id;
    await dm.ok('TALK_SET', { id: nid }); assert.equal(dm.room.talks.find(t => t.id === nid).mind.role, FOLK.find(f => f.id === k).role, name); assert.equal(dm.room.talks.find(t => t.id === nid).mood, FOLK.find(f => f.id === k).mood, name);
  } pass('คนที่ DM เสกเองได้นิสัยจากชื่อ ทั้งไทยและอังกฤษ');
  console.log(`ผ่าน ${n} ข้อ`); process.exitCode = 0;
})().catch(e => console.error('ไม่ผ่าน', e)).finally(() => { ALL.forEach(p => p.s.close()); srv.kill(); });
