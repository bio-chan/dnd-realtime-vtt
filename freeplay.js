// =====================================================================
//  Free play — "ฉันอยากทำแบบนี้" แบบโต๊ะ D&D จริง
//  ผู้เล่นพิมพ์อะไรก็ได้ -> DM ตัดสิน (ได้เลย / ทำไม่ได้ / ให้ทอย) -> ทอย -> ผลเกิดบนแมพจริง
//  รวมถึง DM ขอให้ทอย, DM สั่งเหตุการณ์บนแมพ และการ์ดท่าที่ผู้เล่นคิดเอง
//  ขั้นความยาก 5/10/15/20/25/30 และได้เปรียบ/เสียเปรียบ อิง SRD 5.2.1 (CC-BY-4.0)
// =====================================================================
const Grid = require('./public/grid.js');
const Spells = require('./public/spells.js');
const Rules = require('./public/rules.js');

module.exports = function createFreeplay(S, B) {
    const { U, uid, int, str, rand, mod, STATS, rollExpr, validExpr, levelFromXp, addLog, sys, emitRoll, displayName, db } = S;
    const { ent, spot, hurt, heal, addStatus, shove, fx, scene, place, d20, currentId, seenByParty, saveBonus, savingThrow, spark, cleanSpell, canStandAt, touch, vision, put } = B;
    const FT = 5, MODES = ['ADV', 'DIS'], signed = (n) => n ? (n > 0 ? '+' + n : String(n)) : '';
    const char = (room, k) => room.members.includes(k) ? U(k)?.character || null : null;
    const prof = (ch) => 2 + Math.floor((levelFromXp(ch.xp || 0) - 1) / 4);

    // ---------------------------------------------------------------- ผลที่เกิดขึ้น: ชุดเดียวกันทั้งของผู้เล่น ของ DM และของคำสั่ง "ให้ทอย"
    function cleanEff(e) {
        if (!e || typeof e !== 'object') return null;
        const o = { dmg: validExpr(e.dmg) || '', heal: validExpr(e.heal) || '', status: str(e.status, 40), rounds: int(e.rounds, 0, 100, 0), push: int(e.push, 0, 10, 0),
            move: !!e.move, size: int(e.size, 0, 60, 0), fx: Spells.FX[e.fx] ? e.fx : 'arcane', sp: int(e.sp, 0, 999, 0), half: !!e.half }; if (Rules.TYPES[e.dt]) o.dt = e.dt;
        return o.dmg || o.heal || o.status || o.push || o.move || o.size || o.sp ? o : null;
    }
    // target: 'p:key' | 'm:id' | null, at: จุดบนแมพ | null -> บรรทัดสรุปผล
    function apply(room, actor, eff, target, at, o = {}) {
        const out = []; if (!eff) return out;
        const sc = scene(room), from = (actor && spot(room, actor)) || at || (target && ent(room, target) && spot(room, ent(room, target))) || null;
        let list = []; const center = at || (target && ent(room, target) ? spot(room, ent(room, target)) : null);
        const area = eff.size && center ? Grid.area(sc, { shape: 'circle', size: Math.max(1, Math.round(eff.size / FT)) }, { ...center, size: 1 }, { x: Math.round(center.x), y: Math.round(center.y) }) : null;
        if (area) { const set = new Set(area.map(([x, y]) => y * sc.w + x)); list = Object.keys(sc.tokens).map(id => ent(room, id)).filter(x => x && (x.alive || x.type === 'player') && Grid.footprint({ ...sc.tokens[x.id], size: x.size }).some(([x0, y0]) => set.has(y0 * sc.w + x0))); }
        else if (target && ent(room, target)) list = [ent(room, target)];
        if (area && actor && eff.dmg) list = list.filter(x => x.id !== actor.id);
        if (!list.length && actor && !area && (eff.heal || eff.status) && !eff.dmg) list = [actor];
        if (eff.move && actor && center && sc.tokens[actor.id]) {
            const x = Math.round(center.x), y = Math.round(center.y), a = { x: sc.tokens[actor.id].x, y: sc.tokens[actor.id].y };
            if (canStandAt(room, actor, x, y)) put(sc, sc.tokens[actor.id], x, y); else place(room, sc, actor.id, { x, y });
            touch(room); vision(room); fx(room, { k: 'move', id: actor.id, path: [[a.x, a.y], [sc.tokens[actor.id].x, sc.tokens[actor.id].y]], leap: true });
        }
        const roll = eff.dmg ? rollExpr(eff.dmg) : null, mend = eff.heal ? rollExpr(eff.heal) : null, hits = [], pushed = [];
        for (const x of list) {
            const pt = spot(room, x), name = seenByParty(room, x.id) ? x.name : 'บางอย่างในความมืด', saved = !!o.saved?.has(x.id); let d = 0, res = {};
            if (roll) { d = Math.max(0, saved ? (eff.half ? Math.floor(roll.total / 2) : 0) : roll.total); if (d) { res = hurt(room, x, d, false, eff.dt || Rules.typeOfFx(eff.fx)); d = res.dealt; } out.push(`${name} โดน ${d} ดาเมจ${saved ? ' (หลบได้)' : ''}${res.note ? ` (${res.note})` : ''}`); }
            if (mend) out.push(`${name} +${heal(room, x, Math.max(1, mend.total))} HP`);
            if (eff.status && x.alive && !saved && addStatus(x, eff.status, eff.rounds) === false) out.push(`${name} ไม่ติด ${eff.status}`); else if (eff.status && x.alive && !saved) { out.push(`${name} ติด ${eff.status}${eff.rounds ? ` ${eff.rounds} เทิร์น` : ''}`); if (!roll && pt) fx(room, { k: 'buff', id: x.id, ...pt, text: eff.status.replace(/\s*\(.*/, '') }); }
            if (eff.push && x.alive && !saved && x.id !== actor?.id) pushed.push(x);
            if (pt) hits.push({ id: x.id, ...pt, dmg: d, saved, down: res.down });
        }
        if (area) fx(room, { k: 'aoe', shape: 'circle', cells: area, style: eff.heal && !eff.dmg ? 'heal' : eff.fx, from: from || center, aim: center, hits: roll ? hits : [], dice: !!o.dice });
        else if (roll && hits.length) fx(room, { k: 'hit', id: hits[0].id, by: actor?.id, from: from || hits[0], to: hits[0], style: eff.fx, ok: true, dmg: hits[0].dmg, down: hits[0].down, dice: !!o.dice });
        for (const x of pushed) { shove(room, x, from || center, eff.push); out.push(`${seenByParty(room, x.id) ? x.name : 'บางอย่างในความมืด'} ถูกผลัก ${eff.push * FT} ฟุต`); }
        return out;
    }

    // ---------------------------------------------------------------- คำขอของผู้เล่น
    const asks = (room) => (room.asks = (room.asks || []).filter(a => char(room, a.key)));
    const calls = (room) => (room.calls = room.calls || []);
    const wishes = (room) => (room.wishes = (room.wishes || []).filter(a => char(room, a.key)));
    function when(room, k) { const c = B.fightOf(room, k), o = c.order[c.turn]; return !c.active ? 'explore' : o?.type !== 'player' || o.id !== k ? 'off' : c.res?.acted ? 'acted' : 'turn'; }
    function point(room, p) {
        const sc = scene(room), target = p.target && sc.tokens[String(p.target)] && ent(room, String(p.target)) ? String(p.target) : null;
        const at = p.x !== undefined && p.x !== null ? { x: int(p.x, 0, sc.w - 1, 0), y: int(p.y, 0, sc.h - 1, 0) } : null; return { target, at };
    }
    const spend = (room, a) => { if (a.cost && room.combat.active && currentId(room) === 'p:' + a.key && room.combat.res) room.combat.res.acted = true; };
    function pay(room, a) { const ch = char(room, a.key), n = a.eff?.sp || 0; if (n && ch) ch.sp = Math.max(0, ch.sp - n); }
    // DM เล่าด้วยปากเอง: ทุกจอขึ้นว่ากำลังเล่าเรื่องอะไร จนกว่า DM จะกดว่าเล่าจบ
    const narrate = (room, a) => { room.tell = { id: uid('n'), key: a?.key || null, name: a?.name || null, text: a?.text || '' }; };
    function finish(room, a, ok, extra) {
        const actor = ent(room, 'p:' + a.key), eff = ok ? a.eff : a.fail; if (a.sc && a.sc !== B.whereIs(room, a.key)) { a.at = null; if (a.target && !scene(room).tokens[a.target]) a.target = null; }      // ย้ายแมพไปแล้ว จุดเดิมใช้ไม่ได้
        const words = ok ? a.say : a.sayNo; a.stage = 'done'; a.result = { ...(a.result || {}), ok, ...extra, ...(words ? { say: words } : {}), ...(a.tell ? { tell: true } : {}) };
        if (ok && a.act && a.use) B.operate(room, actor, a.use); if (ok && a.give) { B.giveItem(actor.obj, a.give); a.result.got = a.give; sys(room, `🎁 ${a.name} ได้ ${a.give}`, 'good'); } if (words) { addLog(room, { kind: 'event', text: `${a.name}: ${a.text}`, desc: words }); S.tellAll?.(room, 'punch', { by: a.key, name: a.name, text: a.text, ok, say: words, roll: !!a.result.total }); } if (a.tell) narrate(room, a);
        a.result.lines = apply(room, actor, eff, ok ? a.target : a.fail && !a.fail.size ? 'p:' + a.key : a.target, a.at, { dice: !!a.result.d });
        if (a.result.lines.length) addLog(room, { kind: 'loot', text: `${ok ? '✅' : '💢'} ${a.name}: ${a.text}`, lines: a.result.lines });
    }

    // ติดพิษหรือหวาดกลัว: ทอยทักษะและค่าพลังแบบเสียเปรียบ (SRD)
    const weak = (e) => e.statuses.some(s => /Poisoned|Frightened/.test(s));
    const callName = (c) => c.skill ? Rules.SKILL[c.skill].n : `${c.save ? 'ป้องกันด้วย ' : ' '}${c.stat}`;
    const callBonus = (ch, c) => c.save ? Rules.saveBonus(ch, c.stat, levelFromXp(ch.xp || 0)) + (B.gear(ch).reduce((a, i) => a + (i.sv || 0), 0)) : c.skill ? Rules.skillBonus(ch, c.skill, levelFromXp(ch.xp || 0)).n : mod(ch.stats[c.stat]) + (c.prof ? prof(ch) : 0);
    const cheered = new Map();
    const ACTS = {
        // ---- ผู้เล่น: อยากทำอะไรก็พิมพ์มา
        TRY(room, u, p, isDM) {
            if (isDM) return 'DM ใช้ "ทำให้เกิดเรื่อง" แทน'; const ch = char(room, u.key), list = asks(room), old = list.find(a => a.key === u.key);
            if (old?.stage === 'roll') return 'ทอยอันที่ DM ตัดสินแล้วก่อน'; if (ch.deathSaves.f >= 3) return 'ตัวละครเสียชีวิตแล้ว';
            const card = p.card ? Spells.known(ch, S.spellsOf(U(room.dm))).find(s => s.id === p.card) : null, use = p.use ? B.thing(room, p.use) : null, text = str(p.text, 240) || (card ? `ใช้ ${card.n}` : use ? `ดู${use.n}` : ''); if (p.use && !use) return 'ของชิ้นนี้ไม่อยู่ตรงนั้นแล้ว'; if (text.length < 2) return 'พิมพ์ว่าจะทำอะไรก่อน';
            const q = point(room, p), target = use ? null : q.target, at = use ? use.at : q.at; if (target && !seenByParty(room, target)) return 'มองไม่เห็นเป้าหมาย';
            const w = when(room, u.key), a = { id: uid('t'), key: u.key, name: ch.name, text, target, at, use, sc: scene(room).id, when: w, stage: 'ask', card: card ? { id: card.id, n: card.n, icon: card.icon, fx: card.fx, cost: card.cost, ask: card.ask } : null, rule: null, eff: null, fail: null, result: null, cost: w === 'turn' };
            room.asks = list.filter(x => x !== old).concat(a); addLog(room, { kind: 'try', by: u.key, name: ch.name, text }); return;
        },
        TRY_CANCEL(room, u, p, isDM) { const a = asks(room).find(x => isDM ? x.id === p.id : x.key === u.key); if (!a) return; if (!isDM && a.stage === 'roll') return 'DM ตัดสินแล้ว ต้องทอย'; room.asks = room.asks.filter(x => x !== a); },
        // ---- ผู้เล่นเล่าจังหวะเด็ดของตัวเอง ขึ้นจอทุกคน ไม่บังคับ และไม่มีใครต้องรอ
        BRAG(room, u, p, isDM) {
            const b = room.brag; if (!b || (p.id && p.id !== b.id)) return 'ผ่านจังหวะนั้นไปแล้ว';
            if (isDM) { const ch = char(room, b.key); if (p.insp && ch && !ch.insp) { ch.insp = true; sys(room, `✨ DM ชอบที่ ${b.name} เล่า ได้แรงบันดาลใจ ใช้ทอยแบบได้เปรียบได้หนึ่งครั้ง`, 'gold'); } room.brag = null; return; }
            if (b.key !== u.key || b.text) return 'เล่าไปแล้ว'; const text = str(p.text, 140).trim(); if (!text) { room.brag = null; return; } b.text = text;
            addLog(room, { kind: 'event', text: `${b.name} เล่าว่า`, desc: text }); S.tellAll?.(room, 'punch', { by: b.key, name: b.name, k: b.k, say: text, brag: true });
        },
        // ---- เชียร์เพื่อนตอนรอ: หน้าเด้งขึ้นทุกจอ ไม่มีผลกับตัวเลข
        CHEER(room, u, p) { const ch = char(room, u.key); if (!ch) return; const t = Date.now(); if (t - (cheered.get(u.key) || 0) < 900) return; cheered.set(u.key, t); S.tellAll?.(room, 'cheer', { key: u.key, name: ch.name, k: ['go', 'wow', 'lol'].includes(p.k) ? p.k : 'go' }); },
        // ---- อ่านประกาศแล้ว DM จะได้รู้ว่าเล่าต่อได้
        EVENT_SEEN(room, u, p, isDM) { if (!isDM && room.event) (room.event.seen ??= {})[u.key] = 1; },
        // ---- ทอยเสร็จแล้ว DM เล่าผลต่อ ขึ้นจอทุกคนรวมคนที่ขอ
        OUTCOME(room, u, p) { const a = asks(room).find(x => x.id === p.id), say = str(p.say, 600).trim(); if (a?.stage !== 'done' || !a.result) return 'คำขอนี้ผ่านไปแล้ว'; if (!say) return 'พิมพ์ผลสั้น ๆ ก่อน'; a.result.say = say; addLog(room, { kind: 'event', text: `${a.name}: ${a.text}`, desc: say }); S.tellAll?.(room, 'punch', { by: a.key, name: a.name, text: a.text, ok: a.result.ok, say, roll: true, late: true }); },
        // ---- DM ตัดสิน
        RULE(room, u, p) {
            const a = asks(room).find(x => x.id === p.id); if (a?.stage !== 'ask') return 'คำขอนี้ตัดสินไปแล้ว'; const ch = char(room, a.key);
            if (p.verdict === 'no') { a.stage = 'done'; a.result = { no: true, reason: str(p.reason, 300), ...(p.tell ? { tell: true } : {}) }; sys(room, `✋ DM: ${a.name} ทำแบบนั้นไม่ได้${a.result.reason ? ` เพราะ${a.result.reason}` : ''}`, 'bad'); if (p.tell) narrate(room, a); return; }
            const eff = cleanEff(p.eff), need = eff?.sp || 0; if (need > ch.sp) return `SP ของ ${a.name} ไม่พอ (มี ${ch.sp} ต้องใช้ ${need})`;
            if (p.target !== undefined || p.x !== undefined) { const q = point(room, p); a.target = q.target; a.at = q.at; }
            a.say = str(p.say, 600); a.sayNo = str(p.sayNo, 600); a.tell = !!p.tell; a.act = !!(p.act && a.use); a.give = str(p.give, 60).trim(); a.eff = eff; a.fail = cleanEff(p.fail); a.cost = p.cost === undefined ? a.cost : !!p.cost; spend(room, a); pay(room, a);
            if (p.verdict === 'yes') { sys(room, `👍 DM: ${a.name} ทำได้เลย · ${a.text}`, 'good'); finish(room, a, true, {}); return; }
            const stat = STATS.includes(p.stat) ? p.stat : 'STR', foe = p.contest && a.target ? ent(room, a.target) : null;
            a.rule = { stat, dc: foe ? null : int(p.dc, 1, 40, 15), mode: MODES.includes(p.mode) ? p.mode : 'NORMAL', prof: !!p.prof, contest: foe ? (seenByParty(room, a.target) ? foe.name : 'บางอย่างในความมืด') : null, hide: !!p.hide, skill: Rules.SKILL[p.skill]?.stat === stat ? p.skill : null };
            a.rule.bonus = a.rule.skill ? Rules.skillBonus(ch, a.rule.skill, levelFromXp(ch.xp || 0)).n : mod(ch.stats[stat]) + (a.rule.prof ? prof(ch) : 0); a.stage = 'roll';
            sys(room, `🎲 DM: ${a.name} ทอย ${a.rule.skill ? Rules.SKILL[a.rule.skill].n : stat}${foe ? ` สู้กับ ${a.rule.contest}` : a.rule.hide ? '' : ` ต้องได้ ${a.rule.dc}+`}${a.rule.mode === 'ADV' ? ' แบบได้เปรียบ' : a.rule.mode === 'DIS' ? ' แบบเสียเปรียบ' : ''}`, 'gold');
        },
        TRY_ROLL(room, u, p) {
            const a = asks(room).find(x => x.key === u.key); if (a?.stage !== 'roll') return 'ยังไม่มีอะไรให้ทอย'; const ch = char(room, u.key), k = a.rule, e = ent(room, 'p:' + u.key);
            if (p?.insp && spark(room, u)) k.mode = k.mode === 'DIS' ? 'NORMAL' : 'ADV'; if (weak(e)) k.mode = k.mode === 'ADV' ? 'NORMAL' : 'DIS';
            let vs = ''; const foe = k.contest && a.target ? ent(room, a.target) : null;
            if (k.contest && !foe) { k.dc = 10; } else if (foe) { const f = d20(saveBonus(foe, k.stat), 'NORMAL', foe); k.dc = f.total; vs = ` ${k.contest} ทอยได้ ${f.total}`; }
            const r = d20(k.bonus, k.mode, e), ok = foe ? r.total >= k.dc : r.d === 20 || (r.d !== 1 && r.total >= k.dc);
            const l = addLog(room, { kind: 'roll', by: u.key, name: ch.name, isDM: false, secret: false, label: '1d20' + signed(k.bonus), rolls: r.rolls, mod: r.mod, total: r.total, sides: 20, mode: k.mode, nat20: r.d === 20, nat1: r.d === 1, dc: k.hide ? undefined : k.dc, reason: `${a.text.slice(0, 80)} · ${k.stat}${k.hide || foe ? '' : ` ต้องได้ ${k.dc}+`}`, note: (ok ? 'สำเร็จ!' : 'ไม่สำเร็จ') + vs });
            emitRoll(room, l); if (r.d === 20 || r.d === 1) B.moment(room, u.key, String(r.d)); finish(room, a, ok, { d: r.d, total: r.total, dc: k.hide ? null : k.dc, vs: vs.trim() });
        },
        // ---- DM ขอให้ทอย (เช็กหรือเซฟ) พร้อมผลตามมา
        CALL(room, u, p) {
            const keys = (Array.isArray(p.keys) ? p.keys : []).filter(k => char(room, k)); if (!keys.length) return 'เลือกผู้เล่นที่ต้องทอยก่อน';
            const c = { id: uid('c'), stat: STATS.includes(p.stat) ? p.stat : 'DEX', dc: int(p.dc, 1, 40, 13), mode: MODES.includes(p.mode) ? p.mode : 'NORMAL', reason: str(p.reason, 120), hide: !!p.hide, prof: !!p.prof, skill: Rules.SKILL[p.skill] ? p.skill : null, save: !!p.save, fail: cleanEff(p.fail), who: Object.fromEntries(keys.map(k => [k, null])) };
            if (c.skill) c.stat = Rules.SKILL[c.skill].stat; if (p.tag) c.tag = str(p.tag, 60);
            room.calls = calls(room).filter(x => Object.values(x.who).some(r => !r)).slice(-3).concat(c); addLog(room, { kind: 'event', text: `DM ขอให้ทอย${callName(c)}${c.hide ? '' : ` ให้ได้ ${c.dc}+`}`, desc: [c.reason, keys.map(displayName).join(', ')].filter(Boolean).join(' · ') });
        },
        CALL_ROLL(room, u, p) {
            const c = calls(room).find(x => x.id === p.id && x.who[u.key] === null); if (!c) return 'ไม่มีอะไรให้ทอย'; const ch = char(room, u.key), me = ent(room, 'p:' + u.key), b = callBonus(ch, c); let mode = c.mode; if (p.insp && spark(room, u)) mode = mode === 'DIS' ? 'NORMAL' : 'ADV'; if (!c.save && weak(me)) mode = mode === 'ADV' ? 'NORMAL' : 'DIS';
            const r = d20(b, mode, me), ok = r.d === 20 || (r.d !== 1 && r.total >= c.dc);
            c.who[u.key] = { d: r.d, total: r.total, ok }; S.onCall?.(room, c);
            const l = addLog(room, { kind: 'roll', by: u.key, name: ch.name, isDM: false, secret: false, label: '1d20' + signed(b), rolls: r.rolls, mod: r.mod, total: r.total, sides: 20, mode, nat20: r.d === 20, nat1: r.d === 1, dc: c.hide ? undefined : c.dc, reason: `${c.reason || 'DM ขอให้ทอย'} · ${callName(c)}${c.hide ? '' : ` ต้องได้ ${c.dc}+`}`, note: ok ? 'ผ่าน' : 'ไม่ผ่าน' }); emitRoll(room, l); if (r.d === 20 || r.d === 1) B.moment(room, u.key, String(r.d));
            const id = 'p:' + u.key; if (c.fail && (!ok || c.fail.half)) { const lines = apply(room, null, { ...c.fail, size: 0, move: false }, id, spot(room, ent(room, id)), { saved: ok ? new Set([id]) : null, dice: true }); if (lines.length) addLog(room, { kind: 'loot', text: `${ch.name}`, lines }); }
        },
        CALL_END(room, u, p) { room.calls = calls(room).filter(x => x.id !== p.id); },
        // ---- DM เล่าเอง: เริ่มเล่า (มีหัวข้อหรือไม่ก็ได้) และเล่าจบ
        TELL(room, u, p) { if (!p.on) { room.tell = null; return; } narrate(room, { text: str(p.text, 160) }); sys(room, `🎙️ DM กำลังเล่า${room.tell.text ? `: ${room.tell.text}` : ''}`, 'gold'); },
        // ---- DM ทำให้เกิดอะไรก็ได้บนแมพ
        DM_DO(room, u, p) {
            const eff = cleanEff(p.eff), text = str(p.text, 240), { target, at } = point(room, p); if (!eff && !text) return 'ใส่เรื่องที่เกิดขึ้นหรือผลอย่างน้อยหนึ่งอย่าง';
            if (eff && (eff.dmg || eff.heal || eff.status || eff.size) && !target && !at) return 'เลือกเป้าหมายหรือจุดบนแมพก่อน';
            const lines = apply(room, p.actor ? ent(room, String(p.actor)) : null, eff, target, at); addLog(room, { kind: 'loot', text: `📖 ${text || 'DM ทำให้เกิดเรื่องบนแมพ'}`, lines });
        },
        // ---- การ์ดท่าที่ผู้เล่นคิดเอง
        CARD_ASK(room, u, p, isDM) {
            if (isDM) return 'DM สร้างท่าได้เองในคลัง'; const c = cleanSpell(p.card || {}); if (!str(p.card?.n, 40)) return 'ตั้งชื่อท่าก่อน'; if (!c.desc) return 'อธิบายว่าท่านี้ทำอะไร';
            const list = wishes(room); if (list.filter(w => w.key === u.key).length >= 5) return 'รอ DM ดูการ์ดเดิมก่อน'; if ((char(room, u.key).cards || []).length >= 30) return 'มีการ์ดเยอะเกินไปแล้ว';
            list.push({ id: uid('w'), key: u.key, name: displayName(u.key), card: c }); sys(room, `✍️ ${displayName(u.key)} คิดท่าใหม่ "${c.n}" รอ DM ดู`, 'gold');
        },
        CARD_OK(room, u, p) {
            const w = wishes(room).find(x => x.id === p.id); if (!w) return 'ไม่พบคำขอนี้'; const ch = char(room, w.key), c = cleanSpell({ ...w.card, ...(p.card || {}) });
            (ch.cards = ch.cards || []).push({ id: uid('cd'), custom: true, ...c }); room.wishes = room.wishes.filter(x => x !== w); sys(room, `🃏 DM อนุมัติท่า "${c.n}" ของ ${w.name}`, 'good');
        },
        CARD_NO(room, u, p, isDM) { const w = wishes(room).find(x => x.id === p.id && (isDM || x.key === u.key)); if (!w) return; room.wishes = room.wishes.filter(x => x !== w); if (isDM) sys(room, `✋ DM ยังไม่ให้ใช้ท่า "${w.card.n}"${p.reason ? ` · ${str(p.reason, 160)}` : ''}`, 'bad'); },
        CARD_GIVE(room, u, p) {
            const ch = char(room, p.key); if (!ch) return 'ไม่พบผู้เล่น'; const src = p.spell ? S.spellsOf(U(room.dm)).find(s => s.id === p.spell) : p.card; if (!src) return 'ไม่พบท่า'; if ((ch.cards || []).length >= 30) return 'การ์ดเต็มแล้ว';
            const c = cleanSpell(src); (ch.cards = ch.cards || []).push({ id: uid('cd'), custom: true, ...c }); sys(room, `🃏 ${ch.name} ได้ท่าใหม่ "${c.n}"`, 'good');
        },
        CARD_EDIT(room, u, p) { const ch = char(room, p.key), c = ch?.cards?.find(x => x.id === p.id); if (!c) return 'ไม่พบการ์ด'; Object.assign(c, cleanSpell({ ...c, ...(p.card || {}) })); },
        CARD_DROP(room, u, p, isDM) { const k = isDM ? p.key : u.key, ch = char(room, k); if (!ch?.cards?.some(x => x.id === p.id)) return 'ไม่พบการ์ด'; ch.cards = ch.cards.filter(x => x.id !== p.id); },
        TINT(room, u, p, isDM) { const k = isDM && p.key ? p.key : u.key, i = int(p.i, 0, 7, 0); if (!char(room, k)) return 'ไม่พบผู้เล่น'; if (Object.entries(tints(room)).some(([x, v]) => x !== k && v === i)) return 'มีคนใช้สีนี้แล้ว'; room.tint[k] = i; },
    };
    const DM_ONLY = new Set(['RULE', 'OUTCOME', 'TELL', 'CALL', 'CALL_END', 'DM_DO', 'CARD_OK', 'CARD_GIVE', 'CARD_EDIT']);

    // สีประจำตัวผู้เล่น เหมือนเลือกตัวหมากในบอร์ดเกม
    function tints(room) {
        const t = room.tint = room.tint || {}; for (const k of Object.keys(t)) if (!room.members.includes(k)) delete t[k];
        for (const k of room.members) if (t[k] === undefined) { const used = new Set(Object.values(t)); let i = 0; while (used.has(i) && i < 7) i++; t[k] = i; } return t;
    }
    function view(room, me, isDM) {
        const t = tints(room), nm = (id) => id ? (isDM || seenByParty(room, id) ? ent(room, id)?.name || null : '???') : null;
        return {
            asks: asks(room).map(a => ({ ...a, targetName: nm(a.target), eff: isDM ? a.eff : undefined, fail: isDM ? a.fail : undefined, say: isDM ? a.say : undefined, sayNo: isDM ? a.sayNo : undefined, act: isDM ? a.act : undefined, give: isDM ? a.give : undefined, use: a.use && isDM ? { ...a.use, note: a.use.prop ? room.scenes.find(s => s.id === B.whereIs(room, a.key))?.props?.find(q => q.id === a.use.prop)?.note : undefined } : a.use, rule: a.rule && !isDM && a.rule.hide ? { ...a.rule, dc: null } : a.rule })),
            calls: calls(room).map(c => ({ ...c, fail: isDM ? c.fail : c.fail ? { dmg: c.fail.dmg } : null, dc: isDM || !c.hide ? c.dc : null, bonus: Object.fromEntries(Object.keys(c.who).filter(k => char(room, k)).map(k => [k, callBonus(char(room, k), c)])), names: Object.fromEntries(Object.keys(c.who).map(k => [k, displayName(k)])) })),
            wishes: wishes(room).filter(w => isDM || w.key === me), tint: t, tell: room.tell || null, brag: room.brag && (isDM ? room.brag.text : room.brag.key === me && !room.brag.text) ? room.brag : null,
        };
    }
    function handle(room, u, p) {
        const isDM = room.dm === u.key, fn = Object.prototype.hasOwnProperty.call(ACTS, p.type) && ACTS[p.type]; if (!fn) return 'คำสั่งไม่ถูกต้อง';
        if (DM_ONLY.has(p.type) && !isDM) return 'คำสั่งนี้สำหรับ DM เท่านั้น'; if (!isDM && !char(room, u.key)) return 'คุณไม่ได้อยู่ในปาร์ตี้'; return fn(room, u, p, isDM);
    }
    return { has: (t) => Object.prototype.hasOwnProperty.call(ACTS, t), handle, view };
};
