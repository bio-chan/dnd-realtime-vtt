// ย้อนได้ทุกอย่างที่ DM ทำบนโต๊ะ: ก่อนลงมือถ่ายภาพไว้ หลังลงมือเทียบว่าอะไรเปลี่ยน แล้วจำเฉพาะส่วนที่เปลี่ยน
// ย้อนแล้วจึงไม่ไปยุ่งกับสิ่งที่ผู้เล่นทำเองระหว่างนั้น
const NAMES = { PLACE: 'ย้ายตัวละคร', PLACE_MANY: 'ย้ายหลายตัว', UNPLACE: 'เก็บตัวละคร', TOKEN_HIDE: 'ซ่อนหรือเปิดตัว', MAP_GATHER: 'ย้ายทั้งปาร์ตี้', SUMMON: 'วางตัวละคร', MONSTER: 'ปรับมอนสเตอร์', MONSTER_REMOVE: 'เอามอนสเตอร์ออก', PLAYER: 'ปรับผู้เล่น', REWARD: 'แจกรางวัล', REWARD_ALL: 'แจกรางวัล', GIVE_GOLD: 'ให้เงิน', GIVE_ITEM: 'ให้ของ', TAKE_ITEM: 'เอาของคืน', GIVE_XP: 'ให้ XP', REST: 'พัก', LOOK: 'เปลี่ยนรูป',
    COMBAT_START: 'เริ่มต่อสู้', COMBAT_END: 'จบการต่อสู้', COMBAT_NEXT: 'เปลี่ยนตา', COMBAT_PREV: 'เปลี่ยนตา', SET_INIT: 'แก้ลำดับ', MON_AUTO: 'มอนสเตอร์ลงมือ', MON_ATTACK: 'มอนสเตอร์โจมตี', MAP_SWITCH: 'เปลี่ยนแมพ', MAP_SEND: 'ส่งไปอีกแมพ', MAP_GEN: 'แมพใหม่', MAP_PLACE: 'แมพใหม่', MAP_DELETE: 'ลบแมพ', MAP_COPY: 'คัดลอกแมพ', MAP_IMPORT: 'นำเข้าแมพ', STORY_START: 'เริ่มเรื่อง', STORY_GO: 'ไปฉากต่อไป', STORY_BEAT: 'กดในเรื่อง', STORY_CLUE: 'แจกเบาะแส', STORY_CLOCK: 'ปรับตัวนับ', STORY_CAST: 'วางตัวละครของเรื่อง', STORY_VAR: 'เปลี่ยนตัวคนร้าย', STORY_STOP: 'ปิดเรื่อง', EVENT_START: 'เริ่มอีเวนต์', EVENT_BEAT: 'กดในอีเวนต์', EVENT_CLOSE: 'ปิดอีเวนต์', LOOT_ROLL: 'สุ่มรางวัล', HAND: 'แจกของ', SKILL_SET: 'ปรับสกิล', CARD_GIVE: 'ให้ท่า', CARD_DROP: 'เอาท่าออก', CARD_EDIT: 'แก้ท่า', EQUIP: 'ใส่หรือถอดของ', QUEST_SAVE: 'เควส', QUEST_STEP: 'ขั้นตอนเควส', QUEST_SHOW: 'เปิดหรือซ่อนเควส', QUEST_END: 'จบเควส', QUEST_DEL: 'ลบเควส', RULE: 'ตัดสินคำขอ', DM_DO: 'ทำให้เกิดเรื่อง' };
