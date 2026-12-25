'use strict';
// เควสที่ DM สร้างเอง: ชื่อ รายละเอียด ขั้นตอน และรางวัล
// ผู้เล่นเห็นเฉพาะเควสที่เปิดเผยแล้วและเป็นของตัวเอง ที่เหลือไม่ถูกส่งออกไปเลย
module.exports = ({ U, uid, int, str, sys, displayName, gainXp }, Battle) => {
    const MAX = 60, listOf = (room) => room.quests = room.quests || [];
    const party = (room) => room.members.filter(k => U(k)?.character);
    const whoOf = (room, q) => q.to.length ? q.to.filter(k => party(room).includes(k)) : party(room);
    const sees = (q, me) => !q.hidden && (!q.to.length || q.to.includes(me));
    // เควสของบางคน มีแค่คนนั้นกับ DM ที่เห็นข้อความ
    function tell(room, q, text, tone) {
        if (q.hidden) { sys(room, text, tone).secret = true; return; }
        if (!q.to.length) return void sys(room, text, tone);
        for (const k of whoOf(room, q)) Object.assign(sys(room, `${text} (${displayName(k)})`, tone), { secret: true, by: k });
    }
    function clean(room, d, old = {}) {
        const g = (k, v) => d[k] === undefined ? old[k] ?? v : d[k];
        const was = new Map((old.steps || []).map(s => [s.id, s]));
        const steps = (Array.isArray(g('steps', [])) ? g('steps', []) : []).slice(0, 20).map(s => typeof s === 'string' ? { t: s } : s || {})
            .map(s => ({ id: was.has(s.id) ? s.id : uid('qs'), t: str(s.t, 160).trim(), done: s.done === undefined ? !!was.get(s.id)?.done : !!s.done })).filter(s => s.t);
        const gift = g('gift', null), to = Array.isArray(g('to', [])) ? g('to', []) : [];
        return {
            n: str(g('n', ''), 80).trim(), desc: str(g('desc', ''), 1000).trim(), steps,
            gift: gift ? Battle.cleanGift(room, { items: gift.items, gold: Math.abs(int(gift.gold, -1e6, 1e6, 0)) }) : null,
            xp: int(g('xp', 0), 0, 1e6, 0), itemTo: room.members.includes(g('itemTo', '')) ? g('itemTo', '') : '',
            to: [...new Set(to)].filter(k => room.members.includes(k)), hidden: !!g('hidden', false), blind: !!g('blind', false),
        };
    }
    const find = (room, id) => listOf(room).find(q => q.id === id);
    const DO = {
        QUEST_SAVE(room, p) {
            const old = p.id ? find(room, p.id) : null; if (p.id && !old) return 'ไม่พบเควสนี้';
            const c = clean(room, p.quest || {}, old || {}); if (!c.n) return 'ตั้งชื่อเควสก่อน';
            if (old) { const was = old.hidden; Object.assign(old, c); if (was && !old.hidden) tell(room, old, `📜 เควสใหม่: ${old.n}`, 'gold'); return { id: old.id }; }
            const l = listOf(room); if (l.length >= MAX) return 'เควสเต็มแล้ว ลบอันเก่าก่อน';
            const q = { id: uid('q'), st: 'open', paid: false, ...c }; l.push(q); if (!q.hidden) tell(room, q, `📜 เควสใหม่: ${q.n}`, 'gold'); return { id: q.id };
        },
        QUEST_STEP(room, p) {
            const q = find(room, p.id), s = q?.steps.find(x => x.id === p.step); if (!s) return 'ไม่พบขั้นตอนนี้';
            s.done = p.done === undefined ? !s.done : !!p.done; if (s.done) tell(room, q, `☑️ ${q.n}: ${s.t}`, 'good');
        },
        QUEST_SHOW(room, p) {
            const q = find(room, p.id); if (!q) return 'ไม่พบเควสนี้'; const was = q.hidden; q.hidden = !!p.hidden; if (was && !q.hidden) tell(room, q, `📜 เควสใหม่: ${q.n}`, 'gold');
        },
        // จบเควส: รางวัลแจกครั้งเดียว เปิดใหม่แล้วจบอีกรอบไม่ได้ซ้ำ
        QUEST_END(room, p) {
            const q = find(room, p.id); if (!q) return 'ไม่พบเควสนี้'; const st = ['done', 'fail', 'open'].includes(p.st) ? p.st : 'done'; if (q.st === st) return; q.st = st;
            if (st === 'open') return void tell(room, q, `📜 เปิดเควสอีกครั้ง: ${q.n}`, 'gold');
            if (st === 'fail') return void tell(room, q, `✖️ เควสล้มเหลว: ${q.n}`, 'bad');
            q.hidden = false; for (const s of q.steps) s.done = true; tell(room, q, `🏆 เควสสำเร็จ: ${q.n}`, 'gold');
            if (q.paid || p.pay === false) return; q.paid = true; const who = whoOf(room, q);
            for (const k of who) {
                const g = q.gift || {}, mine = !q.itemTo || q.itemTo === k || !who.includes(q.itemTo), out = Battle.gift(room, k, { gold: g.gold, items: mine ? g.items : [] });
                if (q.xp) { gainXp(room, k, q.xp); out.push(`+${q.xp} XP`); }
                if (out.length) { const l = sys(room, `🎁 ${displayName(k)} ได้รับ ${out.join(', ')}`, 'good'); if (q.to.length) Object.assign(l, { secret: true, by: k }); }
            }
        },
        QUEST_DEL(room, p) { if (!find(room, p.id)) return 'ไม่พบเควสนี้'; room.quests = room.quests.filter(q => q.id !== p.id); },
    };
    return {
        has: (t) => Object.hasOwn(DO, t), handle: (room, p) => DO[p.type](room, p),
        view(room, me, isDM) {
            const l = room.quests || []; if (isDM) return { quests: l };
            return { quests: l.filter(q => sees(q, me)).map(({ to, blind, paid, hidden, itemTo, gift, xp, ...q }) => ({ ...q, mine: to.length > 0, ...(blind && q.st !== 'done' ? { blind: true } : { gift, xp }) })) };
        },
    };
};
