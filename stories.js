// =====================================================================
//  เรื่องและอีเวนต์สำเร็จรูป: DM กดทีละปุ่ม ที่เหลือระบบทำให้
//  เนื้อหาอยู่ใน content/ ไฟล์นี้คือตัวเดินเรื่อง: เปิดแมพ วางตัวละคร ขึ้นบทให้อ่าน เรียกทอย แจกเบาะแส และจำทางเลือก
//  DM แก้ได้ทุกอย่างระหว่างเล่น และย้อนได้ด้วยปุ่มย้อน
// =====================================================================
const Grid = require('./public/grid.js');
const Rules = require('./public/rules.js');
const M = require('./content/monsters.js');
const Maps = require('./content/maps.js');
const Items = require('./content/items.js');
const Places = require('./content/places.js');
const STORIES = require('./content/stories.js');
const EVENTS = require('./content/events.js');

module.exports = function createStories(S, B, Play) {
    const { U, uid, int, str, rand, validExpr, rollExpr, levelFromXp, cleanItem, addToInv, addLog, sys, displayName, spawnMonster, startFight, gainXp, rest, defaultShop, stockShop } = S;
    const { fx, spot, ent, scene, hurt, heal, addStatus, make, go, touch, ensure } = B;
    const heroes = (room) => room.members.filter(k => U(k)?.character), size = (room) => heroes(room).length || 4;
    const levels = (room) => heroes(room).map(k => levelFromXp(U(k).character.xp || 0)), avg = (room) => { const l = levels(room); return l.length ? l.reduce((a, b) => a + b, 0) / l.length : 1; };
    const storyOf = (id) => STORIES.find(s => s.id === id), eventOf = (id) => EVENTS.find(e => e.id === id);

    // ---------------------------------------------------------------- เงื่อนไข "flag !flag mole=anan clock>=3 clue:x done:y" ต้องจริงทุกข้อ
    function test(st, cond) {
        return !cond || String(cond).split(/\s+/).every(c => {
            const no = c[0] === '!', q = no ? c.slice(1) : c; let v, m;
            if ((m = /^clock(>=|<|=)(\d+)$/.exec(q))) v = m[1] === '>=' ? st.clock >= +m[2] : m[1] === '<' ? st.clock < +m[2] : st.clock === +m[2];
            else if ((m = /^(clue|done):(.+)$/.exec(q))) v = m[1] === 'clue' ? st.clues.includes(m[2]) : Object.keys(st.done).some(k => k === m[2] || (k.startsWith(m[2] + '/') && !k.endsWith('/skip')));
            else if ((m = /^clues>=(\d+)$/.exec(q))) v = st.clues.length >= +m[1];
            else if ((m = /^(\w+)=(\w+)$/.exec(q))) v = st.vars[m[1]] === m[2]; else v = !!st.flags[q]; return no ? !v : v;
        });
    }
    // {mole} = ชื่อคนที่สุ่มได้, {mole.look} = ข้อมูลของคนนั้น
    const fill = (d, st, text) => String(text || '').replace(/ ๆ/g, '\u00a0ๆ').replace(/\{(\w+)(?:\.(\w+))?\}/g, (all, k, f) => { const who = (d?.cast || []).find(c => c.id === (st?.vars?.[k] || k)); return who ? String(who[f || 'n'] ?? all) : all; });

    // ---------------------------------------------------------------- ตัวละคร: หาแบบจากสมุดของ DM ก่อน (เผื่อแก้ไว้) แล้วค่อยคลังกลาง
    function beast(room, name) { return S.beastsOf(U(room.dm)).find(b => b.name === name) || M.find(name) || S.defaultBestiary(S.defaultShop()).map(b => ({ ...b, ...M.UPGRADE[b.name] })).find(b => b.name === name) || null; }
    // ปรับให้พอดีกับเลเวลปาร์ตี้จริง: เรื่องที่เขียนไว้เลเวล 3 เล่นตอนเลเวล 1 หรือ 6 ก็ยังสนุก
    const swell = (expr, f, plus) => { if (!expr) return expr; let s = String(expr).replace(/(\d*)d(\d+)/, (_, n, d) => `${Math.max(1, Math.round((+n || 1) * f))}d${d}`); if (!plus) return s; const m = /([+-]\d+)$/.exec(s), v = (m ? +m[1] : 0) + plus; if (m) s = s.slice(0, m.index); return s + (v ? (v > 0 ? '+' + v : v) : ''); };
    function tune(tpl, delta) {
        const d = Math.max(-6, Math.min(10, Math.round(delta))); if (!d) return tpl; const f = d < 0 ? Math.max(.35, 1 + d * .17) : 1 + d * .2, up = Math.round(d / 3), half = Math.trunc(d / 2);
        const ex = (o) => o && ({ ...o, dmg: swell(o.dmg, d < 0 ? Math.max(.5, 1 + d * .13) : 1 + d * .1, 0), dc: o.dc ? Math.max(9, o.dc + up) : o.dc });
        return { ...tpl, hp: Math.max(3, Math.round(tpl.hp * f)), atk: Math.max(2, tpl.atk + up), ac: Math.max(9, tpl.ac + Math.max(-2, up)), dmg: swell(tpl.dmg, d < -3 ? .6 : d > 5 ? 1.5 : 1, half), dc: tpl.dc ? Math.max(9, tpl.dc + up) : tpl.dc, xp: Math.max(5, Math.round(tpl.xp * f)), gold: Math.round((tpl.gold || 0) * f), on: ex(tpl.on), moves: tpl.moves?.map(ex), multi: d < -2 && tpl.multi > 1 ? tpl.multi - 1 : tpl.multi, regen: tpl.regen ? Math.max(1, Math.round(tpl.regen * f)) : tpl.regen };
    }
    // ตัวละครที่ยืมร่างมอนสเตอร์ตัวใหญ่มาแต่ลดความเก่งลง ให้ XP และเงินตามความเก่งจริง ไม่ใช่ตามตัวที่ยืมมา
    const might = (m) => { const [, n, s, b] = /^(\d+)d(\d+)([+-]\d+)?/.exec(m.dmg || '') || [0, 0, 0, 0]; return m.hp * Math.max(1, n * (+s + 1) / 2 + +(b || 0)) * (m.multi || 1); };
    const worth = (o, base) => { const f = might(o) / Math.max(1, might(base)); if (f < 1) { o.xp = Math.round((base.xp || 0) * f); o.gold = Math.round((base.gold || 0) * Math.max(.5, f)); } };
    function actor(room, d, st, q) {
        const c = (d?.cast || []).find(x => x.id === (st?.vars?.[q.npc] || q.npc)); if (q.npc && !c) return null; const base = beast(room, q.foe || c.beast || 'ชาวบ้าน') || M.find('ชาวบ้าน');
        const o = { ...base, ...(c?.stat || {}), ...(q.stat || {}) }; if (c?.stat && c.stat.xp === undefined) worth(o, base); if (o.mvd) { o.moves = (o.moves || []).map(x => x.dmg ? { ...x, dmg: o.mvd } : x); delete o.mvd; } if (c) { o.name = c.n; if (c.look) o.look = { img: 'art:' + c.look, style: 'stand', scale: c.scale || 1, flip: false }; if (c.icon) { o.icon = c.icon; if (!c.look) o.look = null; } o.ally = q.npc && !q.enemy ? true : undefined; o.notes = c.secret || ''; }
        if (q.name) o.name = q.name; if (q.scale && o.look) o.look = { ...o.look, scale: q.scale }; if (q.look) o.look = { img: 'art:' + q.look, style: 'stand', scale: q.scale || 1, flip: false }; if (q.ally !== undefined) o.ally = q.ally || undefined; if (o.ally) { o.xp = 0; return o; } delete o.ally;
        return tune(o, st?.tune === false ? 0 : avg(room) - (d?.lv ? (d.lv[0] + d.lv[1]) / 2 : base.lv === undefined ? avg(room) : avg(room)));
    }
    // จุดวาง: ตัวเลขบนแมพที่วาดไว้ หรือ 0 ถึง 1 = ลึกแค่ไหนจากจุดเริ่ม
    function where(sc, at, near) {
        if (typeof at === 'string' && sc.marks?.[at]) return sc.marks[at]; if (typeof at === 'object' && at) return at;
        const r = Grid.reach(sc, { ...sc.spawn, size: 1 }, 999, {}), all = [...r.cost.entries()].filter(([, c]) => c >= (near ? 2 : 3)).sort((a, b) => a[1] - b[1]); if (!all.length) return sc.spawn;
        const f = typeof at === 'number' ? at : .5, k = all[Math.min(all.length - 1, Math.floor(all.length * f))][0]; return { x: k % sc.w, y: Math.floor(k / sc.w) };
    }
    function spawn(room, d, st, q, sc) {
        const tpl = actor(room, d, st, q); if (!tpl) return []; const n = q.npc || q.one ? 1 : Math.max(1, Math.round((q.n || 1) * size(room) / 4)), at = where(sc, q.at), out = [];
        // ตัวที่ล้มไปแล้วในฉากก่อน ๆ เก็บออกเมื่อเริ่มเยอะ เรื่องยาวจะได้ไม่ชนเพดานแล้วบอสไม่โผล่
        if (room.monsters.length >= 80) { const old = room.monsters.filter(m => m.down && !scene(room)?.tokens['m:' + m.id]); for (const m of old) for (const s of room.scenes) delete s.tokens['m:' + m.id]; room.monsters = room.monsters.filter(m => !old.includes(m)); }
        for (let i = 0; i < n; i++) { if (room.monsters.length >= 240) break; const m = spawnMonster(room, tpl, at, sc); if (q.hide && sc.tokens['m:' + m.id]) sc.tokens['m:' + m.id].hidden = true; if (q.npc) m.cast = st?.vars?.[q.npc] || q.npc; if (q.foe) m.src = q.foe; if (q.tag) m.tag = q.tag; out.push(m); } return out;
    }

    // ---------------------------------------------------------------- แมพ: สร้างตอนไปถึงครั้งแรก
    // rows = วาดเอง: P จุดเริ่ม ตัวเลขและตัวอักษร a-n คือจุดอ้างอิง นอกนั้นคือพื้นตามปกติ
    function draw(o) {
        if (!o.rows) { const { sc, spots } = make({ theme: o.theme, w: o.w || 30, h: o.h || 20, seed: o.seed || rand(1e9), name: o.name }); if (o.inside) { const at = spots.filter(q => Grid.at(sc, q.x, q.y) === '_')[2]; if (at) sc.spawn = { x: at.x, y: at.y }; } if (o.light) sc.light = o.light; return sc; }
        const { sc } = make({ theme: o.theme, w: 12, h: 10, seed: 1, name: o.name }), { w, h, rows, marks, spawn: start } = Maps.clean(o.rows, o.base, o.floor), cells = rows.join(''); if (start) sc.spawn = start;
        if (o.bg) Object.assign(sc, { bg: o.bg, bgFit: { x: 0, y: 0, w, h }, lines: false }); Object.assign(sc, { w, h, cells, walls: o.walls || null, marks, explored: '0'.repeat(w * h), light: o.light || 'bright', fog: o.fog !== false, tokens: {}, traps: [], props: [] }); return sc;
    }
    function open(room, d, st, s) {
        let sc = room.scenes.find(x => x.id === st.maps[s.id]);
        if (!sc) {
            if (room.scenes.length >= B.MAX_SCENES) { const old = room.scenes.find(x => x.tale && !B.occupied(room, x)); if (!old) return 'แมพเยอะเกินไป ลบแมพเก่าก่อน'; room.monsters = room.monsters.filter(m => !old.tokens['m:' + m.id]); room.scenes = room.scenes.filter(x => x !== old); }
            sc = draw({ ...s.map, name: s.name }); sc.tale = d.id; if (!s.map.light && room.casual) sc.light = 'bright'; room.scenes.push(sc); st.maps[s.id] = sc.id;
            for (const p of s.props || []) { const at = where(sc, p.at); sc.props.push({ id: uid('pr'), x: at.x + (p.dx || 0), y: at.y + (p.dy || 0), s: p.s || 1, ic: p.ic || '', tx: p.tx || '', note: p.note || '', hide: !!p.hide, c: p.c || 0 }); }
            for (const t of s.traps || []) { const at = where(sc, t.at); sc.traps.push({ x: at.x, y: at.y, dmg: tune({ hp: 1, atk: 0, ac: 10, xp: 0, dmg: t.dmg || '2d6' }, avg(room) - (d.lv[0] + d.lv[1]) / 2).dmg, dc: t.dc || 13, dt: t.dt, status: t.status, found: false }); }
            for (const q of s.foes || []) if (test(st, q.if)) spawn(room, d, st, q, sc);
        }
        go(room, sc.id); st.at = s.id; if (!st.seen.includes(s.id)) st.seen.push(s.id); fx(room, { k: 'scene', name: sc.name }); return sc;
    }

    // ---------------------------------------------------------------- คำสั่งในเรื่อง: ทำทีละอย่าง คืนสรุปให้ DM
    const say = (room, name, desc) => { desc = S.retell ? S.retell(room, desc) : desc; room.event = { name: str(name, 80), desc: str(desc, 900), img: null, t: Date.now() }; addLog(room, { kind: 'event', text: room.event.name, desc: room.event.desc }); };
    // แยกกันอยู่คนละแมพ: เรื่องที่เกิดกับตัวละครโดนเฉพาะคนที่อยู่ตรงนั้น ส่วนเงิน XP และของเป็นของทั้งปาร์ตี้
    const near = (room) => { const l = B.crew(room, scene(room)); return l.length ? l : heroes(room); };
    function whom(room, w, got, local) { const all = local ? near(room) : heroes(room); if (w === 'one') return all.length ? [all[rand(all.length) - 1]] : []; if (w === 'failed') return all.filter(k => got?.[k] === false); if (w === 'passed') return all.filter(k => got?.[k]); return all; }
    const amount = (v) => typeof v === 'string' ? Math.max(1, rollExpr(v)?.total || 1) : v;
    function run(room, d, st, ops, ctx = {}) {
        const out = []; let sc = scene(room);
        for (const o of ops || []) {
            if (o.if && !test(st, o.if)) continue; const each = (f) => { for (const k of whom(room, o.who, ctx.got, !!(o.dmg || o.status || o.heal || o.clean))) f(U(k).character, k, ent(room, 'p:' + k)); };
            if (o.say) say(room, fill(d, st, o.title || ctx.title), fill(d, st, o.say));
            if (o.foe || o.npc) { const made = spawn(room, d, st, o, sc); if (made.length) { out.push(`วาง ${made[0].baseName} ${made.length} ตัว${o.hide ? ' (ซ่อนอยู่)' : ''}`); for (const m of made) if (!m.ally) S.addToCombat(room, 'monster', m.id); for (const m of made) { const p = spot(room, ent(room, 'm:' + m.id)); if (p && !o.hide) fx(room, { k: 'buff', id: 'm:' + m.id, ...p, text: o.npc ? '' : '!' }); } } }
            if (o.gold) { each(ch => { ch.gold += amount(o.gold); }); out.push(`เงินคนละ ${o.gold}`); }
            if (o.xp) { each((ch, k) => gainXp(room, k, o.xp)); out.push(`XP คนละ ${o.xp}`); }
            if (o.level) { each((ch, k) => { const need = S.XP_TABLE[levelFromXp(ch.xp || 0)]; if (need !== undefined) gainXp(room, k, need - (ch.xp || 0)); }); out.push('ทั้งปาร์ตี้เลเวลอัป'); }
            if (o.item) { const it = Items.find(o.item) || (d?.items || {})[o.item] || defaultShop().find(x => x.name === o.item); if (it) { const list = whom(room, o.who || 'one', ctx.got); for (const k of list) addToInv(U(k).character, it, o.n || 1); if (list.length) { const line = `${it.name}${o.n > 1 ? ' x' + o.n : ''} ให้ ${list.map(displayName).join(', ')}`; out.push(line); addLog(room, { kind: 'loot', text: '🎁 ได้ของ', lines: [line, it.desc].filter(Boolean) }); } } }
            if (o.loot) { const g = Items.loot(avg(room), rand, o.loot), who = heroes(room); if (who.length) { const ge = Math.max(1, Math.floor(g.gold / who.length)), lines = [`เงินคนละ ${ge}`]; for (const k of who) U(k).character.gold += ge; g.items.forEach((it, i) => { const k = who[(rand(who.length) + i) % who.length]; addToInv(U(k).character, it); lines.push(`${it.name} (${Rules.RARITY[it.rar]}) ให้ ${displayName(k)}`); }); addLog(room, { kind: 'loot', text: '🎁 เปิดหาของ', lines }); out.push(...lines); } }
            if (o.heal) { each((ch, k, e) => heal(room, e, o.heal === 'full' ? ch.maxHp : amount(o.heal))); out.push('ฟื้น HP'); }
            if (o.rest) { rest(room, o.rest === 'long'); out.push(o.rest === 'long' ? 'พักยาวแล้ว' : 'พักสั้นแล้ว'); }
            if (o.status) { each((ch, k, e) => { if (addStatus(e, o.status, o.rounds || 0) !== false) { const p = spot(room, e); if (p) fx(room, { k: 'buff', id: e.id, ...p, text: o.status.replace(/\s*\(.*/, '') }); } }); out.push(`ติด ${o.status}`); }
            if (o.clean) { each(ch => { ch.statuses = ch.statuses.filter(s => !s.includes(o.clean)); }); }
            if (o.dmg) { const r = rollExpr(o.dmg).total, lines = []; each((ch, k, e) => { const q = hurt(room, e, r, false, o.dt), p = spot(room, e); lines.push(`${ch.name} โดน ${q.dealt} ดาเมจ`); if (p) fx(room, { k: 'burst', id: e.id, ...p, style: { acid: 'poison', psychic: 'arcane', blunt: 'nature', pierce: 'slash' }[o.dt] || o.dt || 'slash', dmg: q.dealt }); }); if (lines.length) addLog(room, { kind: 'loot', text: `💥 ${str(o.why || ctx.title, 80)}`, lines }); out.push(...lines); }
            if (o.insp) { each(ch => { ch.insp = true; }); out.push('ให้แรงบันดาลใจ'); sys(room, '✨ ได้แรงบันดาลใจ ใช้ทอยแบบได้เปรียบได้หนึ่งครั้ง', 'gold'); }
            if (o.light) { sc.light = o.light === 'dark' ? 'dark' : 'bright'; touch(room); out.push(o.light === 'dark' ? 'แมพมืดลง' : 'แมพสว่างแล้ว'); }
            if (o.tile) { const at = sc.marks?.[o.tile[0]]; if (at) { const a = sc.cells.split(''); a[at.y * sc.w + at.x] = o.tile[1]; sc.cells = a.join(''); touch(room); } }
            if (o.reveal) for (const id of Object.keys(sc.tokens)) if (id[0] === 'm') delete sc.tokens[id].hidden;
            if (o.gone) { const re = o.gone, hit = room.monsters.filter(m => sc.tokens['m:' + m.id] && (m.cast === re || m.baseName === re || m.tag === re || re === '*')); for (const m of hit) { S.removeFromCombat(room, 'monster', m.id); delete sc.tokens['m:' + m.id]; } room.monsters = room.monsters.filter(m => !hit.includes(m)); if (hit.length) out.push(`${hit[0].baseName} ออกจากฉาก`); }
            if (o.calm) { for (const m of room.monsters) if (sc.tokens['m:' + m.id] && (o.calm === '*' || m.cast === o.calm || m.baseName === o.calm || m.tag === o.calm)) { m.ally = true; S.removeFromCombat(room, 'monster', m.id); } out.push('ไม่เป็นศัตรูแล้ว'); if (room.combat.active && !room.combat.order.some(q => q.type === 'monster')) endFight(room); }
            if (o.anger) for (const m of room.monsters) if (m.cast === o.anger || m.baseName === o.anger || m.tag === o.anger) { if (!m.ally) continue; delete m.ally; const t = actor(room, d, st, m.cast ? { npc: m.cast, enemy: true } : { foe: m.src || m.baseName }); if (t) Object.assign(m, { hp: Math.max(1, Math.round(m.hp / m.maxHp * t.hp)), maxHp: t.hp, ac: t.ac, atk: t.atk, dmg: t.dmg, xp: t.xp }, t.multi ? { multi: t.multi } : {}); S.addToCombat(room, 'monster', m.id); out.push(`${m.name} เป็นศัตรูแล้ว`); }
            if (o.weak) for (const m of room.monsters) if (sc.tokens['m:' + m.id] && (m.cast === o.weak || m.baseName === o.weak || m.tag === o.weak)) { m.hp = Math.max(1, Math.round(m.hp * (o.by || .6))); m.maxHp = Math.max(m.hp, Math.round(m.maxHp * (o.by || .6))); if (o.ac) m.ac += o.ac; out.push(`${m.name} อ่อนแรงลง`); }
            if (o.strong) for (const m of room.monsters) if (sc.tokens['m:' + m.id] && (m.cast === o.strong || m.baseName === o.strong || m.tag === o.strong)) { m.hp = Math.round(m.hp * (o.by || 1.3)); m.maxHp = Math.round(m.maxHp * (o.by || 1.3)); out.push(`${m.name} แข็งแกร่งขึ้น`); }
            if (o.clue && !st.clues.includes(o.clue)) { const c = d.clues?.[o.clue]; if (c) { st.clues.push(o.clue); sys(room, `🔎 ได้เบาะแส: ${fill(d, st, c.n)}`, 'gold'); out.push(`เบาะแส: ${fill(d, st, c.n)}`); } }
            if (o.flag) st.flags[o.flag] = true; if (o.unflag) delete st.flags[o.unflag]; if (o.set) Object.assign(st.vars, o.set);
            if (o.clock && d.clock) out.push(...tick(room, d, st, o.clock));
            if (o.shop) { const s = Items.SHOPS.find(x => x.id === o.shop); if (s) { stockShop(U(room.dm), s); room.shopOpen = true; room.haggles = {}; sys(room, `🏪 ${s.name} เปิดแล้ว! กดปุ่ม "ร้านค้า" ด้านบนเพื่อเข้าร้าน`, 'gold'); out.push(`เปิดร้าน ${s.name}`); } }
            if (o.go) { const r = travel(room, d, st, o.go); if (typeof r === 'string') out.push(r); sc = scene(room); }
            if (o.fight) { const foes = room.monsters.some(m => !m.down && !m.ally && sc.tokens['m:' + m.id]); if (foes && !room.combat.active) { for (const id of Object.keys(sc.tokens)) if (id[0] === 'm') delete sc.tokens[id].hidden; touch(room); const er = startFight(room, o.fight === true ? null : o.fight, st.maps && !d?.ev ? foesHere(room).filter(m => !m.down) : null); out.push(er || 'เริ่มต่อสู้'); } }
        } return out;
    }
    const { endFight, endAll } = B;
    function tick(room, d, st, by) {
        const c = d.clock, was = st.clock, out = []; st.clock = Math.max(0, Math.min(c.max, st.clock + by)); if (st.clock === was) return out;
        if (st.clock > was) for (let i = was + 1; i <= st.clock; i++) { const q = c.steps?.[i - 1]; if (q) out.push(fill(d, st, q)); if (c.at?.[i] && !st.done['clock.' + i]) { st.done['clock.' + i] = 1; out.push(...run(room, d, st, c.at[i], { title: c.n })); } }
        if (c.public) sys(room, `⏳ ${c.n}: ${st.clock} จาก ${c.max}`, st.clock > was ? 'bad' : 'good'); out.push(`${c.n} ${st.clock} จาก ${c.max}`); return out;
    }
    function travel(room, d, st, to) {
        if (to.startsWith('end:')) { const e = d.endings.find(x => x.id === to.slice(4)); if (!e) return 'ไม่พบตอนจบนี้'; endAll(room); st.over = st.vars.end = e.id; st.after = (d.after || []).filter(q => test(st, q.if)).map(q => fill(d, st, q.t)); say(room, fill(d, st, e.name), fill(d, st, e.read)); room.event.after = st.after; addLog(room, { kind: 'loot', text: `📖 จบเรื่อง "${d.name}"`, lines: [e.name, ...st.after, ...run(room, d, st, e.do, { title: e.name })] }); return null; }
        const s = d.scenes.find(x => x.id === to); if (!s) return 'ไม่พบฉากนี้'; endAll(room); const r = open(room, d, st, s); if (typeof r === 'string') return r; sys(room, `🗺️ ${d.name}: ${s.name}`, 'gold'); if (s.enter && !st.done['enter.' + s.id]) { st.done['enter.' + s.id] = 1; run(room, d, st, s.enter, { title: s.name }); } return null;
    }

    // ---------------------------------------------------------------- จังหวะ (beat): อ่าน ให้ทอย ผ่านหรือไม่ผ่าน และปุ่มทางเลือก
    // ใช้ชุดเดียวกันทั้งในเรื่องยาวและอีเวนต์เดี่ยว
    const beatsOf = (d, st) => d.ev ? [d] : d.scenes.find(s => s.id === st.at)?.beats || [], keyOf = (d, st, i) => d.ev ? 'ev' : `${st.at}.${beatsOf(d, st)[i]?.id || i}`;
    const foesHere = (room) => { const sc = scene(room); return room.monsters.filter(m => sc?.tokens['m:' + m.id] && !m.ally); };
    const STAT_TH = { STR: 'แรง', DEX: 'ความคล่อง', CON: 'ความอึด', INT: 'ความฉลาด', WIS: 'การสังเกต', CHA: 'เสน่ห์' };
    const callText = (c) => c.skill ? Rules.SKILL[c.skill].n : c.save ? `ป้องกันด้วย${STAT_TH[c.save]}` : STAT_TH[c.stat];
    // เกณฑ์ขยับตามเลเวลปาร์ตี้เทียบกับเลเวลที่เรื่องตั้งใจไว้
    const shift = (room, d) => heroes(room).length ? Math.max(-2, Math.min(4, Math.round((avg(room) - (d.lv ? (d.lv[0] + d.lv[1]) / 2 : avg(room))) / 3))) : 0;
    function press(room, d, st, i, a, pick) {
        const b = beatsOf(d, st)[i]; if (!b) return 'ไม่พบขั้นนี้'; const key = keyOf(d, st, i), title = fill(d, st, b.t || b.name), mark = (k) => { st.done[`${key}/${k}`] = (st.done[`${key}/${k}`] || 0) + 1; }, got = st.rolls[key] ? Object.fromEntries(Object.entries(st.rolls[key].who).map(([k, r]) => [k, r?.ok])) : null;
        if (a === 'skip') { mark('skip'); return { lines: [] }; }
        if (a === 'read') { say(room, title, fill(d, st, b.read)); mark('read'); return { lines: run(room, d, st, b.do, { title, got }) }; }
        if (a === 'call') {
            const c = b.call; if (!c) return 'ขั้นนี้ไม่มีการทอย'; const able = near(room).filter(k => U(k).character.hp > 0), on = S.online(room), awake = able.filter(k => on.has(k)), keys = awake.length ? awake : able; if (!keys.length) return 'ยังไม่มีผู้เล่นให้ทอย'; // คนที่ออฟไลน์อยู่ทอยไม่ได้ ไม่ต้องรอ
            const up = shift(room, d), err = Play.handle(room, U(room.dm), { type: 'CALL', keys: c.who === 'one' ? [able.includes(pick) ? pick : keys[rand(keys.length) - 1]] : keys, skill: c.skill, stat: c.save || c.stat, save: !!c.save, dc: Math.max(5, c.dc + up), mode: c.mode, hide: c.hide, reason: fill(d, st, c.reason || title), fail: c.fail && { ...c.fail, dmg: tune({ hp: 1, atk: 0, ac: 9, xp: 0, dmg: c.fail.dmg }, up * 3).dmg }, tag: `${d.id}|${key}` });
            if (err) return err; st.rolls[key] = { who: {}, wait: true }; mark('call'); return { lines: [] };
        }
        if (a === 'ok' || a === 'no') { const r = b[a]; if (!r) return 'ขั้นนี้ไม่มีผลแบบนี้'; if (r.read) say(room, title, fill(d, st, r.read)); mark(a); return { lines: run(room, d, st, r.do, { title, got }) }; }
        const q = (b.acts || [])[+a]; if (!q) return 'ไม่พบปุ่มนี้'; if (!test(st, q.if)) return 'ยังเลือกทางนี้ไม่ได้'; if (q.read) say(room, fill(d, st, q.title || title), fill(d, st, q.read)); mark(+a); if (q.close && st === room.ev) { const lines = run(room, d, st, q.do, { title, got }); room.ev = null; return { lines }; } return { lines: run(room, d, st, q.do, { title, got }) };
    }
    // ผลทอยเข้ามาแล้ว: จำไว้กับขั้นที่เรียก
    function onCall(room, c) {
        if (!c.tag) return; const [id, key] = c.tag.split('|'), st = room.story?.id === id ? room.story : room.ev?.id === id ? room.ev : null; if (!st) return; st.rolls[key] = { who: c.who, wait: Object.values(c.who).some(r => !r) };
    }
    const fresh = (id) => ({ id, at: null, flags: {}, clock: 0, clues: [], vars: {}, done: {}, rolls: {}, maps: {}, seen: [] });

    const ACTS = {
        STORY_START(room, p) {
            const d = storyOf(p.id); if (!d) return 'ไม่พบเรื่องนี้'; if (B.fights(room).length) return 'จบการต่อสู้ก่อนเริ่มเรื่องใหม่'; const st = fresh(d.id);
            for (const [k, list] of Object.entries(d.roll || {})) st.vars[k] = list[rand(list.length) - 1]; Object.assign(st.vars, Object.fromEntries(Object.entries(p.vars || {}).filter(([k, v]) => d.roll?.[k]?.includes(v)))); const was = room.story; room.story = st; room.ev = null;
            const err = travel(room, d, st, d.scenes[0].id); if (err) { room.story = was; return err; } return { id: room.sceneId };
        },
        // แมพสำเร็จรูป: ภาพ กำแพง ประตู และไฟมาพร้อมกัน stay = เปิดแก้ก่อน ยังไม่พาปาร์ตี้ไป
        MAP_PLACE(room, p) {
            const q = Places.list.find(x => x.id === p.id); if (!q) return 'ไม่พบแมพนี้'; if (room.scenes.length >= B.MAX_SCENES) return `เก็บแมพได้สูงสุด ${B.MAX_SCENES} แผ่น ลบอันเก่าก่อน`;
            const sc = draw({ ...Places.place(q.id), name: str(p.name, 50) || q.n, fog: !!p.fog }); sc.light = p.dark ? 'dark' : 'bright'; delete sc.marks; room.scenes.push(sc); if (!p.stay) go(room, sc.id);
            if (p.foes) { const way = Grid.reach({ ...sc, cells: sc.cells.replace(/[+X]/g, '/') }, { ...sc.spawn, size: 1 }, 999, {}).cost; B.populate(room, sc, [...way].sort((a, b) => a[1] - b[1]).map(([k, d]) => ({ x: k % sc.w, y: Math.floor(k / sc.w), d }))); }
            if (!p.stay) { sys(room, `🗺️ ปาร์ตี้เดินทางมาถึง "${sc.name}"`, 'gold'); fx(room, { k: 'scene', name: sc.name }); } return { id: sc.id };
        },
        STORY_GO(room, p, d, st) { const s = d.scenes.find(x => x.id === st.at), e = p.to !== undefined ? { go: String(p.to) } : (s?.exits || [])[+p.i]; if (!e) return 'ไม่พบทางนี้'; const lines = run(room, d, st, e.do, { title: e.b }), err = travel(room, d, st, e.go); if (!err) room.calls = (room.calls || []).filter(c => !String(c.tag || '').startsWith(d.id + '|')); return err || { lines }; },
        STORY_BEAT(room, p, d, st) { return press(room, d, st, +p.i, p.a, p.who); },
        STORY_READ(room, p, d, st) { const s = d.scenes.find(x => x.id === st.at); say(room, s.name, fill(d, st, s.read)); st.done['read.' + s.id] = 1; },
        STORY_CLUE(room, p, d, st) { if (!d.clues?.[p.id]) return 'ไม่พบเบาะแส'; if (st.clues.includes(p.id)) st.clues = st.clues.filter(x => x !== p.id); else run(room, d, st, [{ clue: p.id }]); },
        STORY_CLOCK(room, p, d, st) { if (!d.clock) return 'เรื่องนี้ไม่มีตัวนับ'; return { lines: tick(room, d, st, +p.by > 0 ? 1 : -1) }; },
        STORY_CAST(room, p, d, st) { const c = d.cast.find(x => x.id === p.id); if (!c) return 'ไม่พบตัวละคร'; const at = p.x !== undefined ? { x: int(p.x, 0, 200, 0), y: int(p.y, 0, 200, 0) } : scene(room).spawn; return { lines: run(room, d, st, [{ npc: c.id, at, enemy: !!p.enemy }]) }; },
        STORY_VAR(room, p, d, st) { if (!d.roll?.[p.k]?.includes(p.v)) return 'เลือกคนนี้ไม่ได้'; st.vars[p.k] = p.v; },
        STORY_STOP(room) { room.story = null; },
        EVENT_START(room, p) {
            const pool = EVENTS.filter(e => (!p.kind || e.kind === p.kind) && (!p.where || e.where.includes('any') || e.where.includes(p.where)) && e.id !== room.ev?.id && !(room.evs || []).slice(-15).includes(e.id)), d = p.id ? eventOf(p.id) : (pool.length ? pool : EVENTS)[rand((pool.length ? pool : EVENTS).length) - 1]; if (!d) return 'ไม่พบอีเวนต์นี้';
            room.ev = fresh(d.id); for (const [k, list] of Object.entries(d.roll || {})) room.ev.vars[k] = list[rand(list.length) - 1]; room.evs = [...(room.evs || []), d.id].slice(-30); return { id: d.id };
        },
        EVENT_BEAT(room, p) { const d = room.ev && eventOf(room.ev.id); return d ? press(room, d, room.ev, 0, p.a, p.who) : 'อีเวนต์นี้ปิดไปแล้ว'; },
        EVENT_CLOSE(room) { room.ev = null; room.event = null; },
        SHOP_SET(room, p) { const s = p.id === 'own' ? { id: 'own', name: 'ร้านของคุณ', items: [] } : Items.SHOPS.find(x => x.id === p.id); if (!s) return 'ไม่พบร้านนี้'; stockShop(U(room.dm), s, !!p.add); if (p.open) { room.shopOpen = true; room.haggles = {}; sys(room, `🏪 ${s.name} เปิดแล้ว! กดปุ่ม "ร้านค้า" ด้านบนเพื่อเข้าร้าน`, 'gold'); } },
        LOOT_ROLL(room, p) { return { lines: run(room, null, null, [{ loot: ['small', 'chest', 'boss'].includes(p.kind) ? p.kind : 'chest' }]) }; },
    };
    // แมพที่เนื้อเรื่องเดินอยู่ตอนนี้ (ถ้ายังมีคนอยู่ที่นั่น)
    const home = (room) => { const sc = room.story && room.scenes.find(x => x.id === room.story.maps[room.story.at]); return sc && B.occupied(room, sc) ? sc : null; };
    const NEEDS = new Set(['STORY_GO', 'STORY_BEAT', 'STORY_READ', 'STORY_CLUE', 'STORY_CLOCK', 'STORY_CAST', 'STORY_VAR']);
    function handle(room, p) {
        const f = ACTS[p.type]; if (!NEEDS.has(p.type)) return f(room, p); const d = room.story && storyOf(room.story.id); if (!d) return 'ยังไม่ได้เริ่มเรื่อง'; return f(room, p, d, room.story);
    }

    // ---------------------------------------------------------------- สิ่งที่ DM และผู้เล่นเห็น
    function beatView(room, d, st, b, i) {
        const key = keyOf(d, st, i), r = st.rolls[key], n = (k) => st.done[`${key}/${k}`] || 0, who = r ? Object.entries(r.who) : [], pass = who.filter(([, q]) => q?.ok).length, need = b.call?.need === 'all' ? who.length : b.call?.need === 'half' ? Math.ceil(who.length / 2) : 1;
        return { i, t: fill(d, st, b.t || b.name), read: fill(d, st, b.read), tip: fill(d, st, b.tip), said: n('read'), when: b.when, call: b.call && { label: callText(b.call), dc: Math.max(5, b.call.dc + shift(room, d)), used: n('call'), one: b.call.who === 'one', wait: !!r?.wait, pass, of: who.length, win: r && !r.wait && who.length ? pass >= need : null },
            ok: b.ok && { read: fill(d, st, b.ok.read), used: n('ok') }, no: b.no && { read: fill(d, st, b.no.read), used: n('no') }, acts: (b.acts || []).map((a, k) => ({ k, b: fill(d, st, a.b), note: fill(d, st, a.note), read: !!a.read, used: n(k), off: !test(st, a.if), main: !!a.main, fight: a.do?.some(o => o.fight) || undefined })).filter(a => !a.off),
            started: ['read', 'call', 'ok', 'no', ...(b.acts || []).map((_, k) => k)].some(k => n(k)),
            done: !!(n('skip') || (b.acts || []).some((_, k) => n(k)) || (!b.acts?.length && (!b.read || n('read')) && (!b.call || (b.ok || b.no ? n('ok') || n('no') : n('call') && !r?.wait)))) };
    }
    function view(room, isDM) {
        const st = room.story, d = st && storyOf(st.id), o = {};
        if (d) {
            const found = st.clues.map(id => ({ id, n: fill(d, st, d.clues[id].n), t: fill(d, st, d.clues[id].t) })), clock = d.clock && (isDM || d.clock.public) ? { n: d.clock.n, at: st.clock, max: d.clock.max, last: isDM ? fill(d, st, d.clock.steps?.[st.clock] || '') : undefined } : null;
            if (!isDM) o.tale = { name: d.name, clues: found, clock, over: !!st.over };
            else {
                const s = d.scenes.find(x => x.id === st.at), at = home(room) || scene(room), foes = B.on(room, at?.id, () => foesHere(room)), won = !!st.done['won.' + st.at] || foes.length > 0 && foes.every(m => m.down), away = !B.occupied(room, room.scenes.find(x => x.id === st.maps[st.at])), beats = (s?.beats || []).map((b, i) => test(st, b.if) && (b.when !== 'win' || won || st.done[keyOf(d, st, i) + '/read']) ? beatView(room, d, st, b, i) : null).filter(Boolean), hot = (won && beats.find(b => b.when === 'win' && !b.done)) || beats.find((b, i) => !b.done && !beats.slice(i + 1).some(x => x.done)) || (won ? null : beats.find(b => !b.done));
                o.tale = { id: d.id, name: d.name, level: d.level, at: st.at, scene: s?.name, read: fill(d, st, s?.read), said: !!st.done['read.' + st.at], tip: fill(d, st, s?.tip), scenes: d.scenes.map(x => ({ id: x.id, name: x.name, seen: st.seen.includes(x.id), opt: !!x.opt })), beats, hot: hot?.i ?? null, away,
                    exits: (s?.exits || []).map((e, i) => ({ i, b: fill(d, st, e.b), note: fill(d, st, e.note), off: !test(st, e.if), end: e.go.startsWith('end:') })).filter(e => !e.off), clock, clues: Object.entries(d.clues || {}).filter(([, c]) => test(st, c.if)).map(([id, c]) => ({ id, n: fill(d, st, c.n), t: fill(d, st, c.t), got: st.clues.includes(id) })),
                    cast: (d.cast || []).map(c => ({ id: c.id, n: c.n, role: c.role, voice: c.voice, secret: fill(d, st, c.secret), img: c.look ? 'art:' + c.look : null, icon: c.icon || 'person', here: room.monsters.some(m => m.cast === c.id && at?.tokens['m:' + m.id]) })), truth: fill(d, st, d.truth), goal: d.goal,
                    vars: Object.entries(d.roll || {}).map(([k, list]) => ({ k, n: d.rollName?.[k] || k, v: st.vars[k], of: list.map(id => ({ id, n: d.cast.find(c => c.id === id)?.n || id })) })), over: st.over ? { ...(({ id, name, read }) => ({ id, name, read: fill(d, st, read) }))(d.endings.find(e => e.id === st.over)), n: d.endings.length, after: st.after || [] } : null };
            }
        }
        const ev = isDM && room.ev && eventOf(room.ev.id); if (ev) o.ev = { id: ev.id, kind: ev.kind, icon: ev.icon, ...beatView(room, ev, room.ev, ev, 0) }; return o;
    }
    // รายการให้เลือก (ส่งครั้งเดียวต่อการเข้าห้อง)
    const LIB = { stories: STORIES.map(d => ({ id: d.id, name: d.name, en: d.en, genre: d.genre, icon: d.icon, level: d.level, time: d.time, blurb: d.blurb, hook: d.hook, scenes: d.scenes.map(s => s.name), ends: d.endings.length, clues: Object.keys(d.clues || {}).length, cast: (d.cast || []).length, big: !!d.big })), events: EVENTS.map(e => ({ id: e.id, name: e.name, kind: e.kind, icon: e.icon, where: e.where, sum: e.sum || String(e.read).slice(0, 110), fight: !!e.fight })), shops: Items.SHOPS.map(s => ({ id: s.id, name: s.name, icon: s.icon, blurb: s.blurb, n: s.items.length })), places: Places.list };
    return { has: (t) => Object.hasOwn(ACTS, t), focus: (room, t) => (NEEDS.has(t) && home(room)?.id) || null, handle, view, onCall, LIB, STORIES, EVENTS, test, tune, draw, fresh, run, storyOf, fill };
};
