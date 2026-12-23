// ย้อนได้ทุกอย่างของ DM และผจญภัยพร้อมเล่น
process.exitCode = 1;      // ถ้าเซิร์ฟเวอร์ล้มก่อนจบ ต้องนับว่าไม่ผ่าน
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'); const { spawn } = require('child_process'); const { io } = require('socket.io-client'); const Grid = require('../public/grid.js'), ADV = require('../content/stories.js');
let n = 0; const pass = (t) => { n++; console.log('  ✓', t); }, wait = (ms) => new Promise(r => setTimeout(r, ms));
const PORT = 4500 + Math.floor(Math.random() * 90), DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dnd-test-')), srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT, DATA_DIR, DM_USERNAME: 'dm', DM_PASSWORD: 'test-only-pw' }, stdio: ['ignore', 'pipe', 'inherit'] });
const mk = () => { const s = io(`http://localhost:${PORT}`), p = { s }; s.on('room', v => { p.room = v; }); s.on('hist', v => { p.hist = v; }); p.call = (ev, d) => new Promise(r => s.emit(ev, d, r)); p.act = (type, d = {}) => p.call('act', { type, ...d }); p.ok = async (type, d) => { const r = await p.act(type, d); assert(!r.error, `${type}: ${r.error}`); await wait(20); return r; }; return p; };
(async () => {
  try {
    await new Promise(r => srv.stdout.on('data', d => /พร้อมใช้งาน/.test(d) && r()));
    const dm = mk(), a = mk(); await dm.call('login', { username: 'dm', password: 'test-only-pw' }); await a.call('register', { username: 'aaa', password: 'pw-aaa' }); await a.call('saveCharacter', { name: 'เอ', classKey: 'fighter', raceKey: 'human', charClass: 'fighter', stats: { STR: 16, DEX: 14, CON: 14, INT: 10, WIS: 14, CHA: 10 }, maxHp: 60, maxSp: 5, ac: 14, speed: '30ft', startGold: 100 });
    const { code } = await dm.call('createRoom', { name: 'h' }); await a.call('joinRoom', { code }); await wait(30); await dm.ok('MAP_GEN', { theme: 'blank', w: 20, h: 12 }); const A = 'p:aaa', tok = (id) => dm.room.map.tokens[id], ch = () => dm.room.party[0].char, pos = (t) => [t.x, t.y, t.ox || 0, t.oy || 0];
    // ทำ แล้วย้อน แล้วต้องเท่าเดิมทุกช่อง
    const state = () => JSON.stringify([dm.room.map.scenes.map(s => s.id).sort(), dm.room.map.liveId, Object.entries(dm.room.map.tokens).sort((x, y) => x[0] < y[0] ? -1 : 1), dm.room.monsters.map(m => m).sort((x, y) => x.id < y.id ? -1 : 1), dm.room.party.map(p => p.char), dm.room.combat]);
    const both = async (name, type, d) => { const s0 = state(); await dm.ok(type, d); const s1 = state(); assert.notEqual(s0, s1, `${name} ต้องเปลี่ยนอะไรบางอย่าง`); assert(dm.hist.u, name); await dm.ok('UNDO'); assert.equal(state(), s0, `ย้อน ${name}`); await dm.ok('REDO'); assert.equal(state(), s1, `ทำซ้ำ ${name}`); };
    await dm.ok('PLACE', { id: A, x: 4, y: 4 }); await both('ย้าย', 'PLACE', { id: A, x: 9, y: 7 }); await both('วางมอน', 'SUMMON', { beastId: dm.room.bestiary[0].id, x: 12, y: 6, count: 2 }); const M = dm.room.monsters[0].id; await both('ลด HP', 'MONSTER', { id: M, hpDelta: -4 }); await both('ฆ่า', 'MONSTER', { id: M, hpDelta: -99 }); await both('ซ่อน', 'TOKEN_HIDE', { id: 'm:' + dm.room.monsters[1].id }); await both('ลบมอน', 'MONSTER_REMOVE', { id: M }); pass('ย้าย วาง ลด HP ซ่อน ลบมอนสเตอร์: ย้อนและทำซ้ำได้ครบ');
    await both('ผู้เล่นเจ็บ', 'PLAYER', { key: 'aaa', hpDelta: -70 }); await both('ให้เงิน', 'GIVE_GOLD', { key: 'aaa', amount: 55 }); await both('ให้ XP', 'GIVE_XP', { key: '*', amount: 400 }); await both('พัก', 'REST', { kind: 'long' }); await both('เริ่มสู้', 'COMBAT_START', {}); await both('เทิร์นถัดไป', 'COMBAT_NEXT', {}); await both('จบสู้', 'COMBAT_END', {}); pass('เลือด เงิน XP พัก และการต่อสู้: ย้อนได้ครบ');
    await dm.ok('MAP_GEN', { theme: 'cave', w: 24, h: 16, populate: true }); const live = dm.room.map.liveId; await both('ลบแมพ', 'MAP_DELETE', { id: live }); await dm.ok('UNDO'); assert.equal(dm.room.map.liveId, live); pass('ลบแมพพลาดก็ย้อนได้ ของบนแมพอยู่ครบ');
    await dm.ok('GIVE_GOLD', { key: 'aaa', amount: 10 }); const w0 = pos(tok(A)); await a.ok('MOVE', { x: w0[0] + 1, y: w0[1] }).catch(() => { }); const p1 = pos(tok(A)); await dm.ok('UNDO'); assert.deepEqual(pos(tok(A)), p1); assert((await a.act('UNDO')).error); pass('ย้อนของ DM ไม่ไปแตะสิ่งที่ผู้เล่นทำ และผู้เล่นกดย้อนไม่ได้');
    for (let i = 0; i < 40; i++) if ((await dm.act('UNDO')).error) break; assert((await dm.act('UNDO')).error); pass('ย้อนจนหมดแล้วบอกตรง ๆ');
    // เรื่องสำเร็จรูป: ทุกปุ่มย้อนได้ และแมพเดิมไม่ถูกแตะ
    const tale = () => JSON.stringify([dm.room.tale?.at, dm.room.tale?.clock, (dm.room.tale?.clues || []).map(c => c.got), dm.room.map.scenes.map(x => x.id), dm.room.map.liveId, dm.room.party.map(p => p.char)]);
    const step = async (name, type, d) => { const s0 = tale(); await dm.ok(type, d); const s1 = tale(); assert.notEqual(s0, s1, name); await dm.ok('UNDO'); assert.equal(tale(), s0, 'ย้อน ' + name); await dm.ok('REDO'); assert.equal(tale(), s1, 'ทำซ้ำ ' + name); };
    await step('เริ่มเรื่อง', 'STORY_START', { id: 'cart' }); await step('ไปฉากต่อไป', 'STORY_GO', { i: 0 }); await step('ผ่านแล้วได้เบาะแส', 'STORY_BEAT', { i: 2, a: 'ok' }); await dm.ok('STORY_START', { id: 'toll' }); await step('ตัวนับ', 'STORY_CLOCK', { by: 1 }); await step('ตอนจบแจกรางวัล', 'STORY_GO', { to: 'end:dawn' });
    await dm.ok('EVENT_START', { id: 'chest3' }); const g0 = ch().gold; await dm.ok('EVENT_BEAT', { a: 0 }); assert(ch().gold > g0); await dm.ok('UNDO'); assert.equal(ch().gold, g0); assert.equal(dm.room.ev.id, 'chest3'); pass('เรื่องและอีเวนต์ย้อนได้ทุกปุ่ม รวมถึงรางวัลที่แจกไปแล้ว');
    for (const adv of ADV) {
      await dm.ok('STORY_START', { id: adv.id }); for (const sc of adv.scenes) {
        await dm.ok('STORY_GO', { to: sc.id }); const M = dm.room.map, t = M.tokens[A], open = { w: M.w, h: M.h, cells: M.cells.replace(/[+X]/g, '/') }, go = Grid.reach(open, { x: t.x, y: t.y, size: 1 }, 9999, {}).cost, foes = Object.entries(M.tokens).filter(([k]) => k[0] === 'm'); assert(foes.length >= 1, sc.name);
        for (const [k, f] of foes) assert([[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1]].some(([x, y]) => go.has((f.y + y) * M.w + f.x + x)), sc.name + ' เดินไม่ถึง ' + k);
      } assert(!a.room.map.scenes && !JSON.stringify(a.room).includes(adv.scenes[0].tip.slice(0, 20)));
    } pass(`${ADV.length} เรื่อง ${ADV.reduce((q, d) => q + d.scenes.length, 0)} ฉาก: แมพครบ เดินถึงทุกตัว และผู้เล่นไม่เห็นบันทึกของ DM`);
    dm.s.close(); a.s.close(); console.log(`history: ผ่าน ${n} ชุด`); srv.kill(); process.exit(0);
  } catch (e) { console.error(e); srv.kill(); process.exit(1); }
})();
