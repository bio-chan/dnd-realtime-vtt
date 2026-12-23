// เกมบนเว็บจริง: ไม่มีรหัสเริ่มต้น บัญชีทดสอบใช้ได้ทุกครั้งที่เว็บตื่น และรหัสไม่หลุดออกทางไหน
process.exitCode = 1;
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto'); const { spawn } = require('child_process'); const { io } = require('socket.io-client');
let n = 0; const pass = (t) => { n++; console.log('  ✓', t); };
const PORT = 4700 + Math.floor(Math.random() * 90), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'dnd-test-')), ACCOUNTS_FILE = path.join(TMP, 'accounts.json'), OLD = 'DungeonMaster2026';
const acc = (username, role, pw) => { const salt = crypto.randomBytes(16).toString('hex'); return { username, role, salt, hash: crypto.scryptSync(pw, salt, 64).toString('hex') }; };
const write = (gm) => fs.writeFileSync(ACCOUNTS_FILE, JSON.stringify([acc('gm', 'dm', gm), acc('player1', 'player', 'pass-one-1'), acc('boss', 'dm', 'boss-pass')]));
const clean = { ...process.env, PORT, ACCOUNTS_FILE }; for (const k of ['DM_PASSWORD', 'DM_USERNAME', 'NODE_ENV', 'HOST_MODE', 'RENDER']) delete clean[k];
let srv, log = ''; const socks = [];
const boot = (dir, extra) => new Promise((res, rej) => { log = ''; srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: { ...clean, DATA_DIR: path.join(TMP, dir), ...extra }, stdio: ['ignore', 'pipe', 'pipe'] }); srv.stderr.on('data', d => { log += d; }); srv.stdout.on('data', d => { log += d; if (/พร้อมใช้งานที่/.test(log)) res(); }); srv.once('exit', () => rej(new Error('เซิร์ฟเวอร์ล้ม ' + log))); });
const halt = () => new Promise(r => { for (const s of socks.splice(0)) s.close(); srv.removeAllListeners('exit'); srv.once('exit', r); srv.kill(); });
const mk = () => { const s = io(`http://localhost:${PORT}`, { forceNew: true, transports: ['websocket'] }); socks.push(s); return (ev, d) => new Promise(r => { s.emit(ev, d, r); setTimeout(() => r({ error: 'timeout' }), 4000); }); };
const login = async (username, password) => { const call = mk(), r = await call('login', { username, password }); return { call, ...r }; };
const saved = async (dir, ok) => { const f = path.join(TMP, dir, 'db.json'); for (let i = 0; i < 100; i++) { try { if (ok(JSON.parse(fs.readFileSync(f, 'utf8')))) return; } catch { } await new Promise(r => setTimeout(r, 50)); } throw new Error('ข้อมูลไม่ถูกบันทึก'); };
(async () => {
  try {
    write('gm-pass-1'); await boot('a', { RENDER: 'true' });
    assert((await login('dm', OLD)).error); const hi = mk(); assert(!(await hi('hello')).host); assert((await hi('hostStart')).error); pass('บนเว็บจริงรหัสเริ่มต้นใช้ไม่ได้ และไม่มีปุ่มเริ่มเป็น DM');
    const gm = await login('gm', 'gm-pass-1'), p1 = await login('player1', 'pass-one-1'); assert(gm.me.role === 'dm' && gm.me.isSeed && p1.me.role === 'player'); pass('บัญชีทดสอบเข้าได้โดยไม่ต้องสมัคร ยศถูกต้อง');
    const { code } = await gm.call('createRoom', { name: 'ลองเว็บ' }); assert(code); assert((await p1.call('createRoom', { name: 'x' })).error); assert((await p1.call('setRole', { key: 'player1', role: 'dm' })).error); pass('GM เปิดโต๊ะได้ ผู้เล่นเปิดโต๊ะหรือให้ยศตัวเองไม่ได้');
    const friend = await login('nobody', 'x'); assert(friend.error); const reg = mk(); assert((await reg('register', { username: 'somchai', password: 'abcd' })).token); assert((await gm.call('setRole', { key: 'somchai', role: 'dm' })).ok); assert((await reg('setRole', { key: 'gm', role: 'player' })).error); pass('GM ให้ยศคนอื่นได้ และไม่มีใครลดยศ GM ได้');
    for (const u of ['/test-accounts.json', '/test-accounts.local.md', '/../test-accounts.local.md', '/%2e%2e/test-accounts.local.md', '/data/db.json', '/server.js']) assert.equal((await fetch(`http://localhost:${PORT}${u}`)).status, 404, u);
    assert(!/gm-pass-1|pass-one-1|DungeonMaster/.test(log)); pass('รหัสไม่หลุดทางหน้าเว็บหรือในบันทึกของเซิร์ฟเวอร์');
    await saved('a', d => d.users.somchai?.role === 'dm'); await halt();
    // เว็บแบบฟรีล้างข้อมูลทุกครั้งที่พัก บัญชีทดสอบต้องกลับมาเอง
    await boot('b', { NODE_ENV: 'production' }); assert((await login('gm', 'gm-pass-1')).token && (await login('player1', 'pass-one-1')).token); assert((await login('somchai', 'abcd')).error); pass('ข้อมูลถูกล้างแล้วบัญชีทดสอบยังเข้าได้'); await halt();
    // เปลี่ยนรหัสชุดใหม่ในไฟล์ บนเครื่องที่เก็บข้อมูลถาวร
    write('gm-pass-2'); await boot('a', { RENDER: 'true' }); assert((await login('gm', 'gm-pass-1')).error); assert((await login('gm', 'gm-pass-2')).token); assert((await login('somchai', 'abcd')).token); pass('สร้างรหัสชุดใหม่แล้วรหัสเก่าใช้ไม่ได้'); await halt();
    // ชื่อที่คนอื่นใช้อยู่ก่อนต้องไม่ได้ยศ DM ไปฟรี และฐานข้อมูลเก่าที่ยังใช้รหัสเริ่มต้นต้องถูกปิด
    fs.mkdirSync(path.join(TMP, 'c')); await boot('c', {}); assert((await login('dm', OLD)).token); assert((await mk()('register', { username: 'boss', password: 'mine' })).token); await saved('c', d => d.users.boss && d.users.dm); await halt();
    await boot('c', { RENDER: 'true' }); const other = await login('boss', 'mine'); assert.equal(other.me.role, 'player'); assert((await login('boss', 'boss-pass')).error); assert((await login('gm', 'gm-pass-2')).token); assert((await login('dm', OLD)).error); pass('ไม่ให้ยศ DM กับคนที่ใช้ชื่อซ้ำ และปิดรหัสเริ่มต้นในข้อมูลเก่า'); await halt();
    await boot('d', { DM_PASSWORD: 'my-own-secret' }); assert.equal((await login('dm', 'my-own-secret')).me.role, 'dm'); assert(!log.includes('my-own-secret')); pass('ตั้ง DM_PASSWORD เองยังใช้ได้เหมือนเดิม'); await halt();
    console.log(`ผ่าน ${n} ข้อ`); process.exitCode = 0;
  } catch (e) { console.error(e, log); process.exitCode = 1; } finally { srv?.kill(); for (const s of socks) s.close(); setTimeout(() => { fs.rmSync(TMP, { recursive: true, force: true }); process.exit(); }, 200); }
})();
