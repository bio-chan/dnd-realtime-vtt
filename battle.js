// =====================================================================
//  Battle engine — แมพ ตัวละครบนกระดาน การเดิน การมองเห็น โจมตี คาถา และ AI มอนสเตอร์
//  เซิร์ฟเวอร์เป็นคนตัดสินทุกอย่าง ผู้เล่นได้รับเฉพาะช่องและศัตรูที่ปาร์ตี้มองเห็น
//  กติกาอิง SRD 5.2.1 (CC-BY-4.0) ดูแหล่งอ้างอิงใน CREDITS.md
// =====================================================================
const Grid = require('./public/grid.js');
const Spells = require('./public/spells.js');
const Rules = require('./public/rules.js'), Races = require('./public/races-more.js');
const Paths = require('./public/paths.js');
const Places = require('./content/places.js');
require('./public/data.js');
const { CLASSES } = globalThis.GAME;

const FT = 5, MAX_SCENES = 40, FAR = 60, MAX_W = 60, MAX_H = 60;
const DARKVISION = new Set(['elf', 'woodelf', 'drow', 'dwarf', 'gnome', 'tiefling', 'halfelf', 'halforc', 'orc', 'aasimar', 'kenku', 'goblin', 'genasi', 'triton', 'tabaxi', ...Races.LIST.filter(r => r.dark).map(r => r.k)]);
const PAINT = new Set(Object.keys(Grid.TILES).filter(t => t !== '?'));

