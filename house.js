// =====================================================================
//  กติกาเสริม: DM เปิดปิดทีละข้อในหน้า "กติกาและชื่อห้อง" ค่าเริ่มต้นปิดหมด
//  รายชื่อและคำอธิบายอยู่ใน Rules.HOUSE ไฟล์นี้คือผลที่เกิดขึ้นจริง ระบบคิดให้เองทุกข้อ
// =====================================================================
const Grid = require('./public/grid.js');
const Rules = require('./public/rules.js');

module.exports = function createHouse(K) {
    const { rand, mod, rollExpr, sys, addLog, levelFromXp, U } = K, on = (room, k) => !!room.rules?.[k];
    const foesOf = (room) => room.combat.order.filter(o => o.type === 'monster').map(o => K.ent(room, 'm:' + o.id)).filter(e => e && !e.pet && !e.ally);
    const heroes = (room) => K.crew(room, K.scene(room)).map(k => K.ent(room, 'p:' + k)).filter(e => e?.alive && K.scene(room).tokens[e.id]);

    // ---------- โอบสองข้าง: เพื่อนยืนคนละฝั่งของเป้าหมาย
    function flanked(room, sc, a, b, A, B) {
        if (!on(room, 'flank') || !A || !B || Grid.dist(A, B) > 1) return false; const c = (o) => [o.x + o.size / 2, o.y + o.size / 2], [bx, by] = c(B), [ax, ay] = c(A), ux = ax - bx, uy = ay - by, ul = Math.hypot(ux, uy) || 1;
        return K.others(room, sc, a).some(x => { if (x.id === b.id || !x.alive || !K.hostile(x, b) || K.helpless(x)) return false; const X = K.body(room, sc, x); if (!X || Grid.dist(X, B) > 1) return false; const [cx, cy] = c(X), vx = cx - bx, vy = cy - by; return (ux * vx + uy * vy) / (ul * (Math.hypot(vx, vy) || 1)) < -.7; });
    }
    // ---------- คริติคอล: ปกติทอยเต๋าสองเท่า เปิดข้อนี้ = เต็มลูกบวกทอยอีกครั้ง
    const critDice = (room, x) => on(room, 'crit') ? x + '+' + [...x.matchAll(/(\d*)d(\d+)/g)].reduce((a, [, n, s]) => a + (+n || 1) * +s, 0) : x.replace(/(\d*)d(\d+)/g, (_, n, s) => `${(+n || 1) * 2}d${s}`);
    // ---------- พลาดท่า: ทอยได้ 1
    function fumble(room, A, B, near) {
        if (!on(room, 'fumble') || !A.alive) return; const n = rand(3), bad = A.type === 'player' ? 'bad' : 'good';
        if (n === 1 && near && K.addStatus(A, 'ล้มลง (Prone)', 1) !== false) return sys(room, `🌀 ${A.name} พลาดท่า ลื่นล้มลงกับพื้น`, bad);
        if (n === 2 && near && B?.alive && !K.helpless(B)) { sys(room, `🌀 ${A.name} พลาดท่า เปิดช่องให้ ${B.name} สวนทันที`, bad); K.opportunity(room, B, A, 'สวนจังหวะพลาด'); return; }
        K.addStatus(A, 'เสียสมาธิ (Rattled)', 1); sys(room, `🌀 ${A.name} พลาดท่า เสียจังหวะ โจมตีครั้งต่อไปเสียเปรียบ`, bad);
    }
    // ---------- บาดแผลติดตัว: ล้มแล้วได้แผล พักยาวแล้วหาย
    function wound(room, e) {
        if (!on(room, 'wounds') || e.type !== 'player') return; const left = Rules.WOUNDS.filter(w => !e.obj.statuses.includes(w[0])); if (!left.length) return;
        const [n, m] = left[rand(left.length) - 1]; K.addStatus(e, n, 0, m); sys(room, `🩹 ${e.name} ได้แผลติดตัว: ${n.replace(/ \(.*/, '')} ${Rules.modText(m).join(' ')} หายเมื่อพักยาว`, 'bad');
    }
    const heals = (ch) => { const w = new Set(Rules.WOUNDS.map(x => x[0])); ch.statuses = ch.statuses.filter(s => !w.has(s)); };
    // ---------- เสียขวัญ: พวกล้มไปครึ่งหนึ่งแล้ว ที่เหลือทอยใจครั้งเดียวต่อศึก
    function morale(room) {
        const c = room.combat; if (!on(room, 'morale') || !c.active || c.shaken) return; const all = foesOf(room), up = all.filter(e => e.alive); if (all.length < 2 || !up.length || (all.length - up.length) * 2 < all.length) return; c.shaken = true; const lines = [];
        for (const e of up) { if (e.obj.la || e.obj.leg || /อันเดด|ธาตุและหุ่น|พืช/.test(e.obj.kind || '')) continue; const sv = K.savingThrow(e, 'WIS', 10, { room }); if (!sv.ok) e.obj.flee = true; lines.push(`${K.publicName(room, e.id)} ${sv.ok ? 'ใจแข็ง สู้ต่อ' : 'เสียขวัญ จะหนี'}`); }
        if (lines.length) addLog(room, { kind: 'loot', text: '😨 ศัตรูล้มไปครึ่งหนึ่งแล้ว ที่เหลือเริ่มลังเล', lines });
    }
    // หนีไปไกลพอแล้วถือว่าพ้นสนาม ยังได้ XP ตามปกติ
    function fled(room, e, far) { if (!e.obj.flee || far < 7) return false; e.obj.down = true; delete K.scene(room).tokens[e.id]; sys(room, `🏃 ${e.name} หนีไปแล้ว`, 'gold'); K.victory(room); return true; }
    // ---------- ลูกกระจ๊อก: อ่อนกว่าปาร์ตี้มาก โดนทีเดียวล้ม
    const MINION = 'ลูกกระจ๊อก (Minion)';
    function muster(room) {
        const c = room.combat; delete c.shaken; delete c.vex; for (const e of foesOf(room)) { delete e.obj.flee; e.obj.statuses = e.obj.statuses.filter(s => s !== MINION); } if (!on(room, 'minion')) return;
        const lv = c.order.filter(o => o.type === 'player').map(o => levelFromXp(U(o.id)?.character?.xp || 0)), avg = lv.reduce((a, b) => a + b, 0) / (lv.length || 1), weak = foesOf(room).filter(e => !e.obj.la && !e.obj.leg && (e.obj.lv ?? 99) <= avg / 5); if (avg < 3 || !weak.length) return;
        for (const e of weak) e.obj.statuses.push(MINION); sys(room, `🐀 ${weak.length} ตัวเป็นลูกกระจ๊อก โดนทีเดียวล้ม`, 'gold');
    }
    const isMinion = (e) => e.type === 'monster' && e.obj.statuses.includes(MINION);
    // ---------- รังบอส: ต้นรอบใหม่ สถานที่เล่นงานปาร์ตี้หนึ่งอย่าง
    const LAIR = [
        ['เพดานถล่ม', 'DEX', 1, 'blunt', ''], ['พื้นสั่นสะเทือน', 'STR', 9, '', 'ล้มลง (Prone)'], ['ไอพิษผุดจากพื้น', 'CON', 2, 'poison', 'ติดพิษ (Poisoned)'], ['เสียงกระซิบเข้าหัว', 'WIS', 1, 'psychic', 'หวาดกลัว (Frightened)'],
    ];
    function lair(room) {
        if (!on(room, 'lair') || !room.combat.active) return; const boss = foesOf(room).filter(e => e.alive && !K.helpless(e) && (e.obj.la || e.obj.leg)).sort((a, b) => (b.obj.lv || 0) - (a.obj.lv || 0))[0], who = heroes(room); if (!boss || !who.length) return;
        const [n, stat, many, dt, status] = LAIR[rand(LAIR.length) - 1], dc = Math.min(20, boss.obj.dc || 8 + (boss.obj.atk || 0)), dice = Math.max(1, Math.min(6, Math.round((boss.obj.lv || 4) / 4))) + 'd6', hit = who.sort(() => rand(2) - 1.5).slice(0, many), lines = [];
        for (const e of hit) {
            const sv = K.savingThrow(e, stat, dc, { type: dt, room }), t = [`${e.name} ทอย ${stat} ได้ ${sv.total} ต้องได้ ${dc} ${sv.ok ? 'ผ่าน' : 'ไม่ผ่าน'}`], p = K.spot(room, e);
            if (dt) { const r = rollExpr(dice).total, q = K.hurt(room, e, sv.ok ? Math.floor(r / 2) : r, false, dt); t.push(`โดน ${q.dealt}`); if (p && q.dealt) K.fx(room, { k: 'burst', id: e.id, ...p, style: dt === 'psychic' ? 'arcane' : dt === 'blunt' ? 'slash' : dt, dmg: q.dealt }); }
            if (!sv.ok && status && e.alive && K.addStatus(e, status, 1) !== false) t.push(`ติด ${status}`); lines.push(t.join(' '));
        }
        addLog(room, { kind: 'loot', text: `🏰 รังของ ${K.publicName(room, boss.id)}: ${n}`, lines });
    }
    // ---------- ท่าเฉพาะอาวุธ (Weapon Mastery): ทำงานเองเมื่อตีโดน ยกเว้นครูดที่ทำงานตอนพลาด
    const masterOf = (room, A, name) => on(room, 'mastery') && A.type === 'player' ? Rules.mastery(name, A.obj.classKey) : null;
    function mastery(room, A, B, a) {
        const m = a.weapon && masterOf(room, A, a.using); if (!m) return; const c = room.combat, res = c.res || {}, wp = K.weaponProfile(A, a.using), dc = wp.bonus + 8, say = (t) => sys(room, `🗡️ ${A.name} ${m.n}: ${t}`, 'good');
        if (!a.hit?.ok) { if (m.k === 'graze' && B.alive && a.hit?.d !== 1) { const q = K.hurt(room, B, Math.max(1, mod(A.obj.stats.STR)), false, a.dt); say(`เฉียด ${B.name} ${q.dealt} ดาเมจ`); } return; }
        if (m.k === 'nick' && c.active && !res.nicked) { res.nicked = true; res.left = (res.left || 0) + 1; return say('มือไว ตีได้อีกหนึ่งครั้ง'); }
        if (m.k === 'cleave' && !res.swept) { const sc = K.scene(room), T = K.body(room, sc, B), M = K.body(room, sc, A), x = T && M && K.others(room, sc, A).find(x => x.id !== B.id && x.alive && K.hostile(x, A) && Grid.dist(T, K.body(room, sc, x)) <= 1 && Grid.dist(M, K.body(room, sc, x)) <= 2); if (x) { res.swept = true; const q = K.hurt(room, x, rollExpr(wp.base).total, false, a.dt), p = K.spot(room, x); if (p) K.fx(room, { k: 'burst', id: x.id, ...p, style: 'slash', dmg: q.dealt }); say(`คมเลยไปโดน ${x.name} ${q.dealt} ดาเมจ`); } return; }
        if (!B.alive) return;
        if (m.k === 'push') { const from = K.spot(room, A); if (from && (B.size || 1) <= 2 && !room.casual) { K.shove(room, B, from, 2); say(`ผลัก ${B.name} ถอยไป 10 ฟุต`); } }
        else if (m.k === 'sap') { if (K.addStatus(B, 'เสียสมาธิ (Rattled)', 1) !== false) say(`${B.name} เสียจังหวะ โจมตีครั้งหน้าเสียเปรียบ`); }
        else if (m.k === 'slow') { if (K.addStatus(B, 'เชื่องช้า (Slowed)', 1) !== false) say(`${B.name} เดินได้ครึ่งเดียวหนึ่งตา`); }
        else if (m.k === 'topple') { const sv = K.savingThrow(B, 'CON', dc, { room }); if (!sv.ok && K.addStatus(B, 'ล้มลง (Prone)', 1) !== false) say(`${B.name} ล้มคว่ำ (ทอยได้ ${sv.total} ต้องได้ ${dc})`); }
        else if (m.k === 'vex') { (c.vex = c.vex || {})[A.id] = B.id; say(`จับทาง ${B.name} ได้ โจมตีครั้งหน้าได้เปรียบ`); }
    }
    // ---------- อากาศบนแมพ ตั้งแยกแมพ ไม่ขึ้นกับสวิตช์กติกา
    const drag = (sc, e) => sc?.sky === 'snow' && !(e.type === 'monster' && e.obj.tr?.includes('fly')) ? 2 : 0;      // หิมะ: เดินช้าลง 10 ฟุต
    const damp = (sc, type, n) => sc?.sky === 'rain' && type === 'fire' ? Math.floor(n / 2) : n;      // ฝน: ไฟแรงครึ่งเดียว
    const blur = (sc, melee, spell, dist) => sc?.sky === 'wind' && !melee && !spell ? 'ลมแรง' : sc?.sky === 'mist' && dist > 6 ? 'หมอกบัง' : '';
    return { on, flanked, critDice, fumble, wound, heals, morale, fled, muster, isMinion, lair, mastery, drag, damp, blur };
};