const FIGHT = new Set(['COMBAT_START', 'COMBAT_END', 'COMBAT_NEXT', 'COMBAT_PREV', 'SET_INIT', 'MON_AUTO', 'MON_ATTACK', 'MAP_SWITCH', 'MAP_SEND', 'MAP_GATHER', 'MAP_GEN', 'MAP_PLACE', 'STORY_START', 'STORY_GO', 'STORY_BEAT', 'STORY_CAST', 'EVENT_BEAT', 'RULE', 'DM_DO']), MAPS = new Set(['MAP_GEN', 'MAP_PLACE', 'MAP_DELETE', 'MAP_COPY', 'MAP_IMPORT', 'STORY_START', 'STORY_GO', 'STORY_BEAT', 'EVENT_BEAT']), KEEP = 30;
module.exports = ({ charOf, addToCombat, removeFromCombat }) => {
    const all = new WeakMap(), of = (room) => { let v = all.get(room); if (!v) all.set(room, v = { u: [], r: [] }); return v; };
    function shot(room, type) {
        const m = new Map(), put = (k, v) => { if (v !== undefined) m.set(k, JSON.stringify(v)); };
        put('live', { id: room.sceneId, at: room.at || {} }); for (const x of room.monsters) put('mon ' + x.id, x);
        for (const sc of room.scenes || []) { if (MAPS.has(type)) put('map ' + sc.id, { ...sc, tokens: {} }); for (const [id, t] of Object.entries(sc.tokens)) put(`tok ${sc.id} ${id}`, t); if (FIGHT.has(type)) put('zone ' + sc.id, sc.zones || []); }
        for (const k of room.members) { const c = charOf(k); if (c) for (const [f, v] of Object.entries(c)) put(`chr ${k} ${f}`, v); }
        if (type === 'RULE') { put('ask', { asks: room.asks || [], tell: room.tell ?? null }); for (const sc of room.scenes || []) put('cells ' + sc.id, { cells: sc.cells, walls: sc.walls ?? null, props: sc.props || [] }); }
        if (FIGHT.has(type)) { for (const [id, f] of Object.entries(room.fights || {})) if (f.combat.active || f.action) put('fight ' + id, f); put('init', room.init); }
        if (/^QUEST_/.test(type)) put('quest', room.quests || []);
        if (/^(STORY|EVENT)_/.test(type)) put('tale', { story: room.story ?? null, ev: room.ev ?? null, evs: room.evs || [], event: room.event ?? null, calls: room.calls || [], shopOpen: !!room.shopOpen }); return m;
    }
    function keep(room, type, before) {
        const after = shot(room, type), list = []; for (const k of new Set([...before.keys(), ...after.keys()])) if (before.get(k) !== after.get(k)) list.push([k, before.get(k), after.get(k)]); if (!list.length) return false;
        const h = of(room); h.u.push({ name: NAMES[type], list }); if (h.u.length > KEEP) h.u.shift(); h.r = []; return true;
    }
    // ลำดับสำคัญ: แมพ > มอนสเตอร์ > ตำแหน่ง > ที่เหลือ
    const ORDER = ['map', 'cells', 'zone', 'mon', 'tok', 'chr', 'live', 'fight', 'init', 'ask', 'quest', 'tale'], rank = (k) => ORDER.indexOf(k.split(' ')[0]);
    // ค่านั้นถูกเปลี่ยนไปอีกหลังจาก DM ทำ (เช่น ผู้เล่นใช้เงินที่เพิ่งได้): ย้อนเฉพาะส่วนต่างของ DM ไม่เอาของเก่ามาทับ
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), obj = (v) => !!v && typeof v === 'object' && !Array.isArray(v), tag = (v) => obj(v) ? v.uid || v.id || JSON.stringify(v) : v;
    function merge(cur, from, to) {
        if (same(cur, from)) return to; if (typeof cur === 'number' && typeof from === 'number' && typeof to === 'number') return cur + to - from;
        if (Array.isArray(cur) && Array.isArray(from) && Array.isArray(to)) {
            const F = new Map(from.map(v => [tag(v), v])), T = new Map(to.map(v => [tag(v), v])), out = []; for (const v of cur) { const k = tag(v), f = F.get(k), t = T.get(k); if (f !== undefined && t === undefined) { if (obj(v) && v.qty > f.qty) out.push({ ...v, qty: v.qty - f.qty }); continue; } const n = f !== undefined && obj(v) ? { ...v, ...(typeof v.qty === 'number' ? { qty: v.qty + (t.qty || 0) - (f.qty || 0) } : {}) } : v; if (!obj(n) || n.qty === undefined || n.qty > 0) out.push(n); }
            for (const [k, v] of T) if (!F.has(k) && !out.some(q => tag(q) === k)) out.push(v); return out;
        }
        if (obj(cur) && obj(from) && obj(to)) { const o = { ...cur }; for (const k of new Set([...Object.keys(from), ...Object.keys(to)])) if (!same(from[k], to[k])) { const v = merge(cur[k], from[k], to[k]); if (v === undefined) delete o[k]; else o[k] = v; } return o; }
        return cur;
    }
    function put(room, list, back) {
        const seen = new Set(), back1 = [];      // HP ตัดไม่ให้เกินเพดานหลังใส่ครบทุกค่า ไม่งั้นเพดานใหม่ยังไม่ทันมา HP ก็โดนตัดไปก่อน
        for (const [k, a, b] of [...list].sort((x, y) => rank(x[0]) - rank(y[0]))) {
            const raw = back ? a : b, v = raw === undefined ? undefined : JSON.parse(raw), old = (back ? b : a) === undefined ? undefined : JSON.parse(back ? b : a), [kind, id, sub] = k.split(' ');
            if (kind === 'map') { const i = room.scenes.findIndex(s => s.id === id); if (v === undefined) { if (i >= 0) room.scenes.splice(i, 1); } else if (i < 0) room.scenes.push(v); }
            else if (kind === 'mon') { const i = room.monsters.findIndex(m => m.id === id); if (v === undefined) { if (i >= 0) room.monsters.splice(i, 1); removeFromCombat(room, 'monster', id); } else if (i < 0) { room.monsters.push(v); back1.push(id); } else { const m = old ? merge(room.monsters[i], old, v) : v; m.hp = Math.max(0, Math.min(m.maxHp, m.hp)); m.down = m.hp <= 0; room.monsters[i] = m; } }
            else if (kind === 'cells') { const sc = room.scenes.find(s => s.id === id); if (sc && v && same({ cells: sc.cells, walls: sc.walls ?? null, props: sc.props || [] }, old)) Object.assign(sc, v); }
            else if (kind === 'zone') { const sc = room.scenes.find(s => s.id === id); if (sc) { const a = [...sc.cells], now = sc.zones || [], next = v || []; for (const z of now) if (z.old && !next.some(q => q.id === z.id)) for (const [i, ch] of Object.entries(z.old)) if (a[i] === '#') a[i] = ch; for (const z of next) if (z.old && !now.some(q => q.id === z.id)) for (const i of Object.keys(z.old)) a[i] = '#'; sc.cells = a.join(''); sc.zones = next; } }
            else if (kind === 'ask') { if (v && same({ asks: room.asks || [], tell: room.tell ?? null }, old)) Object.assign(room, v); }
            else if (kind === 'tok') { const sc = room.scenes.find(s => s.id === id); if (sc) { if (v === undefined) delete sc.tokens[sub]; else sc.tokens[sub] = v; } }
            else if (kind === 'chr') { const c = room.members.includes(id) && charOf(id); if (c) { const n = merge(c[sub], old, v); if (n === undefined) delete c[sub]; else c[sub] = sub === 'hp' ? Math.max(0, n) : sub === 'gold' || sub === 'sp' ? Math.max(0, n) : n; seen.add(c); } }
            else if (kind === 'live') { if (v && room.scenes.some(s => s.id === v.id)) { room.sceneId = v.id; room.at = { ...v.at }; } }
            else if (kind === 'fight') { if (v) room.fights[id] = v; else delete room.fights[id]; }
            else if (kind === 'init' && v) room.init = merge(room.init, old, v); else if (kind === 'quest' && v) room.quests = merge(room.quests || [], old || [], v); else if (kind === 'tale' && v) Object.assign(room, v);
        }
        for (const id of back1) if (!room.monsters.find(m => m.id === id)?.ally) addToCombat(room, 'monster', id);      // วางตัวกลับที่เดิมครบแล้วค่อยเข้าศึกของแมพนั้น
        for (const c of seen) if (c.hp > c.maxHp) c.hp = c.maxHp;
    }
    function step(room, back) { const h = of(room), e = (back ? h.u : h.r).pop(); if (!e) return null; put(room, e.list, back); (back ? h.r : h.u).push(e); return e.name; }
    return { tracks: (t) => Object.hasOwn(NAMES, t), shot, keep, step, view: (room) => { const h = of(room); return { u: h.u.at(-1)?.name || null, r: h.r.at(-1)?.name || null }; } };
};