module.exports = function createBattle(S) {
    const { db, U, uid, int, str, rand, mod, rollExpr, validExpr, levelFromXp, effectiveAC, cleanItem, addToInv, addLog, sys, emitRoll, setPlayerHp, displayName, broadcast, socketsIn, advanceTurn, gl, hasImg, cleanLook, gainXp } = S;
    const fxq = new WeakMap(), visCache = new WeakMap(), undo = new WeakMap(), autoTimers = new Map();
    const signed = (n) => n ? (n > 0 ? '+' + n : String(n)) : '';
    const has = (e, re) => e.statuses.some(s => re.test(s));

    // ---------------------------------------------------------------- scenes
    // ผู้เล่นแต่ละคนอยู่คนละแมพได้: room.at = { ชื่อผู้เล่น: แมพ } ไม่มีในนี้ = อยู่กับแมพหลัก (room.sceneId)
    // ทุกคำสั่งทำงาน "บนแมพที่คนสั่งมองอยู่" (focus) โค้ดกติกาข้างล่างจึงเรียก scene(room) ได้เหมือนมีแมพเดียว
    const focus = new WeakMap(), byId = (room, id) => (id && room.scenes?.find(s => s.id === id)) || null, mainScene = (room) => byId(room, room.sceneId);
    const scene = (room) => byId(room, focus.get(room)) || mainScene(room);
    function on(room, id, fn) { const had = focus.has(room), was = focus.get(room); if (byId(room, id)) focus.set(room, id); else focus.delete(room); try { return fn(); } finally { if (had) focus.set(room, was); else focus.delete(room); } }
    const whereIs = (room, k) => byId(room, room.at?.[k]) ? room.at[k] : room.sceneId, crew = (room, sc) => room.members.filter(k => U(k)?.character && whereIs(room, k) === sc?.id);
    const split = (room) => new Set(room.members.filter(k => U(k)?.character).map(k => whereIs(room, k))).size > 1, occupied = (room, sc) => !!sc && (sc.id === room.sceneId || crew(room, sc).length > 0);
    const homeOf = (room, id) => scene(room)?.tokens[id] ? scene(room) : room.scenes?.find(s => s.tokens[id]) || null;
    // สู้พร้อมกันได้หลายที่ แมพละหนึ่งศึก เก็บใน room.fights[แมพ] = { combat, action }
    // room.combat กับ room.action คือศึกของแมพที่กำลังมองอยู่ (focus) โค้ดกติกาจึงเขียนเหมือนมีศึกเดียว และแต่ละศึกไม่ต้องรอกัน
    const calm = () => ({ active: false, round: 1, turn: 0, order: [] });
    function hydrate(room) {
        if (Object.getOwnPropertyDescriptor(room, 'combat')?.get) return room; const c = room.combat, a = room.action; delete room.combat; delete room.action; room.fights = room.fights || {};
        if (c?.active) room.fights[c.sceneId || room.sceneId] = { combat: c, action: a || null }; const slot = () => room.fights[scene(room)?.id || ''] ||= { combat: calm(), action: null };
        for (const k of ['combat', 'action']) Object.defineProperty(room, k, { get: () => slot()[k], set: (v) => { slot()[k] = v; }, enumerable: false, configurable: true }); return room;
    }
    const fights = (room) => (room.scenes || []).filter(s => room.fights[s.id]?.combat.active), fightScene = (room) => room.combat.active ? scene(room) : null, fight = (room) => room.combat;
    // ศึกของคนนี้อยู่แมพไหน ก็คือแมพที่เขายืน
    const fightOf = (room, k) => on(room, whereIs(room, k), () => room.combat);
    function makeScene(o) {
        const m = Grid.generate(o.theme, o.w, o.h, o.seed);
        const sc = { id: uid('sc'), name: o.name || Grid.THEMES[m.theme].n, theme: m.theme, w: m.w, h: m.h, cells: m.cells, spawn: m.spawn, light: m.light,
            fog: true, bg: null, bgFit: null, lines: true, explored: '0'.repeat(m.w * m.h), tokens: {}, traps: [], props: [] };
        return { sc, spots: m.spots };
    }
    function ensure(room) {
        hydrate(room); if (!focus.has(room)) for (const [id, f] of Object.entries(room.fights)) if (!byId(room, id) || (!f.combat.active && !f.action)) delete room.fights[id];
        if (!room.scenes?.length) { const { sc } = makeScene({ theme: 'dungeon', w: 34, h: 24, seed: rand(1e9) }); if (room.casual) sc.light = 'bright'; room.scenes = [sc]; room.sceneId = sc.id; }
        if (!mainScene(room)) room.sceneId = room.scenes[0].id;
        if (room.autoRules === undefined) room.autoRules = true;
        const at = room.at = room.at || {}, here = room.members.filter(k => ent(room, 'p:' + k)); for (const k of Object.keys(at)) if (!room.members.includes(k) || !byId(room, at[k])) delete at[k];
        // ไม่มีใครเหลือที่แมพหลักแล้ว: แมพที่มีคนมากสุดเป็นแมพหลักแทน
        if (here.length && !here.some(k => whereIs(room, k) === room.sceneId)) { const n = {}; for (const k of here) n[at[k]] = (n[at[k]] || 0) + 1; room.sceneId = Object.keys(n).sort((a, b) => n[b] - n[a])[0]; }
        for (const k of Object.keys(at)) if (at[k] === room.sceneId) delete at[k];
        for (const s of room.scenes) for (const id of Object.keys(s.tokens)) if (!ent(room, id)) delete s.tokens[id];
        for (const k of here) { const id = 'p:' + k, own = byId(room, whereIs(room, k)); for (const s of room.scenes) if (s !== own) stash(s, k); if (!own.tokens[id]) place(room, own, id, own.last?.[k] || own.spawn); }
        return scene(room);
    }
    // ออกจากแมพ: จำที่ยืนล่าสุดไว้ กลับมาเมื่อไรจะยืนที่เดิม
    function stash(sc, k) { const t = sc.tokens['p:' + k]; if (!t) return; (sc.last = sc.last || {})[k] = { x: t.x, y: t.y }; delete sc.tokens['p:' + k]; }
    function moveTo(room, k, sc, pos) {
        const old = byId(room, whereIs(room, k)); if (old !== sc) { stash(old, k); if (room.fights[old?.id]?.combat.active) on(room, old.id, () => quit(room, k)); } (room.at = room.at || {})[k] = sc.id; if (room.trek) delete room.trek[k]; delete sc.tokens['p:' + k]; place(room, sc, 'p:' + k, pos || sc.last?.[k] || sc.spawn); touch(room);
    }
    // ผู้เล่นเดินออกจากการต่อสู้ไปแมพอื่น คนสุดท้ายออก = จบการต่อสู้
    function quit(room, k) {
        const c = room.combat, i = c.order.findIndex(o => o.type === 'player' && o.id === k); if (i < 0) return; if (!c.order.some(o => o.type === 'player' && o.id !== k)) return endFight(room);
        if (room.action && [room.action.actor, room.action.target].some(o => o.type === 'player' && o.id === k)) room.action = null; if (i === c.turn) advanceTurn(room, 1); S.removeFromCombat(room, 'player', k);
    }
    const endAll = (room, but) => { for (const s of fights(room)) if (s.id !== but) on(room, s.id, () => endFight(room)); };
    function endFight(room) { if (!room.combat.active) return; combatEnd(room); room.combat = calm(); room.action = null; sys(room, '🕊️ การต่อสู้สิ้นสุดลง'); }
    const touch = (room) => visCache.delete(room);

    // ---------------------------------------------------------------- creatures: one shape for players and monsters
    function ent(room, id) {
        const key = id.slice(2);
        if (id[0] === 'p') {
            const ch = room.members.includes(key) && U(key)?.character; if (!ch) return null;
            const wpn = ch.inventory.find(i => i.uid === ch.equipped.weapon) || null, range = Spells.weaponRange(wpn);
            return { id, type: 'player', key, obj: ch, name: ch.name, hp: ch.hp, maxHp: ch.maxHp, ac: effectiveAC(ch), statuses: ch.statuses, size: 1, speed: (parseInt(ch.speed, 10) || 30) + (Rules.hasFeat(ch, 'swift') ? 10 : 0),
                range, reach: range <= 10 ? range / FT : 0, weapon: wpn, alive: ch.hp > 0 };
        }
        const m = room.monsters.find(x => x.id === key); if (!m) return null;
        const range = m.range || 5;
        return { id, type: 'monster', key, obj: m, name: m.name, hp: m.hp, maxHp: m.maxHp, ac: m.ac + (m.statuses.some(s => /Shielded/.test(s)) ? 2 : 0) + (m.statuses.some(s => /Hasted/.test(s)) ? 2 : 0) + Rules.sum(m, 'ac'), ally: !!m.ally, pet: m.owner || '', statuses: m.statuses, size: m.size || 1, speed: m.speed ?? 30, range,
            reach: range <= 10 ? range / FT : 1, alive: !m.down && m.hp > 0 };
    }
    const idOf = (o) => (o.type === 'player' ? 'p:' : 'm:') + o.id;
    const refOf = (id) => ({ type: id[0] === 'p' ? 'player' : 'monster', id: id.slice(2) });
    const currentId = (room) => { const o = room.combat.active && room.combat.order[room.combat.turn]; return o ? idOf(o) : null; };
    const body = (room, sc, e) => { const t = sc.tokens[e.id]; return t ? { x: t.x, y: t.y, size: e.size } : null; };
    const others = (room, sc, e) => Object.keys(sc.tokens).filter(id => id !== e?.id).map(id => ent(room, id)).filter(x => x && x.alive);
    function cellsOf(room, sc, list) { const s = new Set(); for (const e of list) for (const [x, y] of Grid.footprint(body(room, sc, e))) s.add(y * sc.w + x); return s; }
    function speedSquares(e) {
        if (!e.alive || has(e, /Grappled|Restrained|Paralyzed|Stunned|Petrified|Incapacitated|Unconscious|หมดสติ/) || Rules.any(e.obj, 'stop')) return 0;
        let f = e.speed + Rules.sum(e.obj, 'spd') - 5 * Rules.exhaustion(e.statuses); if (has(e, /Slowed/)) f /= 2; if (has(e, /Hasted/)) f *= 2; return Math.max(0, Math.floor(f / FT));
    }
    const trait = (e, k) => e.type === 'monster' && !!e.obj.tr?.includes(k), lvOf = (e) => e.type === 'player' ? levelFromXp(e.obj.xp || 0) : 0;
    // ฝ่าย: P ปาร์ตี้และผู้ช่วยที่เรียกมา, M ศัตรู, '' NPC ที่เป็นมิตร ไม่นับเป็นศัตรูของใคร
    const side = (e) => e.type === 'player' || e.pet ? 'P' : e.ally ? '' : 'M', hostile = (a, b) => { const x = side(a), y = side(b); return !!x && !!y && x !== y; };
    const pal = (e, x) => side(e) === 'P' ? !hostile(e, x) : side(e) === side(x);
    // ของที่สวมอยู่ทั้งหมด รวมเครื่องประดับวิเศษ
    const gear = (ch) => ['weapon', 'armor', 'shield'].map(k => ch.equipped[k]).concat(ch.equipped.worn || []).map(u => u && ch.inventory.find(i => i.uid === u)).filter(Boolean);
    // แพ้อะไร ทนอะไร กันอะไร: มอนสเตอร์มาจากข้อมูลของมัน ผู้เล่นมาจากเผ่า ของวิเศษ และสถานะ
    function guardOf(e) {
        const o = e.obj, hard = (has(e, /Petrified|Raging/) || (e.type === 'monster' && trait(e, 'swarm')) ? Rules.BODY : []).concat(Rules.all(o, 'res')), vul = Rules.all(o, 'vul'), imm = Rules.all(o, 'imm');
        return e.type === 'monster' ? { res: (o.res || []).concat(hard), vul: (o.vul || []).concat(vul), imm: (o.imm || []).concat(imm) } : { res: (Rules.RACE_RES[o.raceKey] || []).concat(gear(o).map(i => i.res).filter(Boolean), hard), vul, imm };
    }
    const affText = (aff, type) => aff === 1 || !type ? '' : aff === 0 ? `${Rules.TYPES[type]}ไม่มีผล` : aff > 1 ? `แพ้${Rules.TYPES[type]} โดนสองเท่า` : `ทน${Rules.TYPES[type]} โดนครึ่งเดียว`;
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), px = (t) => t.x + (t.ox || 0), py = (t) => t.y + (t.oy || 0);
    // วางตัวลงตำแหน่งจริง free = ไม่ดูดเข้าช่อง
    function put(sc, t, x, y, free, size = 1) {
        const X = clamp(+x || 0, 0, sc.w - size), Y = clamp(+y || 0, 0, sc.h - size); t.x = Math.round(X); t.y = Math.round(Y); delete t.ox; delete t.oy;
        if (free) { const ox = Math.round((X - t.x) * 100) / 100, oy = Math.round((Y - t.y) * 100) / 100; if (ox) t.ox = ox; if (oy) t.oy = oy; }
    }
    const helpless = (e) => has(e, /Paralyzed|Stunned|Petrified|Incapacitated|Unconscious|หมดสติ/) || Rules.any(e.obj, 'stop');
    function place(room, sc, id, near) {
        const e = ent(room, id); if (!e) return false;
        const busy = cellsOf(room, sc, Object.keys(sc.tokens).filter(i => i !== e.id).map(i => ent(room, i)).filter(x => x && (x.alive || x.type === 'player'))), nx = Math.round(near.x), ny = Math.round(near.y), same = Grid.canStand(sc, nx, ny, 1) ? Grid.reach(sc, { x: nx, y: ny, size: 1 }, 16, {}).cost : null; let best = null;
        for (let y = 0; y < sc.h; y++) for (let x = 0; x < sc.w; x++) {
            const d = Math.hypot(x - near.x, (y - near.y) * 1.2) + (same && !same.has(y * sc.w + x) ? 500 : 0); if (best && d >= best.d) continue;
            if (Grid.canStand(sc, x, y, e.size, busy) && !Grid.tile(sc, x, y).dmg) best = { x, y, d };
        }
        if (!best) return false;
        put(sc, sc.tokens[id] ??= {}, best.x, best.y); touch(room); return true;
    }

    // ---------------------------------------------------------------- vision (ปาร์ตี้เห็นร่วมกัน)
    function vision(room) {
        const sc = scene(room); let memo = visCache.get(room); if (!memo) visCache.set(room, memo = new Map()); if (memo.has(sc)) return memo.get(sc);
        const n = sc.w * sc.h, vis = new Uint8Array(n);
        if (!sc.fog) vis.fill(1);
        else {
            const lit = new Uint8Array(n);
            if (sc.light === 'bright') lit.fill(1);
            else for (let i = 0; i < n; i++) { const L = Grid.TILES[sc.cells[i]]?.light; if (L) Grid.fov(sc, i % sc.w, Math.floor(i / sc.w), L, (x, y) => { lit[y * sc.w + x] = 1; }); }
            for (const k of room.members) {
                const t = sc.tokens['p:' + k], ch = U(k)?.character; if (!t || !ch) continue;
                const own = ch.statuses.some(s => /Blinded/.test(s)) ? 1 : DARKVISION.has(ch.raceKey) ? 12 : 8;
                Grid.fov(sc, t.x, t.y, FAR, (x, y) => { const i = y * sc.w + x; if (lit[i] || Math.hypot(x - t.x, y - t.y) <= own + .5) vis[i] = 1; });
            }
            let ex = null; for (let i = 0; i < n; i++) if (vis[i] && sc.explored[i] !== '1') { ex = ex || sc.explored.split(''); ex[i] = '1'; }
            if (ex) sc.explored = ex.join('');
        }
        memo.set(sc, vis); return vis;
    }
    function seenByParty(room, id) {
        if (id[0] === 'p') return true;
        const sc = scene(room), t = sc?.tokens[id];
        if (!t) return !room.scenes.some(s => s.tokens[id]);      // ยังไม่ได้วางบนแมพไหนเลย = เล่นแบบไม่ใช้แมพ
        if (t.hidden) return false;
        const vis = vision(room), e = ent(room, id);
        return Grid.footprint({ ...t, size: e?.size || 1 }).some(([x, y]) => vis[y * sc.w + x]);
    }
    const publicName = (room, id) => seenByParty(room, id) ? ent(room, id)?.name || '???' : '???';
    function note(room, id, text, tone) { const l = sys(room, text, tone); if (!seenByParty(room, id)) l.secret = true; return l; }

    // ---------------------------------------------------------------- effects queue: ส่งไปพร้อมสถานะห้องครั้งถัดไป
    function fx(room, e) { let q = fxq.get(room); if (!q) fxq.set(room, q = []); if (!e.sc) e.sc = ((e.id && homeOf(room, e.id)) || scene(room))?.id; if (q.length < 200) q.push(e); }     // sc = เกิดที่แมพไหน
    function takeFx(room) { const q = fxq.get(room) || []; fxq.delete(room); return q.filter(f => f.k !== 'victory').concat(q.filter(f => f.k === 'victory')); }     // ฉลองหลังเอฟเฟกต์อื่นเล่นจบ
    function filterFx(room, list, isDM, me) {
        const here = scene(room)?.id; list = list.filter(f => f.sc === here && (isDM || !f.who || f.who.includes(me))); if (isDM || !list.length) return list;
        const sc = scene(room), vis = vision(room), see = (x, y) => vis[Math.min(sc.h - 1, Math.round(y)) * sc.w + Math.min(sc.w - 1, Math.round(x))] === 1;
        return list.map(f => {
            if (f.secret) return null;
            if (f.id?.[0] === 'm' && sc.tokens[f.id]?.hidden && ['move', 'glide', 'drop'].includes(f.k)) return null;
            if (f.k === 'move' && f.id[0] === 'm') {
                const path = f.path.filter(([x, y]) => see(x, y)); return path.length ? { ...f, path } : null;
            }
            if (f.k === 'aoe') { const cells = f.cells.filter(([x, y]) => see(x, y)); return cells.length ? { ...f, cells, hits: f.hits.filter(h => h.id[0] === 'p' || see(h.x, h.y)) } : null; }
            if (f.k === 'hit' && f.id?.[0] === 'm' && !see(f.to.x, f.to.y)) return null;
            if (f.x !== undefined && f.id?.[0] !== 'p' && !see(f.x, f.y)) return null;
            return f;
        }).filter(Boolean);
    }
    const spot = (room, e) => { const t = homeOf(room, e.id)?.tokens[e.id]; return t ? { x: px(t) + (e.size - 1) / 2, y: py(t) + (e.size - 1) / 2 } : null; };

    // ---------------------------------------------------------------- damage / healing / conditions
    // type = ชนิดดาเมจ ใช้คิดว่าแพ้หรือทน o.raw = ไม่คิดการทน (พรสวรรค์เวทเจาะเกราะ)
    function hurt(room, e, amount, crit, type, o = {}) {      // -> { before, after, down, dealt, aff }
        const before = e.hp; let aff = Rules.affinity(type, guardOf(e)); if (o.raw && aff < 1 && aff > 0) aff = 1; amount = House.damp(scene(room), type, Math.max(0, Math.floor(amount * aff))); const dealt = amount, note1 = affText(aff, type);
        if (amount && type) (e.obj.burnt = e.obj.burnt || {})[type] = true; if (e.type === 'player') delete e.obj.burnt;
        if (amount && e.type === 'player' && e.obj.raceKey === 'goliath' && !e.obj.used?.stone && amount * 4 >= e.maxHp) { const cut = Math.min(amount, Math.max(1, rand(12) + mod(e.obj.stats.CON))); (e.obj.used = e.obj.used || {}).stone = true; amount -= cut; sys(room, `🪨 ${e.name} ตั้งรับแบบโกไลแอธ ลดดาเมจ ${cut}`, 'good'); }
        if (amount && e.type === 'player') amount = softened(room, e, amount, type);
        if (amount && e.obj.thp) { const soak = Math.min(e.obj.thp, amount); e.obj.thp -= soak; amount -= soak; if (!amount) return { before, after: before, down: false, dealt, aff, note: note1 }; }
        if (e.type === 'player') {
            const ch = e.obj;
            if (before <= 0 && amount > 0) {
                ch.deathSaves.f = Math.min(3, ch.deathSaves.f + (crit ? 2 : 1)); ch.deathSaves.s = 0;
                sys(room, ch.deathSaves.f >= 3 ? `☠️ ${ch.name} เสียชีวิต` : `🩸 ${ch.name} โดนซ้ำขณะหมดสติ พลาดแล้ว ${ch.deathSaves.f}/3`, 'bad');
            } else if (before > 0 && before - amount <= 0 && ch.raceKey === 'halforc' && !ch.used?.relent) { (ch.used = ch.used || {}).relent = true; setPlayerHp(room, e.key, 1); sys(room, `😤 ${ch.name} ไม่ยอมล้ม เหลือ 1 HP`, 'good'); }
            else { setPlayerHp(room, e.key, before - amount); if (before > 0 && ch.hp <= 0) House.wound(room, e); }
            e.hp = ch.hp;
        } else {
            const m = e.obj; m.hp = amount && House.isMinion(e) ? 0 : Math.max(0, m.hp - amount);
            if (before > 0 && m.hp === 0 && trait(e, 'tough') && !crit && type !== 'holy' && rand(20) + saveBonus(e, 'CON') >= 5 + amount) { m.hp = 1; sys(room, `🧟 ${m.name} ล้มแล้วลุกขึ้นมาอีก!`, 'bad'); } e.hp = m.hp;
            if (m.hp === 0 && !m.down) { m.down = true; note(room, e.id, m.owner ? `💨 ${m.name} สลายไป` : `⚔️ ${m.name} ถูกปราบแล้ว!`, m.owner ? 'info' : 'gold'); if (m.boom && fight(room).active) explode(room, e); if (!m.owner) { victory(room); House.morale(room); } }
        }
        e.alive = e.hp > 0; if (amount && e.obj.conc) keepConc(room, e, amount);
        return { before, after: e.hp, down: before > 0 && e.hp <= 0, dealt, aff, note: note1 };
    }
    // ---- สมาธิ: คงคาถาแบบต่อเนื่องได้ทีละหนึ่ง โดนตีแล้วต้องทอย CON (เฉพาะโหมดจริงจัง)
    function endConc(room, e, why) {
        const c = e.obj.conc; if (!c) return; delete e.obj.conc; for (const id of c.on) { const x = ent(room, id); if (x && c.status && x.obj.statuses.includes(c.status)) { x.obj.statuses = x.obj.statuses.filter(s => s !== c.status); delete x.obj.timers?.[c.status]; delete x.obj.esc?.[c.status]; } }
        if (c.zone) for (const sc of room.scenes || []) for (const z of (sc.zones || []).filter(z => z.id === c.zone)) endZone(room, sc, z); if (c.pets) for (const id of c.pets) unsummon(room, id); if (c.id) delete e.obj.echo?.[c.id];
        note(room, e.id, `💭 ${e.name} ${why || 'เสียสมาธิ'} คาถา ${c.n} หมดฤทธิ์`, 'bad');
    }
    function keepConc(room, e, dmg) {
        if (!e.alive) return endConc(room, e); const dc = Rules.concDc(dmg), r = d20(saveBonus(e, 'CON'), e.type === 'player' && Rules.hasFeat(e.obj, 'calm') ? 'ADV' : 'NORMAL', e);
        if (r.total < dc) endConc(room, e, `ทอยสมาธิได้ ${r.total} ต้องได้ ${dc}`); else note(room, e.id, `💭 ${e.name} รักษาสมาธิไว้ได้ (${r.total} ต้องได้ ${dc})`);
    }
    function startConc(room, e, sp, list, more) { if (room.casual || !sp.conc || !(sp.status || sp.again || more)) return; endConc(room, e, 'เปลี่ยนคาถา'); if (list.length || sp.again || more) e.obj.conc = { n: sp.n, id: sp.id, status: sp.status, on: list.map(x => x.id), ...more }; }
    function heal(room, e, amount) {
        const before = e.hp;
        if (e.type === 'player') { setPlayerHp(room, e.key, before + amount); e.hp = e.obj.hp; }
        else { e.obj.hp = e.hp = Math.min(e.maxHp, before + amount); if (e.hp > 0) e.obj.down = false; }
        e.alive = e.hp > 0; const p = spot(room, e);
        if (p) fx(room, { k: 'heal', id: e.id, ...p, amount: e.hp - before });
        return e.hp - before;
    }
    // จังหวะเด็ดของผู้เล่น: ออก 20 ออก 1 หรือปิดฉากศึก ให้เจ้าตัวเล่าเองได้ว่าเท่หรือพลาดยังไง
    const moment = (room, key, k) => { room.brag = { id: uid('b'), key, name: displayName(key), k, text: '', n: 0 }; };
    function victory(room) {
        if (!room.combat.active) return;
        const foes = room.combat.order.filter(o => o.type === 'monster');
        if (foes.length && foes.every(o => { const m = room.monsters.find(x => x.id === o.id); return !m || m.down; })) { fx(room, { k: 'victory' }); const o = room.combat.order[room.combat.turn]; if (o?.type === 'player') moment(room, o.id, 'end'); sys(room, '🏆 ปราบศัตรูหมดแล้ว! DM กดจบการต่อสู้และแจกรางวัลได้เลย', 'gold'); }
    }
    function addStatus(e, status, rounds, eff) {      // -> false = มีภูมิคุ้มกัน, eff = ผลต่อเนื่องที่หายไปพร้อมสถานะ (Rules.cleanMod)
        if (!status) return; const o = e.obj; if (o.immS?.some(k => status.includes(k))) return false;
        if (/Exhaustion/.test(status)) { const n = Math.min(6, Rules.exhaustion(o.statuses) + 1); o.statuses = o.statuses.filter(s => !/Exhaustion|เหนื่อยล้า/.test(s)).concat(Rules.exhaustName(n)); return true; }
        if (!o.statuses.includes(status)) o.statuses.push(status); if (eff) { o.eff = Object.fromEntries(Object.entries(o.eff || {}).filter(([s]) => o.statuses.includes(s))); o.eff[status] = eff; }
        if (rounds) (o.timers = o.timers || {})[status] = Math.max(rounds, o.timers?.[status] || 0); return true;
    }
    // timed = เอาออกเฉพาะสถานะที่นับเทิร์นอยู่
    function dropStatus(o, re, timed) { const was = timed ? o.timers || {} : null; o.statuses = o.statuses.filter(s => !re.test(s) || (was && was[s] === undefined)); for (const k of Object.keys(o.timers || {})) if (re.test(k)) delete o.timers[k]; }
    function saveBonus(e, stat) {
        if (e.type === 'player') return Rules.saveBonus(e.obj, stat, lvOf(e)) + gear(e.obj).reduce((a, i) => a + (i.sv || 0), 0);
        if (e.obj.st) return e.obj.st[S.STATS.indexOf(stat)] + (e.obj.sv?.includes(stat) ? 2 + Math.floor((e.obj.lv || 0) / 4) : 0);
        return stat === 'DEX' ? (e.obj.initMod || 0) : Math.max(0, Math.round(((e.obj.atk || 0) - 2) / 2));   // มอนสเตอร์ไม่มีค่าพลังแยก จึงประมาณจากโบนัสโจมตี
    }
    // o.magic = มาจากคาถา, o.type = ชนิดดาเมจหรือพิษ, o.room = ใช้ดูว่าตั้งท่าหลบอยู่ไหม
    function savingThrow(e, stat, dc, o = {}) {
        if (/STR|DEX/.test(stat) && helpless(e)) return { ok: false, total: 0 }; let adv = 0, dis = 0; const race = e.type === 'player' && e.obj.raceKey;
        if (o.magic && (trait(e, 'magres') || (race === 'gnome' && /INT|WIS|CHA/.test(stat)))) adv++; if (stat === 'DEX' && (o.room?.combat.dodge?.[e.id] || has(e, /Hasted/))) adv++;
        if (o.type === 'poison' && (race === 'dwarf' || race === 'warforged' || (race && Races.find(race)?.tough))) adv++; if (stat === 'STR' && has(e, /Raging/)) adv++; if (stat === 'DEX' && has(e, /Restrained/)) dis++;
        const r = d20(saveBonus(e, stat), adv && !dis ? 'ADV' : dis && !adv ? 'DIS' : 'NORMAL', e, 'sv'); let ok = r.total >= dc;
        if (!ok && e.obj.legLeft > 0) { e.obj.legLeft--; ok = true; if (o.room) note(o.room, e.id, `👑 ${e.name} ฝืนต้านไว้ได้ (เหลืออีก ${e.obj.legLeft} ครั้ง)`, 'bad'); } return { ok, total: r.total, d: r.d };
    }
    // โหมดสบาย ๆ: ตีประชิดจากไกล ตัวละครวิ่งเข้าไปหาเป้าหมายให้เอง ภาพกับเรื่องจะได้ตรงกัน
    function closeIn(room, e, b) {
        const sc = scene(room), t = sc.tokens[e.id], A = body(room, sc, e), B = body(room, sc, b); if (!room.casual || !t || !A || !B || Grid.dist(A, B) <= 1) return; const n = e.size || 1;
        const busy = cellsOf(room, sc, others(room, sc, e)), r = Grid.reach(sc, { x: t.x, y: t.y, size: n }, 600, {}); let best = null;
        for (let y = B.y - n; y <= B.y + B.size; y++) for (let x = B.x - n; x <= B.x + B.size; x++) { const c = Grid.inside(sc, x, y) ? r.cost.get(y * sc.w + x) : undefined; if (c === undefined || (best && c >= best.c) || !Grid.canStand(sc, x, y, n, busy) || Grid.tile(sc, x, y).dmg || Grid.sealed(sc, { x, y, size: n }, B)) continue; best = { x, y, c }; }
        if (!best) return; const path = Grid.pathTo(sc, r, best.x, best.y); put(sc, t, best.x, best.y); touch(room); if (path.length > 1) fx(room, { k: 'move', id: e.id, path });
    }
    function shove(room, e, from, n) {
        const sc = scene(room), t = sc.tokens[e.id]; if (!t || !n) return;
        const p = spot(room, e), dx = Math.sign(Math.round((p.x - from.x) * 2)), dy = Math.sign(Math.round((p.y - from.y) * 2)); if (!dx && !dy) return;
        const busy = cellsOf(room, sc, others(room, sc, e)), path = [[px(t), py(t)]];
        for (let i = 0; i < n; i++) { if (!Grid.canStand(sc, t.x + dx, t.y + dy, e.size, busy) || !Grid.step(sc, t.x, t.y, t.x + dx, t.y + dy, e.size)) break; t.x += dx; t.y += dy; path.push([px(t), py(t)]); }
        if (path.length > 1) { touch(room); fx(room, { k: 'move', id: e.id, path, push: true }); enter(room, sc, e, t.x, t.y, () => {}, null); }
    }

    // ---------------------------------------------------------------- ท่าสวน: ผู้เล่นเปิดรอไว้ ระบบใช้ให้เองรอบละครั้ง เฉพาะจังหวะที่ได้ผลจริง
    const rollAny = (x) => /^\d+$/.test(x) ? { total: +x, rolls: [] } : rollExpr(x);
    const feeble = (e) => has(e, /Weakened/) || Rules.any(e.obj, 'weak') || (trait(e, 'swarm') && e.hp <= e.maxHp / 2) ? .5 : 1;
    const extraDice = (e, w) => (w.xd ? [{ d: w.xd, t: w.xt }] : []).concat(Rules.mods(e.obj).filter(m => m.xd).map(m => ({ d: m.xd, t: m.xt || w.dt })));
    function armed(room, e, when) {
        const c = fight(room); if (!c.active || e.type !== 'player' || !e.obj.armed?.length || !e.alive || helpless(e) || c.reacted?.[e.id]) return [];
        return Spells.known(e.obj, S.spellsOf(U(room.dm))).filter(s => s.kind === 'react' && s.when === when && e.obj.armed.includes(s.id) && e.obj.sp >= s.cost && lvOf(e) >= s.lvl);
    }
    function useReact(room, e, sp, text) {
        const c = fight(room), p = spot(room, e); (c.reacted = c.reacted || {})[e.id] = true; e.obj.sp -= sp.cost; if (sp.status && sp.when !== 'hurt') addStatus(e, sp.status, sp.rounds || 1, sp.mod);
        sys(room, `${gl(sp.icon)}${e.name} ใช้ ${sp.n}: ${text}`, 'good'); if (p) fx(room, { k: 'buff', id: e.id, ...p, text: sp.n });
    }
    // กำลังจะโดนตี: ของตัวเองก่อน แล้วค่อยเพื่อนที่อยู่ใกล้ -> ชื่อคนที่กันให้
    function parry(room, A, B, total, dc) {
        if (side(B) !== 'P') return null; let sp = armed(room, B, 'hit').find(s => total < dc + s.ac); if (sp) { useReact(room, B, sp, `การโจมตีของ ${A.name} ไม่โดน`); return B.name; }
        const sc = scene(room), T = body(room, sc, B); if (!T) return null;
        for (const x of others(room, sc, B)) { sp = armed(room, x, 'ally').find(s => total < dc + s.ac && (room.casual || Grid.dist(T, body(room, sc, x)) * FT <= Math.max(FT, s.range))); if (sp) { useReact(room, x, sp, `กันการโจมตีของ ${A.name} ให้ ${B.name}`); return x.name; } } return null;
    }
    function softened(room, e, amount, type) {
        const sp = amount > 2 && armed(room, e, 'dmg').find(s => !s.types?.length || s.types.includes(type)); if (!sp) return amount;
        const cut = Math.min(amount, sp.cut === 'half' ? Math.ceil(amount / 2) : rollAny(sp.cut || '1d10').total + (sp.cost ? Math.floor(lvOf(e) / 2) : 0)); useReact(room, e, sp, `ลดดาเมจ ${cut}`); return amount - cut;
    }
    function payback(room, A, B) {
        if (B.type !== 'player' || !A.alive || !hostile(A, B)) return; const sc = scene(room), a = body(room, sc, A), b = body(room, sc, B), sp = armed(room, B, 'hurt').find(s => room.casual || !a || !b || Grid.dist(a, b) * FT <= Math.max(FT, s.range)); if (!sp) return;
        const pr = castProfile(B), dt = sp.dt || Rules.typeOfFx(sp.fx), sv = sp.save ? savingThrow(A, sp.save, pr.dc, { magic: true, type: dt, room }) : null; let d = sp.dmg ? rollAny(sp.dmg.replace(/W/g, weaponProfile(B).dmg)).total : 0; if (sv?.ok) d = sp.half ? Math.floor(d / 2) : 0;
        useReact(room, B, sp, `สวนใส่ ${A.name}${sv ? ` (ทอย ${sp.save} ได้ ${sv.total} ต้องได้ ${pr.dc})` : ''}`); const q = d ? hurt(room, A, d, false, dt) : {}, from = spot(room, B), to = spot(room, A); if (!sv?.ok && A.alive && sp.status) addStatus(A, sp.status, sp.rounds || 1, sp.mod); if (!sv?.ok && A.alive && from) shove(room, A, from, sp.push);
        if (from && to) fx(room, { k: 'hit', id: A.id, by: B.id, from, to, style: sp.fx, ok: true, dmg: q.dealt || 0, down: q.down, label: sp.n });
    }
    // หนาม ไฟ หรือเกราะน้ำแข็งรอบตัว: คนตีประชิดเจ็บเอง
    function thorns(room, A, B, range) {
        if (range > 10 || !A.alive) return; const l = Rules.mods(B.obj).filter(m => m.th).map(m => ({ d: m.th, t: m.tht })); if (B.type === 'monster' && B.obj.th) l.push({ d: B.obj.th, t: B.obj.tht });
        for (const x of l) { if (!A.alive) return; const q = hurt(room, A, rollAny(x.d).total, false, x.t), p = spot(room, A); if (q.dealt) { note(room, B.id, `🌵 ${A.name} โดนสวน ${q.dealt} ดาเมจ`, A.type === 'player' ? 'bad' : 'good'); if (p) fx(room, { k: 'burst', id: A.id, ...p, style: x.t || 'slash', dmg: q.dealt }); } }
    }
    function blast(room, x, o, name) {      // ระเบิดตอนตายและออร่า: ทอยป้องกันแล้วโดนทีละคน
        const sv = o.save ? savingThrow(x, o.save, o.dc || 12, { type: o.dt, room }) : null; let d = o.dmg ? rollAny(o.dmg).total : 0; if (sv?.ok) d = Math.floor(d / 2); if (d) d = hurt(room, x, d, false, o.dt).dealt; const st = !sv?.ok && x.alive && o.status && addStatus(x, o.status, o.rounds || 1) !== false, p = spot(room, x);
        if (d || st) { note(room, x.id, `💥 ${x.name} โดน${name}${d ? ` ${d} ดาเมจ` : ''}${st ? ` ติด ${o.status}` : ''}`, x.type === 'player' ? 'bad' : 'info'); if (p) fx(room, { k: 'burst', id: x.id, ...p, style: o.dt || 'fire', dmg: d }); }
    }
    function explode(room, e) { const o = e.obj.boom, sc = scene(room), B = body(room, sc, e); if (B) for (const x of others(room, sc, e).filter(x => Grid.dist(B, body(room, sc, x)) <= 1)) blast(room, x, o, o.n || 'แรงระเบิด'); }
    function auras(room, sc, e) { const E = body(room, sc, e); if (E) for (const x of others(room, sc, e)) if (e.alive && x.type === 'monster' && x.obj.aura && hostile(x, e) && !sc.tokens[x.id].hidden && Grid.dist(E, body(room, sc, x)) * FT <= (x.obj.aura.r || 5)) blast(room, e, { ...x.obj.aura, dc: x.obj.aura.dc || x.obj.dc }, x.obj.aura.n || `รัศมีของ ${x.name}`); }

    // ---------------------------------------------------------------- พื้นที่คาถาที่ค้างบนแมพ: sc.zones ใครเดินเข้าหรือเริ่มตาข้างในโดน คนละไม่เกินครั้งต่อเทิร์น
    const zonesOf = (sc) => sc?.zones || [];
    function zoneCells(room, sc, z) { if (!z.follow) return z.cells; const e = sc.tokens[z.by] && ent(room, z.by); if (!e) return []; const b = body(room, sc, e); return Grid.area(sc, { shape: 'self', size: z.size }, b, b).concat(Grid.footprint(b)); }
    const inZone = (room, sc, z, e) => { const b = body(room, sc, e); if (!b) return false; const f = Grid.footprint(b); return zoneCells(room, sc, z).some(([x, y]) => f.some(([X, Y]) => X === x && Y === y)); };
    const zoneFor = (z, e) => z.aid ? z.side === side(e) : (!z.foes || (!!side(e) && z.side !== side(e))) && !(z.follow && e.id === z.by);
    const inFog = (room, sc, e) => zonesOf(sc).some(z => z.fog && inZone(room, sc, z, e));
    function gait(room, sc, e) { let slow = null; for (const z of zonesOf(sc)) if (z.slow && zoneFor(z, e)) for (const [x, y] of zoneCells(room, sc, z)) (slow = slow || new Set()).add(y * sc.w + x); return { fly: trait(e, 'fly'), slow }; }
    function zoneTry(room, sc, z, e, flush) {
        if (!zoneFor(z, e) || !(z.dmg || z.status) || !inZone(room, sc, z, e)) return; const c = fight(room), sig = c.active ? `${c.round}:${c.turn}` : 'f' + Math.floor(Date.now() / 6000); if ((z.did = z.did || {})[e.id] === sig) return; z.did[e.id] = sig; flush?.();
        if (z.aid) { if (z.dmg && e.hp < e.maxHp) { const n = heal(room, e, rollAny(z.dmg).total); if (n) note(room, e.id, `🌿 ${z.n}: ${e.name} +${n} HP`, 'good'); } if (z.status) addStatus(e, z.status, 1, z.mod); return; }
        const sv = z.save ? savingThrow(e, z.save, z.dc, { magic: true, type: z.dt, room }) : null; let d = z.dmg ? rollAny(z.dmg).total : 0; if (sv?.ok) d = z.half ? Math.floor(d / 2) : 0; if (d) d = hurt(room, e, d, false, z.dt).dealt;
        const st = !sv?.ok && e.alive && z.status && addStatus(e, z.status, 1, z.mod) !== false, p = spot(room, e), roll = sv ? ` (ทอย ${z.save} ได้ ${sv.total} ต้องได้ ${z.dc})` : '';
        note(room, e.id, d || st ? `${gl(z.icon)}${z.n}: ${e.name}${d ? ` โดน ${d} ดาเมจ` : ''}${st ? ` ติด ${z.status}` : ''}${roll}` : `${gl(z.icon)}${z.n}: ${e.name} ไม่เป็นไร${roll}`, e.type === 'player' ? 'bad' : 'info'); if ((d || st) && p) fx(room, { k: 'burst', id: e.id, ...p, style: z.fx, dmg: d || undefined });
    }
    function enterZones(room, sc, e, flush) { for (const z of [...zonesOf(sc)]) if (e.alive) zoneTry(room, sc, z, e, flush); }
    const wakeZone = (room, sc, z) => { for (const id of Object.keys(sc.tokens)) { const x = ent(room, id); if (x?.alive) zoneTry(room, sc, z, x); } };
    const dragZones = (room, sc, e) => { for (const z of [...zonesOf(sc)]) if (z.follow && z.by === e.id) wakeZone(room, sc, z); };
    function endZone(room, sc, z, quiet) {
        sc.zones = zonesOf(sc).filter(q => q.id !== z.id); if (z.old) { const a = [...sc.cells]; for (const [i, ch] of Object.entries(z.old)) if (a[i] === '#') a[i] = ch; sc.cells = a.join(''); }
        touch(room); const o = ent(room, z.by)?.obj; if (o?.conc?.zone === z.id) delete o.conc; if (!quiet) sys(room, `⌛ ${z.n} หมดฤทธิ์`);
    }

    // ---------------------------------------------------------------- ผู้ช่วยที่เรียกมา: เล่นเองต่อท้ายตาของเจ้าของ
    const petsOf = (room, id) => room.monsters.filter(m => m.owner === id && !m.down && scene(room)?.tokens['m:' + m.id]);
    function unsummon(room, mid, quiet) {
        const m = room.monsters.find(x => x.id === mid); if (!m) return; room.monsters = room.monsters.filter(x => x !== m); for (const sc of room.scenes || []) delete sc.tokens['m:' + mid]; touch(room);
        const o = m.owner && ent(room, m.owner)?.obj; if (o?.conc?.pets) { o.conc.pets = o.conc.pets.filter(x => x !== mid); if (!o.conc.pets.length) delete o.conc; } if (!quiet) sys(room, `💨 ${m.name} จากไป`);
    }
    function petTurn(room, m) {
        const c = room.combat, e = ent(room, 'm:' + m.id), sc = scene(room), keep = c.res; if (!e?.alive || !sc.tokens[e.id]) return; delete c.reacted?.[e.id]; auras(room, sc, e); if (e.alive) enterZones(room, sc, e); if (!e.alive || helpless(e)) return;
        const foes = others(room, sc, e).filter(x => hostile(x, e) && seenByParty(room, x.id)); if (!foes.length) return; c.res = { moved: 0, dash: 0, disengage: false, acted: true, death: false, left: 0 }; behave(room, e, c.res, foes, true); room.action = null; c.res = keep;
        for (const [s, n] of Object.entries(m.timers || {})) if (n <= 1) { delete m.timers[s]; m.statuses = m.statuses.filter(x => x !== s); } else m.timers[s] = n - 1;
    }
    // ของที่มีอายุเป็นรอบ: พื้นที่คาถา ผู้ช่วย และคาถาที่ใช้ซ้ำได้ หมดตอนเริ่มตาของคนร่าย ร่ายก่อนเริ่มสู้ให้นับจากรอบแรก
    function expire(room, id) {
        const r = room.combat.round, sc = scene(room), over = (o, by) => { if (o.until == null) o.until = r + (o.rounds || 10); return r > o.until || (by === id && r >= o.until); };
        for (const z of [...zonesOf(sc)]) if (over(z, z.by)) endZone(room, sc, z);
        for (const m of room.monsters.filter(m => m.owner && sc.tokens['m:' + m.id])) if (m.down || (!m.keep && (homeOf(room, m.owner) !== sc || over(m, m.owner)))) unsummon(room, m.id, m.down);
        const o = ent(room, id)?.obj; for (const [k, q] of Object.entries(o?.echo || {})) { if (q.until == null) q.until = r + (q.rounds || 10); if (r > q.until) { delete o.echo[k]; if (o.conc?.id === k && !o.conc.zone && !o.conc.pets) delete o.conc; } }
    }

    // ---------------------------------------------------------------- turn economy
    function turnStart(room, o) {
        const c = room.combat, sc = scene(room); c.res = { moved: 0, dash: 0, disengage: false, acted: false, death: false, left: 0 }; delete c.oa; delete c.warn; c.let = {};
        const id = idOf(o), e = ent(room, id); expire(room, id); c.reacted = c.reacted || {}; c.dodge = c.dodge || {}; delete c.reacted[id]; delete c.dodge[id]; delete c.ready?.[id]; for (const k in c.helped || {}) if (c.helped[k] === id) delete c.helped[k];
        if (e?.type === 'monster' && e.alive) {
            const m = e.obj; if (m.la) m.laLeft = m.la; for (const [k, n] of Object.entries(m.cd || {})) if (n < 9 && rand(6) >= n) delete m.cd[k];
            if (m.regen && m.hp < m.maxHp && !(m.regenStop || []).some(t => m.burnt?.[t])) { const n = Math.min(m.regen, m.maxHp - m.hp); m.hp += n; e.hp = m.hp; note(room, id, `🌿 ${m.name} ฟื้นตัว +${n}`, 'bad'); const p = spot(room, e); if (p) fx(room, { k: 'heal', id, ...p, amount: n }); } delete m.burnt;
        }
        if (e?.alive) { const g = Rules.sum(e.obj, 'regen'); if (g > 0) { const n = heal(room, e, g); if (n) note(room, id, `🌿 ${e.name} ฟื้นตัว +${n} HP`, 'good'); } auras(room, sc, e); if (e.alive) enterZones(room, sc, e); }
        if (e?.alive && has(e, /Regenerating/)) { const n = heal(room, e, rand(8)); if (n) note(room, id, `🌿 ${e.name} ฟื้นตัว +${n} HP`, 'good'); }
        if (e?.alive && has(e, /Burning/)) { const d = hurt(room, e, rand(4), false, 'fire').dealt; note(room, id, `🔥 ${e.name} ถูกไฟเผา ${d} ดาเมจ`, 'bad'); const p = spot(room, e); if (p) fx(room, { k: 'burst', id, ...p, style: 'fire', dmg: d }); }
        fx(room, { k: 'turn', id, name: publicName(room, id), secret: false });
    }
    function turnEnd(room, o) {
        const e = o && ent(room, idOf(o)); if (!e) return; for (const m of petsOf(room, e.id)) petTurn(room, m);
        for (const [s, k] of Object.entries(e.obj.esc || {})) { if (!e.obj.statuses.includes(s)) { delete e.obj.esc[s]; continue; } const sv = savingThrow(e, k.stat, k.dc, { magic: true, room }); if (sv.ok) { delete e.obj.esc[s]; delete e.obj.timers?.[s]; e.obj.statuses = e.obj.statuses.filter(x => x !== s); note(room, e.id, `💪 ${e.name} ดิ้นหลุดจาก ${s} (ทอยได้ ${sv.total})`, e.type === 'player' ? 'good' : 'bad'); } }
        if (!e.obj.timers) return;
        for (const [s, n] of Object.entries(e.obj.timers)) if (n <= 1) { delete e.obj.timers[s]; e.obj.statuses = e.obj.statuses.filter(x => x !== s); note(room, e.id, `⌛ ${e.name} หายจากสถานะ ${s}`); } else e.obj.timers[s] = n - 1;
    }
    function combatEnd(room) { room.trek = {};
        const sc = scene(room), here = crew(room, sc), foes = room.monsters.filter(m => { const h = homeOf(room, 'm:' + m.id); return !h || h === sc; });      // เฉพาะคนที่อยู่ศึกนี้ ศึกที่แมพอื่นเดินต่อ
        for (const z of [...(sc?.zones || [])]) endZone(room, sc, z, true); for (const m of room.monsters.filter(m => m.owner && (!m.keep || m.down) && homeOf(room, 'm:' + m.id) === sc)) unsummon(room, m.id, true);
        for (const k of here) { const ch = U(k)?.character; if (ch) { delete ch.conc; delete ch.esc; delete ch.echo; ch.statuses = ch.statuses.filter(s => !/Hidden/.test(s)); } }
        for (const id of [...here.map(k => 'p:' + k), ...foes.map(m => 'm:' + m.id)]) { const e = ent(room, id); for (const s of Object.keys(e?.obj.timers || {})) e.obj.statuses = e.obj.statuses.filter(x => x !== s); if (e) { delete e.obj.timers; const keep = Object.entries(e.obj.eff || {}).filter(([s]) => Rules.WOUNDS.some(w => w[0] === s) && e.obj.statuses.includes(s)); if (keep.length) e.obj.eff = Object.fromEntries(keep); else delete e.obj.eff; if (e.type === 'monster') e.obj.statuses = e.obj.statuses.filter(s => !/Minion/.test(s)); } }
    }
    const inCombat = (room, m) => { const sc = scene(room); return !m.down && !m.ally && (sc?.tokens['m:' + m.id] || !room.scenes?.some(s => s.tokens['m:' + m.id])); };
    // เริ่มสู้เฉพาะกลุ่มที่เจอกันแล้ว: ตัวที่ปาร์ตี้เห็น พวกที่อยู่ใกล้ตัวนั้น และตัวที่ DM ซ่อนไว้ดักใกล้ปาร์ตี้ (ถ้ายังไม่เห็นใครเลย = ทั้งแมพ)
    function encounter(room) {
        const all = room.monsters.filter(m => inCombat(room, m)), sc = scene(room), tk = (m) => sc.tokens['m:' + m.id], seen = all.filter(m => seenByParty(room, 'm:' + m.id)); if (!seen.length) return all;
        const party = room.members.map(k => sc.tokens['p:' + k]).filter(Boolean), near = (t, list, d) => list.some(o => o && Grid.dist(t, o) <= d);
        return all.filter(m => seen.includes(m) || (tk(m) && (near(tk(m), seen.map(tk), 5) || (tk(m).hidden && near(tk(m), party, 12)))));
    }
    const elsewhere = (room, m) => !m.down && !(m.ally ? inCombat(room, { ...m, ally: false }) : inCombat(room, m));
    const joiners = (room) => fight(room).active ? room.monsters.filter(m => inCombat(room, m) && scene(room).tokens['m:' + m.id] && seenByParty(room, 'm:' + m.id) && !room.combat.order.some(o => o.type === 'monster' && o.id === m.id)) : [];
    const outOfFight = (room, o) => { if (o.type !== 'player') return false; const ds = U(o.id)?.character?.deathSaves; return U(o.id)?.character?.hp <= 0 && (ds?.f >= 3 || ds?.s >= 3); };
    const pace = (room, e) => { const n = speedSquares(e); return n ? Math.max(1, n - House.drag(scene(room), e)) : 0; };
    const moveLeft = (room, e) => { const r = room.combat.res || { moved: 0, dash: 0 }; return Math.max(0, pace(room, e) * (1 + r.dash) - r.moved); };
    // นอกการต่อสู้ในโหมดจริงจัง: เดินได้คนละช่วง (สองเท่าของระยะหนึ่งเทิร์น) แล้วรอ DM เล่าต่อ
    const paced = (room) => !room.casual && !room.roam && !fight(room).active;
    const trekLeft = (room, e) => Math.max(0, pace(room, e) * 2 - (room.trek?.[refOf(e.id).id] || 0));
    const trek = (room) => { if (!paced(room)) return null; const o = {}; for (const k of room.members) { const e = ent(room, 'p:' + k); if (e?.alive) o[k] = trekLeft(room, e); } return o; };
    function walkOn(room, quiet) { room.trek = {}; if (!quiet) sys(room, '🚶 เดินต่อได้แล้ว ทุกคนเดินได้อีกคนละช่วง', 'info'); }
    const online = (room) => new Set(socketsIn(room.code).filter(s => !s.data.watch).map(s => s.data.user));

    // ---------------------------------------------------------------- movement
    function route(room, sc, e, max, forPlayer) {
        const list = others(room, sc, e), foes = list.filter(x => hostile(x, e) && (!forPlayer || seenByParty(room, x.id))), pals = list.filter(x => !hostile(x, e));
        let m = sc; if (forPlayer && sc.fog) m = { w: sc.w, h: sc.h, walls: sc.walls, cells: [...sc.cells].map((c, i) => sc.explored[i] === '1' ? c : '?') };
        return { m, r: Grid.reach(m, body(room, sc, e), max, { solid: cellsOf(room, sc, foes), soft: cellsOf(room, sc, pals), ...gait(room, sc, e) }) };
    }
    const knownFoes = (room, sc) => new Set(room.monsters.filter(m => !m.down && !m.ally && sc.tokens['m:' + m.id] && seenByParty(room, 'm:' + m.id)).map(m => m.id));
    const passive = (ch) => 10 + Rules.skillBonus(ch, 'perception', levelFromXp(ch.xp || 0)).n;
    // ก้าวเข้าช่องใหม่: ลาวา กับดัก และศัตรูที่เพิ่งเห็น -> true = ต้องหยุดเดิน
    function enter(room, sc, e, x, y, flush, seen) {
        const cell = Grid.tile(sc, x, y), air = trait(e, 'fly'); enterZones(room, sc, e, flush); if (!e.alive) return true;
        if (cell.dmg && !air) { flush(); const d = hurt(room, e, rollExpr(cell.dmg).total, false, 'fire').dealt; note(room, e.id, `🔥 ${e.name} เหยียบลาวา โดน ${d} ดาเมจ`, 'bad'); fx(room, { k: 'burst', id: e.id, ...spot(room, e), style: 'fire', dmg: d }); if (!e.alive) return true; }
        if (e.type !== 'player') return false;
        let spotted = false; for (const tr of sc.traps) if (!tr.found && Grid.dist(tr, { x, y, size: e.size }) <= 2 && passive(e.obj) >= tr.dc) { tr.found = spotted = true; sys(room, `👁️ ${e.name} สังเกตเห็นกับดัก!`, 'gold'); fx(room, { k: 'ping', x: tr.x, y: tr.y, tone: 'bad' }); flush(); }
        const tr = sc.traps.find(q => q.x === x && q.y === y);
        if (tr) {
            flush(); sc.traps = sc.traps.filter(q => q !== tr); const sv = savingThrow(e, 'DEX', tr.dc, { room }); let d = rollExpr(tr.dmg).total; if (sv.ok) d = Math.floor(d / 2);
            d = hurt(room, e, d, false, tr.dt || 'pierce').dealt; if (!sv.ok && e.alive && tr.status) addStatus(e, tr.status, 3); sys(room, `🪤 ${e.name} เหยียบกับดัก! ทอยหลบได้ ${sv.total} (ต้องได้ ${tr.dc}) โดน ${d} ดาเมจ`, 'bad'); fx(room, { k: 'burst', id: e.id, ...spot(room, e), style: 'trap', dmg: d }); return true;
        }
        const hot = (sc.props || []).find(q => q.ev && !q.ev.used && q.ev.on === 'step' && x + e.size > q.x && x < q.x + q.s && y + e.size > q.y && y < q.y + q.s); if (hot) { flush(); hooks.spot?.(room, e.key, hot); return true; }
        const fresh = seen ? [...knownFoes(room, sc)].filter(m => !seen.has(m)) : [];
        if (fresh.length) { sys(room, `👀 พบ ${fresh.map(m => ent(room, 'm:' + m).name).join(', ')}!`, 'bad'); fx(room, { k: 'spotted', ids: fresh.map(m => 'm:' + m) }); return true; }
        return spotted;
    }
    // โหมดสบาย ๆ: เดินไปจุดไหนก็ได้ ไม่ดูดเข้าช่อง ไม่จำกัดระยะ เดินอ้อมกำแพงให้เอง
    function stroll(room, e, x, y, forPlayer) {
        const sc = scene(room), t = sc.tokens[e.id], size = e.size, from = [px(t), py(t)]; x = clamp(+x || 0, 0, sc.w - size); y = clamp(+y || 0, 0, sc.h - size);
        const m = forPlayer && sc.fog ? { w: sc.w, h: sc.h, walls: sc.walls, cells: [...sc.cells].map((ch, i) => sc.explored[i] === '1' ? ch : '?') } : sc, ok = (X, Y) => Grid.canStand(m, Math.round(X), Math.round(Y), size);
        const clear = (a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 8) || 1; let qx = Math.round(a[0]), qy = Math.round(a[1]); for (let i = 1; i <= n; i++) { const X = Math.round(a[0] + (b[0] - a[0]) * i / n), Y = Math.round(a[1] + (b[1] - a[1]) * i / n); if (!ok(X, Y) || ((X !== qx || Y !== qy) && !Grid.step(m, qx, qy, X, Y, size))) return false; qx = X; qy = Y; } return true; };
        let pts = [from, [x, y]];
        if (!clear(...pts)) {
            const r = Grid.reach(m, { x: t.x, y: t.y, size }, 600, {}); let end = [x, y], k = Math.round(y) * sc.w + Math.round(x);
            if (!r.cost.has(k)) { let best = null; for (const q of r.cost.keys()) { const X = q % sc.w, Y = (q - X) / sc.w, d = Math.hypot(X - x, Y - y); if (d <= 1.6 && (!best || d < best.d)) best = { d, X, Y, q }; } if (!best) return 'ไปตรงนั้นไม่ได้ มีสิ่งกีดขวาง'; end = [best.X, best.Y]; k = best.q; }
            const cells = Grid.pathTo(m, r, k % sc.w, Math.floor(k / sc.w)); cells[0] = from; cells[cells.length - 1] = end; pts = [from];     // ตัดมุมให้เส้นทางตรงที่สุด
            for (let i = 0; i < cells.length - 1;) { let j = cells.length - 1; while (j > i + 1 && !clear(cells[i], cells[j])) j--; pts.push(cells[j]); i = j; }
        }
        const c = fight(room), seen = !c.active && e.type === 'player' ? knownFoes(room, sc) : null; let seg = [from], last = t.y * sc.w + t.x, stop = false;
        const flush = () => { if (seg.length > 1) fx(room, { k: 'move', id: e.id, path: seg, free: true }); seg = [[px(t), py(t)]]; };
        for (let i = 1; i < pts.length && !stop; i++) {
            const [a, b] = [pts[i - 1], pts[i]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 4) || 1;
            for (let j = 1; j <= n && !stop; j++) {
                put(sc, t, a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n, true, size); const k = t.y * sc.w + t.x; if (k === last) continue;
                last = k; touch(room); vision(room); const at = [px(t), py(t)]; stop = enter(room, sc, e, t.x, t.y, () => { if (seg.length && (seg.at(-1)[0] !== at[0] || seg.at(-1)[1] !== at[1])) seg.push(at); flush(); }, seen);
            }
            const at = [px(t), py(t)]; if (seg.at(-1)[0] !== at[0] || seg.at(-1)[1] !== at[1]) seg.push(at);
        }
        // ไม่ยืนทับกันจนมองไม่เห็น: เบี่ยงออกเล็กน้อย
        if (e.alive) for (const o of others(room, sc, e)) { const q = sc.tokens[o.id], dx = px(t) - px(q), dy = py(t) - py(q), d = Math.hypot(dx, dy); if (size !== o.size || d >= .55) continue; const a = d > .05 ? Math.atan2(dy, dx) : rand(628) / 100, X = px(q) + Math.cos(a) * .62, Y = py(q) + Math.sin(a) * .62; if (!ok(X, Y) || !Grid.step(sc, t.x, t.y, Math.round(X), Math.round(Y), size)) continue; put(sc, t, X, Y, true, size); seg.push([px(t), py(t)]); break; }
        flush(); touch(room); if (e.alive) dragZones(room, sc, e);
    }
    // กลับมาเล่นตามช่อง: ดูดทุกตัวเข้าช่องของตัวเอง ถ้าซ้อนกันให้ขยับไปช่องใกล้สุด
    function snapAll(room) {
        for (const sc of room.scenes || []) { const seen = new Set(); for (const [id, t] of Object.entries(sc.tokens)) { const e = ent(room, id); if (!e) continue; const at = { x: t.x, y: t.y }; put(sc, t, at.x, at.y); if (!e.alive) continue; const mine = Grid.footprint({ ...at, size: e.size }).map(([x, y]) => y * sc.w + x); if (mine.some(k => seen.has(k))) place(room, sc, id, at); for (const [x, y] of Grid.footprint({ x: t.x, y: t.y, size: e.size })) seen.add(y * sc.w + x); } } touch(room);
    }
    // ใครได้ตีฉวยโอกาสเมื่อ e ก้าวจาก now ไป next
    function reapers(room, sc, e, now, next, foes) {
        const c = fight(room); if (!c.active || room.casual || c.res?.disengage || trait(e, 'nimble')) return [];
        return foes.filter(o => { if (!o.reach || c.reacted?.[o.id] || c.let?.[o.id] === e.id || !o.alive || helpless(o) || sc.tokens[o.id].hidden) return false; const b = body(room, sc, o); return Grid.dist(now, b) <= o.reach && Grid.dist(next, b) > o.reach && !Grid.sealed(sc, now, b); });
    }
    // ก่อนเดินจริง: เส้นทางนี้ใครจะได้ตีฉวยโอกาสบ้าง (บอกเฉพาะตัวที่มองเห็น)
    function risk(room, e, path) {
        const sc = scene(room), foes = others(room, sc, e).filter(o => hostile(o, e) && seenByParty(room, o.id)), hit = new Set();
        for (let i = 1; i < path.length; i++) for (const o of reapers(room, sc, e, { ...body(room, sc, e), x: path[i - 1][0], y: path[i - 1][1] }, { x: path[i][0], y: path[i][1], size: e.size }, foes)) hit.add(o.id);
        return [...hit];
    }
    // ใครเป็นคนตัดสินใจว่าจะตีไหม: ผู้เล่นเจ้าของตัว หรือ DM เมื่อคุมมอนสเตอร์เอง · ไม่มีคนอยู่หน้าจอ = ตีให้เลย
    function chooser(room, o, e) {
        if (e.pet || o.pet) return null; const on = online(room); if (o.type === 'player') return on.has(refOf(o.id).id) ? refOf(o.id).id : null;
        return !room.autoMon && !room.ai?.on && on.has(room.dm) ? room.dm : null;
    }
    const OA_MS = 20000;
    function settleOA(room, yes) {
        const c = room.combat, q = c.oa; if (!q) return; delete c.oa; const sc = scene(room), a = ent(room, q.by), e = ent(room, q.foe), turn = currentId(room) === q.foe; if (!e?.alive || !sc.tokens[q.foe]) return; let held = false;
        if (a?.alive && sc.tokens[q.by] && !helpless(a) && Grid.dist(body(room, sc, e), body(room, sc, a)) <= a.reach) {
            if (yes) held = reap(room, a, e); else { (c.let = c.let || {})[q.by] = q.foe; note(room, q.by, `🤚 ${a.name} ไม่ตีฉวยโอกาส ปล่อย ${e.name} ไป`); }
        }
        if (!e.alive) return; if (held && turn && c.res) c.res.moved = 999;
        if (q.again && turn) { c.res.acted = false; monsterTurn(room); return; }
        const spent = walk(room, e, held ? q.rest.slice(0, 1) : q.rest); if (q.cnt && turn && !held) c.res.moved += spent;
    }
    function reap(room, o, e) {
        const c = fight(room); (c.reacted = c.reacted || {})[o.id] = true; const hit = opportunity(room, o, e);
        if (!e.alive || !hit || o.type !== 'player' || !Rules.hasFeat(o.obj, 'sentinel')) return false; note(room, e.id, `🛑 ${o.name} ขวางไว้ ${e.name} เดินต่อไม่ได้`); return true;
    }
    function walk(room, e, path) {      // เดินทีละช่อง: โจมตีฉวยโอกาส กับดัก พื้นอันตราย และหยุดเมื่อเจอศัตรูใหม่
        const sc = scene(room), t = sc.tokens[e.id], c = fight(room), ox = px(t), oy = py(t); put(sc, t, t.x, t.y); let seg = [[ox, oy]], spent = 0;
        const flush = () => { if (seg.length > 1) fx(room, { k: 'move', id: e.id, path: seg }); seg = [[t.x, t.y]]; };
        const seen = !c.active && e.type === 'player' ? knownFoes(room, sc) : null;
        for (let i = 1; i < path.length; i++) {
            const [x, y] = path[i], next = { x, y, size: e.size }, now = body(room, sc, e), list = others(room, sc, e);
            const foes = list.filter(o => hostile(o, e));
            if (foes.some(o => Grid.dist(next, body(room, sc, o)) === 0)) { note(room, e.id, `❗ ${e.name} ชนกับบางอย่างที่มองไม่เห็น`, 'bad'); break; }
            let held = false; for (const o of reapers(room, sc, e, now, next, foes)) {
                const who = chooser(room, o, e); flush();
                if (who) { c.oa = { id: uid('o'), by: o.id, foe: e.id, who, until: Date.now() + OA_MS, rest: path.slice(i - 1), cnt: currentId(room) === e.id }; note(room, o.id, `⚡ ${o.name} มีจังหวะตีฉวยโอกาสใส่ ${e.name}`); return spent; }
                held = reap(room, o, e); if (!e.alive || held) break;
            }
            if (!e.alive || held) break;
            spent += Grid.stepOf(sc, x, y, e.size, gait(room, sc, e)); t.x = x; t.y = y; seg.push([x, y]); touch(room); vision(room);
            if (enter(room, sc, e, x, y, flush, seen)) break;
            // ใครรอจังหวะอยู่ ได้โจมตีทันทีที่ศัตรูเข้ามาในระยะ
            if (c.active && c.ready) for (const o of foes) { if (!c.ready[o.id] || c.reacted?.[o.id] || !o.alive || helpless(o)) continue; const info = attackInfo(room, o, e, o.range); if (info.err || info.dist > Math.max(1, o.range / FT)) continue; flush(); delete c.ready[o.id]; (c.reacted = c.reacted || {})[o.id] = true; opportunity(room, o, e, 'รอจังหวะ', o.range); if (!e.alive) break; }
            if (!e.alive) break;
        }
        // ห้ามหยุดทับเพื่อน: ถอยกลับถ้าถูกขัดจังหวะกลางตัวเพื่อน
        if (others(room, sc, e).some(o => Grid.dist(body(room, sc, e), body(room, sc, o)) === 0)) { flush(); place(room, sc, e.id, { x: t.x, y: t.y }); seg.push([t.x, t.y]); }
        flush(); if (e.alive) dragZones(room, sc, e); return spent;
    }
    function opportunity(room, a, b, label = 'ฉวยโอกาส', range = a.reach * FT) {
        const w = a.type === 'player' ? weaponProfile(a) : { bonus: a.obj.atk || 0, dmg: a.obj.dmg, using: 'การโจมตี', style: range > 10 ? 'arrow' : 'slash', dt: a.obj.dt };
        const info = attackInfo(room, a, b, range), r = d20(w.bonus, info.mode, a, 'atk'); let ok = r.d === 20 || (r.d !== 1 && r.total >= b.ac + info.cover); if (ok && r.d !== 20 && parry(room, a, b, r.total, b.ac + info.cover)) ok = false;
        let d = 0, res = {}; const to = spot(room, b), from = spot(room, a);
        if (ok) { res = hurt(room, b, Math.max(1, Math.floor(rollExpr(r.d === 20 ? House.critDice(room, w.dmg) : w.dmg).total * feeble(a))), r.d === 20, w.dt); d = res.dealt; for (const x of extraDice(a, w)) if (b.alive) { const q = hurt(room, b, rollAny(x.d).total, false, x.t); d += q.dealt; res.down = q.down; } thorns(room, a, b, range); }
        sys(room, label === 'ฉวยโอกาส' ? `⚡ ${a.name} โจมตีฉวยโอกาสใส่ ${b.name} ขณะถอยหนี: ทอยได้ ${r.total} ${ok ? `โดน ${d} ดาเมจ` : 'พลาด'}` : `⚡ ${a.name} ${label === 'สวนจังหวะพลาด' ? 'ฉวยจังหวะสวน' : 'รอจังหวะอยู่แล้ว โจมตี'} ${b.name}: ทอยได้ ${r.total} ${ok ? `โดน ${d} ดาเมจ` : 'พลาด'}`, 'bad');
        fx(room, { k: 'hit', id: b.id, by: a.id, from, to, style: w.style, ok, dmg: d, crit: ok && r.d === 20, down: res.down, label }); return ok;
    }

    // ---------------------------------------------------------------- attack rules
    function weaponProfile(e, name) {
        const ch = e.obj, prof = 2 + Math.floor((levelFromXp(ch.xp) - 1) / 4), w = e.weapon && (!name || name === e.weapon.name) ? e.weapon : null, range = w ? Spells.weaponRange(w) : 5;
        const ab = range > 10 ? mod(ch.stats.DEX) : Math.max(mod(ch.stats.STR), mod(ch.stats.DEX));
        const plus = ab + (w?.hit || 0) + (Rules.hasFeat(ch, 'savage') ? 2 : 0) + (has(e, /Raging/) ? 2 : 0), base = w?.damage || (ch.classKey === 'monk' ? '1d6' : '1d4');
        return { using: w ? w.name : 'มือเปล่า', bonus: prof + ab + (w?.hit || 0), base, ab: plus, dmg: base + signed(plus), range, style: w ? Spells.weaponFx(w) : 'slash', dt: Rules.typeOfWeapon(w), xd: w?.xd || '', xt: w?.xt || '' };
    }
    const castStat = (ch) => { const c = CLASSES.find(x => x.k === ch.classKey); return c?.cast || (c && c.k !== 'custom' ? c.main : ['INT', 'WIS', 'CHA'].sort((a, b) => ch.stats[b] - ch.stats[a])[0]); };
    function castProfile(e) {
        if (e.type === 'monster') return { bonus: e.obj.atk || 0, dc: e.obj.dc || 8 + (e.obj.atk || 0), ab: 0, lvl: 20 };
        const ch = e.obj, lvl = levelFromXp(ch.xp), prof = 2 + Math.floor((lvl - 1) / 4), ab = mod(ch.stats[castStat(ch)]);
        return { bonus: prof + ab, dc: 8 + prof + ab, ab, lvl };
    }
    // who = คนที่ทอย ใช้คิดสถานะที่บวกลบทุกการทอย: ได้รับพร ถูกสาป เหนื่อยล้า และโชคของฮาล์ฟลิ่ง
    function d20(bonus, mode, who, key) {      // key = 'atk' หรือ 'sv' ใช้คิดผลต่อเนื่องที่บวกลบการทอยแบบนั้น
        const blessed = who && has(who, /Blessed/), cursed = who && has(who, /Cursed/), luck = who?.type === 'player' && who.obj.raceKey === 'halfling'; if (who) bonus -= 2 * Rules.exhaustion(who.statuses); const more = who && key ? Rules.mods(who.obj).map(m => m[key]).filter(Boolean) : []; for (const v of more) if (typeof v === 'number') bonus += v;
        const first = rand(20), again = luck && first === 1 ? rand(20) : 0, a = again || first, rolls = [{ s: 20, v: a }]; let d = a; if (again) rolls.push({ s: 20, v: 1, dropped: true });
        if (mode === 'ADV' || mode === 'DIS') { const b = rand(20); d = mode === 'ADV' ? Math.max(a, b) : Math.min(a, b); rolls[0].v = d; rolls.push({ s: 20, v: d === a ? b : a, dropped: true }); }
        let total = d + bonus; if (blessed) { const v = rand(4); rolls.push({ s: 4, v }); total += v; } if (cursed) { const v = rand(4); rolls.push({ s: 4, v, neg: true }); total -= v; }
        for (const x of more) if (typeof x === 'string') { const neg = x[0] === '-', v = rollExpr(neg ? x.slice(1) : x).total; rolls.push({ s: +(/d(\d+)/.exec(x)?.[1] || 4), v, ...(neg ? { neg } : {}) }); total += neg ? -v : v; }
        return { d, total, rolls, mod: bonus };
    }
    // ระยะ ที่กำบัง ได้เปรียบ/เสียเปรียบ -> { err, mode, why[], cover, dist }
    function attackInfo(room, a, b, rangeFt, o = {}) {
        const sc = scene(room), A = body(room, sc, a), B = body(room, sc, b), why = []; let adv = 0, dis = 0, cov = 0, dist = null;
        const melee = rangeFt <= 10, sharp = a.type === 'player' && Rules.hasFeat(a.obj, 'sharp');
        if (A && B) {
            dist = Grid.dist(A, B);
        }
        if (dist !== null && !room.casual) {      // โหมดสบาย ๆ ไม่คิดระยะและที่กำบัง
            const max = Math.max(1, rangeFt / FT), long = melee || o.spell ? max : max * 3;
            if (dist > long) return { err: `ไกลเกินไป (${dist * FT} ฟุต ระยะของท่านี้ ${rangeFt} ฟุต)${melee ? ' เดินเข้าไปใกล้ก่อน' : ''}` };
            const bodies = cellsOf(room, sc, others(room, sc, a).filter(x => x.id !== b.id)), cv = Grid.cover(sc, A, B, melee ? null : bodies);
            if ((cv.total && dist > 1) || Grid.sealed(sc, A, B)) return { err: 'มีสิ่งกีดขวางบังมิด มองไม่เห็นเป้าหมาย' };
            if (cv.ac && !cv.total && !sharp && !(melee && dist <= 1)) { cov = cv.ac; why.push(`${cv.n} AC +${cv.ac}`); }
            if (dist > max && !sharp) { dis++; why.push('เกินระยะปกติ'); }
            if (!melee && others(room, sc, a).some(x => hostile(x, a) && !helpless(x) && Grid.dist(A, body(room, sc, x)) <= 1)) { dis++; why.push('ยิงขณะมีศัตรูประชิด'); }
        }
        const near = dist === null ? melee : dist <= 1, sky = dist !== null && !room.casual && House.blur(sc, melee, o.spell, dist); if (sky) { dis++; why.push(sky); }
        if (melee && !room.casual && House.flanked(room, sc, a, b, A, B)) { cov -= 2; why.push('โอบสองข้าง +2'); } if (fight(room).vex?.[a.id] === b.id) { adv++; why.push('จับทางได้แล้ว'); }
        if (has(b, /Restrained|Stunned|Paralyzed|Petrified|Blinded|Unconscious|หมดสติ/)) { adv++; why.push('เป้าหมายป้องกันตัวไม่ได้'); }
        if (has(b, /Prone/)) { if (near) { adv++; why.push('เป้าหมายล้มอยู่'); } else { dis++; why.push('เป้าหมายหมอบอยู่'); } }
        if (has(b, /Invisible|Hidden/)) { dis++; why.push(has(b, /Hidden/) ? 'เป้าหมายซ่อนตัวอยู่' : 'เป้าหมายล่องหน'); }
        if (has(a, /Invisible|Hidden/)) { adv++; why.push(has(a, /Hidden/) ? 'โจมตีจากที่ซ่อน' : 'ผู้โจมตีล่องหน'); }
        if (has(b, /Glowing/)) { adv++; why.push('เป้าหมายเรืองแสง'); } if (fight(room).helped?.[a.id]) { adv++; why.push('เพื่อนช่วยเปิดทาง'); }
        if (has(a, /Poisoned|Blinded|Restrained|Prone|Frightened|Charmed|Rattled/)) { dis++; why.push('ผู้โจมตีติดสถานะ'); }
        if (a.type === 'monster' && a.obj.tr) {
            if (trait(a, 'pack') && B && others(room, sc, a).some(x => x.type === a.type && !x.ally && !helpless(x) && Grid.dist(B, body(room, sc, x)) <= 1)) { adv++; why.push('รุมกัด'); }
            if (trait(a, 'ambush') && fight(room).active && room.combat.round === 1) { adv++; why.push('ซุ่มโจมตี'); } if (trait(a, 'blood') && b.hp < b.maxHp) { adv++; why.push('ได้กลิ่นเลือด'); }
            if (trait(a, 'shade')) { if (sc.light === 'dark') { adv++; why.push('กลืนกับเงา'); } else { dis++; why.push('แสงจ้าเกินไป'); } }
        }
        if (Rules.any(a.obj, 'adv')) { adv++; why.push('มีผลเสริม'); } if (Rules.any(b.obj, 'guard')) { dis++; why.push('เป้าหมายมีสิ่งป้องกัน'); }
        if (sc && dist > 1 && (inFog(room, sc, a) || inFog(room, sc, b))) { dis++; why.push('มองผ่านหมอกไม่ชัด'); }
        if (fight(room).dodge?.[b.id] && b.alive) { dis++; why.push('เป้าหมายตั้งท่าหลบ'); }
        return { mode: adv && !dis ? 'ADV' : dis && !adv ? 'DIS' : 'NORMAL', why, cover: cov, dist, near };
    }
    function rollLog(room, u, e, r, o) {
        const isDM = room.dm === u.key;
        const l = addLog(room, { kind: 'roll', by: u.key, name: e.name, icon: e.type === 'monster' ? e.obj.icon : undefined, isDM, secret: false, mode: 'NORMAL', nat20: false, nat1: false, ...r, ...o });
        if (!o.quiet) emitRoll(room, l); return l;
    }
    function rollHit(room, u, quiet) {
        const a = room.action, A = ent(room, idOf(a.actor)), B = ent(room, idOf(a.target)); if (!A || !B) { room.action = null; return; }
        const r = d20(a.bonus, a.mode, A, 'atk'); let ok = r.d === 20 || (r.d !== 1 && r.total >= a.dc); const saved = ok && r.d !== 20 && parry(room, A, B, r.total, a.dc); if (saved) ok = false; delete room.combat.helped?.[A.id]; if (room.combat.vex?.[A.id] === B.id) delete room.combat.vex[A.id]; dropStatus(A.obj, /Hidden/);
        const crit = ok && (r.d >= (A.type === 'player' && Rules.hasFeat(A.obj, 'keen') ? 19 : 20) || (a.near && has(B, /Paralyzed|Unconscious|หมดสติ/)));
        a.hit = { d: r.d, total: r.total, ok, nat20: r.d === 20, nat1: r.d === 1, crit }; a.stage = ok ? 'roll_dmg' : 'done'; if (crit) a.dmg = House.critDice(room, a.dmg); if (A.type === 'player' && (r.d === 20 || r.d === 1)) moment(room, A.key, String(r.d));
        rollLog(room, u, A, { rolls: r.rolls, mod: r.mod, total: r.total, sides: 20 }, { label: '1d20' + signed(a.bonus), mode: a.mode, nat20: r.d === 20, nat1: r.d === 1, dc: a.dc,
            reason: `โจมตี ${B.name} ด้วย ${a.using} · ต้องได้ ${a.dc}+${a.why?.length ? ` (${a.why.join(', ')})` : ''}`, note: ok ? (r.d === 20 ? 'โดนแน่นอน ดาเมจสองเท่า!' : crit ? 'โดนจุดตาย ดาเมจสองเท่า!' : 'โดน!') : saved ? `${saved} กันไว้ได้` : r.d === 1 ? 'พลาดแน่นอน' : 'พลาด ไม่โดน' });
        const from = spot(room, A), to = spot(room, B); if (sceneToken(room, A)) delete scene(room).tokens[A.id].hidden;
        if (!ok && from && to) fx(room, { k: 'hit', dice: !quiet, id: B.id, by: A.id, from, to, style: a.style, ok: false }); if (!ok) House.mastery(room, A, B, a); if (r.d === 1) House.fumble(room, A, B, a.near);
    }
    const sceneToken = (room, e) => scene(room)?.tokens[e.id];
    function rollDmg(room, u, quiet) {
        const a = room.action, A = ent(room, idOf(a.actor)), B = ent(room, idOf(a.target)); if (!A || !B) { room.action = null; return; }
        const r = rollExpr(a.dmg), from = spot(room, A), to = spot(room, B), raw = a.spell && A.type === 'player' && Rules.hasFeat(A.obj, 'pierce'), big = A.type === 'player' && A.obj.raceKey === 'goblin' && B.size > 1 ? 2 + Math.floor((lvOf(A) - 1) / 4) : 0;
        const weak = feeble(A), res = hurt(room, B, Math.max(1, Math.floor((r.total + big) * weak)), a.hit?.crit, a.dt, { raw }), said = [weak < 1 ? 'แรงเหลือครึ่งเดียว' : '', res.note], xs = extraDice(A, a); let total = res.dealt;
        for (const e1 of xs) if (B.alive) { const x = rollAny(a.hit?.crit ? House.critDice(room, e1.d) : e1.d), q = hurt(room, B, x.total, false, e1.t, { raw }); total += q.dealt; res.after = q.after; res.down = q.down; r.rolls.push(...x.rolls); said.push(q.note); }
        a.dmgResult = { total, before: res.before, after: res.after, note: said.filter(Boolean).join(', ') }; a.stage = 'done';
        const showHp = B.type === 'player' || B.obj.revealHp;
        rollLog(room, u, A, { rolls: r.rolls, mod: r.mod, total, sides: r.sides }, { label: a.dmg + xs.map(x => '+' + x.d).join(''), reason: `ดาเมจใส่ ${B.name}`, note: [a.dmgResult.note, showHp ? `HP ${res.before} → ${res.after}` : ''].filter(Boolean).join(' · '), quiet });
        if (from && to) fx(room, { k: 'hit', dice: !quiet, id: B.id, by: A.id, from, to, style: a.style, ok: true, dmg: total, crit: a.hit?.crit, down: res.down });
        const sp = a.spell;
        if (sp && B.alive) { if (sp.status && addStatus(B, sp.status, sp.rounds, sp.mod) === false) sys(room, `🛡️ ${B.name} ไม่ติด ${sp.status}`); else if (sp.conc) startConc(room, A, sp, [B]); if (from) shove(room, B, from, sp.push); }
        if (sp?.drain) { const n = heal(room, A, Math.floor(total / 2)); sys(room, `🩸 ${A.name} ดูดพลังชีวิต +${n} HP`, 'good'); }
        if (A.type === 'monster' && A.obj.on && !sp) afterHit(room, A, B, total, from); thorns(room, A, B, a.near ? 5 : 60); payback(room, A, B); House.mastery(room, A, B, a);
        if (A.type === 'player' && res.down && a.weapon && Rules.hasFeat(A.obj, 'cleave') && room.combat.res && !room.combat.res.cleaved) { room.combat.res.cleaved = true; room.combat.res.left = (room.combat.res.left || 0) + 1; sys(room, `🗡️ ${A.name} ฟันต่อเนื่อง โจมตีได้อีกหนึ่งครั้ง`, 'good'); }
    }
    // ผลที่ตามมาเมื่อมอนสเตอร์ตีโดน: พิษ ดูดเลือด จับ ล้ม
    function afterHit(room, A, B, total, from) {
        const o = A.obj.on, lines = []; if (o.drain && total) { const n = heal(room, A, Math.floor(total / 2)); if (n) lines.push(`${A.name} ดูดเลือด +${n} HP`); } if (!B.alive) return lines.length && addLog(room, { kind: 'loot', text: `🩸 ${A.name}`, lines });
        const dc = o.dc || 8 + (A.obj.atk || 0), sv = o.save ? savingThrow(B, o.save, dc, { type: o.dt, room }) : { ok: false };
        if (o.save) lines.push(`${B.name} ทอย ${o.save} ได้ ${sv.total} ต้องได้ ${dc} ${sv.ok ? 'ผ่าน' : 'ไม่ผ่าน'}`);
        if (o.dmg && (!sv.ok || o.half)) { const r = rollExpr(o.dmg), q = hurt(room, B, sv.ok ? Math.floor(r.total / 2) : r.total, false, o.dt), p = spot(room, B); lines.push(`โดน${Rules.TYPES[o.dt] || 'เพิ่ม'}อีก ${q.dealt}${q.note ? ` (${q.note})` : ''}`); if (p && q.dealt) fx(room, { k: 'burst', id: B.id, ...p, style: o.dt === 'acid' ? 'poison' : Rules.TYPES[o.dt] && !Rules.BODY.includes(o.dt) ? o.dt === 'psychic' ? 'arcane' : o.dt : 'slash', dmg: q.dealt }); }
        if (!sv.ok && B.alive) { if (o.status && addStatus(B, o.status, o.rounds) !== false) { lines.push(`ติด ${o.status}`); if (o.save && o.re) (B.obj.esc = B.obj.esc || {})[o.status] = { stat: o.save, dc }; } if (o.push && from) shove(room, B, from, o.push); }
        if (lines.length) addLog(room, { kind: 'loot', text: `☠️ ${o.n || 'ผลจากการโจมตี'}`, lines });
    }

    // ---------------------------------------------------------------- spells
    // ช่องที่มีเฉพาะบางท่า ใส่เมื่อมีค่าเท่านั้น ข้อมูลจะได้ไม่บวม
    function extras(d) {
        const o = {}, dice = (v) => /^\d{1,3}$/.test(v) ? String(v) : validExpr(v) || ''; for (const k of ['quick', 'again', 'slow', 'fog', 'solid', 'follow', 'foes', 'aid']) if (d[k]) o[k] = true;
        const mod1 = Rules.cleanMod(d.mod); if (mod1) o.mod = mod1; if (d.ask) o.ask = str(d.ask, 160); if (d.count > 1) o.count = int(d.count, 1, 8, 1);
        if (d.kind === 'react') { o.when = ['hit', 'dmg', 'hurt', 'cast', 'ally'].includes(d.when) ? d.when : 'hit'; o.ac = int(d.ac, 0, 10, 0); if (d.cut) o.cut = d.cut === 'half' ? 'half' : dice(d.cut); const t = (Array.isArray(d.types) ? d.types : []).filter(x => Rules.TYPES[x]); if (t.length) o.types = t; }
        if (d.kind === 'summon' && d.pet && typeof d.pet === 'object') { const q = d.pet; o.pet = { n: str(q.n, 40) || 'ผู้ช่วย', icon: str(q.icon, 32) || 'wolf-head', hp: int(q.hp, 1, 999, 10), ac: int(q.ac, 1, 30, 12), dmg: validExpr(q.dmg) || '1d6', dt: Rules.TYPES[q.dt] ? q.dt : 'slash', size: int(q.size, 1, 4, 1), speed: int(q.speed, 0, 120, 30), range: int(q.range, 5, 300, 5), multi: int(q.multi, 1, 4, 1), ...(q.on ? { on: q.on } : {}), ...(Array.isArray(q.tr) ? { tr: q.tr } : {}) }; }
        return o;
    }
    function cleanSpell(d = {}) {
        const dice = str(d.dmg, 30).replace(/\s+/g, '').replace(/w/g, 'W');
        return { n: str(d.n, 40) || 'คาถา', en: str(d.en, 40), icon: str(d.icon, 32) || 'sparkles', classes: (Array.isArray(d.classes) ? d.classes : []).map(c => str(c, 20)).filter(Boolean).slice(0, 40),
            lvl: int(d.lvl, 1, 20, 1), cost: int(d.cost, 0, 999, 0), kind: Spells.KINDS[d.kind] ? d.kind : 'free', range: d.range === 'W' ? 'W' : int(d.range, 0, 500, 60),
            shape: Spells.SHAPES[d.shape] !== undefined ? d.shape : '', size: int(d.size, 0, 100, 0), dmg: dice && validExpr(dice.replace(/W/g, '1d4')) ? dice : '', save: S.STATS.includes(d.save) ? d.save : d.kind === 'save' ? 'DEX' : '', half: !!d.half,
            status: str(d.status, 40), rounds: int(d.rounds, 0, 100, 0), push: int(d.push, 0, 6, 0), drain: !!d.drain, fx: Spells.FX[d.fx] ? d.fx : 'arcane', desc: str(d.desc, 400),
            dt: Rules.TYPES[d.dt] ? d.dt : '', conc: !!d.conc, re: !!d.re, up: validExpr(d.up) || '', temp: !!d.temp, cure: !!d.cure, ...extras(d) };
    }
    // ศัตรูกำลังออกท่าพิเศษ: ผู้เล่นที่เปิดคาถาขัดไว้ลองขัดให้เอง
    function broken(room, e, sp) {
        const sc = scene(room), E = body(room, sc, e); for (const x of others(room, sc, e)) { const q = armed(room, x, 'cast').find(s => room.casual || !E || Grid.dist(E, body(room, sc, x)) * FT <= Math.max(FT, s.range)); if (!q) continue;
            const pr = castProfile(x), sv = q.save ? savingThrow(e, q.save, pr.dc, { room }) : { ok: false }; useReact(room, x, q, sv.ok ? `${e.name} ฝืนใช้ ${sp.n} ต่อได้` : `${sp.n} ของ ${e.name} ถูกขัด ไม่มีผล`); if (!sv.ok) return true; } return false;
    }
    function cast(room, u, e, sp, p) {      // -> error string | null
        const sc = scene(room), pr = castProfile(e), A = body(room, sc, e), from = spot(room, e), isP = e.type === 'player';
        if (!A) return 'ตัวละครยังไม่ได้อยู่บนแมพ'; if (sp.kind === 'free') return 'ท่านี้ให้ DM ตัดสิน';
        if (pr.lvl < sp.lvl) return `ต้องเลเวล ${sp.lvl} ก่อนถึงจะใช้ ${sp.n} ได้`;
        const echo = sp.again && e.obj.echo?.[sp.id], cost = echo ? 0 : sp.cost; if (isP && e.obj.sp < cost) return `SP ไม่พอ (ต้องใช้ ${cost})`;
        const wp = isP ? weaponProfile(e) : { base: e.obj.dmg, ab: 0, range: e.range, style: 'slash', bonus: pr.bonus }, usesW = /W/.test(sp.dmg) || sp.range === 'W';
        const range = sp.range === 'W' ? wp.range : sp.range, up = echo ? echo.up || 0 : isP && sp.up ? int(p.up, 0, Math.ceil(pr.lvl / 2), 0) : 0; if (up && !echo && e.obj.sp < cost + up) return `SP ไม่พอ (ต้องใช้ ${cost + up})`;
        const grown = isP && !sp.cost && !usesW && !sp.once ? Rules.timesDice(sp.dmg, Rules.cantripDice(pr.lvl)) : sp.dmg, dice = grown.replace(/W/g, wp.base) + (/W/.test(sp.dmg) ? signed(wp.ab) : '') + (up ? '+' + Rules.timesDice(sp.up, up) : '');
        const dt = sp.dt || (usesW && sp.fx === 'slash' ? wp.dt : Rules.typeOfFx(sp.fx)), raw = isP && Rules.hasFeat(e.obj, 'pierce'), strike1 = usesW && sp.kind === 'attack';
        const cells = Math.max(1, Math.round(sp.size / FT)), aim = { x: int(p.x, 0, sc.w - 1, 0), y: int(p.y, 0, sc.h - 1, 0) };
        const c0 = fight(room), until = c0.active ? c0.round + (sp.rounds || 10) : null, status = sp.status || (sp.mod ? sp.n : '');
        // -> true = โดนขัดกลางคัน ท่านี้หายไปเปล่า ๆ
        const pay = () => { if (isP) { if (!echo) e.obj.sp -= cost + up; if (sp.again && !echo) (e.obj.echo = e.obj.echo || {})[sp.id] = { until, rounds: sp.rounds, up }; if (sp.once) e.obj.cards = e.obj.cards.filter(c => c.id !== sp.id); } else if (sp.rc) (e.obj.cd = e.obj.cd || {})[sp.id] = sp.rc; const res = fight(room).active && room.combat.res; if (res) { if (sp.quick && isP) res.quick = true; else if (strike1 && isP) spendStrike(e, res); else { res.acted = true; res.left = 0; } } if (sc.tokens[e.id]) delete sc.tokens[e.id].hidden; if (sp.kind !== 'attack') dropStatus(e.obj, /Hidden/); return !isP && side(e) === 'M' && broken(room, e, sp); };
        const canSee = (x, y) => !isP || !sc.fog || vision(room)[y * sc.w + x] === 1;
        const far = (x, y) => !room.casual && Grid.dist(A, { x, y }) * FT > range;

        if (sp.kind === 'teleport') {
            if (far(aim.x, aim.y)) return `ไกลเกินไป (ระยะ ${range} ฟุต)`; if (!canSee(aim.x, aim.y)) return 'ต้องเลือกช่องที่มองเห็น';
            if (!Grid.canStand(sc, aim.x, aim.y, e.size, cellsOf(room, sc, others(room, sc, e)))) return 'ยืนช่องนั้นไม่ได้';
            if (pay()) return null; put(sc, sc.tokens[e.id], aim.x, aim.y); touch(room); vision(room);
            fx(room, { k: 'teleport', id: e.id, x: aim.x, y: aim.y, from, to: spot(room, e) }); sys(room, `${gl(sp.icon)}${e.name} ใช้ ${sp.n}`, 'gold'); enterZones(room, sc, e); dragZones(room, sc, e); return null;
        }
        const seen = (at) => far(at.x, at.y) ? `ไกลเกินไป (ระยะ ${range} ฟุต)` : !canSee(at.x, at.y) || !Grid.inside(sc, at.x, at.y) || Grid.opaque(sc, at.x, at.y) ? 'ต้องเลือกช่องที่มองเห็น' : !room.casual && (Grid.sealed(sc, A, at) || (Grid.cover(sc, A, at).total && Grid.dist(A, at) > 1)) ? 'มีกำแพงบัง' : null;
        if (sp.kind === 'summon') {
            if (!sp.pet) return 'ท่านี้ยังไม่ได้ตั้งค่าผู้ช่วย'; const at = range ? aim : { x: A.x, y: A.y }, er = range ? seen(at) : null; if (er) return er; if (pay()) return null;
            for (const m of room.monsters.filter(m => m.owner === e.id && (m.sid === sp.id || (room.casual && m.conc && sp.conc)))) unsummon(room, m.id, true);
            const grow = 1 + Math.max(0, Math.min(20, pr.lvl) - sp.lvl) * .08, ids = [], q = sp.pet, art = /^art:/.test(q.icon);
            for (let i = 0; i < Math.min(8, sp.count || 1); i++) { const m = S.spawnMonster(room, { ...q, name: q.n, icon: art ? 'wolf-head' : q.icon, look: art ? { img: q.icon, style: 'stand', scale: 1 } : null, hp: Math.round(q.hp * grow), atk: pr.bonus, ally: true }, at, sc); Object.assign(m, { owner: e.id, sid: sp.id, conc: !!sp.conc, until, rounds: sp.rounds || 10, revealHp: true }); ids.push(m.id); const p1 = spot(room, ent(room, 'm:' + m.id)); if (p1) fx(room, { k: 'buff', id: 'm:' + m.id, ...p1, text: q.n }); }
            startConc(room, e, sp, [], { pets: ids }); sys(room, `${gl(sp.icon)}${e.name} ใช้ ${sp.n} เรียก ${q.n}${ids.length > 1 ? ` ${ids.length} ตัว` : ''}มาช่วย เล่นเองต่อจากตาของ ${e.name}`, 'gold'); return null;
        }
        if (sp.kind === 'zone') {
            if (!sp.shape) return 'ท่านี้ยังไม่ได้ตั้งรูปทรงของพื้นที่'; const er = sp.shape === 'circle' ? seen(aim) : null; if (er) return er; let area = Grid.area(sc, { shape: sp.shape, size: cells }, A, aim); if (sp.shape === 'self') area = area.concat(Grid.footprint(A)); if (!area.length) return 'ตรงนั้นไม่มีที่ว่าง'; if (pay()) return null;
            for (const z of zonesOf(sc).filter(z => z.by === e.id && (z.sid === sp.id || (room.casual && z.conc && sp.conc)))) endZone(room, sc, z, true);
            const z = { id: uid('z'), sid: sp.id, n: sp.n, icon: sp.icon, fx: sp.fx, by: e.id, side: side(e), size: cells, cells: sp.follow ? [] : area, dmg: dice, dt, save: sp.save, half: sp.half, dc: pr.dc, status, mod: sp.mod, conc: !!sp.conc, until, rounds: sp.rounds || 10 }; for (const k of ['slow', 'fog', 'follow', 'foes', 'aid', 'solid']) if (sp[k]) z[k] = true;
            if (sp.solid) { const busy = cellsOf(room, sc, Object.keys(sc.tokens).map(id => ent(room, id)).filter(Boolean)), a = [...sc.cells]; z.cells = area.filter(([x, y]) => !busy.has(y * sc.w + x) && Grid.canStand(sc, x, y, 1)); z.old = {}; for (const [x, y] of z.cells) { const i = y * sc.w + x; z.old[i] = a[i]; a[i] = '#'; } sc.cells = a.join(''); }
            (sc.zones = zonesOf(sc)).push(z); touch(room); vision(room); startConc(room, e, sp, [], { zone: z.id }); sys(room, `${gl(sp.icon)}${e.name} ใช้ ${sp.n}`, 'gold'); fx(room, { k: 'aoe', shape: sp.shape, cells: area, style: sp.aid ? 'heal' : sp.fx, from, aim: sp.shape === 'circle' ? aim : from, hits: [] }); wakeZone(room, sc, z); return null;
        }
        const target = p.target && sc.tokens[p.target] ? ent(room, p.target) : null;
        if (sp.kind === 'attack') {
            if (!target || (side(e) === 'P' ? side(target) === 'P' : target.type === 'monster' && !target.ally)) return 'เลือกศัตรูเป็นเป้าหมาย';
            if (!target.alive && target.type === 'monster') return 'เป้าหมายล้มไปแล้ว';
            const info = attackInfo(room, e, target, range, { spell: !usesW }); if (info.err) return info.err;
            if (pay()) return null; if (!echo) startConc(room, e, sp, []); room.action = { id: uid('a'), actor: refOf(e.id), target: refOf(target.id), using: sp.n, bonus: usesW ? wp.bonus : pr.bonus, dc: target.ac + info.cover, dmg: dice || '1d4', mode: info.mode, why: info.why, near: info.near,
                style: usesW && sp.fx === 'slash' ? wp.style : sp.fx, dt, xd: usesW ? wp.xd : '', xt: wp.xt, weapon: usesW, spell: { id: sp.id, n: sp.n, status, rounds: sp.rounds, mod: sp.mod, push: sp.push, drain: sp.drain, conc: sp.conc && !sp.again }, stage: 'roll_hit', hit: null, dmgResult: null };
            sys(room, `${gl(sp.icon)}${e.name} ใช้ ${sp.n} ใส่ ${target.name}`, 'gold'); return null;
        }
        // เป้าหมายเป็นพื้นที่หรือตัวเดียว
        let list, area = null; const friendly = sp.kind === 'heal' || sp.kind === 'buff';
        if (sp.shape) {
            if (sp.shape === 'circle') { if (far(aim.x, aim.y)) return `ไกลเกินไป (ระยะ ${range} ฟุต)`; if (!canSee(aim.x, aim.y) || !Grid.inside(sc, aim.x, aim.y) || Grid.opaque(sc, aim.x, aim.y)) return 'ต้องเลือกช่องที่มองเห็น'; if (!room.casual && (Grid.sealed(sc, A, aim) || (Grid.cover(sc, A, aim).total && Grid.dist(A, aim) > 1))) return 'มีกำแพงบัง'; }
            area = Grid.area(sc, { shape: sp.shape, size: cells }, A, aim); if (friendly) for (const c of Grid.footprint(A)) if (!area.some(([x, y]) => x === c[0] && y === c[1]) && (sp.shape === 'self' || Grid.dist(A, aim) <= cells)) area.push(c);
            const set = new Set(area.map(([x, y]) => y * sc.w + x));
            list = Object.keys(sc.tokens).map(id => ent(room, id)).filter(x => x && (x.alive || x.type === 'player') && Grid.footprint(body(room, sc, x)).some(([x0, y0]) => set.has(y0 * sc.w + x0)));
            if (friendly) list = list.filter(x => pal(e, x)); else if (sp.shape === 'self') list = list.filter(x => hostile(x, e));
        } else {
            const tg = range === 0 ? e : target; if (!tg) return 'เลือกเป้าหมายก่อน';
            if (friendly ? !pal(e, tg) : side(e) === 'P' ? side(tg) === 'P' : tg.type === 'monster' && !tg.ally) return friendly ? 'คาถานี้ใช้กับเพื่อน' : 'คาถานี้ใช้กับศัตรู';
            if (!friendly && !tg.alive && tg.type === 'monster') return 'เป้าหมายล้มไปแล้ว';
            if (tg.id !== e.id && !room.casual) { const b = body(room, sc, tg); if (Grid.dist(A, b) * FT > range) return `ไกลเกินไป (ระยะ ${range} ฟุต)`; if (Grid.sealed(sc, A, b) || (Grid.dist(A, b) > 1 && Grid.cover(sc, A, b).total)) return 'มีสิ่งกีดขวางบังมิด'; }
            list = [tg];
        }
        if (pay()) return null; const to = area ? (sp.shape === 'circle' ? aim : from) : spot(room, list[0]);
        if (sp.kind === 'heal') {
            sys(room, `${gl(sp.icon)}${e.name} ใช้ ${sp.n}`, 'gold'); const r = rollExpr(dice || '1d4'), amt = Math.max(1, r.total + pr.ab + (isP && Rules.hasFeat(e.obj, 'medic') ? 2 + Math.floor((pr.lvl - 1) / 4) : 0));
            if (sp.temp) { for (const x of list) { x.obj.thp = Math.max(x.obj.thp || 0, amt); fx(room, { k: 'buff', id: x.id, ...spot(room, x), text: `เกราะ +${amt}` }); } rollLog(room, u, e, { rolls: r.rolls, mod: r.mod + pr.ab, total: amt, sides: r.sides }, { label: dice + signed(pr.ab), reason: sp.n, note: `${list.map(x => x.name).join(', ')} ได้ HP ชั่วคราว ${amt}`, quiet: true }); return null; }
            if (area) fx(room, { k: 'aoe', shape: sp.shape, cells: area, style: 'heal', from, aim: to, hits: [] });
            if (sp.cure) for (const x of list) dropStatus(x.obj, /Poisoned|Blinded|Paralyzed|Cursed|Deafened|Diseased/); const got = list.map(x => `${x.name} +${heal(room, x, amt)} HP${sp.cure ? ' และหายจากพิษกับคำสาป' : ''}`);
            rollLog(room, u, e, { rolls: r.rolls, mod: r.mod + pr.ab, total: amt, sides: r.sides }, { label: dice + signed(pr.ab), reason: sp.n, note: got.join(' · ') || 'ไม่มีใครอยู่ในวง', quiet: true }); return null;
        }
        if (sp.kind === 'buff') {
            if (!echo) startConc(room, e, { ...sp, status }, list); for (const x of list) { addStatus(x, status, sp.rounds, sp.mod); fx(room, { k: 'buff', id: x.id, ...spot(room, x), text: status.replace(/\s*\(.*/, '') }); }
            sys(room, `${gl(sp.icon)}${e.name} ใช้ ${sp.n} · ${list.map(x => x.name).join(', ')}`, 'good'); return null;
        }
        const r = dice ? rollExpr(dice) : null, hits = [], lines = [], pushed = [], stuck = [];
        for (const x of list) {
            const sv = sp.kind === 'save' ? savingThrow(x, sp.save, pr.dc, { magic: true, type: dt, room }) : null; let d = r ? Math.max(0, r.total) : 0; if (sv?.ok) d = sp.half ? Math.floor(d / 2) : 0;
            const pt = spot(room, x), res = d ? hurt(room, x, d, false, dt, { raw }) : {}, free = !sv?.ok && x.alive && status && addStatus(x, status, sp.rounds, sp.mod) === false; if (d) d = res.dealt; hits.push({ id: x.id, ...pt, dmg: d, saved: !!sv?.ok, down: res.down });
            if (!sv?.ok && x.alive) { if (status && !free) { stuck.push(x); if (sp.re && sv) (x.obj.esc = x.obj.esc || {})[status] = { stat: sp.save, dc: pr.dc }; } if (sp.push) pushed.push(x); }
            lines.push(`${x.name}: ${sv ? `ทอย ${sp.save} ได้ ${sv.total} ${sv.ok ? 'ผ่าน' : 'ไม่ผ่าน'} · ` : ''}${r ? `${d} ดาเมจ` : sv?.ok ? 'ไม่เป็นไร' : free ? `ไม่ติด ${status}` : status}${res.note ? ` (${res.note})` : ''}`);
        }
        if (!echo && (stuck.length || sp.again)) startConc(room, e, { ...sp, status }, stuck);
        if (r) rollLog(room, u, e, { rolls: r.rolls, mod: r.mod, total: r.total, sides: r.sides }, { label: dice, reason: `${sp.n}${sp.kind === 'save' ? ` · ต้องทอย ${sp.save} ให้ได้ ${pr.dc}+` : ''}`, note: '' });
        addLog(room, { kind: 'loot', text: `${gl(sp.icon)}${e.name} ใช้ ${sp.n}`, lines: lines.length ? lines : ['ไม่โดนใครเลย'] });
        if (area) fx(room, { k: 'aoe', dice: !!r, shape: sp.shape, cells: area, style: sp.fx, from, aim: to, hits });
        else fx(room, { k: 'hit', dice: !!r, id: list[0].id, by: e.id, from, to, style: sp.fx, ok: true, saved: hits[0].saved, dmg: hits[0].dmg, down: hits[0].down, label: hits[0].saved ? 'ป้องกันได้' : '' });
        for (const x of pushed) shove(room, x, from, sp.push);
        return null;
    }

    // ---------------------------------------------------------------- monster AI: เดินเข้าหาเป้าหมายใกล้สุดแล้วโจมตี
    // ท่าพิเศษที่คุ้มที่สุดตอนนี้: ลองเล็งทุกคนแล้วนับว่าโดนกี่คน
    function bestMove(room, e, targets) {
        const sc = scene(room), A = body(room, sc, e); let best = null; if (!A) return null;
        for (const sp of e.obj.moves || []) {
            if (e.obj.cd?.[sp.id] || !['attack', 'save', 'auto', 'heal', 'buff'].includes(sp.kind)) continue; const range = sp.range === 'W' ? e.range : sp.range, cells = Math.max(1, Math.round(sp.size / FT)); let q = null;
            if (sp.kind === 'heal') { const hurt1 = Object.keys(sc.tokens).map(id => ent(room, id)).filter(x => x?.type === 'monster' && !x.ally && x.alive && x.hp < x.maxHp / 2 && Grid.dist(A, body(room, sc, x)) * FT <= range)[0]; if (hurt1) q = { n: 2, p: { target: hurt1.id, ...sc.tokens[hurt1.id] } }; }
            else if (sp.kind === 'buff') { if (sp.status && !e.statuses.includes(sp.status)) q = { n: 1.5, p: { target: e.id, x: A.x, y: A.y } }; }
            else if (sp.shape) for (const t of targets) { const T = body(room, sc, t); if (!T || (sp.shape === 'circle' && (Grid.dist(A, T) * FT > range || Grid.sealed(sc, A, T)))) continue; const set = new Set(Grid.area(sc, { shape: sp.shape, size: cells }, A, T).map(([x, y]) => y * sc.w + x)), n = targets.filter(x => sc.tokens[x.id] && set.has(sc.tokens[x.id].y * sc.w + sc.tokens[x.id].x)).length; if (n && (!q || n > q.n)) q = { n, p: { x: T.x, y: T.y } }; }
            else { const t = targets.filter(x => body(room, sc, x) && Grid.dist(A, body(room, sc, x)) * FT <= range && !(sp.status && x.statuses.includes(sp.status))).sort((a, b) => a.hp - b.hp)[0]; if (t) q = { n: 1.5, p: { target: t.id, ...sc.tokens[t.id] } }; }
            if (q && (!best || q.n > best.n)) best = { ...q, sp };
        }
        return best;
    }
    function monsterTurn(room) {
        const id = currentId(room), e = id && ent(room, id), sc = scene(room), res = room.combat.res;
        if (!e || e.type !== 'monster' || !e.alive || res?.acted) return false;
        res.acted = true; if (helpless(e)) { note(room, id, `💤 ${e.name} ขยับไม่ได้`); return true; }
        const targets = crew(room, sc).map(k => ent(room, 'p:' + k)).concat(others(room, sc, e).filter(x => x.pet)).filter(t => t?.alive); if (!targets.some(t => t.type === 'player')) return true;
        const did = behave(room, e, res, targets); if (room.combat.oa?.foe === id) room.combat.oa.again = true; return did;      // มีคนกำลังเลือกว่าจะตีฉวยโอกาสไหม เลือกเสร็จแล้วค่อยทำต่อ
    }
    // เดินและโจมตีหนึ่งตา ใช้ทั้งมอนสเตอร์และผู้ช่วยของผู้เล่น
    function behave(room, e, res, targets, soft) {
        const id = e.id, sc = scene(room), u = U(room.dm), plain = targets.filter(t => !has(t, /Hidden|Invisible/)); if (plain.length) targets = plain;
        const multi = Math.max(1, e.obj.multi || 1);
        if (!sc.tokens[id]) { for (let i = 0; i < multi; i++) strike(targets[rand(targets.length) - 1], i > 0); return true; }
        const can = (t) => sc.tokens[t.id] && !attackInfo(room, e, t, e.range).err && attackInfo(room, e, t, e.range).dist <= Math.max(1, e.range / FT), prey = () => { const l = targets.map(t => ent(room, t.id)).filter(t => t?.alive).filter(can).sort((a, b) => a.hp - b.hp), ppl = l.filter(t => !t.pet), pets = l.filter(t => t.pet); return (ppl.length && (!pets.length || rand(3) > 1) ? ppl : pets.length ? pets : l)[0]; };
        // ใจเสาะ: เจ็บหนักแล้ววิ่งไปให้ไกลที่สุด
        if (e.obj.flee && room.casual) { House.fled(room, e, 99); return true; } if ((e.obj.flee || (trait(e, 'coward') && e.hp <= e.maxHp / 3)) && !room.casual) {
            const { r } = route(room, sc, e, moveLeft(room, e), false), far = [...r.stops].map(k => ({ x: k % sc.w, y: k / sc.w | 0 })).map(q => ({ ...q, d: Math.min(...targets.map(t => sc.tokens[t.id] ? Grid.dist({ ...q, size: e.size }, body(room, sc, t)) : 99)) })).sort((a, b) => b.d - a.d)[0];
            if (far && far.d > 1) { note(room, id, `🏃 ${e.name} วิ่งหนี!`); res.moved += walk(room, e, Grid.pathTo(sc, r, far.x, far.y)); if (room.combat.oa) return true; if (e.alive) House.fled(room, e, far.d); return true; }
        }
        let mv = bestMove(room, e, targets); if (mv && mv.n >= Math.min(2, targets.length) && useMove(mv)) return true;
        let pick = prey();
        if (!pick) {
            const { r } = route(room, sc, e, 400, false), left = moveLeft(room, e), home = { ...sc.tokens[id] }; let best = null;
            for (const t of targets) { if (!sc.tokens[t.id]) continue; const T = body(room, sc, t);
                for (const k of r.stops) { const x = k % sc.w, y = (k - x) / sc.w, at = { x, y, size: e.size }, d = Grid.dist(at, T); if (d > Math.max(1, e.range / FT) || Grid.sealed(sc, at, T) || (d > 1 && Grid.cover(sc, at, T).total)) continue; const c = r.cost.get(k); if (!best || c < best.c) best = { c, x, y, t }; } }
            if (best) {
                let path = Grid.pathTo(sc, r, best.x, best.y); while (path.length > 1 && (r.cost.get(path[path.length - 1][1] * sc.w + path[path.length - 1][0]) > left || !r.stops.has(path[path.length - 1][1] * sc.w + path[path.length - 1][0]))) path.pop();
                if (path.length > 1) { res.moved += walk(room, e, path); if (room.combat.oa) return true; if (home.x !== sc.tokens[id].x || home.y !== sc.tokens[id].y) note(room, id, `👣 ${e.name} เคลื่อนที่`); }
                if (e.alive) pick = prey();
            }
            if (e.alive) { mv = bestMove(room, e, targets.filter(t => ent(room, t.id)?.alive)); if (mv && (!pick || mv.n >= 2 || (mv.n > 1 && multi === 1)) && useMove(mv)) return true; }
        } else if (mv && mv.n > 1 && multi === 1 && useMove(mv)) return true;
        for (let i = 0; i < multi && pick && ent(room, id)?.alive; i++) { strike(pick, i > 0); pick = prey(); } return true;
        function useMove(q) { if (cast(room, u, e, q.sp, q.p)) return false; if (room.action?.stage === 'roll_hit') { rollHit(room, u); if (room.action?.stage === 'roll_dmg') rollDmg(room, u, true); } return true; }
        function strike(t, quiet) { hitWith(room, u, e, ent(room, t.id), quiet || soft, res); }
    }
    function hitWith(room, u, e, t, quiet, res) {
        const info = attackInfo(room, e, t, e.range); if (info.err) return false;
        room.action = monsterAction(e, t, info); rush(e, room.action, res); rollHit(room, u, quiet); if (room.action?.stage === 'roll_dmg') rollDmg(room, u, true); return true;
    }
    // ท่าบอส: ตีแทรกหลังตาของผู้เล่น จำกัดครั้งต่อรอบ
    function legend(room, id) {
        const c = room.combat; for (const o of c.order) {
            if (o.type !== 'monster' || (id && o.id !== id)) continue; const e = ent(room, idOf(o)); if (!e?.alive || !(e.obj.laLeft > 0) || helpless(e)) continue;
            const t = room.members.map(k => ent(room, 'p:' + k)).filter(x => x?.alive && scene(room).tokens[x.id]).filter(x => { const i = attackInfo(room, e, x, e.range); return !i.err && (i.dist ?? 0) <= Math.max(1, e.range / FT); }).sort((a, b) => a.hp - b.hp)[0]; if (!t) continue;
            e.obj.laLeft--; note(room, e.id, `👑 ${e.name} ออกท่าบอสแทรก (เหลือ ${e.obj.laLeft})`, 'bad'); hitWith(room, U(room.dm), e, t); return true;
        } return false;
    }
    // พุ่งชน: วิ่งมาไกลพอแล้วตีครั้งแรกแรงขึ้น
    const rush = (e, a, res) => { if (trait(e, 'charge') && res?.moved >= 4 && !res.rushed) { res.rushed = true; a.xd = Math.max(1, Math.min(6, Math.round((e.obj.lv || 1) / 2))) + 'd8'; a.xt = a.dt; a.why = (a.why || []).concat('พุ่งชน'); } };
    const monsterAction = (e, t, info, p = {}) => ({ id: uid('a'), actor: refOf(e.id), target: refOf(t.id), using: str(p.using, 60) || 'การโจมตี', bonus: e.obj.atk || 0, dc: int(p.dc, 1, 40, t.ac) + info.cover, dmg: validExpr(p.dmg) || e.obj.dmg || '1d6',
        mode: info.mode, why: info.why, near: info.near, style: e.range > 10 ? 'arrow' : 'slash', dt: e.obj.dt || 'slash', stage: 'roll_hit', hit: null, dmgResult: null });
    const schedule = (room) => { for (const s of fights(room)) on(room, s.id, () => schedule1(room, s)); };
    function schedule1(room, at) {
        const id = currentId(room), slot = room.code + ' ' + at.id, oa = room.combat.oa;
        if (oa) {       // ไม่ตอบในเวลา = ปล่อยไป การต่อสู้ไม่ค้าง
            const key = slot + oa.id; if (autoTimers.has(key)) return; const t = setTimeout(() => { autoTimers.delete(key); if (db.rooms[room.code] === room && byId(room, at.id) && on(room, at.id, () => room.combat.oa?.id === oa.id && (settleOA(room, false), true))) broadcast(room); }, Math.max(0, oa.until - Date.now())); t.unref?.(); autoTimers.set(key, t); return;
        }
        if (!room.autoMon || !id || id[0] !== 'm' || autoTimers.has(slot) || !socketsIn(room.code).length) return;
        if (!crew(room, at).some(k => U(k).character.hp > 0)) return;
        const c = room.combat, sig = `${c.round}:${c.turn}:${id}`, same = () => room.autoMon && room.combat.active && !room.combat.oa && `${room.combat.round}:${room.combat.turn}:${currentId(room)}` === sig;
        const later = (ms, fn) => { const t = setTimeout(() => { autoTimers.delete(slot); if (db.rooms[room.code] !== room) return; if (byId(room, at.id) && on(room, at.id, () => same() && (fn(), true))) broadcast(room); else schedule(room); }, ms); t.unref?.(); autoTimers.set(slot, t); };
        const finish = () => later(3400, () => advanceTurn(room, 1));
        if (c.res?.acted) return finish();
        later(1500, () => { monsterTurn(room); if (!room.combat.oa) finish(); });
    }

    // ---------------------------------------------------------------- view
    // แมพที่ไม่มีใครอยู่ (edit) DM เห็นทั้งแผ่น แมพที่มีผู้เล่นอยู่ DM เห็นด้วยว่าผู้เล่นมองเห็นถึงไหน
    function view(room, me, isDM) {
        const sc = scene(room), edit = isDM && !occupied(room, sc), n = sc.w * sc.h, vis = edit ? new Uint8Array(n).fill(1) : vision(room); let cells = sc.cells, v = '';
        if (!isDM && sc.fog) cells = [...cells].map((c, i) => sc.explored[i] === '1' ? c : '?').join('');
        for (let i = 0; i < n; i++) v += vis[i] ? '1' : '0';
        let walls = sc.walls || undefined; if (walls && !isDM && sc.fog) { const ex = (x, y) => x < sc.w && y < sc.h && sc.explored[y * sc.w + x] === '1'; walls = [...walls].map((c, i) => { const x = i % sc.w, y = i / sc.w | 0, k = parseInt(c, 16), me1 = ex(x, y); return ((me1 || ex(x + 1, y) ? k & 3 : 0) | (me1 || ex(x, y + 1) ? k & 12 : 0)).toString(16); }).join(''); }
        const tokens = {};
        for (const [id, t] of Object.entries(sc.tokens)) {
            if (!isDM && !seenByParty(room, id)) continue; const e = ent(room, id); if (!e) continue;
            tokens[id] = { x: t.x, y: t.y, ox: t.ox, oy: t.oy, size: e.size, speed: pace(room, e), range: isDM || e.type === 'player' ? e.range : 5, pet: e.pet || undefined, fly: trait(e, 'fly') || undefined, hidden: isDM ? !!t.hidden : undefined, seen: isDM ? !edit && seenByParty(room, id) : undefined };
        }
        return { id: sc.id, name: sc.name, theme: sc.theme, w: sc.w, h: sc.h, cells, walls, vis: v, explored: isDM ? sc.explored : undefined, light: sc.light, sky: sc.sky, fog: sc.fog, bg: sc.bg, bgFit: sc.bgFit || undefined, fresh: Places.fresh(sc)?.filter(i => cells[i < 0 ? -1 - i : i] !== '?'), lines: sc.lines !== false, tokens, spawn: isDM ? sc.spawn : undefined,
            traps: isDM ? sc.traps : sc.traps.filter(t => t.found && sc.explored[t.y * sc.w + t.x] === '1').map(({ x, y }) => ({ x, y, found: true })), 
            zones: zonesOf(sc).map(z => ({ id: z.id, n: z.n, icon: z.icon, fx: z.aid ? 'heal' : z.fx, by: z.by, side: z.side, slow: z.slow, fog: z.fog, solid: z.solid, foes: z.foes, aid: z.aid, cells: zoneCells(room, sc, z).filter(([x, y]) => isDM || !sc.fog || sc.explored[y * sc.w + x] === '1'), left: z.until != null && fight(room).active ? Math.max(0, z.until - room.combat.round) : null })).filter(z => z.cells.length),
            props: (sc.props || []).filter(q => isDM || shown(sc, q)).map(q => ({ ...q, can: touchable(q), ...(isDM ? {} : { note: undefined, hide: undefined, use: undefined, ev: undefined }) })),
            live: isDM ? !edit : undefined, liveId: isDM ? room.sceneId : undefined, scenes: isDM ? room.scenes.map(s => ({ id: s.id, name: s.name, theme: s.theme, w: s.w, h: s.h, bg: s.bg || undefined, story: s.story || undefined, foes: Object.keys(s.tokens).filter(k => k[0] === 'm').length, who: crew(room, s) })) : undefined, canUndo: isDM ? !!undo.get(sc)?.u.length : undefined, canRedo: isDM ? !!undo.get(sc)?.r.length : undefined };
    }

    // ---------------------------------------------------------------- actions -> error string | undefined
    const DM_ACTS = ['ATK_APPROVE', 'ATK_REJECT', 'MON_ATTACK', 'MON_AUTO', 'MAP_GEN', 'MAP_SWITCH', 'MAP_DELETE', 'MAP_PAINT', 'MAP_FOG', 'MAP_SET', 'MAP_TRAP', 'MAP_UNDO', 'MAP_SPAWN', 'MAP_GATHER', 'MAP_REDO', 'MAP_PROP', 'MAP_PROP_DEL', 'MAP_RESIZE', 'MAP_FIT', 'MAP_EDGE', 'MAP_COPY', 'MAP_IMPORT', 'PLACE', 'PLACE_MANY', 'UNPLACE', 'TOKEN_HIDE', 'SET_OPT', 'HOUSE', 'RESET_ACTION', 'REWARD_ALL', 'LEGEND', 'MAP_SEND'];
    const ACTS = new Set([...DM_ACTS, 'LOOK', 'MOVE', 'OA', 'WALK_ON', 'INTERACT', 'PING', 'DASH', 'DISENGAGE', 'DODGE', 'STAND', 'HELP', 'HIDE', 'READY', 'GRAPPLE', 'LEGEND', 'LEVEL_PICK', 'BOOK', 'PATH', 'ALT', 'ZONE_END', 'PET_END', 'CAST', 'ATK_DECLARE', 'ATK_CANCEL', 'ATK_HIT', 'ATK_DMG']);
    // ห้องสร้างแมพ: แก้แผ่นอื่นได้โดยผู้เล่นยังอยู่แผ่นเดิม (p.scene) และย้อน/ทำซ้ำได้ทั้งพื้น ของตกแต่ง กับดัก ขนาด
    const SCENE_ACTS = new Set(['MAP_PAINT', 'MAP_UNDO', 'MAP_REDO', 'MAP_FOG', 'MAP_SET', 'MAP_TRAP', 'MAP_SPAWN', 'MAP_PROP', 'MAP_PROP_DEL', 'MAP_RESIZE', 'MAP_FIT', 'MAP_EDGE', 'PLACE', 'PLACE_MANY', 'UNPLACE', 'TOKEN_HIDE']);
    const cleanWalls = (v, w, h) => typeof v === 'string' && v.length === w * h && /^[0-9a-f]*$/.test(v) && /[^0]/.test(v) ? v : null, cleanCells = (v, w, h) => typeof v === 'string' && v.length === w * h && ![...v].some(c => !PAINT.has(c)) ? v : null;
    const pack = (sc) => JSON.stringify({ walls: sc.walls || null, cells: sc.cells, props: sc.props || [], traps: sc.traps, spawn: sc.spawn, w: sc.w, h: sc.h, bgFit: sc.bgFit || null, explored: sc.explored });
    const hist = (sc) => { let u = undo.get(sc); if (!u) undo.set(sc, u = { u: [], r: [] }); return u; };
    const snap = (sc) => { const u = hist(sc); u.u.push(pack(sc)); if (u.u.length > 40) u.u.shift(); u.r = []; };
    function timeTravel(room, sc, from, to) { if (!from.length) return false; to.push(pack(sc)); const { explored, ...o } = JSON.parse(from.pop()), same = o.w === sc.w && o.h === sc.h; Object.assign(sc, o); if (!same) sc.explored = explored; refit(room, sc); return true; }
    function refit(room, sc) { for (const id of Object.keys(sc.tokens)) { const e = ent(room, id), t = sc.tokens[id]; if (e && (t.x + e.size > sc.w || t.y + e.size > sc.h)) place(room, sc, id, { x: Math.min(t.x, sc.w - 1), y: Math.min(t.y, sc.h - 1) }); } touch(room); }
    // ---- ของ เงิน และการเติมพลัง DM แจกได้ทุกทาง: แจกตรง ๆ ให้เป็นผลของคำขอ หรือซ่อนไว้บนแมพ
    function cleanGift(room, g) {
        if (!g || typeof g !== 'object') return null; const stock = U(room?.dm)?.shop || [], fill = (v) => v === 'full' ? 'full' : int(v, 0, 9999, 0);
        const items = (Array.isArray(g.items) ? g.items : []).slice(0, 12).map(i => { const src = i && (i.shopId ? stock.find(s => s.id === i.shopId) : i); return src && str(src.name, 60).trim() ? { ...cleanItem(src), qty: int(i.qty, 1, 999, 1) } : null; }).filter(Boolean);
        const o = { items, gold: int(g.gold, -1e6, 1e6, 0), hp: fill(g.hp), sp: fill(g.sp) }; return items.length || o.gold || o.hp || o.sp ? o : null;
    }
    function gift(room, key, g) {
        const e = ent(room, 'p:' + key), ch = e?.obj, out = []; if (!ch || !g) return out;
        for (const { qty, ...it } of g.items || []) { addToInv(ch, it, qty); out.push(qty > 1 ? `${it.name} x${qty}` : it.name); }
        if (g.gold) { const was = ch.gold || 0; ch.gold = Math.max(0, was + g.gold); if (ch.gold !== was) out.push(`${ch.gold > was ? '+' : ''}${ch.gold - was} G`); }
        if (g.hp) { const n = heal(room, e, g.hp === 'full' ? ch.maxHp : g.hp); if (n > 0) out.push(`+${n} HP`); }
        if (g.sp) { const was = ch.sp; ch.sp = Math.min(ch.maxSp, ch.sp + (g.sp === 'full' ? ch.maxSp : g.sp)); if (ch.sp !== was) out.push(`+${ch.sp - was} SP`); }
        return out;
    }
    // ---- จุดที่มีเรื่องรออยู่: แตะหรือเหยียบแล้วเกิดตามที่ DM เตรียมไว้ ไม่ยุ่งกับมันก็ไม่มีอะไรเกิดขึ้น
    function cleanEv(room, e) {
        if (!e || typeof e !== 'object') return undefined;
        const o = { say: str(e.say, 600).trim(), gift: cleanGift(room, e.gift), eff: hooks.cleanEff?.(e.eff) || null, on: e.on === 'step' ? 'step' : 'touch', dc: int(e.dc, 0, 30, 0), ask: !!e.ask, foes: !!e.foes, gone: !!e.gone, used: !!e.used };
        return o.say || o.gift || o.eff || o.foes || o.ask ? o : undefined;
    }
    const hooks = {};
    function cleanProp(sc, p, old = {}, room) { const g = (k, d) => p[k] === undefined ? old[k] ?? d : p[k]; return { ev: p.ev === undefined ? old.ev : cleanEv(room, p.ev), id: old.id || uid('pr'), x: Math.round(Math.max(0, Math.min(sc.w - .5, +g('x', 0) || 0)) * 2) / 2, y: Math.round(Math.max(0, Math.min(sc.h - .5, +g('y', 0) || 0)) * 2) / 2, s: int(g('s', 1), 1, 6, 1), ic: /^[a-z0-9-]{1,40}$/.test(g('ic', '')) ? g('ic', '') : '', tx: str(g('tx', ''), 60), note: str(g('note', ''), 400), hide: !!g('hide', false), c: int(g('c', 0), 0, 7, 0), use: p.use === undefined ? old.use : !!p.use }; }
    // ---------- สิ่งที่ผู้เล่นกดขอได้: ของที่ DM วาง ประตู และหีบ ของแต่งฉากเฉย ๆ ไม่นับ เว้นแต่ DM เปิดไว้
    const DECOR = new Set(['wooden-chair', 'torch', 'column-vase', 'spider-web', 'pine-tree', 'forest', 'tree-roots', 'bleeding-wound', 'village']), touchable = (q) => q.use ?? !!(q.note || (q.ev && !q.ev.used && q.ev.on === 'touch') || (q.ic && (q.tx || !DECOR.has(q.ic))));
    const shown = (sc, q) => !q.hide && ((!sc.fog && sc.light !== 'dark') || sc.explored[Math.min(sc.h - 1, Math.floor(q.y)) * sc.w + Math.min(sc.w - 1, Math.floor(q.x))] === '1'), THING = { '+': 'ประตู', '/': 'ประตู', X: 'ประตูที่ล็อกอยู่', C: 'หีบ', c: 'หีบที่เปิดแล้ว' };
    function thing(room, u) {
        const sc = scene(room); if (!u || typeof u !== 'object') return null;
        if (u.prop) { const q = (sc.props || []).find(x => x.id === u.prop); return q && shown(sc, q) && touchable(q) ? { sc: sc.id, prop: q.id, n: q.tx || 'ของตรงนี้', ic: q.ic, at: { x: Math.floor(q.x + (q.s - 1) / 2), y: Math.floor(q.y + (q.s - 1) / 2) } } : null; }
        const x = int(u.x, 0, sc.w - 1, 0), y = int(u.y, 0, sc.h - 1, 0); if (!shown(sc, { x, y })) return null;
        if (u.side === 'r' || u.side === 'b') { const v = Grid.edge(sc, x, y, u.side); return v === 2 || v === 3 ? { sc: sc.id, x, y, side: u.side, n: 'ประตู', open: v === 3, at: { x, y } } : null; }
        const ch = sc.cells[y * sc.w + x]; return THING[ch] ? { sc: sc.id, x, y, ch, n: THING[ch], open: ch === '/', at: { x, y } } : null;
    }
    // DM อนุญาตแล้ว: ประตูเปิดหรือปิด หีบเปิด ของถูกหยิบไป ไม่ต้องยืนติดและไม่ต้องทอยซ้ำ
    // u.sc = แมพที่ขอไว้ ถึงผู้เล่นจะย้ายไปที่อื่นแล้วก็ยังทำที่เดิม และถ้ามีคนเปิดไปก่อนแล้วจะไม่ปิดกลับ
    function operate(room, me, u) { return u.sc && byId(room, u.sc) && scene(room).id !== u.sc ? on(room, u.sc, () => operate1(room, me, u)) : operate1(room, me, u); }
    function operate1(room, me, u) {
        const sc = scene(room), { x, y } = u, i = y * sc.w + x, set = (v) => { sc.cells = sc.cells.slice(0, i) + v + sc.cells.slice(i + 1); touch(room); vision(room); };
        if (u.prop) { sc.props = sc.props.filter(q => q.id !== u.prop); return; }
        if (u.side) { const v = Grid.edge(sc, x, y, u.side); if (v !== 2 && v !== 3 || (u.open !== undefined && (v === 3) !== !!u.open)) return; sc.walls = Grid.setEdge(sc, x, y, u.side, v === 2 ? 3 : 2); touch(room); vision(room); fx(room, { k: 'door', x: x + (u.side === 'r' ? .5 : 0), y: y + (u.side === 'b' ? .5 : 0), open: v === 2 }); return; }
        const ch = sc.cells[i]; if (u.ch && ch !== u.ch) return; if (ch === 'C') return openChest(room, sc, me, x, y, set); if (ch === '+' || ch === 'X') { set('/'); fx(room, { k: 'door', x, y, open: true }); } else if (ch === '/' && !cellsOf(room, sc, Object.keys(sc.tokens).map(id => ent(room, id)).filter(Boolean)).has(i)) { set('+'); fx(room, { k: 'door', x, y }); }
    }
    function openChest(room, sc, me, x, y, set) {
        const gold = (rand(6) + rand(6)) * 5, stock = (U(room.dm).shop || []).filter(it => it.price <= 80 && it.price > 0), it = rand(2) === 1 && stock.length ? stock[rand(stock.length) - 1] : null;
        me.obj.gold += gold; if (it) addToInv(me.obj, it, 1); set('c'); fx(room, { k: 'chest', x, y, text: `+${gold} G` });
        addLog(room, { kind: 'loot', text: `🎁 ${me.name} เปิดหีบสมบัติ!`, lines: [`💰 ${gold} G`, it && `${gl(it.icon)}${it.name}`].filter(Boolean) });
    }
    const cleanFit = (f) => { if (!f || typeof f !== 'object') return null; const n = (v, a, b) => Math.round(clamp(+v || 0, a, b) * 1000) / 1000, o = { x: n(f.x, -200, 60), y: n(f.y, -200, 60), w: n(f.w, 0, 400), h: n(f.h, 0, 400) }; return o.w >= 1 && o.h >= 1 ? o : null; };
    function resize(room, sc, w, h) {
        const fill = sc.bg ? '.' : '#', re = (s, f) => { let o = ''; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) o += x < sc.w && y < sc.h ? s[y * sc.w + x] : f; return o; };
        Object.assign(sc, { cells: re(sc.cells, fill), walls: sc.walls ? cleanWalls(re(sc.walls, '0'), w, h) : null, explored: re(sc.explored, '0'), w, h }); sc.traps = sc.traps.filter(q => q.x < w && q.y < h); sc.props = sc.props.filter(q => q.x < w && q.y < h); sc.spawn = { x: Math.min(sc.spawn.x, w - 1), y: Math.min(sc.spawn.y, h - 1) }; refit(room, sc);
    }
    // DM วางตัวละคร: วางได้ทุกที่ ทั้งบนกำแพงและของตกแต่ง ตามช่องจะไม่ให้ทับคนอื่น
    function putAt(room, sc, id, x, y, free) {
        const m = ent(room, id); if (!m) return false; const old = sc.tokens[id], from = old && [px(old), py(old)]; if (id[0] === 'p' && whereIs(room, id.slice(2)) !== sc.id) moveTo(room, id.slice(2), sc, { x, y });
        if (id[0] === 'm') for (const s of room.scenes) if (s !== sc) delete s.tokens[id];
        const t = sc.tokens[id] ??= {}; put(sc, t, x, y, free, m.size);
        if (!free) { const busy = cellsOf(room, sc, others(room, sc, m)); if (Grid.footprint({ x: t.x, y: t.y, size: m.size }).some(([X, Y]) => busy.has(Y * sc.w + X))) place(room, sc, id, { x: t.x, y: t.y }); }
        touch(room); fx(room, from ? { k: 'glide', id, from, x: px(t), y: py(t) } : { k: 'drop', id, x: px(t), y: py(t) }); return true;
    }
    const cellList = (sc, list) => (Array.isArray(list) ? list.slice(0, MAX_W * MAX_H) : []).map(c => [int(c?.[0], 0, sc.w - 1, 0), int(c?.[1], 0, sc.h - 1, 0)]);

    const spendStrike = (e, res) => { if (res.acted && res.left > 0) res.left--; else { res.acted = true; res.left = e.type === 'player' ? Rules.attacks(e.obj, lvOf(e)) - 1 : 0; } };
    const unspend = (room, a) => { const r = room.combat.res; if (!r) return; if (a?.extra) r.left++; else { r.acted = false; r.left = 0; } };
    // ใช้แรงบันดาลใจหนึ่งครั้ง
    const spark = (room, u) => { const ch = U(u.key)?.character; if (!ch?.insp) return false; ch.insp = false; sys(room, `✨ ${ch.name} ใช้แรงบันดาลใจ`, 'gold'); return true; };
    function handle(room, u, p) {
        const t = p.type, isDM = room.dm === u.key, live = ensure(room), sc = isDM && p.scene && SCENE_ACTS.has(t) ? room.scenes.find(s => s.id === p.scene) || live : live, c = fight(room), cur = c.active ? currentId(room) : null, busy = !!c.oa || room.action && room.action.stage !== 'done';
        const hold = c.oa ? `รอ ${ent(room, c.oa.by)?.name || 'อีกฝ่าย'} ตัดสินใจตีฉวยโอกาสก่อน` : 'กำลังมีการโจมตีค้างอยู่'; if (c.warn?.key === u.key && t !== 'LOOK' && t !== 'PING') delete c.warn;
        if (DM_ACTS.includes(t) && !isDM) return 'คำสั่งนี้สำหรับ DM เท่านั้น'; if (!sc.props) sc.props = [];
        const mine = 'p:' + u.key;
        const actorId = isDM ? (cur?.[0] === 'm' ? cur : null) : mine;             // ใครเป็นคนลงมือ
        const needTurn = () => { if (isDM ? !actorId : c.active && cur !== mine) return isDM ? 'ยังไม่ถึงตาของมอนสเตอร์' : 'ยังไม่ถึงตาของคุณ'; const e = ent(room, actorId); if (!e?.alive) return 'ตัวนี้ล้มอยู่ ทำแบบนั้นไม่ได้'; if (helpless(e)) return 'ติดสถานะที่ทำให้ขยับไม่ได้'; if (busy) return hold; return null; };
        const needAction = () => needTurn() || (c.active && c.res?.acted && !isDM ? 'ใช้แอ็กชันของเทิร์นนี้ไปแล้ว ยังเดินต่อหรือจบเทิร์นได้' : null);
        const e = actorId && ent(room, actorId); let err;
        // โจมตีด้วยอาวุธได้หลายครั้งต่อเทิร์นตามเลเวล ครั้งต่อ ๆ ไปไม่กินแอ็กชันเพิ่ม
        const needStrike = () => c.active && c.res?.acted && c.res.left > 0 ? needTurn() : needAction();

        switch (t) {
            // ---------- movement & exploration
            case 'OA': { const q = c.oa; if (!q || (p.id && p.id !== q.id)) return 'ผ่านจังหวะนั้นไปแล้ว'; if (q.who !== u.key && !isDM) return 'ไม่ใช่จังหวะของคุณ'; settleOA(room, !!p.yes); return; }
            case 'WALK_ON': if (!isDM && !room.ai?.on) return 'รอ DM ให้เดินต่อ'; walkOn(room); return;
            case 'MOVE': {
                const id = isDM ? String(p.id || actorId || '') : mine, m = ent(room, id); if (!m || !sc.tokens[id]) return 'ไม่พบตัวละครบนแมพ';
                if (busy) return hold; if (!m.alive) return 'ตัวนี้ล้มอยู่ เดินไม่ได้';
                if (!isDM && c.active && !room.casual && cur !== id) return 'ยังไม่ถึงตาของคุณ'; if (!isDM && !c.active && room.lockMove) return 'DM ล็อกการเดินไว้ชั่วคราว';
                if (room.casual) return !isDM && !speedSquares(m) ? 'ติดสถานะที่ทำให้เดินไม่ได้' : stroll(room, m, p.x, p.y, !isDM);
                const counted = c.active && cur === id, tk = !isDM && paced(room), max = counted ? moveLeft(room, m) : tk ? trekLeft(room, m) : FAR; if (!isDM && !speedSquares(m)) return 'ติดสถานะที่ทำให้เดินไม่ได้';
                if (max <= 0) return tk ? 'เดินครบช่วงนี้แล้ว รอ DM ให้เดินต่อ' : 'เดินครบระยะของเทิร์นนี้แล้ว';
                const x = int(p.x, 0, sc.w - 1, 0), y = int(p.y, 0, sc.h - 1, 0), { m: mp, r } = route(room, sc, m, max, !isDM), k = y * sc.w + x;
                if (!r.stops.has(k)) return (counted || tk) && Grid.canStand(mp, x, y, m.size) ? `ไกลเกินไป เดินได้อีก ${max * FT} ฟุต` : 'เดินไปช่องนั้นไม่ได้';
                const path = Grid.pathTo(mp, r, x, y); if (!isDM && counted && !p.sure) { const who = risk(room, m, path); if (who.length) { c.warn = { key: u.key, x, y, who: who.map(k => publicName(room, k)) }; return; } }
                const spent = walk(room, m, path); if (counted) c.res.moved += spent;
                if (tk && !fight(room).active) { (room.trek = room.trek || {})[u.key] = (room.trek[u.key] || 0) + spent; if (room.ai?.on) { const on = online(room), l = Object.entries(trek(room) || {}).filter(([k]) => on.has(k)); if (l.length && l.every(([, n]) => n <= 0)) walkOn(room, true); } } return;
            }
            case 'INTERACT': {
                if (!isDM && room.askUse !== false) return 'บอก DM ก่อนว่าจะทำอะไรกับสิ่งนี้';
                const x = int(p.x, 0, sc.w - 1, 0), y = int(p.y, 0, sc.h - 1, 0), i = y * sc.w + x, ch = sc.cells[i], me = ent(room, mine);
                if (p.side === 'r' || p.side === 'b') {        // ประตูบนเส้นระหว่างช่อง
                    const v = Grid.edge(sc, x, y, p.side), X = x + (p.side === 'r' ? 1 : 0), Y = y + (p.side === 'b' ? 1 : 0); if (v !== 2 && v !== 3) return 'ไม่มีประตูตรงนั้น';
                    if (!isDM) { if ((err = needTurn())) return err; const b = sc.tokens[mine] && body(room, sc, me); if (!b || Math.min(Grid.dist(b, { x, y }), Grid.dist(b, { x: X, y: Y })) > 1) return 'ต้องยืนติดกันก่อน'; }
                    sc.walls = Grid.setEdge(sc, x, y, p.side, v === 2 ? 3 : 2); touch(room); vision(room); fx(room, { k: 'door', x: (x + X) / 2, y: (y + Y) / 2, open: v === 2 }); if (v === 2 && !isDM) sys(room, `🚪 ${me.name} เปิดประตู`); return;
                }
                if (!'+/XCc'.includes(ch)) return 'ไม่มีอะไรให้ใช้ตรงนั้น';
                if (!isDM) { if ((err = needTurn())) return err; if (!sc.tokens[mine] || Grid.dist(body(room, sc, me), { x, y }) > 1) return 'ต้องยืนติดกันก่อน'; }
                const set = (v) => { sc.cells = sc.cells.slice(0, i) + v + sc.cells.slice(i + 1); touch(room); vision(room); }, who = isDM ? 'DM' : me.name;
                if (ch === '/') { if (cellsOf(room, sc, Object.keys(sc.tokens).map(id => ent(room, id)).filter(Boolean)).has(i)) return 'มีคนยืนขวางประตูอยู่'; set('+'); fx(room, { k: 'door', x, y }); return; }
                if (ch === '+' || (ch === 'X' && isDM)) { set('/'); fx(room, { k: 'door', x, y, open: true }); if (!isDM) sys(room, `🚪 ${who} เปิดประตู`); return; }
                if (ch === 'X') {
                    if ((err = needAction())) return err; if (c.active) c.res.acted = true; const b = Math.max(Rules.skillBonus(me.obj, 'athletics', lvOf(me)).n, Rules.skillBonus(me.obj, 'sleight', lvOf(me)).n), r = d20(b, 'NORMAL', me), ok = r.total >= 13;
                    rollLog(room, u, me, { rolls: r.rolls, mod: b, total: r.total, sides: 20 }, { label: '1d20' + signed(b), reason: 'พังหรือสะเดาะประตูล็อก · ต้องได้ 13+', note: ok ? 'ประตูเปิดแล้ว!' : 'ยังไม่ขยับ' }); if (ok) set('/'); fx(room, { k: 'door', dice: true, x, y, open: ok, stuck: !ok }); return;
                }
                if (ch === 'c') return 'หีบนี้ว่างแล้ว'; if (isDM) { set('c'); return; }
                openChest(room, sc, me, x, y, set); return;
            }
            case 'PING': fx(room, { k: 'ping', x: int(p.x, 0, sc.w - 1, 0), y: int(p.y, 0, sc.h - 1, 0), who: isDM ? 'DM' : displayName(u.key), tone: isDM ? 'gold' : '' }); return;
            case 'DASH': if (!c.active) return 'ใช้ระหว่างต่อสู้เท่านั้น'; if ((err = needAction())) return err; c.res.acted = true; c.res.dash += e.obj.raceKey === 'tabaxi' ? 2 : 1; if (e.obj.raceKey === 'orc') e.obj.thp = Math.max(e.obj.thp || 0, 2 + Math.floor((lvOf(e) - 1) / 4)); note(room, actorId, `💨 ${e.name} พุ่งตัว เดินได้เพิ่ม`); return;
            case 'DISENGAGE': if (!c.active) return 'ใช้ระหว่างต่อสู้เท่านั้น'; if ((err = needAction())) return err; c.res.acted = true; c.res.disengage = true; note(room, actorId, `↩️ ${e.name} ถอยฉาก เดินหนีโดยไม่โดนฉวยโอกาส`); return;
            case 'DODGE': if (!c.active) return 'ใช้ระหว่างต่อสู้เท่านั้น'; if ((err = needAction())) return err; c.res.acted = true; (c.dodge = c.dodge || {})[actorId] = true; note(room, actorId, `🌀 ${e.name} ตั้งท่าหลบ การโจมตีใส่จะเสียเปรียบ`); { const pt = spot(room, e); if (pt) fx(room, { k: 'buff', id: actorId, ...pt, text: 'ตั้งท่าหลบ' }); } return;
            case 'STAND': { if ((err = needTurn())) return err; const half = Math.floor(pace(room, e) / 2); if (c.active && moveLeft(room, e) < half) return 'ระยะเดินเหลือไม่พอจะลุก'; dropStatus(e.obj, /Prone/); if (c.active) c.res.moved += half; return; }

            // ---------- ท่าเพิ่มของโหมดจริงจัง
            case 'HELP': {
                if (!c.active) return 'ใช้ระหว่างต่อสู้เท่านั้น'; if ((err = needAction())) return err; const b = ent(room, 'p:' + p.key); if (!b?.alive || b.id === e.id || !crew(room, sc).includes(b.key)) return 'เลือกเพื่อนที่จะช่วย';
                c.res.acted = true; (c.helped = c.helped || {})[b.id] = actorId; sys(room, `🤝 ${e.name} ช่วยเปิดทางให้ ${b.name} โจมตีครั้งต่อไปได้เปรียบ`, 'good'); fx(room, { k: 'buff', id: b.id, ...spot(room, b), text: 'ได้เปรียบ' }); return;
            }
            case 'HIDE': {
                if ((err = needAction())) return err; if (!sc.tokens[e.id]) return 'ยังไม่ได้อยู่บนแมพ'; if (others(room, sc, e).some(x => hostile(x, e) && !helpless(x) && Grid.dist(body(room, sc, e), body(room, sc, x)) <= 1)) return 'ศัตรูยืนติดอยู่ ซ่อนไม่ได้';
                const k = Rules.skillBonus(e.obj, 'stealth', lvOf(e)).n, r = d20(k, 'NORMAL', e), ok = r.total >= 15; if (c.active) { c.res.acted = true; c.res.left = 0; }
                rollLog(room, u, e, { rolls: r.rolls, mod: r.mod, total: r.total, sides: 20 }, { label: '1d20' + signed(k), reason: 'ซ่อนตัว · ต้องได้ 15+', note: ok ? 'หายไปในเงา โจมตีครั้งต่อไปได้เปรียบ' : 'ยังมีคนเห็น' }); if (ok) { addStatus(e, 'ซ่อนตัว (Hidden)', 10); fx(room, { k: 'buff', id: e.id, ...spot(room, e), text: 'ซ่อนตัว' }); } return;
            }
            case 'READY': if (!c.active) return 'ใช้ระหว่างต่อสู้เท่านั้น'; if ((err = needAction())) return err; c.res.acted = true; (c.ready = c.ready || {})[actorId] = true; note(room, actorId, `⏳ ${e.name} รอจังหวะ จะโจมตีศัตรูตัวแรกที่ขยับเข้ามาในระยะ`); return;
            case 'GRAPPLE': {      // จับล็อก ผลักล้ม หรือผลักออก: เป้าหมายเลือกทอย STR หรือ DEX ที่ดีกว่า (SRD)
                if (!c.active) return 'ใช้ระหว่างต่อสู้เท่านั้น'; if ((err = needStrike())) return err; const b = ent(room, String(p.target || '')); if (!b?.alive || !hostile(b, e)) return 'เลือกศัตรู';
                const A = body(room, sc, e), B = body(room, sc, b); if (!room.casual && (!A || !B || Grid.dist(A, B) > 1)) return 'ต้องยืนติดกันก่อน'; if (b.size > e.size + 1) return 'ตัวใหญ่เกินไป'; if (!isDM) closeIn(room, e, b);
                const dc = isDM ? 8 + (e.obj.atk || 0) : 8 + mod(e.obj.stats.STR) + 2 + Math.floor((lvOf(e) - 1) / 4), stat = saveBonus(b, 'DEX') > saveBonus(b, 'STR') ? 'DEX' : 'STR', sv = savingThrow(b, stat, dc, { room }), how = ['hold', 'trip', 'push'].includes(p.how) ? p.how : 'hold';
                spendStrike(e, c.res); const what = { hold: 'จับล็อก', trip: 'ผลักให้ล้ม', push: 'ผลักออกไป' }[how]; sys(room, `🤼 ${e.name} ${what} ${b.name}: ทอย ${stat} ได้ ${sv.total} ต้องได้ ${dc} ${sv.ok ? 'ดิ้นหลุด' : 'สำเร็จ'}`, sv.ok ? 'info' : 'gold');
                if (!sv.ok) { if (how === 'push') shove(room, b, spot(room, e), 1); else { const st = how === 'hold' ? 'ถูกจับ (Grappled)' : 'ล้มลง (Prone)'; if (addStatus(b, st, 0) === false) sys(room, `🛡️ ${b.name} ไม่ติด ${st}`); else if (how === 'hold') (b.obj.esc = b.obj.esc || {})[st] = { stat, dc }; fx(room, { k: 'buff', id: b.id, ...spot(room, b), text: what }); } } return;
            }
            case 'LEGEND': if (!c.active) return 'ใช้ระหว่างต่อสู้เท่านั้น'; if (busy) return hold; return legend(room, p.id) ? undefined : 'ยังใช้ท่าบอสไม่ได้ ไม่มีใครอยู่ในระยะหรือใช้ครบแล้ว';
            case 'BOOK': {      // ตำราเวท: เรียนหรือลืมคาถา ทำได้ตอนไม่ได้สู้
                const ch = U(u.key)?.character; if (isDM || !ch) return 'ให้ผู้เล่นเลือกเอง'; if (c.active) return 'เปิดตำราตอนสู้ไม่ได้'; const has1 = (ch.book || []).includes(p.id); if (p.on === false) { ch.book = (ch.book || []).filter(k => k !== p.id); ch.armed = (ch.armed || []).filter(k => k !== p.id); return; }
                const sp = S.spellsOf(U(room.dm)).find(q => q.id === p.id), lv = levelFromXp(ch.xp || 0); if (!sp || has1) return sp ? 'เรียนไว้แล้ว' : 'ไม่พบคาถานี้'; const no = Spells.cantLearn(ch, sp, lv); if (no) return no; const max = Spells.bookSize(ch, lv); if ((ch.book || []).length >= max) return `ตอนนี้จำได้ ${max} บท ลืมสักบทก่อน`; ch.book = [...(ch.book || []), sp.id]; return;
            }
            case 'PATH': { if (isDM && p.key) { const x = room.members.includes(p.key) && U(p.key)?.character; if (!x) return 'ไม่พบผู้เล่น'; delete x.path; sys(room, `${x.name} เลือกสายอาชีพใหม่ได้`, 'info'); return; } const ch = U(u.key)?.character; if (isDM || !ch) return 'ให้ผู้เล่นเลือกเอง'; if (c.active) return 'เลือกตอนไม่ได้สู้'; const q = Paths.find(p.id); if (!q || q.cls !== ch.classKey) return 'ไม่ใช่สายของอาชีพนี้'; if (levelFromXp(ch.xp || 0) < Paths.AT) return `เลือกได้ตอนเลเวล ${Paths.AT}`; if (ch.path && ch.path !== q.id) return 'เลือกสายไปแล้ว ถ้าอยากเปลี่ยนให้บอก DM'; ch.path = q.id; Object.assign(sys(room, `🌟 ${ch.name} เลือกสาย${q.n}`, 'gold'), { secret: true, by: u.key }); return; }
            case 'ALT': { const ch = U(u.key)?.character; if (isDM || !ch) return 'ให้ผู้เล่นเลือกเอง'; if (c.active) return 'เลือกตอนไม่ได้สู้'; if (levelFromXp(ch.xp || 0) < Spells.ALT_AT) return `เรียนข้ามอาชีพได้ตอนเลเวล ${Spells.ALT_AT}`; const k = String(p.k || ''); if (k && (k === ch.classKey || k === 'custom' || !CLASSES.some(x => x.k === k))) return 'เลือกอาชีพอื่น'; ch.alt = k || undefined; const list = S.spellsOf(U(room.dm)); ch.book = (ch.book || []).filter(id => { const sp = list.find(q => q.id === id); return sp && !Spells.cantLearn(ch, sp, 20); }); if (k) Object.assign(sys(room, `🌟 ${ch.name} เริ่มเรียนวิชาของ${CLASSES.find(x => x.k === k).n}`, 'gold'), { secret: true, by: u.key }); return; }
            case 'ZONE_END': { const z = zonesOf(sc).find(z => z.id === p.id); if (!z || (!isDM && z.by !== mine)) return 'ไม่พบพื้นที่คาถานี้'; endZone(room, sc, z); return; }
            case 'PET_END': { const m = room.monsters.find(m => m.id === p.id && m.owner); if (!m || (!isDM && m.owner !== mine)) return 'ไม่พบผู้ช่วยตัวนี้'; unsummon(room, m.id); return; }
            case 'LEVEL_PICK': {
                const ch = U(u.key)?.character; if (isDM && !room.members.includes(u.key)) return 'ให้ผู้เล่นเลือกเอง'; if (!(ch.pick > 0)) return 'ยังไม่มีอะไรให้เลือก'; const lv = levelFromXp(ch.xp);
                if (p.feat) { if (!Rules.FEAT[p.feat] || Rules.hasFeat(ch, p.feat)) return 'เลือกพรสวรรค์อันอื่น'; (ch.feats = ch.feats || []).push(p.feat); if (p.feat === 'tough') { ch.maxHp += lv * 2; if (ch.hp > 0) ch.hp += lv * 2; } if (p.feat === 'well') { ch.maxSp += lv; ch.sp += lv; } Object.assign(sys(room, `🌟 ${ch.name} ได้พรสวรรค์ "${Rules.FEAT[p.feat].n}"`, 'gold'), { secret: true, by: u.key }); }
                else { if (!S.STATS.includes(p.stat)) return 'เลือกค่าพลังก่อน'; if (ch.stats[p.stat] >= 20) return 'ค่านี้เต็ม 20 แล้ว'; const was = mod(ch.stats.CON); ch.stats[p.stat] = Math.min(20, ch.stats[p.stat] + 2); ch.statsBase[p.stat] = (ch.statsBase[p.stat] || 10) + 2; const up = (mod(ch.stats.CON) - was) * lv; ch.maxHp += up; if (ch.hp > 0) ch.hp += up; Object.assign(sys(room, `🌟 ${ch.name} เพิ่ม ${p.stat} เป็น ${ch.stats[p.stat]}`, 'gold'), { secret: true, by: u.key }); }
                ch.pick--; return;
            }

            // ---------- attacks
            case 'ATK_DECLARE': {
                if (isDM) return 'ใช้ปุ่มของมอนสเตอร์แทน'; if (!c.active) return 'ต้องเริ่มการต่อสู้ก่อน'; if ((err = needStrike())) return err;
                const b = ent(room, 'm:' + p.target); if (!b?.alive || !seenByParty(room, b.id)) return 'เลือกศัตรูที่ยังยืนอยู่';
                const using = str(p.using, 60); if (!using) return 'เลือกว่าจะโจมตีด้วยอะไร';
                const known = using === 'มือเปล่า' || using === e.weapon?.name, wp = weaponProfile(e, using), info = attackInfo(room, e, b, known ? wp.range : 60); if (info.err) return info.err; if (known && wp.range <= 10) closeIn(room, e, b);
                room.action = { id: uid('a'), actor: refOf(actorId), target: refOf(b.id), using, bonus: known ? wp.bonus : castProfile(e).bonus, dc: b.ac + info.cover, dmg: known ? wp.dmg : '1d6', mode: info.mode, why: info.why, near: info.near, style: known ? wp.style : 'arcane', dt: known ? wp.dt : 'arcane', xd: known ? wp.xd : '', xt: wp.xt, weapon: known, extra: !!c.res.acted, stage: known && room.autoRules ? 'roll_hit' : 'pending', hit: null, dmgResult: null };
                spendStrike(e, c.res); if (room.action.stage === 'pending') sys(room, `🎯 ${e.name} จะโจมตี ${b.name} ด้วย ${using} · รอ DM ตั้งเกณฑ์`, 'turn'); return;
            }
            case 'ATK_APPROVE': { const a = room.action; if (a?.stage !== 'pending') return 'ไม่มีคำขอโจมตีที่รออยู่'; a.dc = int(p.dc, 1, 40, a.dc); a.dmg = validExpr(p.dmg) || a.dmg; a.stage = 'roll_hit'; sys(room, `📏 DM ตั้งเกณฑ์: ต้องทอยได้ ${a.dc} ขึ้นไปถึงจะโดน · ดาเมจ ${a.dmg}`, 'gold'); return; }
            case 'ATK_REJECT': if (!room.action) return 'ไม่มีการโจมตี'; unspend(room, room.action); room.action = null; sys(room, '✋ DM ยกเลิกการโจมตีนี้ เลือกใหม่ได้', 'bad'); return;
            case 'ATK_CANCEL': { const a = room.action; if (!a) return; if (!isDM && !(a.actor.id === u.key && a.stage === 'pending')) return 'ยกเลิกตอนนี้ไม่ได้'; if (a.stage !== 'done') unspend(room, a); room.action = null; return; }
            case 'MON_ATTACK': {
                const m = ent(room, 'm:' + p.monsterId); if (!m?.alive) return 'ไม่พบมอนสเตอร์'; if (busy) return hold;
                const b = ent(room, 'p:' + p.target); if (!b || !crew(room, sc).includes(b.key)) return 'เลือกผู้เล่นที่จะโจมตี'; const info = attackInfo(room, m, b, m.range); if (info.err) return info.err;
                room.action = monsterAction(m, b, info, p); if (c.res) c.res.acted = true; rollHit(room, u); return;
            }
            case 'MON_AUTO': if (busy) return hold; if (!monsterTurn(room)) return cur?.[0] === 'm' ? 'มอนสเตอร์ตัวนี้ลงมือไปแล้ว' : 'ยังไม่ถึงตาของมอนสเตอร์'; return;
            case 'ATK_HIT': case 'ATK_DMG': {
                const a = room.action; if (!a) return 'ไม่มีการโจมตี'; if (!(a.actor.type === 'player' ? a.actor.id === u.key : isDM)) return 'ยังไม่ถึงตาของคุณ';
                if (a.stage !== (t === 'ATK_HIT' ? 'roll_hit' : 'roll_dmg')) return 'ยังทอยตอนนี้ไม่ได้'; if (t === 'ATK_HIT' && p.insp && spark(room, u)) a.mode = a.mode === 'DIS' ? 'NORMAL' : 'ADV'; (t === 'ATK_HIT' ? rollHit : rollDmg)(room, u); return;
            }
            case 'CAST': {
                const list = S.spellsOf(U(room.dm)), sp = (isDM ? (e?.obj.moves || []).concat(list) : Spells.known(ent(room, mine)?.obj, list)).find(s => s.id === p.spell); if (!sp) return 'ตัวละครนี้ใช้ท่านี้ไม่ได้';
                if (sp.kind === 'react') { if (isDM) return 'ท่านี้ทำงานเองตอนผู้เล่นโดนโจมตี'; const ch = U(u.key).character; if (lvOf(ent(room, mine)) < sp.lvl) return `ต้องเลเวล ${sp.lvl} ก่อนถึงจะใช้ ${sp.n} ได้`; ch.armed = ch.armed?.includes(sp.id) ? ch.armed.filter(k => k !== sp.id) : [...(ch.armed || []), sp.id]; return; }
                if (sp.quick && !isDM && c.active) { if ((err = needTurn() || (c.res.quick ? 'ใช้ท่าเร็วของเทิร์นนี้ไปแล้ว' : null))) return err; }
                else if ((err = sp.kind === 'attack' && (sp.range === 'W' || /W/.test(sp.dmg)) ? needStrike() : needAction())) return err; if (isDM && e.obj.cd?.[sp.id]) return 'ท่านี้ยังไม่พร้อมใช้อีกครั้ง';
                if (sp.kind === 'attack' && !c.active) return 'ต้องเริ่มการต่อสู้ก่อน'; if (!isDM && p.target && !seenByParty(room, String(p.target))) return 'มองไม่เห็นเป้าหมาย'; if (p.target && !sc.tokens[String(p.target)] && homeOf(room, String(p.target))) return 'อยู่คนละแมพกัน';
                if (room.action?.stage === 'done') room.action = null; const er = cast(room, u, e, sp, { ...p, target: p.target ? String(p.target) : null }); return er || undefined;
            }
            case 'RESET_ACTION': if (!c.active || !c.res) return 'ยังไม่ได้เริ่มการต่อสู้'; c.res = { moved: 0, dash: 0, disengage: false, acted: false, death: false, left: 0 }; room.action = null; settleOA(room, false); sys(room, `🔁 DM ให้ ${publicName(room, cur)} ลงมือได้อีกครั้ง`, 'gold'); return;

            // ---------- DM: tokens
            case 'PLACE': return putAt(room, sc, String(p.id || ''), p.x, p.y, p.free ?? !!room.casual) ? undefined : 'ไม่พบตัวละคร';
            case 'PLACE_MANY': for (const q of (Array.isArray(p.list) ? p.list.slice(0, 60) : [])) if (sc.tokens[String(q?.id)]) putAt(room, sc, String(q.id), q.x, q.y, p.free ?? !!room.casual); return;
            // หน้าตาบนแมพ: ผู้เล่นแก้ของตัวเอง DM แก้ได้ทุกตัว
            case 'LOOK': {
                const id = isDM ? String(p.id || '') : mine, m = ent(room, id); if (!m) return 'ไม่พบตัวละคร'; const look = cleanLook({ ...(m.obj.look || {}), ...(p.look && typeof p.look === 'object' ? p.look : {}) });
                if (m.type === 'player') { m.obj.look = look; return; }
                const size = int(p.size, 1, 4, m.size), set = (o) => { o.look = { ...look }; o.size = size; }; set(m.obj);
                if (p.all) { for (const o of room.monsters) if (o.baseName === m.obj.baseName) set(o); const own = U(room.dm); let b = own.bestiary.find(q => q.name === m.obj.baseName); if (!b) { const lib = S.beastsOf(own).find(q => q.name === m.obj.baseName); if (lib) { b = structuredClone(lib); own.bestiary.push(b); own.cut = [...new Set([...(own.cut || []), lib.id])]; } } if (b) set(b); }
                for (const s of room.scenes) for (const k of Object.keys(s.tokens)) if (k[0] === 'm') { const o = ent(room, k), tk = s.tokens[k]; if (o) put(s, tk, px(tk), py(tk), true, o.size); } touch(room); return;
            }
            case 'UNPLACE': if (String(p.id)[0] === 'p') return 'เอาผู้เล่นออกจากแมพไม่ได้ ย้ายที่แทนได้'; delete sc.tokens[p.id]; return;
            case 'TOKEN_HIDE': { const k = sc.tokens[p.id]; if (!k) return 'ไม่พบตัวละครบนแมพ'; if (k.hidden) delete k.hidden; else k.hidden = true; return; }
            // ---------- DM: scenes
            case 'MAP_GEN': {
                if (room.scenes.length >= MAX_SCENES) return `เก็บแมพได้สูงสุด ${MAX_SCENES} แผ่น ลบอันเก่าก่อน`;
                const blank = p.theme === 'blank', { sc: n, spots } = makeScene({ theme: blank ? (Grid.THEMES[p.base] ? p.base : 'temple') : p.theme, w: int(p.w, p.bg ? 4 : 10, MAX_W, 34), h: int(p.h, p.bg ? 4 : 8, MAX_H, 24), seed: int(p.seed, 0, 2 ** 31, 0) || rand(1e9), name: str(p.name, 50) });
                if (blank) { n.cells = Array.from({ length: n.w * n.h }, (_, i) => { const x = i % n.w, y = Math.floor(i / n.w); return !x || !y || x === n.w - 1 || y === n.h - 1 ? '#' : '.'; }).join(''); n.spawn = { x: 2, y: n.h >> 1 }; n.name = str(p.name, 50) || 'แมพเปล่า'; n.fog = false; if (hasImg(p.bg)) { n.bg = p.bg; n.bgFit = cleanFit(p.bgFit); n.lines = p.lines !== false; n.cells = cleanCells(p.cells, n.w, n.h) || '.'.repeat(n.w * n.h); n.walls = cleanWalls(p.walls, n.w, n.h); n.fog = !!p.fog; if (p.cells || n.walls) n.spawn = startSpot(n); } }
                room.scenes.push(n); if (!p.stay) go(room, n.id); if (p.populate && !blank) populate(room, n, spots); if (p.stay) return { id: n.id }; sys(room, `🗺️ ปาร์ตี้เดินทางมาถึง "${n.name}"`, 'gold'); fx(room, { k: 'scene', name: n.name }); return { id: n.id };
            }
            case 'MAP_SWITCH': { const n = room.scenes.find(s => s.id === p.id); if (!n) return 'ไม่พบแมพ'; if (n.id === room.sceneId && !split(room)) return; go(room, n.id); room.asks = (room.asks || []).filter(a => a.stage !== 'done'); sys(room, `🗺️ ปาร์ตี้เดินทางมาถึง "${n.name}"`, 'gold'); fx(room, { k: 'scene', name: n.name }); return; }
            // แยกปาร์ตี้: ส่งบางคนไปแมพอื่น คนที่เหลืออยู่ที่เดิม
            case 'MAP_SEND': {
                const n = byId(room, p.id); if (!n) return 'ไม่พบแมพ'; const keys = [...new Set(Array.isArray(p.keys) ? p.keys : [])].filter(k => ent(room, 'p:' + k)); if (!keys.length) return 'เลือกผู้เล่นก่อน'; const move = keys.filter(k => whereIs(room, k) !== n.id); if (!move.length) return 'อยู่ที่แมพนั้นแล้ว';
                for (const k of move) moveTo(room, k, n, p.x !== undefined ? { x: +p.x || 0, y: +p.y || 0 } : null); room.asks = (room.asks || []).filter(a => !(move.includes(a.key) && a.stage === 'done')); sys(room, `🚶 ${move.map(k => ent(room, 'p:' + k).name).join(', ')} ไปที่ "${n.name}"`, 'gold'); fx(room, { k: 'scene', name: n.name, sc: n.id, who: move }); return;
            }
            case 'MAP_DELETE': if (room.scenes.length < 2) return 'ต้องเหลืออย่างน้อย 1 แมพ'; if (room.fights[p.id]?.combat.active) return 'จบการต่อสู้ก่อนลบแมพนี้'; { const gone = room.scenes.find(s => s.id === p.id); if (gone) room.monsters = room.monsters.filter(m => !gone.tokens['m:' + m.id]); } room.scenes = room.scenes.filter(s => s.id !== p.id); touch(room); ensure(room); return;
            case 'MAP_PAINT': {
                const lots = (Array.isArray(p.list) ? p.list.slice(0, 6) : [{ t: p.t, cells: p.cells }]).map(q => ({ t: q?.t, cells: cellList(sc, q?.cells) })).filter(q => q.cells.length); if (lots.some(q => !PAINT.has(q.t))) return 'พื้นแบบนี้ไม่มี'; if (!lots.length) return;
                snap(sc); const a = sc.cells.split(''); for (const q of lots) for (const [x, y] of q.cells) a[y * sc.w + x] = q.t; sc.cells = a.join(''); touch(room); return;
            }
            case 'MAP_UNDO': return timeTravel(room, sc, hist(sc).u, hist(sc).r) ? undefined : 'ไม่มีอะไรให้ย้อน';
            case 'MAP_REDO': return timeTravel(room, sc, hist(sc).r, hist(sc).u) ? undefined : 'ไม่มีอะไรให้ทำซ้ำ';
            case 'MAP_PROP': { const old = p.id && sc.props.find(q => q.id === p.id); if (!old && sc.props.length >= 250) return 'ของตกแต่งเยอะเกินไป'; const q = cleanProp(sc, p, old || {}, room); if (!q.ic && !q.tx && q.ev) q.ic = q.ev.gift ? 'chest' : 'footprint'; if (!q.ic && !q.tx) return 'เลือกของหรือพิมพ์ข้อความก่อน'; snap(sc); if (old) sc.props = sc.props.map(x => x === old ? q : x); else sc.props.push(q); return { id: q.id }; }
            case 'MAP_PROP_DEL': if (!sc.props.some(q => q.id === p.id)) return; snap(sc); sc.props = sc.props.filter(q => q.id !== p.id); return;
            case 'MAP_RESIZE': {
                const w = int(p.w, 4, MAX_W, sc.w), hh = int(p.h, 4, MAX_H, sc.h); if (w === sc.w && hh === sc.h) return; snap(sc); if (sc.bg && !sc.bgFit) sc.bgFit = { x: 0, y: 0, w: sc.w, h: sc.h }; resize(room, sc, w, hh); return;
            }
            // เปลี่ยนรูปหรือจัดตารางให้ตรงกับรูปของแมพที่มีอยู่
            case 'MAP_FIT': { if (!hasImg(p.bg ?? sc.bg)) return 'ไม่พบรูปนี้'; const w = int(p.w, 4, MAX_W, sc.w), hh = int(p.h, 4, MAX_H, sc.h); snap(sc); if (!sc.bg) sc.cells = '.'.repeat(sc.w * sc.h); sc.bg = p.bg ?? sc.bg; if (w !== sc.w || hh !== sc.h) resize(room, sc, w, hh); sc.bgFit = cleanFit(p.bgFit); if (p.lines !== undefined) sc.lines = !!p.lines;
                if (p.walls !== undefined) { const ok = (id) => { const e = ent(room, id), t = sc.tokens[id]; return !!e && Grid.canStand(sc, t.x, t.y, e.size); }, free = Object.keys(sc.tokens).filter(ok); sc.walls = cleanWalls(p.walls, sc.w, sc.h); sc.cells = cleanCells(p.cells, sc.w, sc.h) || sc.cells;
                    // กำแพงจากรูปใหม่ทับตัวไหน ขยับตัวนั้นออกไปช่องว่างใกล้สุด
                    for (const id of free) if (!ok(id)) place(room, sc, id, { ...sc.tokens[id] });
                    if (p.fog !== undefined) sc.fog = !!p.fog; if (!Grid.walkable(sc, sc.spawn.x, sc.spawn.y)) sc.spawn = startSpot(sc); } touch(room); vision(room); return; }
            // กำแพงบางและประตูบนเส้นระหว่างช่อง: list = [{ x, y, side: 'r' | 'b', v: 0 ลบ 1 กำแพง 2 ประตูปิด 3 ประตูเปิด }]
            case 'MAP_EDGE': {
                const list = (Array.isArray(p.list) ? p.list.slice(0, 4000) : []).filter(q => q && (q.side === 'r' || q.side === 'b') && [0, 1, 2, 3].includes(q.v) && q.x >= 0 && q.y >= 0 && q.x < sc.w && q.y < sc.h && Number.isInteger(q.x) && Number.isInteger(q.y)); if (!list.length) return;
                snap(sc); sc.walls = sc.walls || '0'.repeat(sc.w * sc.h); for (const q of list) sc.walls = Grid.setEdge(sc, q.x, q.y, q.side, q.v); sc.walls = cleanWalls(sc.walls, sc.w, sc.h); touch(room); return;
            }
            case 'MAP_COPY': { const s = room.scenes.find(q => q.id === p.id) || sc; if (room.scenes.length >= MAX_SCENES) return `เก็บแมพได้สูงสุด ${MAX_SCENES} แผ่น ลบอันเก่าก่อน`; const n = { ...JSON.parse(JSON.stringify(s)), id: uid('sc'), name: str(s.name + ' (สำเนา)', 50), tokens: {}, last: undefined, explored: '0'.repeat(s.w * s.h) }; room.scenes.push(n); return { id: n.id }; }
            case 'MAP_IMPORT': {
                if (room.scenes.length >= MAX_SCENES) return `เก็บแมพได้สูงสุด ${MAX_SCENES} แผ่น ลบอันเก่าก่อน`; const d = p.data || {}, w = int(d.w, 4, MAX_W, 0), hh = int(d.h, 4, MAX_H, 0); if (!w || !hh || typeof d.cells !== 'string' || d.cells.length !== w * hh || [...d.cells].some(ch => !PAINT.has(ch))) return 'ไฟล์นี้ไม่ใช่แมพของเกมนี้';
                const n = { id: uid('sc'), name: str(d.name, 50) || 'แมพที่นำเข้า', theme: Grid.THEMES[d.theme] ? d.theme : 'dungeon', w, h: hh, cells: d.cells, walls: cleanWalls(d.walls, w, hh), light: d.light === 'dark' ? 'dark' : 'bright', fog: d.fog !== false, bg: hasImg(d.bg) ? d.bg : null, bgFit: hasImg(d.bg) ? cleanFit(d.bgFit) : null, lines: d.lines !== false, explored: '0'.repeat(w * hh), tokens: {}, traps: [], props: [], spawn: { x: int(d.spawn?.x, 0, w - 1, 1), y: int(d.spawn?.y, 0, hh - 1, 1) } };
                for (const q of (Array.isArray(d.traps) ? d.traps : []).slice(0, 60)) n.traps.push({ x: int(q?.x, 0, w - 1, 0), y: int(q?.y, 0, hh - 1, 0), dmg: validExpr(q?.dmg) || '2d6', dc: int(q?.dc, 1, 30, 13), found: false });
                for (const q of (Array.isArray(d.props) ? d.props : []).slice(0, 250)) if (q && typeof q === 'object') { const c1 = cleanProp(n, q); if (c1.ic || c1.tx) n.props.push(c1); } room.scenes.push(n); return { id: n.id };
            }
            case 'MAP_FOG': { const a = p.all ? Array(sc.w * sc.h).fill(p.on ? '0' : '1') : sc.explored.split(''); if (!p.all) for (const [x, y] of cellList(sc, p.cells)) a[y * sc.w + x] = p.on ? '0' : '1'; sc.explored = a.join(''); touch(room); return; }
            case 'HOUSE': if (!Rules.HOUSE_KEYS.has(p.k)) return 'ไม่มีกติกาข้อนี้'; (room.rules = room.rules || {})[p.k] = !!p.v; if (!p.v) delete room.rules[p.k]; sys(room, `${p.v ? '📜 DM เปิดใช้กติกาเสริม' : '📜 DM ปิดกติกาเสริม'}: ${Rules.HOUSE.flatMap(g => g[1]).find(x => x[0] === p.k)[1]}`, 'gold'); return;
            case 'MAP_SET': if (p.sky !== undefined && Object.hasOwn(Rules.SKY, p.sky) && p.sky !== (sc.sky || '')) { sc.sky = p.sky || undefined; sys(room, p.sky ? `🌦️ ${sc.name}: ${Rules.SKY[p.sky].join(' ')}` : `🌤️ ${sc.name}: อากาศกลับมาปกติ`, 'info'); } if (p.name !== undefined) sc.name = str(p.name, 50) || sc.name; if (p.light) sc.light = p.light === 'dark' ? 'dark' : 'bright'; if (p.fog !== undefined) sc.fog = !!p.fog; if (Grid.THEMES[p.theme]) sc.theme = p.theme; if (p.lines !== undefined) sc.lines = !!p.lines; if (p.bg !== undefined) { sc.bg = hasImg(p.bg) ? p.bg : null; sc.bgFit = null; } touch(room); return;
            case 'MAP_TRAP': { const x = int(p.x, 0, sc.w - 1, 0), y = int(p.y, 0, sc.h - 1, 0), ex = sc.traps.find(q => q.x === x && q.y === y); if (ex) { snap(sc); sc.traps = sc.traps.filter(q => q !== ex); return; } if (!Grid.walkable(sc, x, y)) return 'วางกับดักได้เฉพาะช่องที่เดินผ่านได้'; if (sc.traps.length >= 60) return 'กับดักเยอะเกินไป'; snap(sc); sc.traps.push({ x, y, dmg: validExpr(p.dmg) || '2d6', dc: int(p.dc, 1, 30, 13), found: false }); return; }
            case 'MAP_SPAWN': snap(sc); sc.spawn = { x: int(p.x, 0, sc.w - 1, 0), y: int(p.y, 0, sc.h - 1, 0) }; return;
            case 'MAP_GATHER': if (sc.id !== room.sceneId || split(room)) { go(room, sc.id); sys(room, `🗺️ ปาร์ตี้มารวมกันที่ "${sc.name}"`, 'gold'); } for (const k of room.members) delete sc.tokens['p:' + k]; for (const k of room.members) place(room, sc, 'p:' + k, p.x !== undefined ? { x: +p.x, y: +p.y } : sc.spawn); return;
            case 'SET_OPT': if (!['autoRules', 'autoMon', 'lockMove', 'casual', 'askUse', 'npcAuto', 'roam', 'askAny'].includes(p.k)) return 'คำสั่งไม่ถูกต้อง'; if (p.k === 'casual' && !!p.v !== !!room.casual) { if (!p.v) snapAll(room); sys(room, p.v ? '🎲 DM เปลี่ยนเป็นโหมดสบาย ๆ เดินได้อิสระ' : '📐 DM เปลี่ยนเป็นโหมดจริงจัง เดินตามช่องและคิดระยะ', 'gold'); room.trek = {}; } if (p.k === 'roam' && !!p.v !== !!room.roam) { room.trek = {}; if (!room.casual) sys(room, p.v ? '🚶 DM เปิดให้เดินอิสระนอกการต่อสู้' : '🚶 เดินได้ทีละช่วง แล้วรอ DM เล่าต่อ', 'info'); } room[p.k] = !!p.v; return;
            case 'REWARD_ALL': {
                const dead = room.monsters.filter(m => m.down), who = room.members.filter(k => U(k)?.character); if (!dead.length) return 'ยังไม่มีศัตรูที่ถูกปราบ'; if (!who.length) return 'ไม่มีผู้เล่นรับรางวัล';
                const gold = dead.reduce((a, m) => a + m.gold, 0), xp = dead.reduce((a, m) => a + m.xp, 0), ge = Math.floor(gold / who.length), xe = Math.floor(xp / who.length), lines = [`💰 ${gold} G · ⭐ ${xp} XP (คนละ ${ge} G, ${xe} XP)`]; let n = 0;
                who.forEach((k, i) => { const ch = U(k).character; ch.gold += ge + (i ? 0 : gold - ge * who.length); gainXp(room, k, xe); });
                for (const m of dead) for (const it of m.loot) { const k = who[n++ % who.length]; addToInv(U(k).character, it, it.qty); lines.push(`${gl(it.icon)}${it.name} x${it.qty} → ${displayName(k)}`); }
                addLog(room, { kind: 'loot', text: `🏆 เก็บรางวัลจากศัตรู ${dead.length} ตัว`, lines }); for (const m of dead) S.removeFromCombat(room, 'monster', m.id); room.monsters = room.monsters.filter(m => !m.down); return;
            }
        }
        return 'คำสั่งไม่ถูกต้อง';
    }
    // จุดเริ่มของแมพที่มาจากรูป: ช่องโล่งในพื้นที่ใหญ่สุดที่เดินถึงกัน ใกล้ขอบซ้าย
    function startSpot(m) {
        const seen = new Set(), open = { w: m.w, h: m.h, cells: m.cells.replace(/[+X]/g, '/'), walls: m.walls && [...m.walls].map(c => { let v = parseInt(c, 16); if ((v & 3) === 2) v |= 1; if (v >> 2 === 2) v |= 4; return v.toString(16); }).join('') }; let best = [];
        for (let i = 0; i < m.w * m.h; i++) { if (seen.has(i) || !Grid.canStand(open, i % m.w, i / m.w | 0, 1)) continue; const area = [...Grid.reach(open, { x: i % m.w, y: i / m.w | 0, size: 1 }, 9999, {}).cost.keys()]; for (const k of area) seen.add(k); if (area.length > best.length) best = area; }
        const room = (k) => Grid.DIRS.filter(([a, b]) => Grid.canStand(m, k % m.w + a, (k / m.w | 0) + b, 1) && Grid.step(m, k % m.w, k / m.w | 0, k % m.w + a, (k / m.w | 0) + b)).length, k = best.sort((a, b) => (room(b) >= 5) - (room(a) >= 5) || a % m.w - b % m.w || Math.abs((a / m.w | 0) - m.h / 2) - Math.abs((b / m.w | 0) - m.h / 2))[0] ?? 0;
        return { x: k % m.w, y: k / m.w | 0 };
    }
    // พาทั้งปาร์ตี้ไปแมพเดียวกัน
    function go(room, id) { endAll(room, id); room.sceneId = id; room.at = {}; if (focus.has(room)) focus.set(room, id); S.onGo?.(room); touch(room); ensure(room); }
    // คำสั่งนี้เกิดที่แมพไหน: ผู้เล่น = แมพที่ตัวเองยืน · DM = แมพที่กำลังดู เว้นแต่เรื่องของการต่อสู้และคำขอที่ผูกกับแมพอื่น
    const FIGHT_ACTS = new Set(['ATK_APPROVE', 'ATK_REJECT', 'ATK_CANCEL', 'ATK_HIT', 'ATK_DMG', 'OA', 'MON_ATTACK', 'MON_AUTO', 'LEGEND', 'RESET_ACTION', 'CAST', 'DASH', 'DISENGAGE', 'DODGE', 'STAND', 'HIDE', 'READY', 'GRAPPLE', 'COMBAT_NEXT', 'COMBAT_PREV', 'COMBAT_END', 'END_TURN', 'SET_INIT']);
    function focusFor(room, key, p, look) {
        if (room.dm !== key) return whereIs(room, key); if (FIGHT_ACTS.has(p.type)) { const f = fights(room), here = byId(room, look) ? look : room.sceneId, id = [p.fight, here].find(x => f.some(s => s.id === x)) || (f.length === 1 && f[0].id); if (id) return id; }      // ศึกที่ระบุมา ศึกบนแมพที่ดูอยู่ หรือศึกเดียวที่มี
        if (p.type === 'RULE' || p.type === 'OUTCOME') { const a = (room.asks || []).find(x => x.id === p.id); if (a) return whereIs(room, a.key); } if (byId(room, p.scene)) return p.scene;
        if (p.type === 'DM_DO' && p.target) { const s = homeOf(room, String(p.target)); if (s) return s.id; } return byId(room, look) ? look : room.sceneId;
    }
    function levelUp(room, k) { const e = ent(room, 'p:' + k), p = e && spot(room, e); if (p) fx(room, { k: 'level', id: e.id, ...p }); }
    // เติมมอนสเตอร์ด้วยงบเดียวกับเกจความยาก: รวมทั้งแมพไม่เกิน "พอดี" แมพโล่งที่ทุกกลุ่มเข้ามาพร้อมกันจึงยังสู้ไหว แบ่งเป็นสามกลุ่มตามระยะทาง
    function populate(room, sc, spots) {
        const party = room.members.map(k => U(k)?.character).filter(Boolean), purse = Rules.budget(party.length ? party.map(ch => levelFromXp(ch.xp)) : [1])[1], all = S.beastsOf(U(room.dm)).filter(b => b.xp > 0 && !b.ally), home = all.filter(b => b.where?.includes(sc.theme)), book = home.length > 8 ? home : all;
        const far = spots.filter(s => s.d >= 9); if (!far.length) return;
        for (const [frac, k] of [[.35, .27], [.65, .33], [.95, .4]]) {
            let budget = Math.max(25, purse * k), n = 0; const at = far[Math.min(far.length - 1, Math.floor(far.length * frac))];
            while (n < 5) { const fit = book.filter(b => b.xp <= budget); if (!fit.length) break; const max = Math.max(...fit.map(b => b.xp)), pick = fit.filter(b => b.xp >= max / 2), b = pick[rand(pick.length) - 1]; budget -= b.xp; n++; S.spawnMonster(room, b, at, sc); }
        }
        const free = far.filter(s => '._'.includes(Grid.at(sc, s.x, s.y))); for (let i = 0; i < Math.min(4, free.length / 25); i++) { const s = free[rand(free.length) - 1]; if (!sc.traps.some(q => q.x === s.x && q.y === s.y)) sc.traps.push({ x: s.x, y: s.y, dmg: '1d10', dc: 12 + rand(3), found: false }); }
    }

    const House = require('./house.js')({ rand, mod, rollExpr, sys, addLog, levelFromXp, U, ent, crew, scene, others, body, hostile, helpless, addStatus, savingThrow, opportunity, hurt, spot, fx, shove, weaponProfile, publicName, victory });
    const canStandAt = (room, e, x, y) => { const sc = scene(room); return Grid.canStand(sc, x, y, e.size, cellsOf(room, sc, others(room, sc, e))); };
    return { trek, House, thing, operate, hooks, cleanGift, gift, touchable, giveItem: (ch, name) => addToInv(ch, { name, icon: 'swap-bag', type: 'misc' }, 1), on, whereIs, crew, split, occupied, homeOf, fightScene, fight, fights, fightOf, endAll, hydrate, focusFor, moveTo, endFight, mainScene, MAX_SCENES, populate, hurt, heal, shove, d20, currentId, saveBonus, savingThrow, legend, spark, passive, hostile, gear, guardOf, endConc, dropStatus, note, make: makeScene, go, takeMonsterTurn: monsterTurn, vision, canStandAt, ACTS, handle, ensure, scene, view, touch, takeFx, filterFx, seenByParty, publicName, turnStart, turnEnd, combatEnd, inCombat, encounter, elsewhere, joiners, outOfFight, schedule, cleanSpell, quit, victory, unspend, place, put, putAt, zonesOf, endZone, unsummon, petsOf, side, moment, levelUp, fx, ent, spot, addStatus };
};
