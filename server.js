// =====================================================================
//  D&D Table Helper — real-time server
//  บัญชีผู้ใช้ / ยศ DM / ห้อง / ลูกเต๋า / มอนสเตอร์ / ร้านค้า / กระเป๋า
// =====================================================================
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path'), os = require('os');
const fs = require('fs');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const SEED_DM_USER = (process.env.DM_USERNAME || 'dm').toLowerCase();
const HOME_PASS = 'DungeonMaster2026';      // รหัสนี้เปิดเผยอยู่ใน README จึงใช้ได้เฉพาะตอนเล่นในบ้าน
// เกมที่อยู่บนเว็บจริง (ตั้ง DM_PASSWORD, NODE_ENV=production หรืออยู่บน Render) ไม่มี "คนหน้าเครื่อง" และห้ามใช้รหัสที่มากับเกม
const ONLINE = process.env.HOST_MODE ? process.env.HOST_MODE !== '1' : !!(process.env.DM_PASSWORD || process.env.NODE_ENV === 'production' || process.env.RENDER);
const ACCOUNTS_FILE = process.env.ACCOUNTS_FILE || path.join(__dirname, 'test-accounts.json');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { maxHttpBufferSize: 1e6 });
// ย่อไฟล์หน้าเว็บก่อนส่ง (เล็กลงราว 4 เท่า) เน็ตแท็บเล็ตช้า ๆ จะได้เปิดเกมเร็วขึ้น
const zlib = require('zlib'), zipped = new Map();
app.use((req, res, next) => {
    const name = req.path === '/' ? '/index.html' : req.path;
    if (req.method !== 'GET' || !/^\/[\w-]+\.(js|css|html)$/.test(name) || !/\bgzip\b/.test(req.headers['accept-encoding'] || '')) return next();
    const file = path.join(__dirname, 'public', name);
    fs.stat(file, (err, st) => {
        if (err) return next();
        const tag = `W/"z${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`;
        const send = z => res.set({ ETag: tag, Vary: 'Accept-Encoding', 'Cache-Control': 'public, max-age=0', 'Content-Encoding': 'gzip' }).type(path.extname(name)).send(z.body);
        const old = zipped.get(name);
        if (old && old.tag === tag) return send(old);
        fs.readFile(file, (bad, raw) => bad ? next() : zlib.gzip(raw, (e, body) => {
            if (e) return next();
            const z = { tag, body }; zipped.set(name, z); send(z);
        }));
    });
});
app.use(express.static(path.join(__dirname, 'public')));

// ---------------------------------------------------------------- DB
let db = { users: {}, sessions: {}, rooms: {}, images: {} };
function loadDb() {
    try {
        if (fs.existsSync(DB_FILE)) Object.assign(db, JSON.parse(fs.readFileSync(DB_FILE, 'utf8')));
    } catch (e) { console.error('โหลดฐานข้อมูลไม่สำเร็จ:', e.message); }
}
let saveTimer = null, saveFails = 0;
function save() {
    if (saveTimer) return;
    saveTimer = setTimeout(() => {
        saveTimer = null;
        try {
            fs.mkdirSync(DATA_DIR, { recursive: true });
            fs.writeFileSync(DB_FILE + '.tmp', JSON.stringify(db));
            fs.renameSync(DB_FILE + '.tmp', DB_FILE); saveFails = 0;
        } catch (e) { if (++saveFails <= 5) return save(); console.error('บันทึกฐานข้อมูลไม่สำเร็จ:', e.message); }      // Windows ล็อกไฟล์ชั่วขณะได้ ลองใหม่ก่อน
    }, 400);
}

// ---------------------------------------------------------------- helpers
const uid = (p = '') => p + crypto.randomBytes(6).toString('hex');
const rand = (s) => crypto.randomInt(1, s + 1);
const str = (v, max = 200) => String(v ?? '').trim().slice(0, max);
const int = (v, min, max, def) => { let n = parseInt(v, 10); if (isNaN(n)) n = def; return Math.max(min, Math.min(max, n)); };
const STATS = ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'];
const gl = (icon) => /^[a-z0-9-]*$/.test(icon || '') ? '' : icon + ' ';        // ไอคอนแบบชื่อภาพไม่ต้องพิมพ์ลงบันทึก
const mod = (score) => Math.floor(((score || 10) - 10) / 2);
const XP_TABLE = [0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000, 85000, 100000, 120000, 140000, 165000, 195000, 225000, 265000, 305000, 355000];
const levelFromXp = (xp) => { let l = 1; for (let i = 0; i < XP_TABLE.length; i++) if (xp >= XP_TABLE[i]) l = i + 1; return l; };
const ITEM_TYPES = ['consumable', 'weapon', 'armor', 'shield', 'trinket', 'misc'];
const MAX_PLAYERS = 8, Monsters = require('./content/monsters.js'), Items = require('./content/items.js'), JOB_CARDS = require('./public/jobs.js').LIST.flatMap(j => j.cards);

function hashPw(pw, salt = crypto.randomBytes(16).toString('hex')) {
    return { salt, hash: crypto.scryptSync(pw, salt, 64).toString('hex') };
}
function checkPw(pw, u) {
    try { return crypto.timingSafeEqual(crypto.scryptSync(pw, u.salt, 64), Buffer.from(u.hash, 'hex')); }
    catch { return false; }
}

// ---- dice expressions: "2d6+3", "d20", "1d8-1"
// rand() uses crypto.randomInt: a cryptographically secure, unbiased uniform integer
// (every face of a dN has exactly 1/N chance). Verified by test/dice.test.js.
const DiceMath = require('./public/dice-math.js');
const parseDice = DiceMath.parse;
const rollExpr = (expr) => DiceMath.roll(expr, rand);
const Spells = require('./public/spells.js');
const Rules = require('./public/rules.js'), Races = require('./public/races-more.js');
const validExpr = (e) => { const s = str(e, 30).replace(/\s+/g, ''); return s && parseDice(s) ? s : ''; };

// ---- items
// ของวิเศษ: hit = บวกโจมตีและดาเมจ, xd xt = ดาเมจพิเศษกับชนิด, res = ทนธาตุ, sv = บวกทอยป้องกัน, cast = ม้วนคาถา, buff = ดื่มแล้วได้สถานะ ใส่เฉพาะช่องที่มีค่า
function magicOf(d) {
    const o = {}, hit = int(d.hit, 0, 5, 0), sv = int(d.sv, 0, 5, 0), rar = int(d.rar, 0, 4, 0), xd = validExpr(d.xd);
    if (hit) o.hit = hit; if (sv) o.sv = sv; if (rar) o.rar = rar; if (xd) { o.xd = xd; o.xt = Rules.TYPES[d.xt] ? d.xt : 'arcane'; } if (Rules.TYPES[d.res]) o.res = d.res; if (Rules.TYPES[d.dt]) o.dt = d.dt; if (d.cast) o.cast = str(d.cast, 40); if (d.buff) { o.buff = str(d.buff, 40); o.rounds = int(d.rounds, 0, 100, 10); } return o;
}
function cleanItem(d = {}) {
    return {
        name: str(d.name, 60) || 'ไอเทม',
        icon: str(d.icon, 32) || 'swap-bag',
        type: ITEM_TYPES.includes(d.type) ? d.type : 'misc',
        desc: str(d.desc, 300),
        price: int(d.price, 0, 1e7, 0),
        heal: validExpr(d.heal),
        restoreSp: validExpr(d.restoreSp),
        damage: validExpr(d.damage),
        acBonus: int(d.acBonus, 0, 20, 0),
        range: int(d.range, 0, 600, 0),       // ฟุต, 0 = เดาจากชื่ออาวุธ
        ...magicOf(d),
    };
}
function invEntry(item, qty) {
    const c = cleanItem(item);
    return { uid: uid('i'), ...c, value: c.price, qty: Math.max(1, qty | 0) };
}
function addToInv(ch, item, qty = 1) {
    const c = cleanItem(item);
    const same = ch.inventory.find(i => i.name === c.name && i.type === c.type && i.damage === c.damage && i.acBonus === c.acBonus);
    if (same) same.qty += qty;
    else ch.inventory.push(invEntry(c, qty));
}
function removeFromInv(ch, iuid, qty) {
    const it = ch.inventory.find(i => i.uid === iuid); if (!it) return null;
    qty = Math.max(1, Math.min(it.qty, qty | 0 || 1));
    it.qty -= qty;
    if (it.qty <= 0) {
        ch.inventory = ch.inventory.filter(i => i.uid !== iuid);
        for (const k of ['weapon', 'armor', 'shield']) if (ch.equipped[k] === iuid) ch.equipped[k] = null; if (ch.equipped.worn) ch.equipped.worn = ch.equipped.worn.filter(u => u !== iuid);
    }
    return { ...it, qty };
}
const effectiveAC = (ch) => {
    let ac = ch.ac || 10;
    for (const k of ['armor', 'shield']) { const it = ch.inventory.find(i => i.uid === ch.equipped[k]); if (it) ac += it.acBonus || 0; }
    for (const u of ch.equipped.worn || []) ac += ch.inventory.find(i => i.uid === u)?.acBonus || 0;
    if (!ch.equipped.armor) { if (ch.classKey === 'barbarian') ac += Math.max(0, mod(ch.stats?.CON)); if (ch.classKey === 'monk') ac += Math.max(0, mod(ch.stats?.WIS)); if (ch.raceKey === 'lizardfolk') ac += 3; if (ch.raceKey === 'tortle') ac = Math.max(ac, 17); }
    if (ch.raceKey === 'warforged') ac++; ac += Races.find(ch.raceKey)?.ac || 0; if (Rules.hasFeat(ch, 'stone')) ac++;
    ac += Rules.sum(ch, 'ac');
    for (const re of [/Shielded/, /Hasted/]) if ((ch.statuses || []).some(s => re.test(s))) ac += 2;
    return ac;
};

// ---- defaults
function defaultShop() {
    return [
        { name: 'ยาฟื้นพลังชีวิต', icon: '🧪', type: 'consumable', desc: 'ฟื้นฟู HP 2d4+2', price: 50, heal: '2d4+2' },
        { name: 'ยาฟื้นพลังชีวิตขั้นสูง', icon: '❤️‍🔥', type: 'consumable', desc: 'ฟื้นฟู HP 4d4+4', price: 150, heal: '4d4+4' },
        { name: 'ยาฟื้นมานา', icon: '🔷', type: 'consumable', desc: 'ฟื้นฟู SP 1d6+2', price: 40, restoreSp: '1d6+2' },
        { name: 'มีดสั้น', icon: '🗡️', type: 'weapon', desc: 'เบา ขว้างได้', price: 2, damage: '1d4' },
        { name: 'ดาบยาว', icon: '⚔️', type: 'weapon', desc: 'อาวุธมาตรฐานของนักรบ', price: 15, damage: '1d8' },
        { name: 'ขวานศึก', icon: '🪓', type: 'weapon', desc: 'หนักและรุนแรง', price: 10, damage: '1d8' },
        { name: 'ธนูสั้น', icon: '🏹', type: 'weapon', desc: 'ระยะไกล', price: 25, damage: '1d6' },
        { name: 'ไม้เท้าเวท', icon: '🪄', type: 'weapon', desc: 'สื่อนำเวทมนตร์', price: 20, damage: '1d6' },
        { name: 'เกราะหนัง', icon: '🦺', type: 'armor', desc: 'AC +1', price: 10, acBonus: 1 },
        { name: 'เกราะโซ่', icon: '🛡️', type: 'armor', desc: 'AC +4', price: 75, acBonus: 4 },
        { name: 'โล่', icon: '🔰', type: 'shield', desc: 'AC +2', price: 10, acBonus: 2 },
        { name: 'คบเพลิง', icon: '🔥', type: 'misc', desc: 'ส่องสว่าง 1 ชั่วโมง', price: 1 },
        { name: 'เชือก 50 ฟุต', icon: '🪢', type: 'misc', desc: '', price: 1 },
        { name: 'เสบียง (1 วัน)', icon: '🍖', type: 'misc', desc: '', price: 1 },
    ].map(i => ({ id: uid('s'), ...cleanItem(i), stock: -1 }));
}
function defaultBestiary(shop) {
    const dagger = shop.find(i => i.name === 'มีดสั้น');
    const potion = shop.find(i => i.name === 'ยาฟื้นพลังชีวิต');
    const loot = (it, qty = 1) => ({ ...cleanItem(it), qty });
    return [
        { name: 'ก็อบลิน', speed: 30, range: 5, size: 1, icon: '👺', hp: 7, ac: 15, atk: 4, dmg: '1d6+2', initMod: 2, xp: 50, gold: 5, loot: [loot(dagger)] },
        { name: 'หมาป่า', speed: 40, range: 5, size: 1, icon: '🐺', hp: 11, ac: 13, atk: 4, dmg: '2d4+2', initMod: 2, xp: 50, gold: 0, loot: [] },
        { name: 'โครงกระดูก', speed: 30, range: 80, size: 1, icon: '💀', hp: 13, ac: 13, atk: 4, dmg: '1d6+2', initMod: 2, xp: 50, gold: 3, loot: [] },
        { name: 'โจรป่า', speed: 30, range: 5, size: 1, icon: '🥷', hp: 11, ac: 12, atk: 3, dmg: '1d6+1', initMod: 1, xp: 25, gold: 15, loot: [loot(potion)] },
        { name: 'ออร์ค', speed: 30, range: 5, size: 1, icon: '👹', hp: 15, ac: 13, atk: 5, dmg: '1d12+3', initMod: 1, xp: 100, gold: 10, loot: [] },
        { name: 'โอเกอร์', speed: 40, range: 5, size: 2, icon: '🧌', hp: 59, ac: 11, atk: 6, dmg: '2d8+4', initMod: -1, xp: 450, gold: 50, loot: [loot(potion, 2)] },
        { name: 'มังกรหนุ่มสีแดง', speed: 40, range: 10, size: 2, icon: '🐉', hp: 178, ac: 18, atk: 10, dmg: '2d10+6', initMod: 0, xp: 5900, gold: 1000, loot: [] },
        { name: 'สไลม์', speed: 20, range: 5, size: 1, icon: 'slime', hp: 22, ac: 8, atk: 3, dmg: '1d6+1', initMod: -2, xp: 50, gold: 1, loot: [] },
        { name: 'พ่อค้าเร่', speed: 30, range: 5, size: 1, icon: 'swap-bag', hp: 9, ac: 11, atk: 2, dmg: '1d4', initMod: 0, xp: 0, gold: 30, loot: [loot(potion)] },
    ].map(m => ({ id: uid('b'), img: null, notes: '', ...m }));
}
function newCharacter() {
    const s = {}; STATS.forEach(k => s[k] = 10);
    return {
        name: '', race: '', raceKey: 'custom', charClass: '', classKey: 'custom', height: '', alignment: '',
        portrait: null, skills: '', ultimate: '', background: '', pros: '', cons: '',
        stats: { ...s }, statsBase: { ...s }, ac: 10, speed: '30ft',
        hp: 10, maxHp: 10, sp: 10, maxSp: 10, xp: 0, gold: 0,
        inventory: [], equipped: { weapon: null, armor: null, shield: null },
        statuses: [], deathSaves: { s: 0, f: 0 }, lvl: 1, feats: [], pick: 0,
    };
}
function makeUser(username, password, role) {
    const key = username.toLowerCase();
    const u = { username, key, role, createdAt: Date.now(), character: null, recentRooms: [], ...hashPw(password) };
    if (role === 'dm') ensureDmData(u);
    return u;
}
const ART_OF = { 'ก็อบลิน': 'goblin', 'หมาป่า': 'wolf', 'โครงกระดูก': 'skeleton', 'โจรป่า': 'bandit', 'ออร์ค': 'orc', 'โอเกอร์': 'ogre', 'มังกรหนุ่มสีแดง': 'dragon', 'สไลม์': 'slime', 'พ่อค้าเร่': 'merchant' };
function ensureDmData(u) {
    if (!u.shop) u.shop = defaultShop();
    if (!u.bestiary) u.bestiary = defaultBestiary(u.shop);
    for (const b of u.bestiary) if (b.look === undefined && !b.img && ART_OF[b.name]) b.look = { img: 'art:' + ART_OF[b.name], style: 'stand', scale: 1, flip: b.name === 'หมาป่า' };      // ใส่ให้เฉพาะตัวที่มากับเกมและยังไม่เคยตั้งรูป
    if (u.sellRate === undefined) u.sellRate = 0.5;
    if (!u.spells) u.spells = Spells.DEFAULTS.map(s => ({ ...s }));
    if ((u.pack || 0) < 6) packSix(u);
}
// ของชุดใหญ่ที่มากับเกม (มอนสเตอร์และคาถาชุดเพิ่ม) ใช้ร่วมกันทุกบัญชี ไม่คัดลอก ถ้า DM แก้หรือลบ จึงค่อยจำไว้ใน u.cut ของคนนั้น
const LIB = { beasts: Monsters.list.filter(m => !Monsters.base.includes(m)).map(m => ({ id: 'lib-' + (m.en || m.name).toLowerCase().replace(/[^a-z0-9ก-๙]+/g, '-'), notes: '', ...m })), spells: Spells.BOOK };
const withLib = (own, lib, cut) => { const c = new Set(cut || []); return (own || []).concat(c.size ? lib.filter(x => !c.has(x.id)) : lib); }, beastsOf = (u) => u ? withLib(u.bestiary, LIB.beasts, u.cut) : [], spellsOf = (u) => u ? withLib(u.spells, LIB.spells, u.cut) : [];
// ของใหม่ที่มากับเกม: เติมให้ครั้งเดียว ไม่ทับของที่ DM แก้ไว้ และไม่เอาตัวที่ DM ลบกลับมาอีก
function packSix(u) {
    for (const b of u.bestiary) { const q = Monsters.UPGRADE[b.name]; if (q && !b.st) for (const [k, v] of Object.entries(q)) if (b[k] === undefined || (k === 'speed' && b.speed === 40)) b[k] = structuredClone(v); }
    const have = new Set(u.bestiary.map(b => b.name)); for (const m of (u.pack || 0) < 5 ? Monsters.base : []) if (!have.has(m.name)) u.bestiary.push({ id: uid('b'), notes: '', ...structuredClone(m) });
    for (const d of Spells.DEFAULTS) { const old = u.spells.find(s => s.id === d.id || s.n === d.n); if (!old) { if ((u.pack || 0) < 5) u.spells.push({ ...d }); } else for (const k of ['dt', 'up', 'conc', 're', 'cure', 'temp', 'quick', 'mod', 'again']) if (old[k] === undefined && d[k] !== undefined) old[k] = d[k]; }
    u.pack = 6;
}
// ร้านสำเร็จรูป: เก็บของร้านเดิมไว้เสมอ สลับกลับมาแล้วของที่ DM แก้ไว้ยังอยู่ครบ
function stockShop(u, s, add) {
    const base = defaultShop(), items = (s.items || []).map(n => Items.find(n) || base.find(i => i.name === n)).filter(Boolean).map(i => ({ id: uid('s'), ...cleanItem(i), stock: -1 }));
    if (add) { const have = new Set(u.shop.map(i => i.name)); u.shop.push(...items.filter(i => !have.has(i.name))); return; }
    const now = u.shopAt || 'own'; if (now === s.id) return; (u.shops = u.shops || {})[now] = { shop: u.shop, name: u.shopName }; const saved = u.shops[s.id]; u.shop = saved?.shop || items; u.shopName = saved ? saved.name : s.name; u.shopAt = s.id; delete u.shops[s.id];
}

