// ย้อนได้ทุกอย่างที่ DM ทำบนโต๊ะ: ก่อนลงมือถ่ายภาพไว้ หลังลงมือเทียบว่าอะไรเปลี่ยน แล้วจำเฉพาะส่วนที่เปลี่ยน
// ย้อนแล้วจึงไม่ไปยุ่งกับสิ่งที่ผู้เล่นทำเองระหว่างนั้น
const NAMES = { PLACE: 'ย้ายตัวละคร', PLACE_MANY: 'ย้ายหลายตัว', UNPLACE: 'เก็บตัวละคร', TOKEN_HIDE: 'ซ่อนหรือเปิดตัว', MAP_GATHER: 'ย้ายทั้งปาร์ตี้', SUMMON: 'วางตัวละคร', MONSTER: 'ปรับมอนสเตอร์', MONSTER_REMOVE: 'เอามอนสเตอร์ออก', PLAYER: 'ปรับผู้เล่น', REWARD: 'แจกรางวัล', REWARD_ALL: 'แจกรางวัล', GIVE_GOLD: 'ให้เงิน', GIVE_ITEM: 'ให้ของ', TAKE_ITEM: 'เอาของคืน', GIVE_XP: 'ให้ XP', REST: 'พัก', LOOK: 'เปลี่ยนรูป',
    COMBAT_START: 'เริ่มต่อสู้', COMBAT_END: 'จบการต่อสู้', COMBAT_NEXT: 'เปลี่ยนตา', COMBAT_PREV: 'เปลี่ยนตา', SET_INIT: 'แก้ลำดับ', MON_AUTO: 'มอนสเตอร์ลงมือ', MON_ATTACK: 'มอนสเตอร์โจมตี', MAP_SWITCH: 'เปลี่ยนแมพ', MAP_SEND: 'ส่งไปอีกแมพ', MAP_GEN: 'แมพใหม่', MAP_PLACE: 'แมพใหม่', MAP_DELETE: 'ลบแมพ', MAP_COPY: 'คัดลอกแมพ', MAP_IMPORT: 'นำเข้าแมพ', STORY_START: 'เริ่มเรื่อง', STORY_GO: 'ไปฉากต่อไป', STORY_BEAT: 'กดในเรื่อง', STORY_CLUE: 'แจกเบาะแส', STORY_CLOCK: 'ปรับตัวนับ', STORY_CAST: 'วางตัวละครของเรื่อง', STORY_VAR: 'เปลี่ยนตัวคนร้าย', STORY_STOP: 'ปิดเรื่อง', EVENT_START: 'เริ่มอีเวนต์', EVENT_BEAT: 'กดในอีเวนต์', EVENT_CLOSE: 'ปิดอีเวนต์', LOOT_ROLL: 'สุ่มรางวัล' };
const FIGHT = new Set(['COMBAT_START', 'COMBAT_END', 'COMBAT_NEXT', 'COMBAT_PREV', 'SET_INIT', 'MON_AUTO', 'MON_ATTACK', 'MAP_SWITCH', 'MAP_SEND', 'MAP_GATHER', 'MAP_GEN', 'MAP_PLACE', 'STORY_START', 'STORY_GO', 'STORY_BEAT', 'STORY_CAST', 'EVENT_BEAT']), MAPS = new Set(['MAP_GEN', 'MAP_PLACE', 'MAP_DELETE', 'MAP_COPY', 'MAP_IMPORT', 'STORY_START', 'STORY_GO', 'STORY_BEAT', 'EVENT_BEAT']), KEEP = 30;
module.exports = ({ charOf, addToCombat, removeFromCombat }) => {
    const all = new WeakMap(), of = (room) => { let v = all.get(room); if (!v) all.set(room, v = { u: [], r: [] }); return v; };
    function shot(room, type) {
        const m = new Map(), put = (k, v) => { if (v !== undefined) m.set(k, JSON.stringify(v)); };
        put('live', { id: room.sceneId, at: room.at || {} }); for (const x of room.monsters) put('mon ' + x.id, x);
        for (const sc of room.scenes || []) { if (MAPS.has(type)) put('map ' + sc.id, { ...sc, tokens: {} }); for (const [id, t] of Object.entries(sc.tokens)) put(`tok ${sc.id} ${id}`, t); }
        for (const k of room.members) { const c = charOf(k); if (c) for (const [f, v] of Object.entries(c)) put(`chr ${k} ${f}`, v); }
        if (FIGHT.has(type)) { put('fight', { combat: room.combat, init: room.init }); put('act', room.action ?? null); }
        if (/^(STORY|EVENT)_/.test(type)) put('tale', { story: room.story ?? null, ev: room.ev ?? null, evs: room.evs || [], event: room.event ?? null, calls: room.calls || [], shopOpen: !!room.shopOpen }); return m;
    }
    function keep(room, type, before) {
        const after = shot(room, type), list = []; for (const k of new Set([...before.keys(), ...after.keys()])) if (before.get(k) !== after.get(k)) list.push([k, before.get(k), after.get(k)]); if (!list.length) return false;
        const h = of(room); h.u.push({ name: NAMES[type], list }); if (h.u.length > KEEP) h.u.shift(); h.r = []; return true;
    }
    // ลำดับสำคัญ: แมพ > มอนสเตอร์ > ตำแหน่ง > ที่เหลือ
    const ORDER = ['map', 'mon', 'tok', 'chr', 'live', 'fight', 'act', 'tale'], rank = (k) => ORDER.indexOf(k.split(' ')[0]);
    function put(room, list, back) {
        for (const [k, a, b] of [...list].sort((x, y) => rank(x[0]) - rank(y[0]))) {
            const raw = back ? a : b, v = raw === undefined ? undefined : JSON.parse(raw), [kind, id, sub] = k.split(' ');
            if (kind === 'map') { const i = room.scenes.findIndex(s => s.id === id); if (v === undefined) { if (i >= 0) room.scenes.splice(i, 1); } else if (i < 0) room.scenes.push(v); }
            else if (kind === 'mon') { const i = room.monsters.findIndex(m => m.id === id); if (v === undefined) { if (i >= 0) room.monsters.splice(i, 1); removeFromCombat(room, 'monster', id); } else if (i < 0) { room.monsters.push(v); if (room.combat.active) addToCombat(room, 'monster', id); } else room.monsters[i] = v; }
            else if (kind === 'tok') { const sc = room.scenes.find(s => s.id === id); if (sc) { if (v === undefined) delete sc.tokens[sub]; else sc.tokens[sub] = v; } }
            else if (kind === 'chr') { const c = room.members.includes(id) && charOf(id); if (c) { if (v === undefined) delete c[sub]; else c[sub] = v; } }
            else if (kind === 'live') { if (v && room.scenes.some(s => s.id === v.id)) { room.sceneId = v.id; room.at = { ...v.at }; } }
            else if (kind === 'fight' && v) { room.combat = v.combat; room.init = v.init; }
            else if (kind === 'act') room.action = v || null; else if (kind === 'tale' && v) Object.assign(room, v);
        }
    }
    function step(room, back) { const h = of(room), e = (back ? h.u : h.r).pop(); if (!e) return null; put(room, e.list, back); (back ? h.r : h.u).push(e); return e.name; }
    return { tracks: (t) => Object.hasOwn(NAMES, t), shot, keep, step, view: (room) => { const h = of(room); return { u: h.u.at(-1)?.name || null, r: h.r.at(-1)?.name || null }; } };
};