// บัญชีสำหรับเข้าไปลองเกมบนเว็บจริง ในไฟล์มีแต่ค่าที่เข้ารหัสแล้ว รหัสจริงอยู่ในเครื่องคนทำ (ดู tools/make-accounts.js)
// ถ้ามีคนอื่นใช้ชื่อนั้นอยู่ก่อนแล้วจะไม่แตะ จะได้ไม่เผลอให้ยศ DM กับคนแปลกหน้า
function seedAccounts() {
    let list = []; try { list = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') console.error('อ่านบัญชีทดสอบไม่สำเร็จ:', e.message); }
    let ready = 0;
    for (const { username, role, salt, hash } of list) {
        const key = username.toLowerCase(), old = db.users[key]; if (old && !old.fromFile) { console.error(`ข้ามบัญชีทดสอบ ${username}: มีคนใช้ชื่อนี้แล้ว`); continue; }
        if (!old) db.users[key] = { ...makeUser(username, crypto.randomBytes(8).toString('hex'), role), isSeed: role === 'dm' };
        if (old?.fromFile !== hash) Object.assign(db.users[key], { salt, hash, fromFile: hash });
        ready++;
    }
    console.log(`บัญชีทดสอบพร้อมใช้ ${ready} บัญชี`);
}

function seed() {
    // บนเว็บจริงถ้าไม่ได้ตั้ง DM_PASSWORD จะจองชื่อนี้ไว้ด้วยรหัสสุ่มที่ไม่มีใครรู้ แล้วเข้าด้วยบัญชีใน test-accounts.json แทน
    const pass = process.env.DM_PASSWORD || (ONLINE ? crypto.randomBytes(24).toString('hex') : HOME_PASS);
    if (!db.users[SEED_DM_USER]) {
        db.users[SEED_DM_USER] = makeUser(SEED_DM_USER, pass, 'dm');
        console.log(ONLINE ? `สร้างบัญชี DM หลัก: ${SEED_DM_USER}` : `สร้างบัญชี DM เริ่มต้น: ${SEED_DM_USER} / ${pass}`);
    } else if (ONLINE && weakDm()) Object.assign(db.users[SEED_DM_USER], hashPw(pass));
    if (ONLINE) seedAccounts();
    db.users[SEED_DM_USER].role = 'dm';
    db.users[SEED_DM_USER].isSeed = true;
    ensureDmData(db.users[SEED_DM_USER]);
    for (const u of Object.values(db.users)) if (u.role === 'dm') ensureDmData(u);
    for (const r of Object.values(db.rooms)) { r.logs = (r.logs || []).slice(-150); for (const c of [r.combat, ...Object.values(r.fights || {}).map(f => f.combat)]) if (c?.active && !c.res) c.res = { moved: 0, dash: 0, disengage: false, acted: false, death: false }; Battle.hydrate(r); }
    save();
}

const byLogin = (name) => { const k = String(name || '').toLowerCase(), u = Object.hasOwn(db.users, k) ? db.users[k] : null; return u && !u.guest ? u : Object.values(db.users).find(x => x.login === k) || null; };
const U = (key) => { const k = String(key || '').toLowerCase(); return Object.hasOwn(db.users, k) ? db.users[k] : undefined; };
const displayName = (key) => { const u = U(key); return u?.character?.name || u?.username || key; };
const pubMe = (u) => ({ username: u.username, key: u.key, role: u.role, guest: !!u.guest, isSeed: !!u.isSeed, character: u.character ? charView(u.character, true) : null, hasCharacter: !!u.character });

// คนอื่นในโต๊ะเห็นแค่สิ่งที่มองเห็นด้วยตา หน้า ชื่อ เลือด เกราะ และของที่ถืออยู่ ส่วนสกิล ท่า ค่าพลัง และกระเป๋าเป็นเรื่องของเจ้าตัวกับ DM
function charPeek(c) {
    const held = (k) => { const it = c.inventory.find(i => i.uid === c.equipped[k]); return it ? { name: it.name, icon: it.icon } : null; };
    return { name: c.name, race: c.race, raceKey: c.raceKey, charClass: c.charClass, classKey: c.classKey, portrait: c.portrait, look: c.look || null, level: levelFromXp(c.xp || 0), hp: c.hp, maxHp: c.maxHp, thp: c.thp || 0, ac: effectiveAC(c), statuses: c.statuses, deathSaves: c.deathSaves, weapon: held('weapon'), armor: held('armor'), shield: held('shield'), peek: true };
}
function charView(c, full) {
    if (!full) return charPeek(c); const lvl = levelFromXp(c.xp || 0);
    const find = (k) => { const it = c.inventory.find(i => i.uid === c.equipped[k]); return it ? { uid: it.uid, name: it.name, icon: it.icon, damage: it.damage, acBonus: it.acBonus, range: Spells.weaponRange(it), hit: it.hit, xd: it.xd, xt: it.xt, dt: k === 'weapon' ? Rules.typeOfWeapon(it) : undefined, rar: it.rar } : null; };
    const v = {
        name: c.name, race: c.race, raceKey: c.raceKey, charClass: c.charClass, classKey: c.classKey,
        height: c.height, alignment: c.alignment, portrait: c.portrait, look: c.look || null,
        skills: c.skills, ultimate: c.ultimate, background: c.background, pros: c.pros, cons: c.cons,
        stats: c.stats, statsBase: c.statsBase, baseAc: c.ac, ac: effectiveAC(c), speed: c.speed,
        hp: c.hp, maxHp: c.maxHp, sp: c.sp, maxSp: c.maxSp,
        xp: c.xp || 0, level: lvl, nextXp: XP_TABLE[lvl] ?? null, prof: 2 + Math.floor((lvl - 1) / 4),
        statuses: c.statuses, timers: c.timers, deathSaves: c.deathSaves,
        weapon: find('weapon'), armor: find('armor'), shield: find('shield'),
        armed: c.armed || [], book: c.book || [], off: c.off || [], early: c.early || [], path: c.path || null, alt: c.alt || null, echo: Object.keys(c.echo || {}), effs: Object.fromEntries(Object.entries(c.eff || {}).filter(([s]) => c.statuses.includes(s)).map(([s, m]) => [s, Rules.modText(m)])), feats: c.feats || [], insp: !!c.insp, thp: c.thp || 0, conc: c.conc?.n || null, hd: c.hd ?? lvl, skillsOn: Rules.skillsOf(c), attacks: Rules.attacks(c, lvl), resist: Battle.guardOf({ type: 'player', obj: c, statuses: c.statuses }).res,
    };
    v.pick = c.pick || 0; v.cards = c.cards || []; v.gold = c.gold; v.inventory = c.inventory; v.equipped = c.equipped;
    return v;
}

function applyCharEdit(c, d, creating, owner) {
    for (const f of ['name', 'race', 'charClass', 'height', 'alignment']) if (d[f] !== undefined) c[f] = str(d[f], 60);
    for (const f of ['raceKey', 'classKey']) if (d[f] !== undefined) c[f] = str(d[f], 20);
    for (const f of ['skills', 'ultimate', 'background', 'pros', 'cons']) if (d[f] !== undefined) c[f] = str(d[f], 1500);
    if (d.speed !== undefined) c.speed = str(d.speed, 20) || '30ft';
    if (d.portrait !== undefined) {
        const p = Images.has(d.portrait) ? d.portrait : null;
        const old = c.portrait; c.portrait = p; if (old && old !== p) Images.drop(old, owner);
    }
    if (d.look !== undefined) c.look = cleanLook(d.look);
    if (d.stats) for (const s of STATS) c.stats[s] = int(d.stats[s], 1, 30, c.stats[s]);
    if (d.statsBase) for (const s of STATS) c.statsBase[s] = int(d.statsBase[s], 1, 30, c.statsBase[s]);
    else if (d.stats) c.statsBase = { ...c.stats };
    if (d.ac !== undefined) c.ac = int(d.ac, 0, 40, 10);
    if (d.maxHp !== undefined) { c.maxHp = int(d.maxHp, 1, 9999, 10); if (creating || c.hp > c.maxHp) c.hp = c.maxHp; }
    if (d.maxSp !== undefined) { c.maxSp = int(d.maxSp, 0, 9999, 10); if (creating || c.sp > c.maxSp) c.sp = c.maxSp; }
    if (creating) {
        c.gold = int(d.startGold, 0, 1000, 100);
        if (d.startWeapon?.name) {
            addToInv(c, { name: d.startWeapon.name, icon: Rules.iconOfWeapon(d.startWeapon.name), type: 'weapon', damage: d.startWeapon.damage || '1d6', price: 10 });
            c.equipped.weapon = c.inventory[c.inventory.length - 1].uid;
        }
        if (d.startArmor?.name) {
            addToInv(c, { name: d.startArmor.name, icon: '🛡️', type: 'armor', acBonus: d.startArmor.acBonus, price: 10 });
            c.equipped.armor = c.inventory[c.inventory.length - 1].uid;
        }
        addToInv(c, { name: 'เสบียง (1 วัน)', icon: '🍖', type: 'misc', price: 1 }, 5);
        addToInv(c, { name: 'ยาฟื้นพลังชีวิต', icon: '🧪', type: 'consumable', heal: '2d4+2', desc: 'ฟื้นฟู HP 2d4+2', price: 50 }, 1);
    }
}

// ---------------------------------------------------------------- images
const Images = require('./images.js')({ app, db, dir: path.join(path.resolve(DATA_DIR), 'img'), uid, save, userOf: (t) => Object.hasOwn(db.sessions, t) ? U(db.sessions[t].user) : null });

// ---------------------------------------------------------------- rooms
function genCode() {
    const c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let r;
    do { r = ''; for (let i = 0; i < 5; i++) r += c[crypto.randomInt(c.length)]; } while (db.rooms[r]);
    return r;
}
const socketsIn = (code) => {
    const set = io.sockets.adapter.rooms.get('room:' + code);
    return set ? [...set].map(id => io.sockets.sockets.get(id)).filter(Boolean) : [];
};
function addLog(room, e) {
    e.id = uid('l'); e.t = Date.now();
    room.logs.push(e); if (room.logs.length > 150) room.logs.shift();
    return e;
}
const sys = (room, text, tone = 'info') => addLog(room, { kind: 'sys', text, tone });

function monsterCond(m) {
    if (m.down || m.hp <= 0) return 'ล้มลงแล้ว';
    const p = m.hp / m.maxHp;
    return p > 0.75 ? 'สมบูรณ์ดี' : p > 0.5 ? 'บาดเจ็บเล็กน้อย' : p > 0.25 ? 'บาดเจ็บหนัก' : 'ใกล้ตาย';
}

// เรียกภายใน Battle.on(...) = มองจากแมพที่คนดูอยู่
// ศึกที่กำลังเกิดบนแมพอื่น ผู้เล่นรู้แค่ว่าเพื่อนกำลังสู้อยู่ที่ไหน
function fightList(room, here, isDM) {
    return Battle.fights(room).filter(s => s !== here).map(s => {
        const { combat: c, action: a } = room.fights[s.id], o = c.order[c.turn], foes = c.order.filter(q => q.type === 'monster').map(q => room.monsters.find(m => m.id === q.id)).filter(m => m && !m.down);
        return { id: isDM ? s.id : undefined, name: s.name, turn: (o?.type === 'player' ? displayName(o.id) : isDM ? room.monsters.find(m => m.id === o?.id)?.name : null) || null, ...(isDM ? { round: c.round, foe: o?.type === 'monster', acted: !!c.res?.acted, won: !foes.length && c.order.some(q => q.type === 'monster'), wait: a?.stage === 'pending', left: foes.length } : {}) };
    });
}
function roomView(room, me) {
    const isDM = room.dm === me;
    const dmU = U(room.dm);
    const online = new Set(socketsIn(room.code).map(s => s.data.user)), here = Battle.scene(room), apart = Battle.split(room), fight = Battle.fight(room);
    const party = room.members.filter(k => U(k)?.character).map(k => ({
        key: k, username: U(k).username, online: online.has(k), guest: isDM ? !!U(k).guest : undefined,
        char: charView(U(k).character, isDM || k === me), at: Battle.whereIs(room, k), here: Battle.whereIs(room, k) === here.id, place: apart ? room.scenes.find(x => x.id === Battle.whereIs(room, k))?.name : undefined,
    }));
    const monsters = room.monsters.filter(m => isDM || Battle.seenByParty(room, 'm:' + m.id)).map(m => {
        if (isDM) return { ...m, away: Battle.elsewhere(room, m) };
        const show = m.revealHp;
        return { id: m.id, name: m.name, icon: m.icon, img: m.img, look: m.look, ac: m.ac, statuses: m.statuses, down: m.down, size: m.size || 1, ally: m.ally, owner: m.owner,
            revealHp: show, hp: show ? m.hp : null, maxHp: show ? m.maxHp : null, cond: monsterCond(m)};
    });
    const order = fight.order.map(o => {
        if (o.type === 'player') return { ...o, name: displayName(o.id), init: room.init[o.id] ?? 0 };
        const m = room.monsters.find(x => x.id === o.id);
        if (!isDM && m && !Battle.seenByParty(room, 'm:' + m.id)) return { ...o, name: '???', icon: '❔', down: m.down, init: m.initiative };
        return { ...o, name: m ? m.name : '???', icon: m?.icon, down: m?.down, init: m?.initiative ?? 0 };
    });
    return {
        code: room.code, name: room.name, isDM, me,
        dm: { key: room.dm, name: dmU?.username || room.dm, online: online.has(room.dm) || !!room.host }, ai: AiDm.view(room, me),
        party, monsters,
        combat: { ...fight, let: undefined, warn: fight.warn?.key === me ? fight.warn : undefined, oa: fight.oa ? { id: fight.oa.id, by: fight.oa.by, foe: fight.oa.foe, a: Battle.publicName(room, fight.oa.by), b: Battle.publicName(room, fight.oa.foe), mine: fight.oa.who === me, ms: Math.max(0, fight.oa.until - Date.now()) } : undefined, order, won: !!fight.active && fight.order.some(o => o.type === 'monster') && fight.order.every(o => o.type !== 'monster' || (room.monsters.find(m => m.id === o.id)?.down ?? true)) }, split: apart, fights: fightList(room, here, isDM), fightAt: fight.active ? null : fightList(room, here, isDM)[0] || null,
        action: room.action ? actionView(room, me, isDM) : null, map: Battle.view(room, me, isDM), ...Play.view(room, me, isDM), ...Talk.view(room, me, isDM), ...Quests.view(room, me, isDM), spells: spellsOf(dmU),
        autoRules: room.autoRules, casual: !!room.casual, lan: isDM ? lanUrl() : undefined, autoMon: !!room.autoMon, lockMove: !!room.lockMove, roam: !!room.roam, askAny: !!room.askAny, trek: Battle.trek(room), askUse: room.askUse !== false, rules: room.rules || {},
        event: room.event, shopOpen: room.shopOpen, lockTurns: room.lockTurns,
        shop: (isDM || room.shopOpen) ? (dmU?.shop || []) : [], sellRate: dmU?.sellRate ?? 0.5,
        shopName: dmU?.shopName || 'ร้านค้าของพ่อค้า',
        haggles: Object.entries(room.haggles || {}).filter(([k]) => isDM || k === me).map(([k, hg]) => {
            const it = dmU?.shop.find(i => i.id === hg.itemId);
            return { key: k, name: displayName(k), item: it ? { id: it.id, name: it.name, icon: it.icon, price: it.price } : null, ...hg };
        }),
        maxPlayers: MAX_PLAYERS, hist: isDM ? History.view(room) : undefined, ...Stories.view(room, isDM), tales: isDM ? Stories.LIB : undefined, shopAt: isDM ? dmU?.shopAt || 'own' : undefined,
        bestiary: isDM ? beastsOf(dmU) : undefined, addons: isDM ? dmU?.addons || [] : undefined,
        logs: room.logs.filter(l => !l.secret || isDM || l.by === me).slice(-120),
    };
}
function broadcast(room) {
    Battle.ensure(room); Battle.touch(room);
    for (const f of Battle.fights(room)) Battle.on(room, f.id, () => {
        for (const m of Battle.joiners(room)) { rollInitMonster(m); room.combat.order.push({ type: 'monster', id: m.id }); sortOrderKeepCurrent(room); sys(room, `⚔️ ${m.name} เข้าร่วมการต่อสู้!`, 'bad'); }
        for (const k of Battle.crew(room, f)) if (!room.combat.order.some(o => o.type === 'player' && o.id === k)) { rollInitPlayer(room, k); addToCombat(room, 'player', k); sys(room, `⚔️ ${displayName(k)} เข้าร่วมการต่อสู้!`, 'good'); }
    });
    const fx = Battle.takeFx(room);
    for (const s of socketsIn(room.code)) send(room, s, fx);
    save();
    Battle.schedule(room); AiDm.kick(room);
}
// s.data.watch = DM กำลังดูจอของผู้เล่นคนนี้ ('*' = จอรวมของโต๊ะ) ได้ข้อมูลเท่าที่ผู้เล่นคนนั้นเห็นจริง · s.data.edit = แผ่นแมพที่ DM เปิดดูหรือเปิดแก้อยู่ (ว่าง = แมพหลัก)
function send(room, s, fx) {
    const w = s.data.watch, isDM = !w && s.data.user === room.dm, look = isDM ? s.data.edit : Battle.whereIs(room, w || s.data.user);
    Battle.on(room, look, () => sendFrom(room, s, fx, w, isDM));
}
function sendFrom(room, s, fx, w, isDM) {
    const v = { ...roomView(room, w || s.data.user), watch: w || undefined, fx: isDM && !Battle.occupied(room, Battle.scene(room)) ? [] : Battle.filterFx(room, fx, isDM, w || s.data.user) };
    // สมุดมอนสเตอร์ คาถา และเรื่องสำเร็จรูปก้อนใหญ่และแทบไม่เปลี่ยน ส่งซ้ำเฉพาะตอนที่มันเปลี่ยนจริง
    if (s.data.lite) { const own = U(room.dm), key = crypto.createHash('md5').update(JSON.stringify([own?.spells, isDM && own?.bestiary, own?.cut, isDM])).digest('hex'); if (s.data.libKey === key) { delete v.spells; delete v.bestiary; delete v.tales; v.lib = 'same'; } else s.data.libKey = key; }
    s.emit('room', v);
}
function broadcastRoomsOfDm(dmKey) { for (const r of Object.values(db.rooms)) if (r.dm === dmKey) broadcast(r); }
function broadcastRoomsWith(key) { for (const r of Object.values(db.rooms)) if (r.dm === key || r.members.includes(key)) broadcast(r); }
function emitRoll(room, entry) {
    for (const s of socketsIn(room.code)) {
        const k = s.data.user;
        if (!entry.secret || (!s.data.watch && (k === room.dm || k === entry.by))) s.emit('rolled', entry);
    }
}
const tellAll = (room, ev, data) => { for (const s of socketsIn(room.code)) s.emit(ev, data); };
function pushMe(key) { const u = U(key); if (!u) return; for (const [, s] of io.sockets.sockets) if (s.data.user === key) s.emit('me', pubMe(u)); }

// ---- combat helpers
function initFor(room, o) {
    if (o.type === 'player') return room.init[o.id] ?? 0;
    return room.monsters.find(m => m.id === o.id)?.initiative ?? 0;
}
function sortOrderKeepCurrent(room) {
    const c = room.combat; const cur = c.order[c.turn];
    c.order.sort((a, b) => initFor(room, b) - initFor(room, a));
    if (cur) c.turn = Math.max(0, c.order.findIndex(o => o.type === cur.type && o.id === cur.id));
}
// เข้าศึกของแมพที่ตัวนั้นยืนอยู่
function addToCombat(room, type, id) {
    const at = type === 'player' ? Battle.whereIs(room, id) : Battle.homeOf(room, 'm:' + id)?.id; Battle.on(room, at || Battle.scene(room)?.id, () => joinHere(room, type, id));
}
function joinHere(room, type, id) {
    if (!room.combat.active || room.combat.order.some(o => o.type === type && o.id === id)) return;
    room.combat.order.push({ type, id });
    sortOrderKeepCurrent(room);
}
function removeFromCombat(room, type, id) { for (const [at, f] of Object.entries(room.fights)) if (f.combat.order.some(o => o.type === type && o.id === id)) Battle.on(room, at, () => leaveHere(room, type, id)); }
function leaveHere(room, type, id) {
    const c = room.combat, a = room.action, is = (o) => o.type === type && o.id === id; let idx = c.order.findIndex(is);
    if (idx < 0) return; if (a && (is(a.actor) || is(a.target))) { if (a.stage !== 'done' && !is(a.actor)) Battle.unspend(room, a); room.action = null; }
    if (c.active && idx === c.turn && c.order.length > 1) { advanceTurn(room, 1); idx = c.order.findIndex(is); if (idx < 0) return; }      // ตาของคนที่ออกไป: คนถัดไปได้เริ่มเทิร์นใหม่ ไม่ใช่รับแอ็กชันที่ใช้แล้ว
    c.order.splice(idx, 1);
    if (idx < c.turn) c.turn--;
    if (c.turn >= c.order.length) c.turn = 0;
}
function rollInitPlayer(room, k, surprised) {
    const ch = U(k)?.character, lvl = levelFromXp(ch?.xp || 0), alert = Rules.hasFeat(ch, 'alert'), slow = surprised && !alert, r = slow ? Math.min(rand(20), rand(20)) : rand(20);
    const v = r + mod(ch?.stats?.DEX) + (alert ? 5 : 0) + (ch?.raceKey === 'harengon' ? Rules.profOf(lvl) : 0) - 2 * Rules.exhaustion(ch?.statuses);
    room.init[k] = v; return { r, v };
}
function rollInitMonster(m, surprised) { const r = surprised ? Math.min(rand(20), rand(20)) : rand(20); m.initiative = r + (m.initMod || 0); return { r, v: m.initiative }; }

function advanceTurn(room, dir) {
    const c = room.combat; if (!c.active || !c.order.length) return;
    room.action = null; let fresh = false;
    const done = c.order[c.turn]; if (done?.type === 'player') Battle.hooks.turnOver?.(room, done.id); if (dir > 0) { Battle.turnEnd(room, done); if (done?.type === 'player' && room.autoMon) Battle.legend(room); }
    for (let i = 0; i < c.order.length; i++) {
        c.turn += dir;
        if (c.turn >= c.order.length) { c.turn = 0; c.round++; fresh = true; if (Battle.House.on(room, 'reinit')) { for (const o of c.order) if (o.type === 'player') rollInitPlayer(room, o.id); else { const m = room.monsters.find(m => m.id === o.id); if (m) rollInitMonster(m); } c.order.sort((a, b) => initFor(room, b) - initFor(room, a)); sys(room, '🎲 ทอยลำดับใหม่ทั้งวง', 'info'); } }
        if (c.turn < 0) { c.turn = c.order.length - 1; c.round = Math.max(1, c.round - 1); }
        const o = c.order[c.turn];
        if (o.type === 'monster' && room.monsters.find(m => m.id === o.id)?.down) continue;
        if (o.type === 'player' && (!room.members.includes(o.id) || Battle.outOfFight(room, o))) continue;
        break;
    }
    if (fresh) Battle.House.lair(room);
    const o = c.order[c.turn];
    const nm = o.type === 'player' ? displayName(o.id) : Battle.publicName(room, 'm:' + o.id); sys(room, `▶ รอบที่ ${c.round} — ${nm === '???' ? 'มีบางอย่างขยับอยู่ในจุดที่มองไม่เห็น' : `ตาของ ${nm}`}`, 'turn');
    if (room.brag && !room.brag.text && ++room.brag.n > 1) room.brag = null; if (room.event?.t && Date.now() - room.event.t > 60000) room.event = null;      // ประกาศเก่าไม่ค้างบังแมพตอนสู้
    Battle.turnStart(room, o);
}

// ---- step-by-step attack (กติกาอยู่ใน battle.js)
const fighterName = (room, o) => o.type === 'player' ? displayName(o.id) : (room.monsters.find(m => m.id === o.id)?.name || '???');
function actionView(room, me, isDM) {
    const a = room.action; if (!a) return null;
    const v = { ...a, actorName: fighterName(room, a.actor), targetName: fighterName(room, a.target) };
    if (a.actor.type === 'monster') v.actorIcon = room.monsters.find(m => m.id === a.actor.id)?.icon;
    if (a.target.type === 'monster') v.targetIcon = room.monsters.find(m => m.id === a.target.id)?.icon;
    // เพื่อนรู้ว่ากำลังเล็งใคร แต่ยังไม่รู้ว่าด้วยท่าอะไร จนกว่าจะทอยออกมาจริง
    if (!isDM && a.actor.type === 'player' && a.actor.id !== me) { for (const k of ['bonus', 'why', 'spell', 'xd', 'xt', 'near']) delete v[k]; if (a.stage === 'pending') { delete v.using; delete v.dmg; } }
    return v;
}
function setPlayerHp(room, k, hp) {
    const ch = U(k).character; const before = ch.hp;
    ch.hp = Math.max(0, Math.min(ch.maxHp, hp));
    if (before > 0 && ch.hp === 0) {
        ch.deathSaves = { s: 0, f: 0 };
        if (!ch.statuses.includes('หมดสติ')) ch.statuses.push('หมดสติ');
        sys(room, `💀 ${ch.name} หมดสติ! ต้องทอยรอดตาย`, 'bad');
    }
    if (before === 0 && ch.hp > 0) {
        ch.deathSaves = { s: 0, f: 0 };
        ch.statuses = ch.statuses.filter(s => s !== 'หมดสติ' && s !== 'Unconscious');
        sys(room, `✨ ${ch.name} ฟื้นคืนสติ`, 'good');
    }
}

function spawnMonster(room, tpl, near, where) {
    const base = {
        name: str(tpl.name, 60) || 'มอนสเตอร์', icon: str(tpl.icon, 32) || 'goblin-head', img: Images.has(tpl.img) ? tpl.img : null, look: cleanLook(tpl.look),
        maxHp: int(tpl.hp, 1, 99999, 10), ac: int(tpl.ac, 0, 40, 10), atk: int(tpl.atk, -10, 30, 0),
        dmg: validExpr(tpl.dmg) || '1d6', initMod: int(tpl.initMod, -10, 20, 0), ...bodyStats(tpl), ...beastX(tpl), notes: str(tpl.notes, 500),
        xp: int(tpl.xp, 0, 1e7, 0), gold: int(tpl.gold, 0, 1e7, 0),
        loot: Array.isArray(tpl.loot) ? tpl.loot.map(l => ({ ...cleanItem(l), qty: int(l.qty, 1, 999, 1) })) : [],
    };
    const used = room.monsters.filter(m => m.baseName === base.name).map(m => +(/ (\d+)$/.exec(m.name)?.[1] || 1));
    const m = { id: uid('m'), baseName: base.name, ...base, name: used.length ? `${base.name} ${Math.max(...used) + 1}` : base.name,
        hp: base.maxHp, statuses: [], revealHp: false, down: false, initiative: 0 }; if (m.leg) m.legLeft = m.leg; if (m.la) m.laLeft = m.la;
    rollInitMonster(m); room.monsters.push(m);
    const live = Battle.ensure(room), sc = where || live;
    Battle.place(room, sc, 'm:' + m.id, near || { x: sc.w >> 1, y: sc.h >> 1 });
    if (!m.ally) addToCombat(room, 'monster', m.id);
    return m;
}
// ที่อยู่ในวงแลน ให้ DM ที่เปิดเกมบนเครื่องตัวเองส่งลิงก์ให้เพื่อนในบ้านได้
function lanUrl() { const a = Object.values(os.networkInterfaces()).flat().find(n => n && n.family === 'IPv4' && !n.internal && /^(192\.168|10|172\.(1[6-9]|2\d|3[01]))\./.test(n.address)); return a ? `http://${a.address}:${PORT}` : null; }
function hpFx(room, id, d) { const e = Battle.ent(room, id), p = e && Battle.spot(room, e); if (p && d) Battle.fx(room, d < 0 ? { k: 'burst', id, ...p, style: 'slash', dmg: -d } : { k: 'heal', id, ...p, amount: d }); }
// ความสามารถพิเศษของมอนสเตอร์ ใส่เฉพาะช่องที่มีค่า จะได้ไม่บวม
const cleanBeast = (d) => ({
    name: str(d?.name, 60) || 'มอนสเตอร์', icon: str(d?.icon, 32) || 'goblin-head', img: Images.has(d?.img) ? d.img : null, look: cleanLook(d?.look),
    hp: int(d?.hp, 1, 99999, 10), ac: int(d?.ac, 0, 40, 10), atk: int(d?.atk, -10, 30, 0), dmg: validExpr(d?.dmg) || '1d6', initMod: int(d?.initMod, -10, 20, 0), ...bodyStats(d),
    xp: int(d?.xp, 0, 1e7, 0), gold: int(d?.gold, 0, 1e7, 0), notes: str(d?.notes, 500), where: (Array.isArray(d?.where) ? d.where : []).map(w => str(w, 20)).slice(0, 12), ...beastX(d),
    loot: Array.isArray(d?.loot) ? d.loot.slice(0, 20).map(l => ({ ...cleanItem(l), qty: int(l.qty, 1, 999, 1) })) : [],
});
// ของที่ DM สร้างเอง = ชื่อไม่ตรงกับของที่มากับเกม และไม่ได้มาจากชุดเสริมของคนอื่น
function ownStuff(u) {
    const shop = defaultShop(), names = (l, k) => new Set(l.map(x => x[k])), B = names(defaultBestiary(shop).concat(Monsters.list), 'name'), C = names(Spells.DEFAULTS.concat(Spells.BOOK), 'n'), I = names(shop, 'name'), bare = (l) => l.map(({ id, addon, ...x }) => x);
    return { beasts: bare(u.bestiary.filter(x => !x.addon && !B.has(x.name))), spells: bare(u.spells.filter(x => !x.addon && !C.has(x.n))), items: bare(u.shop.filter(x => !x.addon && !I.has(x.name))) };
}
function beastX(d) {
    const o = {}; if (!d) return o; const types = (a) => (Array.isArray(a) ? a : []).filter(t => Rules.TYPES[t]).slice(0, 13), put = (k, v) => { if (Array.isArray(v) ? v.length : v) o[k] = v; };
    put('lv', Math.max(0, Math.min(30, +d.lv || 0))); put('kind', str(d.kind, 20)); if (Array.isArray(d.st) && d.st.length === 6) o.st = d.st.map(v => int(v, -5, 15, 0)); put('sv', (Array.isArray(d.sv) ? d.sv : []).filter(s => STATS.includes(s)));
    put('dt', Rules.TYPES[d.dt] ? d.dt : ''); const multi = int(d.multi, 1, 5, 1); if (multi > 1) o.multi = multi; for (const k of ['res', 'vul', 'imm', 'regenStop']) put(k, types(d[k])); for (const k of ['boom', 'aura']) if (d[k] && typeof d[k] === 'object') { const q = d[k], a = { n: str(q.n, 40), dmg: validExpr(q.dmg), dt: Rules.TYPES[q.dt] ? q.dt : '', save: STATS.includes(q.save) ? q.save : '', dc: int(q.dc, 0, 30, 0), status: str(q.status, 40), rounds: int(q.rounds, 0, 20, 0), ...(k === 'aura' ? { r: int(q.r, 5, 60, 5) } : {}) }; if (a.dmg || a.status) o[k] = a; } put('th', validExpr(d.th)); if (o.th) put('tht', Rules.TYPES[d.tht] ? d.tht : ''); put('immS', (Array.isArray(d.immS) ? d.immS : []).map(s => str(s, 30)).filter(Boolean).slice(0, 15));
    put('tr', (Array.isArray(d.tr) ? d.tr : []).filter(k => Rules.TRAITS[k])); put('regen', int(d.regen, 0, 100, 0)); put('leg', int(d.leg, 0, 5, 0)); put('la', int(d.la, 0, 5, 0)); put('dc', int(d.dc, 0, 30, 0)); if (d.ally) o.ally = true;
    if (d.on && typeof d.on === 'object') { const q = d.on, on = { n: str(q.n, 60), dmg: validExpr(q.dmg), dt: Rules.TYPES[q.dt] ? q.dt : '', save: STATS.includes(q.save) ? q.save : '', dc: int(q.dc, 0, 30, 0), half: !!q.half, status: str(q.status, 40), rounds: int(q.rounds, 0, 100, 0), re: !!q.re, push: int(q.push, 0, 6, 0), drain: !!q.drain }; if (on.dmg || on.status || on.push || on.drain) o.on = on; }
    put('moves', (Array.isArray(d.moves) ? d.moves : []).slice(0, 6).map(q => ({ ...Battle.cleanSpell(q), id: /^[a-z0-9]{1,20}$/i.test(q.id || '') ? q.id : uid('mv'), rc: int(q.rc, 0, 9, 0), lvl: 1, cost: 0 }))); return o;
}
const bodyStats = (d) => ({ speed: int(d?.speed, 0, 200, 30), range: int(d?.range, 5, 600, 5), size: int(d?.size, 1, 4, 1) });
// หน้าตาบนแมพ: เหรียญกลม หรือตัวยืนแบบโมเดลกระดาษ แยกจากรูปโปรไฟล์ได้
function cleanLook(d) { return d && typeof d === 'object' ? { img: Images.has(d.img) ? d.img : null, style: d.style === 'stand' ? 'stand' : 'coin', scale: Math.round(Math.max(.6, Math.min(2.2, +d.scale || 1)) * 100) / 100, flip: !!d.flip } : null; }

// ได้ XP แล้วเลเวลอัป: HP, SP และลูกเต๋าชีวิตขึ้นให้เอง ทุกเลเวลคู่ได้เลือกพรสวรรค์หรือค่าพลัง
function gainXp(room, k, n) {
    const ch = U(k)?.character; if (!ch) return; ch.lvl ??= levelFromXp(ch.xp || 0); ch.xp = Math.max(0, (ch.xp || 0) + n); const to = levelFromXp(ch.xp); let hp = 0, sp = 0, pick = 0; const from = ch.lvl;
    while (ch.lvl < to) { ch.lvl++; const g = Rules.gainAt(ch); hp += g.hp; sp += g.sp; pick += Rules.picksAt(ch.lvl); if (ch.hd !== undefined) ch.hd++; } if (to === from || to < from) return;
    ch.maxHp += hp; ch.hp = ch.hp > 0 ? ch.hp + hp : 0; ch.maxSp += sp; ch.sp += sp; ch.pick = (ch.pick || 0) + pick; const fresh = Spells.known(ch, spellsOf(U(room.dm))).filter(s => s.lvl > from && s.lvl <= to).map(s => s.n);
    addLog(room, { kind: 'loot', text: `🌟 ${ch.name} เลเวลอัป! เป็นเลเวล ${to}`, lines: [`HP +${hp} SP +${sp}`, Rules.attacks(ch, to) > Rules.attacks(ch, from) && `โจมตีได้ ${Rules.attacks(ch, to)} ครั้งต่อเทิร์น`, fresh.length && `ท่าใหม่: ${fresh.join(', ')}`, pick && 'เลือกพรสวรรค์หรือค่าพลังได้แล้ว'].filter(Boolean) }); Battle.levelUp(room, k);
}
// DM ตั้งเลเวลให้ตรง ๆ ขึ้นหรือลงก็ได้ ลงแล้วคืน HP กับ SP ที่เคยได้มาด้วย
function setLevel(room, k, to) {
    const ch = U(k).character, now = levelFromXp(ch.xp || 0); ch.lvl ??= now; if (to > now) return gainXp(room, k, XP_TABLE[to - 1] - (ch.xp || 0)); if (to === now) return; ch.xp = XP_TABLE[to - 1];
    while (ch.lvl > to) { const g = Rules.gainAt(ch); ch.pick = Math.max(0, (ch.pick || 0) - Rules.picksAt(ch.lvl)); ch.lvl--; ch.maxHp = Math.max(1, ch.maxHp - g.hp); ch.maxSp = Math.max(0, ch.maxSp - g.sp); if (ch.hd) ch.hd--; }
    ch.hp = Math.min(ch.hp, ch.maxHp); ch.sp = Math.min(ch.sp, ch.maxSp); sys(room, `⬇️ DM ปรับ ${ch.name} เป็นเลเวล ${to}`);
}
// พัก: จริงจังใช้ลูกเต๋าชีวิตฟื้น HP ตอนพักสั้น สบาย ๆ ฟื้น 30% เหมือนเดิม
function rest(room, long) {
    const near = Battle.split(room) ? Battle.crew(room, Battle.scene(room)) : [], lines = []; for (const k of near.length ? near : room.members) {      // แยกกันอยู่: พักเฉพาะคนที่แมพนี้
        const ch = U(k)?.character; if (!ch) continue; const lvl = levelFromXp(ch.xp || 0), before = ch.hp;
        if (long) { const half = Battle.House.on(room, 'gritty') ? .5 : 1; ch.hp = Math.min(ch.maxHp, Math.max(0, ch.hp) + Math.ceil(ch.maxHp * half)); ch.sp = Math.min(ch.maxSp, ch.sp + Math.ceil(ch.maxSp * half)); Battle.House.heals(ch); ch.hd = lvl; delete ch.used; delete ch.thp; const ex = Rules.exhaustion(ch.statuses); ch.statuses = ch.statuses.filter(s => !/หมดสติ|Unconscious|Exhaustion|เหนื่อยล้า/.test(s)); if (ex > 1) ch.statuses.push(Rules.exhaustName(ex - 1)); if (Rules.hasFeat(ch, 'lucky')) ch.insp = true; }
        else {
            const wasDown = ch.hp <= 0; if (room.casual || wasDown) ch.hp = Math.min(ch.maxHp, ch.hp + Math.max(1, Math.floor(ch.maxHp * 0.3)));
            if (!room.casual) { ch.hd ??= lvl; const die = Rules.hitDie(ch), con = mod(ch.stats.CON), avg = Math.max(1, die / 2 + .5 + con); let n = 0; while (ch.hd > 0 && ch.maxHp - ch.hp >= avg) { ch.hp = Math.min(ch.maxHp, ch.hp + Math.max(1, rand(die) + con)); ch.hd--; n++; } if (n) lines.push(`${ch.name} ใช้ลูกเต๋าชีวิต ${n} ลูก HP ${before} → ${ch.hp} (เหลือ ${ch.hd} ลูก)`); }
            ch.sp = Math.min(ch.maxSp, ch.sp + Math.max(1, Math.floor(ch.maxSp * 0.3))); if (ch.hp > 0) ch.statuses = ch.statuses.filter(s => s !== 'หมดสติ');
        }
        ch.deathSaves = { s: 0, f: 0 };
    }
    const head = long ? Battle.House.on(room, 'gritty') ? '🌙 พักยาวหนึ่งคืน HP กับ SP ฟื้นครึ่งหนึ่ง' : '🌙 พักยาวหนึ่งคืน HP กับ SP เต็ม' : room.casual ? '🔥 พักสั้น HP กับ SP ฟื้น 30%' : '🔥 พักสั้น ใช้ลูกเต๋าชีวิตฟื้น HP และ SP ฟื้น 30%'; if (lines.length) addLog(room, { kind: 'loot', text: head, lines }); else sys(room, head, 'good'); Battle.fx(room, { k: 'scene', name: long ? 'เช้าแล้ว ทุกคนหายดี' : 'พักหายใจ ค่อยยังชั่ว' });
}
// เริ่มสู้ surprise: 'party' = ปาร์ตี้ไม่ทันตั้งตัว 'foes' = ศัตรูไม่ทันตั้งตัว (ทอยลำดับแบบเสียเปรียบ)
function startFight(room, surprise, list) {
    const at = Battle.scene(room), lines = [], who = Battle.crew(room, at); if (!who.length && Battle.split(room)) return 'ไม่มีผู้เล่นอยู่ที่แมพนี้'; room.combat.order = [];
    for (const k of who) { const r = rollInitPlayer(room, k, surprise === 'party'); room.combat.order.push({ type: 'player', id: k }); lines.push(`${displayName(k)}: ${r.v}`); }
    for (const m of list || Battle.encounter(room)) { const r = rollInitMonster(m, surprise === 'foes'); room.combat.order.push({ type: 'monster', id: m.id }); lines.push(Battle.seenByParty(room, 'm:' + m.id) ? `${gl(m.icon)}${m.name}: ${r.v}` : `❔ ???: ${r.v}`); if (m.leg) m.legLeft = m.leg; if (m.la) m.laLeft = m.la; delete m.cd; }
    if (!room.combat.order.length) return 'ยังไม่มีใครในห้องให้ต่อสู้'; Object.assign(room.combat, { active: true, sceneId: at.id, round: 1, turn: 0, dodge: {}, reacted: {}, ready: {}, helped: {} }); room.combat.order.sort((a, b) => initFor(room, b) - initFor(room, a)); room.action = null;
    addLog(room, { kind: 'loot', text: `⚔️ เริ่มการต่อสู้! ทอยลำดับการเล่น${surprise === 'party' ? ' (ปาร์ตี้ไม่ทันตั้งตัว)' : surprise === 'foes' ? ' (ศัตรูไม่ทันตั้งตัว)' : ''}`, lines }); Battle.fx(room, { k: 'combat' }); Battle.House.muster(room); Battle.turnStart(room, room.combat.order[0]);
}
const Battle = require('./battle.js')({ beastsOf, spellsOf, db, U, uid, int, str, rand, mod, STATS, rollExpr, validExpr, levelFromXp, effectiveAC, cleanItem, addToInv, addLog, sys, emitRoll, setPlayerHp, displayName, broadcast, socketsIn, advanceTurn, removeFromCombat, spawnMonster, gl, hasImg: Images.has, cleanLook, gainXp, onGo: (room) => { for (const s of socketsIn(room.code)) s.data.edit = null; } });
const Play = require('./freeplay.js')({ addToInv, removeFromInv, spellsOf, db, U, uid, int, str, rand, mod, STATS, rollExpr, validExpr, levelFromXp, addLog, sys, emitRoll, tellAll, displayName, onCall: (room, c) => Stories.onCall(room, c) }, Battle);
const Stories = require('./stories.js')({ beastsOf, U, uid, int, str, rand, validExpr, rollExpr, levelFromXp, cleanItem, addToInv, addLog, sys, displayName, spawnMonster, startFight, gainXp, rest, defaultShop, defaultBestiary, stockShop, addToCombat, removeFromCombat, XP_TABLE, retell: (room, text) => AiDm.retell(room, text), online: (room) => new Set(socketsIn(room.code).filter(s => !s.data.watch).map(s => s.data.user)) }, Battle, Play);
const AiDm = require('./ai-dm.js')({ db, U, Stories, Play, Battle, socketsIn, sys, addLog, displayName, broadcast, save, str, int, rand, setPlayerHp, levelFromXp, advanceTurn, startFight, endWon, rest, spellsOf });
const Quests = require('./quests.js')({ U, uid, int, str, sys, displayName, gainXp }, Battle);
const Talk = require('./talk.js')({ U, uid, int, str, rand, levelFromXp, addLog, sys, emitRoll, displayName, removeFromInv, gainXp, socketsIn, broadcast, save, Battle, Stories, Ai: AiDm });
// ปิดการต่อสู้ ถ้าชนะในฉากของเรื่อง จดไว้ให้เหตุการณ์หลังชนะเปิดต่อ
function endWon(room) {
    const T = room.story, foe = room.combat.order.filter(o => o.type === 'monster'), at = Battle.scene(room);
    if (T?.done && room.combat.active && at.id === (T.maps?.[T.at] || room.sceneId) && foe.every(o => room.monsters.find(m => m.id === o.id)?.down ?? true) && foe.length) T.done['won.' + T.at] = 1;
    room.event = null; Battle.endFight(room);
}

const NAME_OK = /^[A-Za-z0-9_฀-๿]{3,24}$/;
const netView = () => { const t = tunnel?.state || { on: false, state: 'off' }; return { ...t, weak: weakDm() }; };
// ---------------------------------------------------------------- ใครอยู่หน้าเครื่องจริง ใครมาจากอินเทอร์เน็ต
// เครื่องที่เปิดเกมไว้ใช้พอร์ตปกติ ส่วนคนที่มาทางลิงก์อินเทอร์เน็ตถูกส่งเข้าพอร์ตแยก จึงปลอมเป็นเจ้าของเครื่องไม่ได้
const outside = http.createServer(app); io.attach(outside, { maxHttpBufferSize: 1e6 });
const History = require('./history.js')({ charOf: (k) => U(k)?.character, addToCombat, removeFromCombat });
const Tunnel = require('./tunnel.js'); let tunnel = null;
function openOutside() { return new Promise((res, rej) => { if (outside.listening) return res(outside.address().port); outside.once('error', rej); outside.listen(0, '127.0.0.1', () => res(outside.address().port)); }); }
function isHost(req) {
    if (ONLINE) return false;
    const a = req.socket.remoteAddress || '', here = new RegExp(`^(localhost|127\\.0\\.0\\.1|\\[::1\\]):${PORT}$`), o = req.headers.origin;
    return /^(::1|::ffff:127\.0\.0\.1|127\.0\.0\.1)$/.test(a) && req.socket.localPort === server.address()?.port && here.test(req.headers.host || '') && (!o || here.test(o.replace(/^http:\/\//, ''))) && !req.headers['x-forwarded-for'] && !req.headers['x-forwarded-host'] && !req.headers.forwarded;
}
const weakDm = () => checkPw(HOME_PASS, db.users[SEED_DM_USER]);      // ยังใช้รหัสที่มากับเกมอยู่
// กันการเดารหัสผ่านและรหัสห้อง
const tries = new Map(); setInterval(() => { const t = Date.now(); for (const [k, v] of tries) if (v.until < t && v.from < t - 6e5) tries.delete(k); }, 6e4).unref();
const blocked = (k) => { const v = tries.get(k), s = v ? Math.ceil((v.until - Date.now()) / 1000) : 0; return s > 0 ? `ลองผิดหลายครั้งเกินไป รออีก ${s} วินาที` : null; };
function missed(k, max, hold) { const t = Date.now(), v = tries.get(k); if (!v || v.from < t - 6e5) { tries.set(k, { n: 1, from: t, until: 0 }); return; } if (++v.n >= max) { v.until = t + hold; v.n = Math.max(0, max - 3); } }

// ---------------------------------------------------------------- sockets
io.on('connection', (socket) => {
    // ข้อความผิดรูปแบบจากใครก็ตามต้องไม่ทำให้เกมของทุกโต๊ะล่ม: ตอบว่าข้อมูลไม่ถูกต้องแล้วเล่นต่อ
    const rawOn = socket.on.bind(socket), bad = (ev, args, e) => { console.error(`[${ev}]`, e?.stack || e); const cb = args.at(-1); if (typeof cb === 'function') cb({ error: 'ข้อมูลไม่ถูกต้อง' }); };
    socket.on = (ev, fn) => rawOn(ev, (...args) => { if (args[0] === null) args[0] = {}; try { const r = fn(...args); if (r?.catch) r.catch(e => bad(ev, args, e)); } catch (e) { bad(ev, args, e); } });
    const me = () => U(socket.data.user);
    const ok = (cb, data = {}) => typeof cb === 'function' && cb({ ok: true, ...data });
    const fail = (cb, error) => typeof cb === 'function' && cb({ error });

    function startSession(u, cb) {
        const token = crypto.randomBytes(24).toString('hex');
        db.sessions[token] = { user: u.key, at: Date.now() };
        socket.data.user = u.key; socket.data.token = token; save();
        ok(cb, { token, me: pubMe(u) });
    }

    socket.data.host = isHost(socket.request);
    const notHost = (cb) => { if (socket.data.host && me()?.role === 'dm') return false; fail(cb, 'ทำได้เฉพาะ DM บนเครื่องที่เปิดเกมไว้'); return true; };

    // ===== AUTH =====
    socket.on('hello', (_, cb) => ok(cb, { host: socket.data.host, dm: socket.data.host ? db.users[SEED_DM_USER].username : undefined }));
    // เจ้าของเครื่องเริ่มเป็น DM ได้เลย ไม่ต้องจำรหัส
    socket.on('hostStart', (_, cb) => { if (!socket.data.host) return fail(cb, 'ใช้ได้เฉพาะบนเครื่องที่เปิดเกมไว้'); startSession(db.users[SEED_DM_USER], cb); });
    // ลิงก์ชวน: ดูชื่อโต๊ะก่อนเข้า แล้วเข้าได้ด้วยชื่ออย่างเดียว
    const openRoom = (code, cb) => { const w = blocked('code'); if (w) { fail(cb, w); return null; } const room = db.rooms[str(code, 8).toUpperCase()]; if (!room) { missed('code', 60, 3e4); if ((socket.data.badCode = (socket.data.badCode || 0) + 1) > 12) socket.disconnect(true); fail(cb, 'ไม่พบห้องนี้ ดูรหัสอีกครั้ง หรือ DM อาจปิดห้องไปแล้ว'); return null; } return room; };
    socket.on('peekRoom', ({ code } = {}, cb) => { const r = openRoom(code, cb); if (r) ok(cb, { name: r.name, dm: U(r.dm)?.username || r.dm, players: r.members.length, full: r.members.length >= MAX_PLAYERS }); });
    socket.on('guest', ({ code, name } = {}, cb) => {
        const r = openRoom(code, cb); if (!r) return; if (r.members.length >= MAX_PLAYERS) return fail(cb, `ห้องนี้เต็มแล้ว (ผู้เล่นสูงสุด ${MAX_PLAYERS} คน)`); const w = blocked('guest'); if (w) return fail(cb, w); missed('guest', 60, 3e4);
        const key = uid('g_'), u = db.users[key] = makeUser(str(name, 24) || 'ผู้เล่น', crypto.randomBytes(18).toString('hex'), 'player'); u.key = key; u.guest = true; startSession(u, cb);
    });
    // คนที่เข้ามาด้วยชื่ออย่างเดียวตั้งรหัสผ่านทีหลังได้ จะได้เล่นต่อจากเครื่องอื่น
    socket.on('claim', ({ username, password } = {}, cb) => {
        const u = me(); if (!u?.guest) return fail(cb, 'บัญชีนี้มีรหัสผ่านอยู่แล้ว'); const name = str(username, 24), pw = String(password || '');
        if (!NAME_OK.test(name)) return fail(cb, 'ชื่อผู้ใช้ 3-24 ตัว (ไทย/อังกฤษ/ตัวเลข/_ เท่านั้น)'); if (pw.length < 4) return fail(cb, 'รหัสผ่านต้องมีอย่างน้อย 4 ตัวอักษร'); if (U(name) || byLogin(name)) return fail(cb, 'ชื่อผู้ใช้นี้ถูกใช้แล้ว');
        Object.assign(u, hashPw(pw), { username: name, login: name.toLowerCase(), guest: false }); save(); ok(cb, { me: pubMe(u) });
    });
    // ลิงก์พากลับเข้าโต๊ะ ใช้ได้ครั้งเดียวใน 1 วัน สำหรับคนที่เปลี่ยนเครื่องหรือล้างเบราว์เซอร์
    socket.on('backLink', ({ key } = {}, cb) => { const r = db.rooms[socket.data.room], t = U(key); if (!r || r.dm !== socket.data.user) return fail(cb, 'เฉพาะ DM ของห้อง'); if (!t || !r.members.includes(t.key)) return fail(cb, 'ไม่พบผู้เล่นคนนี้ในห้อง'); if (!t.guest) return fail(cb, 'คนนี้มีรหัสผ่านของตัวเอง ให้เข้าสู่ระบบตามปกติ'); const back = crypto.randomBytes(12).toString('hex'); t.back = { code: back, until: Date.now() + 864e5 }; save(); ok(cb, { back }); });
    socket.on('comeBack', ({ back } = {}, cb) => { const w = blocked('back'); if (w) return fail(cb, w); const u = typeof back === 'string' && back.length === 24 && Object.values(db.users).find(x => x.back?.code === back && x.back.until > Date.now()); if (!u) { missed('back', 20, 6e4); return fail(cb, 'ลิงก์นี้ใช้ไปแล้วหรือหมดอายุ ขอลิงก์ใหม่จาก DM'); } delete u.back; startSession(u, cb); });
    // รหัสผ่าน: เปลี่ยนของตัวเอง หรือเจ้าของเครื่องตั้งใหม่ให้คนที่ลืม
    socket.on('setPassword', ({ key, old, password } = {}, cb) => {
        const u = me(); if (!u) return fail(cb, 'กรุณาล็อกอิน'); const pw = String(password || ''), t = key ? U(key) : u; if (!t || t.guest) return fail(cb, 'ไม่พบบัญชีนี้'); if (pw.length < 8 && t.role === 'dm') return fail(cb, 'รหัสของ DM ต้องยาวอย่างน้อย 8 ตัวอักษร'); if (pw.length < 4) return fail(cb, 'รหัสผ่านต้องมีอย่างน้อย 4 ตัวอักษร'); if (pw === HOME_PASS) return fail(cb, 'ใช้รหัสที่มากับเกมไม่ได้ ตั้งใหม่ให้เดายาก');
        const master = socket.data.host && u.isSeed; if (!master) { if (t !== u) return fail(cb, 'ตั้งรหัสให้คนอื่นได้เฉพาะ DM หลักบนเครื่องที่เปิดเกมไว้'); const w = blocked('pw:' + u.key); if (w) return fail(cb, w); if (!checkPw(String(old || ''), u)) { missed('pw:' + u.key, 8, 6e4); return fail(cb, 'รหัสเดิมไม่ถูกต้อง'); } }
        Object.assign(t, hashPw(pw)); for (const [k, x] of Object.entries(db.sessions)) if (x.user === t.key && k !== socket.data.token) delete db.sessions[k]; save(); ok(cb, {});
    });
    // ===== เปิดให้เพื่อนนอกบ้านเข้า =====
    socket.on('tunnel', async ({ op } = {}, cb) => {
        if (notHost(cb)) return; if (op === 'stop') { tunnel?.stop(); return ok(cb, { net: netView() }); } if (op !== 'start') return ok(cb, { net: netView() });
        if (weakDm()) return fail(cb, 'WEAK_PASSWORD'); try { const port = await openOutside(); tunnel ??= Tunnel({ port, onChange: () => { for (const [, s] of io.sockets.sockets) if (s.data.host || U(s.data.user)?.role === 'dm') s.emit('net', netView()); } }); tunnel.start(); ok(cb, { net: netView() }); } catch (e) { fail(cb, 'เปิดไม่สำเร็จ: ' + e.message); }
    });
    socket.on('register', ({ username, password } = {}, cb) => {
        const name = str(username, 24), pw = String(password || '');
        if (!NAME_OK.test(name)) return fail(cb, 'ชื่อผู้ใช้ 3-24 ตัว (ไทย/อังกฤษ/ตัวเลข/_ เท่านั้น)');
        if (pw.length < 4) return fail(cb, 'รหัสผ่านต้องมีอย่างน้อย 4 ตัวอักษร');
        if (U(name) || byLogin(name)) return fail(cb, 'ชื่อผู้ใช้นี้ถูกใช้แล้ว');
        const u = makeUser(name, pw, 'player');
        db.users[u.key] = u;
        startSession(u, cb);
    });
    socket.on('login', ({ username, password } = {}, cb) => {
        const name = str(username, 24).toLowerCase(), w = blocked('pw:' + name); if (w) return fail(cb, w); const u = byLogin(name);
        if (!u || !checkPw(String(password || ''), u)) { missed('pw:' + name, 8, 6e4); return fail(cb, 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง'); }
        startSession(u, cb);
    });
    socket.on('resume', ({ token } = {}, cb) => {
        const s = db.sessions[token]; const u = s && U(s.user);
        if (!u) return fail(cb, 'session หมดอายุ');
        socket.data.user = u.key; socket.data.token = token; ok(cb, { me: pubMe(u) });
    });
    socket.on('logout', ({ token } = {}, cb) => {
        delete db.sessions[token]; save();
        leaveCurrent(); socket.data.user = null; ok(cb);
    });

    // ===== CHARACTER =====
    socket.on('saveCharacter', (d = {}, cb) => {
        const u = me(); if (!u) return fail(cb, 'กรุณาล็อกอิน');
        const creating = !u.character;
        const inRoom = db.rooms[socket.data.room];
        // อยู่ในห้อง แก้หน้าตากับเรื่องราวได้เสมอ ส่วนค่าพลังและอาชีพต้องออกไปแก้หน้าหลัก
        if (!creating && inRoom && inRoom.dm !== u.key) d = Object.fromEntries(['name', 'race', 'charClass', 'height', 'background', 'pros', 'cons', 'portrait', 'look'].filter(k => d && d[k] !== undefined).map(k => [k, d[k]]));
        if (creating) u.character = newCharacter();
        applyCharEdit(u.character, d, creating, u.key);
        if (!u.character.name) u.character.name = u.username;
        save(); ok(cb, { me: pubMe(u) });
        broadcastRoomsWith(u.key);
    });

    // ===== DM: users & roles =====
    socket.on('listUsers', (_, cb) => {
        const u = me(); if (u?.role !== 'dm') return fail(cb, 'เฉพาะ DM');
        ok(cb, { users: Object.values(db.users).filter(x => !x.ai).map(x => ({ key: x.key, username: x.username, role: x.role, isSeed: !!x.isSeed, charName: x.character?.name || '' })).sort((a, b) => a.username.localeCompare(b.username)) });
    });
    socket.on('setRole', ({ key, role } = {}, cb) => {
        const u = me(); if (u?.role !== 'dm') return fail(cb, 'เฉพาะ DM เท่านั้นที่ให้ยศได้');
        const t = U(key); if (!t || t.ai) return fail(cb, 'ไม่พบผู้ใช้');
        if (t.isSeed) return fail(cb, 'ไม่สามารถเปลี่ยนยศบัญชี DM หลักได้');
        if (t.key === u.key) return fail(cb, 'เปลี่ยนยศตัวเองไม่ได้');
        t.role = role === 'dm' ? 'dm' : 'player';
        if (t.role === 'dm') ensureDmData(t);
        save(); pushMe(t.key); ok(cb);
    });

    // ===== ROOMS =====
    function leaveCurrent() {
        const code = socket.data.room; if (!code) return;
        socket.leave('room:' + code); socket.data.room = null; socket.data.watch = socket.data.edit = null;
        if (db.rooms[code]) broadcast(db.rooms[code]);
    }
    function enter(room, cb) {
        leaveCurrent();
        socket.join('room:' + room.code); socket.data.room = room.code;
        const u = me();
        u.recentRooms = [room.code, ...(u.recentRooms || []).filter(c => c !== room.code)].slice(0, 8);
        ok(cb, { code: room.code });
        broadcast(room);
    }
    socket.on('createRoom', ({ name, lite } = {}, cb) => {
        socket.data.lite = !!lite; socket.data.libKey = null;
        const u = me(); if (!u) return fail(cb, 'กรุณาล็อกอิน');
        if (u.role !== 'dm') return fail(cb, 'ต้องมียศ DM ก่อนถึงจะสร้างห้องได้');
        ensureDmData(u);
        const code = genCode();
        const room = db.rooms[code] = {
            code, name: str(name, 50) || `ห้องของ ${u.username}`, dm: u.key, createdAt: Date.now(),
            members: [], init: {}, monsters: [],
            event: null, shopOpen: false, lockTurns: true, logs: [], casual: true,      // ห้องใหม่เริ่มที่โหมดสบาย ๆ DM เปลี่ยนได้ตลอด
        }; Battle.hydrate(room);
        sys(room, `🏰 ${u.username} (DM) สร้างห้อง "${room.name}"`);
        enter(room, cb);
    });
    // โต๊ะที่ไม่ต้องมีคนเป็น DM: ผู้เล่นคนไหนก็เปิดได้ เอไอหรือบทเป็นคนเดินเรื่อง คนเปิดเลือกเรื่องและปิดโต๊ะได้
    socket.on('createAiRoom', ({ name, story, theme, lite, lang } = {}, cb) => {
        socket.data.lite = !!lite; socket.data.libKey = null; const u = me(); if (!u) return fail(cb, 'กรุณาล็อกอิน'); if (!u.character) return fail(cb, 'สร้างตัวละครก่อน แล้วค่อยเปิดห้อง');
        if (blocked('airoom:' + u.key)) return fail(cb, 'เปิดห้องถี่เกินไป รอสักครู่แล้วลองใหม่'); if (Object.values(db.rooms).filter(r => r.host === u.key).length >= 5) return fail(cb, 'คุณเปิดห้องแบบนี้ไว้ 5 ห้องแล้ว ปิดห้องเก่าก่อน'); missed('airoom:' + u.key, 12, 3e5);
        const code = genCode(), key = 'ai:' + code.toLowerCase(), dm = db.users[key] = makeUser('DM เอไอ', crypto.randomBytes(18).toString('hex'), 'dm'); dm.key = key; dm.guest = dm.ai = true;
        const room = db.rooms[code] = { code, name: str(name, 50) || `ห้องของ ${u.character.name}`, dm: key, host: u.key, createdAt: Date.now(), members: [u.key], init: {}, monsters: [], event: null, shopOpen: false, lockTurns: true, logs: [], casual: true };
        Battle.ensure(room); sys(room, `🏰 ${u.character.name} เปิดห้อง "${room.name}"`); AiDm.power(room, true); AiDm.handle(room, u, { type: 'AI_SET', lang: str(lang, 2) || 'th', theme: str(theme, 200) });
        const r = story === 'free' ? AiDm.handle(room, u, { type: 'AI_SET', free: true }) : Stories.storyOf(story) ? AiDm.handle(room, u, { type: 'AI_SET', story }) : null; if (typeof r === 'string') sys(room, `⚠️ ${r}`, 'bad'); enter(room, cb);
    });
    socket.on('joinRoom', ({ code, lite } = {}, cb) => {
        socket.data.lite = !!lite; socket.data.libKey = null;
        const u = me(); if (!u) return fail(cb, 'กรุณาล็อกอิน');
        const room = db.rooms[str(code, 8).toUpperCase()];
        if (!room) return fail(cb, 'ไม่พบห้องนี้ ตรวจสอบรหัสอีกครั้ง');
        if (room.dm !== u.key && !room.members.includes(u.key)) {
            if (!u.character) return fail(cb, 'กรุณาสร้างตัวละครก่อนเข้าห้อง');
            if (room.members.length >= MAX_PLAYERS) return fail(cb, `ห้องนี้เต็มแล้ว (ผู้เล่นสูงสุด ${MAX_PLAYERS} คน)`);
            room.members.push(u.key);
            sys(room, `🛡️ ${u.character.name} เข้าร่วมปาร์ตี้`, 'good');
            if (Battle.fightOf(room, u.key).active) { rollInitPlayer(room, u.key); addToCombat(room, 'player', u.key); }
        }
        enter(room, cb);
    });
    socket.on('leaveRoom', (_, cb) => { leaveCurrent(); ok(cb); });
    // ===== DM: ดูจอผู้เล่น (อ่านอย่างเดียว) และเปิดแมพแผ่นอื่นมาแก้ =====
    socket.on('watch', ({ code, as, lite } = {}, cb) => {
        socket.data.lite = !!lite; socket.data.libKey = null;
        const u = me(), room = db.rooms[str(code, 8).toUpperCase()]; if (!u || !room || room.dm !== u.key) return fail(cb, 'เฉพาะ DM ของห้องนี้');
        const k = as !== '*' && room.members.includes(as) ? as : '*'; leaveCurrent(); socket.join('room:' + room.code); socket.data.room = room.code; socket.data.watch = k;
        ok(cb, { code: room.code, as: k }); Battle.ensure(room); send(room, socket, []);
    });
    socket.on('editScene', ({ id } = {}, cb) => {
        const room = db.rooms[socket.data.room]; if (!room || room.dm !== socket.data.user || socket.data.watch) return fail(cb, 'เฉพาะ DM ของห้องนี้');
        socket.data.edit = room.scenes?.some(s => s.id === id) ? id : null; ok(cb); send(room, socket, []);
    });
    socket.on('myRooms', (_, cb) => {
        const u = me(); if (!u) return fail(cb, 'กรุณาล็อกอิน');
        const list = Object.values(db.rooms).filter(r => r.dm === u.key || r.members.includes(u.key))
            .sort((a, b) => (u.recentRooms || []).indexOf(a.code) - (u.recentRooms || []).indexOf(b.code))
            .map(r => ({ code: r.code, name: r.name, dm: U(r.dm)?.username, isDM: r.dm === u.key, ai: !!r.host, host: r.host === u.key, players: r.members.length, online: socketsIn(r.code).length }));
        ok(cb, { rooms: list, aiKey: AiDm.hasKey, stories: Stories.LIB.stories.map(({ id, name, genre, icon, time }) => ({ id, name, genre, icon, time })) });
    });
    socket.on('closeRoom', (_, cb) => {
        const room = db.rooms[socket.data.room];
        if (!room || (room.dm !== socket.data.user && room.host !== socket.data.user)) return fail(cb, 'เฉพาะ DM หรือคนเปิดห้อง');
        for (const s of socketsIn(room.code)) { s.emit('roomClosed'); s.leave('room:' + room.code); s.data.room = null; }
        delete db.rooms[room.code]; AiDm.forget(room.code); if (U(room.dm)?.ai) delete db.users[room.dm]; save(); ok(cb);
    });

    // ===== DM เล่าด้วยเสียง: ส่งต่อให้ทุกจอในห้องทันที ไม่เก็บไว้ที่ไหน =====
    socket.on('voice', ({ data, type } = {}, cb) => {
        const room = db.rooms[socket.data.room]; if (!room || room.dm !== socket.data.user || socket.data.watch) return fail(cb, 'เฉพาะ DM ของห้องนี้');
        if (!Buffer.isBuffer(data) || !data.length || data.length > 9e5 || !/^audio\/(webm|ogg|mp4)/.test(type)) return fail(cb, 'ส่งเสียงไม่สำเร็จ ลองพูดสั้นลง');
        let n = 0; for (const s of socketsIn(room.code)) if (s !== socket && !s.data.watch && s.data.user !== room.dm) { s.emit('voice', { data, type: str(type, 60) }); n++; } ok(cb, { n });
    });

    // ===== DICE =====
    socket.on('roll', (p = {}, cb) => {
        const u = me(); const room = db.rooms[socket.data.room]; if (socket.data.watch) return fail(cb, 'หน้านี้ดูได้อย่างเดียว');
        if (!u || !room) return fail(cb, 'ไม่ได้อยู่ในห้อง');
        const isDM = room.dm === u.key;
        if (!isDM && !room.members.includes(u.key)) return fail(cb, 'คุณไม่ได้อยู่ในห้องนี้');

        const war = Battle.fightOf(room, u.key), inFight = war.active;
        if (!isDM && room.lockTurns && inFight && !room.event) {
            const cur = war.order[war.turn];
            if (!cur || cur.type !== 'player' || cur.id !== u.key)
                return fail(cb, `ยังไม่ถึงตาของคุณ (ตาของ ${cur ? (cur.type === 'player' ? displayName(cur.id) : room.monsters.find(m => m.id === cur.id)?.name) : '-'})`);
        }

        if (p.purpose === 'init' && !isDM) p = { ...p, expr: undefined, sides: 20, count: 1, mod: int(p.mod, -5, 15, 0) };      // ทอยลำดับเองได้ แต่ใช้สูตรอื่นไม่ได้
        if (p.purpose === 'death' && !isDM) {
            const ds = u.character?.deathSaves || {};
            if (u.character?.hp > 0) return fail(cb, 'คุณยังไม่ล้ม ไม่ต้องทอยรอดตาย');
            if (ds.f >= 3 || ds.s >= 3) return fail(cb, ds.f >= 3 ? 'ตัวละครเสียชีวิตแล้ว' : 'อาการคงที่แล้ว ไม่ต้องทอยเพิ่ม');
            if (inFight && war.res?.death) return fail(cb, 'เทิร์นนี้ทอยรอดตายไปแล้ว');
        }
        let res;
        const reason = str(p.reason, 80);
        const mode = ['ADV', 'DIS'].includes(p.mode) ? p.mode : 'NORMAL';
        let monster = null;
        if (isDM && p.monsterId) monster = room.monsters.find(m => m.id === p.monsterId);

        if (p.expr) {
            res = rollExpr(p.expr); if (!res) return fail(cb, 'รูปแบบลูกเต๋าไม่ถูกต้อง เช่น 2d6+3');
            res.label = String(p.expr).replace(/\s+/g, '').toLowerCase();
        } else {
            const sides = [2, 3, 4, 6, 8, 10, 12, 20, 100].includes(+p.sides) ? +p.sides : 20;
            const count = int(p.count, 1, 20, 1);
            const m = int(p.mod, -99, 99, 0);
            const rolls = [];
            if (count === 1 && mode !== 'NORMAL') {
                const a = rand(sides), b = rand(sides);
                const keep = mode === 'ADV' ? Math.max(a, b) : Math.min(a, b);
                rolls.push({ s: sides, v: keep }, { s: sides, v: keep === a ? b : a, dropped: true });
            } else for (let i = 0; i < count; i++) rolls.push({ s: sides, v: rand(sides) });
            const sum = rolls.filter(r => !r.dropped).reduce((a, r) => a + r.v, 0);
            res = { total: sum + m, rolls, mod: m, sides, label: `${count}d${sides}${m ? (m > 0 ? '+' + m : m) : ''}` };
        }
        const kept = res.rolls.filter(r => !r.dropped);
        const single20 = kept.length === 1 && kept[0].s === 20;
        const entry = {
            kind: 'roll', by: u.key, name: monster ? monster.name : (isDM ? `DM ${u.username}` : (u.character?.name || u.username)),
            icon: monster?.icon, isDM, label: res.label, rolls: res.rolls, mod: res.mod, total: res.total, sides: res.sides,
            mode: kept.length === 1 && res.rolls.length === 2 ? mode : 'NORMAL', reason,
            secret: isDM && !!p.secret, nat20: single20 && kept[0].v === 20, nat1: single20 && kept[0].v === 1,
        };

        // death save
        if (p.purpose === 'death' && !isDM && u.character && u.character.hp <= 0 && single20) {
            const ch = u.character; const v = kept[0].v;
            if (inFight && war.res) war.res.death = true;
            if (v === 20) { setPlayerHp(room, u.key, 1); entry.note = 'ฟื้นขึ้นมาพร้อม 1 HP!'; Battle.moment(room, u.key, '20'); }
            else if (v === 1) { ch.deathSaves.f = Math.min(3, ch.deathSaves.f + 2); entry.note = 'นับเป็นพลาด 2 ครั้ง'; }
            else if (v >= 10) { ch.deathSaves.s = Math.min(3, ch.deathSaves.s + 1); entry.note = 'สำเร็จ'; }
            else { ch.deathSaves.f = Math.min(3, ch.deathSaves.f + 1); entry.note = 'ล้มเหลว'; }
            if (ch.deathSaves.s >= 3) { entry.note += ' อาการคงที่แล้ว'; }
            if (ch.deathSaves.f >= 3) { entry.note += ' เสียชีวิต'; }
            entry.reason = 'ทอยรอดตาย';
        }
        // initiative
        if (p.purpose === 'init') {
            if (monster) { monster.initiative = res.total; }
            else if (!isDM) room.init[u.key] = res.total;
            for (const s of Battle.fights(room)) Battle.on(room, s.id, () => sortOrderKeepCurrent(room));
            entry.reason = entry.reason || 'ลำดับการเล่น';
        }
        addLog(room, entry);
        emitRoll(room, entry);
        broadcast(room);
        ok(cb);
    });

    socket.on('chat', ({ text } = {}, cb) => {
        const u = me(); const room = db.rooms[socket.data.room]; if (socket.data.watch) return fail(cb, 'หน้านี้ดูได้อย่างเดียว');
        if (!u || !room) return fail(cb, 'ไม่ได้อยู่ในห้อง');
        const t = str(text, 500); if (!t) return ok(cb);
        addLog(room, { kind: 'chat', by: u.key, name: room.dm === u.key ? `DM ${u.username}` : (u.character?.name || u.username), isDM: room.dm === u.key, text: t });
        broadcast(room); ok(cb);
    });

    // ===== DM catalog (shop & bestiary) =====
    socket.on('catalog', ({ op, item } = {}, cb) => {
        const u = me(); if (u?.role !== 'dm') return fail(cb, 'เฉพาะ DM');
        ensureDmData(u); let id = item?.id;
        switch (op) {
            case 'shopSave': {
                const clean = { ...cleanItem(item), stock: int(item?.stock, -1, 1e6, -1) };
                const ex = u.shop.find(i => i.id === item?.id);
                if (ex) Object.assign(ex, clean); else u.shop.push({ id: id = uid('s'), ...clean });
                break;
            }
            case 'shopDelete': u.shop = u.shop.filter(i => i.id !== item?.id); break;
            case 'shopName': u.shopName = str(item?.name, 60) || 'ร้านค้าของพ่อค้า'; break;
            case 'sellRate': u.sellRate = Math.max(0, Math.min(1, Number(item?.rate) || 0)); break;
            case 'beastSave': {
                const b = cleanBeast(item);
                const ex = u.bestiary.find(i => i.id === item?.id), lib = !ex && LIB.beasts.find(i => i.id === item?.id);
                if (ex) u.bestiary[u.bestiary.indexOf(ex)] = { id: ex.id, ...b }; else if (lib) { u.cut = [...new Set([...(u.cut || []), lib.id])]; u.bestiary.push({ id: lib.id, ...b }); } else u.bestiary.push({ id: id = uid('b'), ...b });
                break;
            }
            case 'spellSave': {
                const sp = Battle.cleanSpell(item || {}); const ex = u.spells.find(i => i.id === item?.id), lib = !ex && LIB.spells.find(i => i.id === item?.id);
                if (ex) u.spells[u.spells.indexOf(ex)] = { id: ex.id, ...(ex.book ? { book: true } : {}), ...sp }; else if (lib) { u.cut = [...new Set([...(u.cut || []), lib.id])]; u.spells.push({ id: lib.id, book: true, ...sp }); } else if (u.spells.length >= 800) return fail(cb, 'คาถาเยอะเกินไป'); else u.spells.push({ id: id = uid('sp'), ...sp });
                break;
            }
            case 'spellDelete': case 'beastDelete': { const k = op === 'spellDelete' ? 'spells' : 'bestiary', lib = LIB[k === 'spells' ? 'spells' : 'beasts']; u[k] = u[k].filter(i => i.id !== item?.id); if (lib.some(i => i.id === item?.id)) u.cut = [...new Set([...(u.cut || []), item.id])]; break; }
            // ชุดเสริม: แบ่งของที่ DM สร้างเองเป็นไฟล์ รับของคนอื่นเข้ามา และถอดออกทั้งชุดได้
            case 'packOut': return ok(cb, { pack: ownStuff(u) });
            case 'packIn': {
                const l = (k) => (Array.isArray(item?.[k]) ? item[k] : []).filter(x => x && typeof x === 'object').slice(0, 300), tag = uid('pk'), n = [0, 0, 0]; if (!l('beasts').length && !l('spells').length && !l('items').length) return fail(cb, 'ไฟล์นี้ไม่มีมอนสเตอร์ คาถา หรือของ'); if ((u.addons || []).length >= 40) return fail(cb, 'ใส่ชุดเสริมได้ไม่เกิน 40 ชุด');
                if (u.bestiary.length + l('beasts').length > 1000 || u.spells.length + l('spells').length > 800 || u.shop.length + l('items').length > 600) return fail(cb, 'คลังเต็มแล้ว ลบของที่ไม่ใช้ก่อน'); const same = (list, name, k) => list.some(x => x[k] === name);
                for (const x of l('beasts')) { const b = cleanBeast(x); if (same(u.bestiary, b.name, 'name')) continue; u.bestiary.push({ id: uid('b'), ...b, addon: tag }); n[0]++; }
                for (const x of l('spells')) { const q = Battle.cleanSpell(x); if (same(u.spells, q.n, 'n')) continue; u.spells.push({ id: uid('sp'), ...q, addon: tag }); n[1]++; }
                for (const x of l('items')) { const q = cleanItem(x); if (same(u.shop, q.name, 'name')) continue; u.shop.push({ id: uid('s'), ...q, stock: int(x.stock, -1, 1e6, -1), addon: tag }); n[2]++; }
                if (!n.some(Boolean)) return fail(cb, 'มีทุกอย่างในชุดนี้อยู่แล้ว'); (u.addons = u.addons || []).push({ id: tag, name: str(item.name, 50) || 'ชุดเสริม', n }); id = tag; break;
            }
            case 'packDel': { const p = (u.addons || []).find(x => x.id === item?.id); if (!p) return fail(cb, 'ไม่พบชุดเสริมนี้'); for (const k of ['bestiary', 'spells', 'shop']) u[k] = u[k].filter(x => x.addon !== p.id); u.addons = u.addons.filter(x => x !== p); break; }
            default: return fail(cb, 'คำสั่งไม่ถูกต้อง');
        }
        save(); broadcastRoomsOfDm(u.key); ok(cb, { id, addons: u.addons || [] });
    });

    // ===== ROOM ACTIONS =====
    const onAct = (p, cb) => {
        const u = me(); const room = db.rooms[socket.data.room]; if (socket.data.watch) return fail(cb, 'หน้านี้ดูได้อย่างเดียว');
        if (!u || !room) return fail(cb, 'ไม่ได้อยู่ในห้อง');
        const isDM = room.dm === u.key;
        const isMember = room.members.includes(u.key);
        const dmU = U(room.dm);
        const need = (cond, msg) => { if (!cond) { fail(cb, msg); return false; } return true; };
        const mon = () => room.monsters.find(m => m.id === p.id);
        const member = (k) => room.members.includes(k) && U(k)?.character ? U(k) : null;
        const myCh = u.character;
        const t = p.type;
        if (Battle.ACTS.has(t)) {
            if (!isDM && !(isMember && myCh)) return fail(cb, 'คุณไม่ได้อยู่ในปาร์ตี้');
            const err = Battle.handle(room, u, p);
            if (typeof err === 'string') return fail(cb, err);
            broadcast(room); return ok(cb, err || {});
        }
        if (Play.has(t)) { const err = Play.handle(room, u, p); if (typeof err === 'string') return fail(cb, err); broadcast(room); return ok(cb, err && typeof err === 'object' ? err : {}); }

        if (Talk.has(t)) { const r = Talk.handle(room, u, p); if (typeof r === 'string') return fail(cb, r); save(); broadcast(room); return ok(cb); }
        if (Quests.has(t)) { if (!need(isDM, 'คำสั่งนี้สำหรับ DM เท่านั้น')) return; const r = Quests.handle(room, p); if (typeof r === 'string') return fail(cb, r); broadcast(room); return ok(cb, r || {}); }
        if (AiDm.has(t)) { const r = AiDm.handle(room, u, p); if (typeof r === 'string') return fail(cb, r); broadcast(room); return ok(cb); }
        if (Stories.has(t)) { if (!need(isDM, 'คำสั่งนี้สำหรับ DM เท่านั้น')) return; const r = Stories.handle(room, p); if (typeof r === 'string') return fail(cb, r); broadcast(room); return ok(cb, r || {}); }

        // ผู้เล่นทำได้แค่: ทอยเต๋า (socket 'roll'), โจมตีตามขั้นตอน, ใช้/สวมไอเทม, ซื้อขาย/ต่อราคากับร้านของ DM
        const DM_ONLY = ['PLAYER', 'HAGGLE_SET', 'HAGGLE_REJECT', 'REORDER', 'KICK', 'SUMMON', 'MONSTER', 'MONSTER_REMOVE', 'REWARD', 'GIVE_GOLD', 'GIVE_ITEM', 'TAKE_ITEM', 'GIVE_XP',
            'COMBAT_START', 'COMBAT_NEXT', 'COMBAT_PREV', 'COMBAT_END', 'SET_INIT', 'SET_EVENT', 'CLEAR_EVENT', 'TOGGLE_SHOP', 'TOGGLE_LOCK', 'REST', 'RENAME'];
        if (DM_ONLY.includes(t) && !need(isDM, 'คำสั่งนี้สำหรับ DM เท่านั้น')) return;
        if (!isDM && !need(isMember && myCh, 'คุณไม่ได้อยู่ในปาร์ตี้')) return;

        switch (t) {
            // ---------- party management
            case 'REORDER': {
                const ord = Array.isArray(p.order) ? p.order.filter(k => room.members.includes(k)) : [];
                room.members = [...new Set([...ord, ...room.members])];
                break;
            }
            case 'KICK': {
                const k = p.key; if (!room.members.includes(k)) return fail(cb, 'ไม่พบผู้เล่น');
                Battle.quit(room, k); room.members = room.members.filter(x => x !== k); const gone = U(k)?.character; if (gone) Battle.dropStatus(gone, /./, true);
                for (const c of room.calls || []) if (c.who && k in c.who) { delete c.who[k]; Stories.onCall(room, c); } room.calls = (room.calls || []).filter(c => Object.keys(c.who || {}).length);
                removeFromCombat(room, 'player', k); delete room.init[k]; if (room.haggles) delete room.haggles[k];
                for (const s of socketsIn(room.code)) if (s.data.user === k) { s.emit('kicked'); s.leave('room:' + room.code); s.data.room = null; }
                sys(room, `🚪 ${displayName(k)} ถูกเชิญออกจากห้อง`, 'bad');
                break;
            }
            case 'PLAYER': { // hp/sp/status — DM only
                const k = p.key; const tu = member(k);
                if (!need(tu, 'ไม่พบผู้เล่น')) return;
                const ch = tu.character;
                if (p.hp !== undefined) { const was = ch.hp, d = (p.hp === 'full' ? ch.maxHp : int(p.hp, 0, 9999, was)) - was; setPlayerHp(room, k, was + d); if (ch.hp !== was) { hpFx(room, 'p:' + k, ch.hp - was); sys(room, `${ch.hp < was ? '🩸' : '💚'} DM ปรับ HP ของ ${ch.name} เป็น ${ch.hp}/${ch.maxHp}`, ch.hp < was ? 'bad' : 'good'); } }
                if (p.sp !== undefined) ch.sp = p.sp === 'full' ? ch.maxSp : int(p.sp, 0, ch.maxSp, ch.sp);
                if (p.thp !== undefined) ch.thp = int(p.thp, 0, 999, 0);
                if (p.level !== undefined) setLevel(room, k, int(p.level, 1, XP_TABLE.length, levelFromXp(ch.xp || 0)));
                if (p.hpDelta !== undefined) {
                    const d = int(p.hpDelta, -9999, 9999, 0);
                    setPlayerHp(room, k, ch.hp + d);
                    hpFx(room, 'p:' + k, d);
                    if (d) sys(room, `${d < 0 ? '🩸' : '💚'} ${ch.name} ${d < 0 ? 'ได้รับดาเมจ ' + (-d) : 'ฟื้นฟู ' + d} HP (${ch.hp}/${ch.maxHp})`, d < 0 ? 'bad' : 'good');
                }
                if (p.spDelta !== undefined) ch.sp = Math.max(0, Math.min(ch.maxSp, ch.sp + int(p.spDelta, -9999, 9999, 0)));
                if (p.addStatus) { const s = str(p.addStatus, 40); if (s && ch.statuses.length >= 30) return fail(cb, 'สถานะเต็มแล้ว ลบอันเก่าก่อน'); if (s) Battle.addStatus(Battle.ent(room, 'p:' + k), s, int(p.rounds, 0, 100, 0)); }
                if (p.clearStatus) { ch.statuses = ch.hp > 0 ? [] : ch.statuses.filter(s => s === 'หมดสติ'); for (const f of ['esc', 'timers', 'eff']) delete ch[f]; }
                if (p.removeStatus) { ch.statuses = ch.statuses.filter(s => s !== p.removeStatus); if (ch.esc) delete ch.esc[p.removeStatus]; if (ch.timers) delete ch.timers[p.removeStatus]; }
                if (p.insp !== undefined) { ch.insp = !!p.insp; if (ch.insp) sys(room, `✨ DM ให้แรงบันดาลใจ ${ch.name} ใช้ทอยแบบได้เปรียบได้หนึ่งครั้ง`, 'gold'); }
                if (p.resetDeath) ch.deathSaves = { s: 0, f: 0 };
                if (p.set && typeof p.set === 'object') { const q = p.set; if (q.maxHp !== undefined) { ch.maxHp = int(q.maxHp, 1, 9999, ch.maxHp); ch.hp = Math.min(ch.hp, ch.maxHp); } if (q.maxSp !== undefined) { ch.maxSp = int(q.maxSp, 0, 9999, ch.maxSp); ch.sp = Math.min(ch.sp, ch.maxSp); } if (q.ac !== undefined) ch.ac = int(q.ac, 0, 40, ch.ac); for (const s of STATS) if (q[s] !== undefined) { const v = int(q[s], 1, 30, ch.stats[s]); ch.statsBase = { ...ch.stats, ...ch.statsBase }; ch.statsBase[s] = Math.max(1, Math.min(30, ch.statsBase[s] + v - ch.stats[s])); ch.stats[s] = v; } }
                break;
            }
            case 'GIVE_GOLD': {
                const tu = member(p.key); if (!need(tu, 'ไม่พบผู้เล่น')) return;
                const a = int(p.amount, -1e7, 1e7, 0);
                tu.character.gold = Math.max(0, tu.character.gold + a);
                sys(room, `💰 DM ${a >= 0 ? 'มอบ' : 'หัก'} ${Math.abs(a)} G ${a >= 0 ? 'ให้' : 'จาก'} ${tu.character.name}`, a >= 0 ? 'good' : 'bad');
                break;
            }
            case 'GIVE_XP': {
                const a = int(p.amount, -1e7, 1e7, 0);
                const keys = p.key === '*' ? room.members.filter(k => member(k)) : [p.key].filter(k => member(k));
                for (const k of keys) gainXp(room, k, a);
                sys(room, `⭐ DM มอบ ${a} XP ให้ ${p.key === '*' ? 'ทุกคนในปาร์ตี้' : displayName(p.key)}`, 'good');
                break;
            }
            case 'GIVE_ITEM': {
                const tu = member(p.key); if (!need(tu, 'ไม่พบผู้เล่น')) return;
                const qty = int(p.qty, 1, 999, 1);
                const src = p.shopId ? dmU.shop.find(i => i.id === p.shopId) : p.item;
                if (!need(src, 'ไม่พบไอเทม')) return;
                addToInv(tu.character, src, qty);
                sys(room, `🎁 ${tu.character.name} ได้รับ ${gl(cleanItem(src).icon)}${cleanItem(src).name} x${qty}`, 'good');
                break;
            }
            case 'TAKE_ITEM': {
                const tu = member(p.key); if (!need(tu, 'ไม่พบผู้เล่น')) return;
                const it = removeFromInv(tu.character, p.uid, p.qty || 1);
                if (it) sys(room, `🗑️ DM นำ ${it.name} x${it.qty} ออกจากกระเป๋าของ ${tu.character.name}`);
                break;
            }
            // ---------- monsters
            case 'SUMMON': {
                const n = int(p.count, 1, 12, 1);
                let tpl = p.beastId ? beastsOf(dmU).find(b => b.id === p.beastId) : p.custom;
                if (!need(tpl, 'ไม่พบข้อมูลมอนสเตอร์')) return;
                const pal = p.owner && member(p.owner) ? U(p.owner).character : null; if (p.owner && !need(pal, 'ไม่พบผู้เล่น')) return;
                const home = pal && p.x === undefined && Battle.spot(room, Battle.ent(room, 'p:' + p.owner));
                const near = home ? { x: Math.floor(home.x) + 1, y: Math.floor(home.y) } : p.x !== undefined ? { x: Math.round(+p.x || 0), y: Math.round(+p.y || 0) } : null;
                const where = p.scene ? room.scenes.find(s => s.id === p.scene) : null, quiet = !Battle.occupied(room, where || Battle.scene(room));
                const made = []; for (let i = 0; i < n; i++) made.push(spawnMonster(room, pal ? { ...tpl, ally: true } : tpl, near, where)); if (pal) for (const m of made) Object.assign(m, { ally: true, owner: 'p:' + p.owner, keep: true, revealHp: true }); if (near && n === 1 && room.casual) Battle.putAt(room, where || Battle.scene(room), 'm:' + made[0].id, p.x, p.y, true); if (p.hidden) for (const m of made) { const tk = (where || Battle.scene(room)).tokens['m:' + m.id]; if (tk) tk.hidden = true; } if (quiet) break;
                if (pal) { sys(room, `${gl(made[0].icon)}${made[0].baseName}${n > 1 ? ' x' + n : ''} มาอยู่ข้าง ${pal.name}`, 'good'); break; }
                const l = sys(room, `${gl(made[0].icon)}DM ซัมมอน ${made[0].baseName}${n > 1 ? ' x' + n : ''} ลงสนาม!`, 'bad');
                if (!made.some(m => Battle.seenByParty(room, 'm:' + m.id))) l.secret = true;
                break;
            }
            case 'MONSTER': {
                const m = mon(); if (!need(m, 'ไม่พบมอนสเตอร์')) return;
                if (p.hpDelta !== undefined) {
                    const d = int(p.hpDelta, -99999, 99999, 0);
                    m.hp = Math.max(0, Math.min(m.maxHp, m.hp + d));
                    hpFx(room, 'm:' + m.id, d);
                    if (m.hp === 0 && !m.down) { m.down = true; Battle.note(room, 'm:' + m.id, `⚔️ ${m.name} ถูกปราบแล้ว!`, 'gold'); Battle.victory(room); }
                    else if (m.hp > 0) m.down = false;
                    if (d && m.hp > 0) Battle.note(room, 'm:' + m.id, `${d < 0 ? '💥' : '💚'} ${m.name} ${d < 0 ? 'ได้รับดาเมจ ' + (-d) : 'ฟื้นฟู ' + d}`, d < 0 ? 'info' : 'bad');
                }
                if (p.reveal !== undefined) m.revealHp = !!p.reveal;
                if (p.ally !== undefined && !!p.ally !== !!m.ally) { if (p.ally) { m.ally = true; removeFromCombat(room, 'monster', m.id); } else { delete m.ally; addToCombat(room, 'monster', m.id); } Battle.note(room, 'm:' + m.id, p.ally ? `🤝 ${m.name} อยู่ฝ่ายเดียวกับปาร์ตี้` : `⚔️ ${m.name} กลายเป็นศัตรู`, p.ally ? 'good' : 'bad'); }
                if (p.addStatus) { const s = str(p.addStatus, 40); if (s && Battle.addStatus({ type: 'monster', obj: m }, s) === false) return fail(cb, `${m.name} มีภูมิคุ้มกันสถานะนี้`); }
                if (p.removeStatus) m.statuses = m.statuses.filter(s => s !== p.removeStatus);
                if (p.ac !== undefined) m.ac = int(p.ac, 0, 40, m.ac);
                if (p.set && typeof p.set === 'object') { const q = p.set; if (q.name) m.name = str(q.name, 60) || m.name; if (q.maxHp !== undefined) { m.maxHp = int(q.maxHp, 1, 99999, m.maxHp); m.hp = Math.min(m.hp, m.maxHp); } if (q.atk !== undefined) m.atk = int(q.atk, -10, 30, m.atk); if (q.dmg) m.dmg = validExpr(q.dmg) || m.dmg; if (q.speed !== undefined) m.speed = int(q.speed, 0, 200, m.speed); if (q.range !== undefined) m.range = int(q.range, 5, 600, m.range); }
                break;
            }
            case 'MONSTER_REMOVE': {
                room.monsters = room.monsters.filter(m => m.id !== p.id);
                removeFromCombat(room, 'monster', p.id);
                break;
            }
            case 'REWARD': {
                const m = mon(); if (!need(m, 'ไม่พบมอนสเตอร์')) return;
                const recips = (Array.isArray(p.recipients) ? p.recipients : []).filter(k => member(k));
                if (!need(recips.length, 'เลือกผู้เล่นที่จะได้รับรางวัลอย่างน้อย 1 คน')) return;
                const gold = int(p.gold, 0, 1e7, m.gold), xp = int(p.xp, 0, 1e7, m.xp);
                const gEach = Math.floor(gold / recips.length), gRest = gold - gEach * recips.length;
                const xEach = Math.floor(xp / recips.length);
                recips.forEach((k, i) => {
                    U(k).character.gold += gEach + (i === 0 ? gRest : 0); gainXp(room, k, xEach);
                });
                const lootLines = [];
                (Array.isArray(p.loot) ? p.loot : []).forEach(l => {
                    const it = m.loot[l.index]; const tu = member(l.to);
                    if (it && tu) { addToInv(tu.character, it, it.qty); lootLines.push(`${gl(it.icon)}${it.name} x${it.qty} → ${tu.character.name}`); }
                });
                addLog(room, { kind: 'loot', text: `🏆 ชนะ ${m.name}!`, lines: [
                    gold ? `💰 ${gold} G (คนละ ${gEach})` : null, xp ? `⭐ ${xp} XP (คนละ ${xEach})` : null, ...lootLines].filter(Boolean) });
                room.monsters = room.monsters.filter(x => x.id !== m.id);
                removeFromCombat(room, 'monster', m.id);
                break;
            }
            // ---------- combat
            case 'COMBAT_START': { let list = null; if (!room.combat.active) { room.event = null; const at = Battle.scene(room), tk = (m) => at?.tokens['m:' + m.id], foes = room.monsters.filter(m => !m.down && !m.ally && tk(m)), pc = room.members.map(k => at?.tokens['p:' + k]).filter(Boolean), tale = room.story && !room.story.over && at?.tale; if (tale) { const by = Battle.encounter(room); list = foes.filter(m => !tk(m).hidden || by.includes(m)); } if (foes.length && foes.every(m => tk(m).hidden)) { const near = foes.filter(m => pc.some(t => Math.max(Math.abs(t.x - tk(m).x), Math.abs(t.y - tk(m).y)) <= 12)); list = tale || !near.length ? foes : near; for (const m of list) delete tk(m).hidden; Battle.touch(room); sys(room, 'ศัตรูที่ซ่อนอยู่โผล่ออกมาแล้ว!', 'bad'); } } const er = startFight(room, ['party', 'foes'].includes(p.surprise) ? p.surprise : null, list); if (er) return fail(cb, er); break; }
            case 'COMBAT_NEXT': case 'COMBAT_PREV': advanceTurn(room, t === 'COMBAT_NEXT' ? 1 : -1); break;
            case 'END_TURN': {
                const cur = room.combat.order[room.combat.turn];
                if (!need(room.combat.active, 'ยังไม่ได้เริ่มการต่อสู้')) return;
                if (!need(isDM || (cur?.type === 'player' && cur.id === u.key), 'ยังไม่ถึงตาของคุณ')) return; const at1 = room.action;
                if (!need(isDM || !at1 || at1.stage === 'done' || at1.actor.type !== 'player' || at1.actor.id !== u.key, 'ทอยที่ค้างอยู่ให้เสร็จก่อน แล้วค่อยจบเทิร์น')) return;
                if (!need(isDM || !room.combat.oa, 'รอคนตีฉวยโอกาสตัดสินใจก่อน')) return;
                if (!need(isDM || !(room.asks || []).some(a => a.key === u.key && a.cost && a.stage !== 'done'), 'DM ยังไม่ได้ตอบคำขอของคุณ รอก่อนหรือยกเลิกคำขอ')) return;
                advanceTurn(room, 1);
                break;
            }
            case 'COMBAT_END': endWon(room); break;

            case 'SET_INIT': {
                const v = int(p.value, -20, 99, 0);
                if (p.kind === 'player') room.init[p.id] = v; else { const m = mon(); if (m) m.initiative = v; }
                sortOrderKeepCurrent(room);
                break;
            }
            // ---------- scene
            case 'SET_EVENT': room.event = { name: str(p.name, 80) || 'เหตุการณ์', desc: str(p.desc, 600), img: Images.has(p.img) ? p.img : null, t: Date.now() }; addLog(room, { kind: 'event', text: room.event.name, desc: room.event.desc }); break;
            case 'CLEAR_EVENT': room.event = null; sys(room, '📜 เหตุการณ์จบลง'); break;
            case 'TOGGLE_SHOP':
                room.shopOpen = !room.shopOpen; room.haggles = {};
                sys(room, room.shopOpen ? `🏪 ${dmU.shopName || 'ร้านค้า'} เปิดแล้ว! กดปุ่ม "ร้านค้า" ด้านบนเพื่อเข้าร้าน` : '🏪 ร้านค้าปิดแล้ว', 'gold');
                break;
            case 'TOGGLE_LOCK': room.lockTurns = !room.lockTurns; sys(room, room.lockTurns ? '🔒 ล็อกการทอยตามเทิร์นระหว่างต่อสู้' : '🔓 ทุกคนทอยได้อิสระ'); break;
            case 'RENAME': room.name = str(p.name, 50) || room.name; break;
            case 'REST': rest(room, p.kind === 'long'); break;
            // ---------- player economy & inventory
            case 'BUY': case 'HAGGLE_BUY': {
                if (!need(!isDM, 'DM ซื้อของไม่ได้')) return;
                if (!need(room.shopOpen, 'ร้านค้ายังไม่เปิด')) return;
                const hg = t === 'HAGGLE_BUY' ? room.haggles?.[u.key] : null;
                if (t === 'HAGGLE_BUY' && !need(hg?.stage === 'done', 'ยังต่อราคาไม่เสร็จ')) return;
                const it = dmU.shop.find(i => i.id === (hg ? hg.itemId : p.id)); if (!need(it, 'ไม่พบสินค้า')) return;
                const qty = hg ? hg.qty : int(p.qty, 1, 99, 1);
                if (!need(it.stock === -1 || it.stock >= qty, 'สินค้าไม่พอ')) return;
                const unit = hg ? hg.unitPrice : it.price;
                const cost = unit * qty;
                if (!need(myCh.gold >= cost, `เงินไม่พอ (ต้องใช้ ${cost} G)`)) return;
                myCh.gold -= cost; if (it.stock !== -1) it.stock -= qty;
                addToInv(myCh, it, qty);
                if (hg) delete room.haggles[u.key];
                addLog(room, { kind: 'shop', text: `🛒 ${myCh.name} ซื้อ ${gl(it.icon)}${it.name} x${qty} (-${cost} G${hg && unit < it.price ? ` ลดจาก ${it.price * qty} G` : ''})` });
                break;
            }
            // ---------- haggling with the merchant: d20 + CHA vs the number the DM sets
            case 'HAGGLE_REQ': {
                if (!need(!isDM && room.shopOpen, 'ร้านค้ายังไม่เปิด')) return;
                const it = dmU.shop.find(i => i.id === p.id); if (!need(it, 'ไม่พบสินค้า')) return;
                room.haggles = room.haggles || {};
                if (!need(!room.haggles[u.key] || room.haggles[u.key].stage === 'done', 'คุณกำลังต่อราคาสินค้าอื่นอยู่')) return;
                room.haggles[u.key] = { id: uid('h'), itemId: it.id, qty: int(p.qty, 1, 99, 1), stage: 'pending',
                    dc: 12, discount: 20, bonus: mod(myCh.stats.CHA), unitPrice: it.price, result: null };
                addLog(room, { kind: 'shop', text: `🗣️ ${myCh.name} ขอต่อราคา ${gl(it.icon)}${it.name} · รอพ่อค้า (DM) ตอบ` });
                break;
            }
            case 'HAGGLE_SET': {
                const hg = room.haggles?.[p.key]; if (!need(hg?.stage === 'pending', 'ไม่มีคำขอต่อราคา')) return;
                hg.dc = int(p.dc, 1, 40, 12); hg.discount = int(p.discount, 1, 90, 20); hg.stage = 'roll';
                sys(room, `🗣️ พ่อค้ายอมคุย: ${displayName(p.key)} ต้องทอยได้ ${hg.dc}+ จะได้ลด ${hg.discount}%`, 'gold');
                break;
            }
            case 'HAGGLE_REJECT': {
                if (room.haggles?.[p.key]) { delete room.haggles[p.key]; sys(room, `🙅 พ่อค้าไม่ยอมต่อราคากับ ${displayName(p.key)}`, 'bad'); }
                break;
            }
            case 'HAGGLE_CANCEL': {
                const key = isDM ? p.key : u.key;
                if (room.haggles?.[key]) delete room.haggles[key];
                break;
            }
            case 'HAGGLE_ROLL': {
                const hg = room.haggles?.[u.key]; if (!need(hg?.stage === 'roll', 'ยังทอยต่อราคาไม่ได้')) return;
                const it = dmU.shop.find(i => i.id === hg.itemId); if (!need(it, 'สินค้านี้ไม่มีแล้ว')) return;
                const sign = hg.bonus ? (hg.bonus > 0 ? '+' + hg.bonus : String(hg.bonus)) : '';
                const res = rollExpr('1d20' + sign); const d = res.rolls[0].v;
                const okRoll = d === 20 || (d !== 1 && res.total >= hg.dc);
                hg.unitPrice = okRoll ? Math.max(0, Math.ceil(it.price * (1 - hg.discount / 100))) : it.price;
                hg.result = { d, total: res.total, ok: okRoll };
                hg.stage = 'done';
                const e = addLog(room, { kind: 'roll', by: u.key, name: myCh.name, isDM: false, label: '1d20' + sign, rolls: res.rolls, mod: res.mod, total: res.total,
                    sides: 20, mode: 'NORMAL', reason: `ต่อราคา ${it.name} (CHA) · ต้องได้ ${hg.dc}+`, secret: false, nat20: d === 20, nat1: d === 1,
                    note: okRoll ? `ต่อสำเร็จ! เหลือชิ้นละ ${hg.unitPrice} G` : 'ต่อไม่สำเร็จ ราคาเท่าเดิม' });
                emitRoll(room, e);
                break;
            }
            case 'SELL': {
                if (!need(room.shopOpen, 'ร้านค้ายังไม่เปิด จึงขายไม่ได้')) return;
                const it = removeFromInv(myCh, p.uid, p.qty || 1); if (!need(it, 'ไม่พบไอเทม')) return;
                const gain = Math.floor((it.value || 0) * (dmU.sellRate ?? 0.5)) * it.qty;
                myCh.gold += gain;
                addLog(room, { kind: 'shop', text: `💱 ${myCh.name} ขาย ${gl(it.icon)}${it.name} x${it.qty} (+${gain} G)` });
                break;
            }
            case 'USE': {
                if (!need(myCh.deathSaves.f < 3, 'ตัวละครเสียชีวิตแล้ว') || !need(myCh.hp > 0, 'หมดสติอยู่ หยิบของใช้เองไม่ได้ ให้เพื่อนช่วยก่อน')) return;
                const it = myCh.inventory.find(i => i.uid === p.uid); if (!need(it, 'ไม่พบไอเทม')) return;
                if (room.combat.active && Battle.House.on(room, 'oneitem')) { const r = room.combat.res; if (!need(Battle.currentId(room) === 'p:' + u.key, 'กติกาห้องนี้ใช้ของได้เฉพาะตาตัวเอง') || !need(!r?.item, 'ตานี้ใช้ของไปแล้วหนึ่งชิ้น')) return; if (r) r.item = true; }
                const parts = [];
                if (it.heal) { const r = rollExpr(it.heal); if (r) { const before = myCh.hp; setPlayerHp(room, u.key, myCh.hp + r.total); hpFx(room, 'p:' + u.key, myCh.hp - before); parts.push(`ฟื้นฟู HP +${myCh.hp - before} (ทอย ${it.heal} = ${r.total})`); } }
                if (it.restoreSp) { const r = rollExpr(it.restoreSp); if (r) { const before = myCh.sp; myCh.sp = Math.min(myCh.maxSp, myCh.sp + r.total); parts.push(`ฟื้นฟู SP +${myCh.sp - before}`); } }
                if (it.buff) { const en = Battle.ent(room, 'p:' + u.key); Battle.addStatus(en, it.buff, it.rounds); parts.push(`ได้ ${it.buff}`); }
                if (it.cast) { const sp = spellsOf(dmU).concat(Spells.DEFAULTS, Spells.BOOK, JOB_CARDS).find(q => q.id === it.cast); if (!need(sp, 'ม้วนนี้อ่านไม่ออกแล้ว')) return; (myCh.cards = myCh.cards || []).push({ ...Battle.cleanSpell(sp), id: uid('cd'), custom: true, once: true, lvl: 1, cost: 0 }); parts.push(`ได้การ์ด "${sp.n}" ใช้ได้หนึ่งครั้ง`); }
                removeFromInv(myCh, it.uid, 1);
                sys(room, `${gl(it.icon)}${myCh.name} ใช้ ${it.name}${parts.length ? ' — ' + parts.join(', ') : ''}`, 'good');
                break;
            }
            case 'EQUIP': {
                const myCh = isDM ? member(p.key)?.character : u.character; if (!need(myCh, 'ไม่พบผู้เล่น')) return;      // DM ใส่หรือถอดให้ใครก็ได้
                const it = myCh.inventory.find(i => i.uid === p.uid); if (!need(it, 'ไม่พบไอเทม')) return;
                if (it.type === 'trinket') { const w = myCh.equipped.worn = myCh.equipped.worn || []; if (w.includes(it.uid)) myCh.equipped.worn = w.filter(x => x !== it.uid); else if (w.length >= 3) return fail(cb, 'ผูกพันกับของวิเศษได้ทีละ 3 ชิ้น ถอดชิ้นอื่นก่อน'); else w.push(it.uid); break; }
                if (!need(['weapon', 'armor', 'shield'].includes(it.type), 'ไอเทมนี้สวมใส่ไม่ได้')) return;
                myCh.equipped[it.type] = myCh.equipped[it.type] === it.uid ? null : it.uid;
                break;
            }
            default: return fail(cb, 'คำสั่งไม่ถูกต้อง');
        }
        broadcast(room);
        ok(cb);
    };
    socket.on('act', (p = {}, cb) => {
        const room = db.rooms[socket.data.room], dm = room && room.dm === socket.data.user && !socket.data.watch, t = p?.type, tell = () => { for (const s of socketsIn(room.code)) if (s.data.user === room.dm && !s.data.watch) s.emit('hist', History.view(room)); };
        if (t === 'UNDO' || t === 'REDO') { if (!dm) return fail(cb, 'คำสั่งนี้สำหรับ DM เท่านั้น'); const name = History.step(room, t === 'UNDO'); Battle.touch(room); if (!name) return fail(cb, t === 'UNDO' ? 'ไม่มีอะไรให้ย้อนแล้ว' : 'ไม่มีอะไรให้ทำซ้ำ'); broadcast(room); tell(); return ok(cb, { name }); }
        const before = dm && History.tracks(t) ? History.shot(room, t) : null, look = room && ((dm && Stories.focus(room, t)) || Battle.focusFor(room, socket.data.user, p || {}, socket.data.edit)); if (room) Battle.on(room, look, () => onAct(p || {}, cb)); else onAct(p || {}, cb); if (before && db.rooms[room.code] && History.keep(room, t, before)) tell();
    });

    socket.on('disconnect', () => {
        const code = socket.data.room;
        if (code && db.rooms[code]) setTimeout(() => db.rooms[code] && broadcast(db.rooms[code]), 50);
    });
});

loadDb();
seed();
server.listen(PORT, () => console.log(`D&D Table Helper พร้อมใช้งานที่ http://localhost:${PORT}`));
