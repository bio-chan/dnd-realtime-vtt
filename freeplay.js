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
    // ชื่อท่าของใครเป็นความลับของคนนั้น เห็นแค่เจ้าตัวกับ DM จนกว่าจะใช้จริง
    const hush = (l, key) => Object.assign(l, { secret: true, by: key });
    const calls = (room) => (room.calls = room.calls || []);
    const wishes = (room) => (room.wishes = (room.wishes || []).filter(a => char(room, a.key)));
    function when(room, k) { const c = B.fightOf(room, k), o = c.order[c.turn]; return !c.active ? 'explore' : o?.type !== 'player' || o.id !== k ? 'off' : c.res?.acted ? 'acted' : 'turn'; }
    // ระหว่างสู้: ขอได้เฉพาะคนที่ถึงตา ตาละหนึ่งเรื่อง (DM ไม่ให้ทำ = เปลี่ยนใจได้อีกหนึ่งครั้ง) เว้นแต่ DM เปิดให้ขอได้ตลอด
    function mayAsk(room, k, editing) {
        if (room.askAny) return null; const w = when(room, k); if (w === 'explore') return null; if (w === 'off') return 'รอถึงตาของคุณก่อน ถึงจะขอ DM ได้';
        const c = B.fightOf(room, k); if (c.oa) return 'รอคนตีฉวยโอกาสตัดสินใจก่อน'; return !editing && (c.res?.asked || 0) >= 1 ? 'ตานี้ขอ DM ไปแล้ว รอตาหน้า' : null;
    }
    const asked = (room, k, n) => { const c = B.fightOf(room, k), o = c.order[c.turn]; if (c.active && c.res && o?.type === 'player' && o.id === k) c.res.asked = Math.max(0, (c.res.asked || 0) + n); };
    // เปลี่ยนตาแล้ว คำขอที่ DM ยังไม่ได้ตอบของคนเดิมถือว่าผ่านไป
    B.hooks.turnOver = (room, k) => { if (!room.askAny) room.asks = asks(room).filter(a => a.key !== k || a.stage !== 'ask'); };
    function point(room, p) {
        const sc = scene(room), target = p.target && sc.tokens[String(p.target)] && ent(room, String(p.target)) ? String(p.target) : null;
        const at = p.x !== undefined && p.x !== null ? { x: int(p.x, 0, sc.w - 1, 0), y: int(p.y, 0, sc.h - 1, 0) } : null; return { target, at };
    }
    const spend = (room, a) => { if (a.cost && room.combat.active && currentId(room) === 'p:' + a.key && room.combat.res) room.combat.res.acted = true; };
    function pay(room, a) { const ch = char(room, a.key), n = a.eff?.sp || 0; if (n && ch) ch.sp = Math.max(0, ch.sp - n); }
    // DM เล่าด้วยปากเอง: ทุกจอขึ้นว่ากำลังเล่าเรื่องอะไร จนกว่า DM จะกดว่าเล่าจบ
    const narrate = (room, a) => { room.tell = { id: uid('n'), key: a?.key || null, name: a?.name || null, text: a?.text || '' }; };
    const hint = (room, a) => { const q = a.use.prop && room.scenes.find(s => s.id === (a.sc || B.whereIs(room, a.key)))?.props?.find(q => q.id === a.use.prop); return { note: q?.note || undefined, ev: q?.ev || undefined }; };
    const spotOf = (room, a) => a.use?.prop && scene(room).props.find(q => q.id === a.use.prop && q.ev && !q.ev.used);
    // เรื่องที่จุดนี้เกิดไปแล้ว: เกิดครั้งเดียว มอนสเตอร์ที่ซุ่มอยู่โผล่ออกมา ของที่หยิบไปแล้วหายจากแมพ
    function use1(room, q) {
        const sc = scene(room); q.ev.used = true; q.hide = false; if (q.ev.foes) { const ids = Object.keys(sc.tokens).filter(k => k.startsWith('m:') && sc.tokens[k].hidden); for (const k of ids) delete sc.tokens[k].hidden; if (ids.length) { sys(room, `👀 ${ids.map(k => ent(room, k)?.name).filter(Boolean).join(', ')} โผล่ออกมา!`, 'bad'); fx(room, { k: 'spotted', ids }); } }
        if (q.ev.gone) sc.props = sc.props.filter(x => x !== q);
    }
    // แตะจุดที่มีเรื่องรออยู่: เกิดเลยตามที่ DM เตรียมไว้ โดนทั้งคนแตะและคนรอบ ๆ
    function fire(room, key, q, text) {
        const sc = scene(room), ch = char(room, key), ev = q.ev, at = { x: Math.floor(q.x + (q.s - 1) / 2), y: Math.floor(q.y + (q.s - 1) / 2) };
        const a = { id: uid('t'), key, name: ch.name, text: text || `สำรวจ${q.tx || 'ตรงนี้'}`, target: ev.eff && !ev.eff.size ? 'p:' + key : null, at, use: { sc: sc.id, prop: q.id, n: q.tx || 'ของตรงนี้', ic: q.ic, at }, sc: sc.id, when: 'explore', stage: 'ask', card: null, rule: null, eff: ev.eff, fail: null, result: null, cost: false, say: ev.say, gift: ev.gift, plan: true, spot: true };
        room.asks = asks(room).filter(x => x.key !== key).concat(a); fx(room, { k: 'ping', ...at, tone: ev.eff?.dmg || ev.foes ? 'bad' : 'good' });
        if (!ev.say) addLog(room, { kind: 'event', text: `${ch.name}: ${a.text}` }); finish(room, a, true, { spot: true });
    }
    B.hooks.cleanEff = cleanEff;
    B.hooks.spot = (room, key, q) => { if (char(room, key) && asks(room).find(x => x.key === key)?.stage !== 'roll') fire(room, key, q, `เดินเข้าไปตรง${q.tx || 'นี้'}`); };
    // ห่างกี่ช่องจากขอบถึงขอบ ยืนติดกัน = 0
    const gap = (room, key, q) => { const e = ent(room, 'p:' + key), t = e && spot(room, e); return t ? Math.max(Math.abs(t.x + .5 - q.x - q.s / 2), Math.abs(t.y + .5 - q.y - q.s / 2)) - e.size / 2 - q.s / 2 : 99; };
    function finish(room, a, ok, extra) {
        const actor = ent(room, 'p:' + a.key), eff = ok ? a.eff : a.fail; if (a.sc && a.sc !== B.whereIs(room, a.key)) { a.at = null; if (a.target && !scene(room).tokens[a.target]) a.target = null; }      // ย้ายแมพไปแล้ว จุดเดิมใช้ไม่ได้
        const words = ok ? a.say : a.sayNo; a.stage = 'done'; a.result = { ...(a.result || {}), ok, ...extra, ...(words ? { say: words } : {}), ...(a.tell ? { tell: true } : {}) };
        if (ok && a.act && a.use) B.operate(room, actor, a.use); const plan = ok && a.plan && spotOf(room, a); if (plan) use1(room, plan); const got = ok ? [a.give, ...B.gift(room, a.key, a.gift)].filter(Boolean) : []; if (ok && a.give) B.giveItem(actor.obj, a.give); if (got.length) { a.result.got = got.join(', '); sys(room, `🎁 ${a.name} ได้ ${a.result.got}`, 'good'); } if (words) { addLog(room, { kind: 'event', text: `${a.name}: ${a.text}`, desc: words }); S.tellAll?.(room, 'punch', { by: a.key, name: a.name, text: a.text, ok, say: words, roll: !!a.result.total, late: !!a.result.spot }); } if (a.tell) narrate(room, a);
        a.result.lines = apply(room, a.spot || a.target === 'p:' + a.key ? null : actor, eff, ok ? a.target : a.fail && !a.fail.size ? 'p:' + a.key : a.target, a.at, { dice: !!a.result.d });
        if (a.result.lines.length) addLog(room, { kind: 'loot', text: `${ok ? '✅' : '💢'} ${a.name}: ${a.text}`, lines: a.result.lines });
    }

    // ติดพิษหรือหวาดกลัว: ทอยทักษะและค่าพลังแบบเสียเปรียบ (SRD)
    const weak = (e) => e.statuses.some(s => /Poisoned|Frightened/.test(s));
    const STAT_WORD = { STR: 'แรง', DEX: 'ความคล่อง', CON: 'ความอึด', INT: 'ความฉลาด', WIS: 'การสังเกต', CHA: 'เสน่ห์' };      // คำเดียวกับที่ขึ้นบนใบของผู้เล่น
    const callName = (c) => c.skill ? Rules.SKILL[c.skill].n : `${c.save ? 'ป้องกันด้วย' : ''}${STAT_WORD[c.stat]}`;
    const callBonus = (ch, c) => c.save ? Rules.saveBonus(ch, c.stat, levelFromXp(ch.xp || 0)) + (B.gear(ch).reduce((a, i) => a + (i.sv || 0), 0)) : c.skill ? Rules.skillBonus(ch, c.skill, levelFromXp(ch.xp || 0)).n : mod(ch.stats[c.stat]) + (c.prof ? prof(ch) : 0);
    const cheered = new Map();
    const ACTS = {
        // ---- ผู้เล่น: อยากทำอะไรก็พิมพ์มา
        TRY(room, u, p, isDM) {
            if (isDM) return 'DM ใช้ "ทำให้เกิดเรื่อง" แทน'; const ch = char(room, u.key), list = asks(room), old = list.find(a => a.key === u.key);
            if (old?.stage === 'roll') return 'ทอยอันที่ DM ตัดสินแล้วก่อน'; if (ch.deathSaves.f >= 3) return 'ตัวละครเสียชีวิตแล้ว'; const no = mayAsk(room, u.key, old?.stage === 'ask'); if (no) return no;
            const card = p.card ? Spells.known(ch, S.spellsOf(U(room.dm))).find(s => s.id === p.card) : null, use = p.use ? B.thing(room, p.use) : null, text = str(p.text, 240) || (card ? `ใช้ ${card.n}` : use ? `ดู${use.n}` : ''); if (p.use && !use) return 'ของชิ้นนี้ไม่อยู่ตรงนั้นแล้ว'; if (text.length < 2) return 'พิมพ์ว่าจะทำอะไรก่อน';
            const pr = p.quick && use?.prop && scene(room).props.find(x => x.id === use.prop); if (pr?.ev && !pr.ev.used && !pr.ev.ask) { if (when(room, u.key) === 'off') return 'รอถึงตาก่อน'; if (gap(room, u.key, pr) > 1.1) return 'เดินเข้าไปใกล้ ๆ ก่อน'; fire(room, u.key, pr, text); return; }
            const q = point(room, p), target = use ? null : q.target, at = use ? use.at : q.at; if (target && !seenByParty(room, target)) return 'มองไม่เห็นเป้าหมาย';
            const w = when(room, u.key), a = { id: uid('t'), key: u.key, name: ch.name, text, target, at, use, sc: scene(room).id, when: w, stage: 'ask', card: card ? { id: card.id, n: card.n, icon: card.icon, fx: card.fx, cost: card.cost, ask: card.ask } : null, rule: null, eff: null, fail: null, result: null, cost: w === 'turn' };
            if (old?.stage !== 'ask') asked(room, u.key, 1); room.asks = list.filter(x => x !== old).concat(a); addLog(room, { kind: 'try', by: u.key, name: ch.name, text }); return;
        },
        TRY_CANCEL(room, u, p, isDM) { const a = asks(room).find(x => isDM ? x.id === p.id : x.key === u.key); if (!a) return; if (!isDM && a.stage === 'roll') return 'DM ตัดสินแล้ว ต้องทอย'; if (a.stage === 'ask') asked(room, a.key, -1); room.asks = room.asks.filter(x => x !== a); },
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
        OUTCOME(room, u, p) {
            const a = asks(room).find(x => x.id === p.id), say = str(p.say, 600).trim(), eff = cleanEff(p.eff), g = B.cleanGift(room, p.gift); if (!a || a.stage !== 'ask' && !a.result) return 'คำขอนี้ผ่านไปแล้ว'; if (!say && !eff && !g && !p.tell) return 'พิมพ์ผลสั้น ๆ ก่อน';
            const q = p.target || p.x !== undefined ? point(room, p) : { target: a.target, at: a.at }; if (eff && !q.target && !(eff.size && q.at)) return 'เลือกว่าใครโดนก่อน';
            if (a.stage === 'ask') { const e = ACTS.RULE(room, u, { id: a.id, verdict: 'yes' }, true); if (e) return e; if (!a.result) return 'คำขอนี้ผ่านไปแล้ว'; }      // DM ใส่ผลให้เลยโดยไม่ต้องกดอนุญาตก่อน
            if (say) { a.result.say = say; addLog(room, { kind: 'event', text: `${a.name}: ${a.text}`, desc: say }); S.tellAll?.(room, 'punch', { by: a.key, name: a.name, text: a.text, ok: a.result.ok, say, roll: true, late: true }); }
            if (p.tell) { a.result.tell = true; narrate(room, a); }
            const got = B.gift(room, a.key, g); if (got.length) { a.result.got = [a.result.got, ...got].filter(Boolean).join(', '); sys(room, `🎁 ${a.name} ได้ ${got.join(', ')}`, 'good'); }
            const lines = eff ? apply(room, q.target === 'p:' + a.key ? null : ent(room, 'p:' + a.key), eff, q.target, q.at) : []; if (lines.length) { a.result.lines = (a.result.lines || []).concat(lines); addLog(room, { kind: 'loot', text: `📖 ${a.name}: ${a.text}`, lines }); }
        },
        // ---- DM แจกของ เงิน และเติมพลังให้ใครกี่คนก็ได้ในครั้งเดียว
        HAND(room, u, p) {
            const keys = [...new Set((Array.isArray(p.keys) ? p.keys : []).map(String))].filter(k => char(room, k)), g = B.cleanGift(room, p); if (!keys.length) return 'เลือกคนที่จะให้ก่อน'; if (!g) return 'เลือกของ ใส่จำนวนเงิน หรือเติม HP ก่อน'; const text = str(p.text, 240).trim(), lines = [];
            for (const k of keys) { const got = B.on(room, B.whereIs(room, k), () => B.gift(room, k, g)); if (got.length) lines.push(`${char(room, k).name} ได้ ${got.join(', ')}`); }
            if (!lines.length) return 'ทุกคนเต็มอยู่แล้ว'; addLog(room, { kind: 'loot', text: `🎁 ${text || 'DM แจกของ'}`, lines }); if (text) S.tellAll?.(room, 'punch', { by: '', name: 'DM', text: '', ok: true, say: text });
        },
        // ---- ย้ายของจากกระเป๋าหนึ่งไปอีกกระเป๋า DM ย้ายของใครก็ได้ ผู้เล่นให้ได้แค่ของตัวเอง
        MOVE_ITEM(room, u, p, isDM) {
            const from = isDM ? String(p.from) : u.key, a = char(room, from), b = char(room, String(p.to)); if (!a || !b || from === String(p.to)) return 'เลือกคนรับก่อน';
            const it = S.removeFromInv(a, p.uid, int(p.qty, 1, 999, 1)); if (!it) return 'ไม่มีของชิ้นนี้แล้ว'; S.addToInv(b, it, it.qty); addLog(room, { kind: 'loot', text: `🤝 ${a.name} ให้ ${it.name}${it.qty > 1 ? ` x${it.qty}` : ''} กับ ${b.name}` });
        },
        // ---- DM สั่งให้จุดนี้เกิดเรื่องเลย ไม่ต้องรอใครแตะ คนที่อยู่ใกล้ที่สุดเป็นคนเจอ
        SPOT(room, u, p) {
            const q = scene(room).props.find(x => x.id === p.id); if (!q?.ev) return 'จุดนี้ยังไม่มีเรื่องรออยู่'; if (q.ev.used) { q.ev.used = false; return; }
            const near = room.members.filter(k => char(room, k) && B.whereIs(room, k) === scene(room).id).sort((a, b) => gap(room, a, q) - gap(room, b, q)), k = near.includes(p.key) ? p.key : near[0]; if (!k) return 'ยังไม่มีใครอยู่บนแมพนี้'; fire(room, k, q, '');
        },
        // ---- สำรวจรอบตัว: เจอของที่ซ่อนและกับดักที่อยู่ใกล้ ๆ จริงจังต้องทอย สบาย ๆ เจอเลย
        SEARCH(room, u) {
            const ch = char(room, u.key), sc = scene(room), e = ent(room, 'p:' + u.key); if (!e || !spot(room, e)) return 'ยังไม่ได้อยู่บนแมพ'; if (room.combat.active && when(room, u.key) !== 'explore') return 'สู้กันอยู่ บอก DM ว่าจะหาอะไรแทน';
            const by = sc.props.filter(q => q.ev && !q.ev.used && (q.hide || !B.touchable(q)) && gap(room, u.key, q) <= 2.6 && !q.ev.miss?.[u.key]), traps = sc.traps.filter(q => !q.found && gap(room, u.key, { ...q, s: 1 }) <= 2.6), hard = !room.casual && (by.some(q => q.ev.dc) || traps.length);
            const b = Rules.skillBonus(ch, 'perception', levelFromXp(ch.xp || 0)).n, r = hard ? d20(b, weak(e) ? 'DIS' : 'NORMAL', e) : null; if (r) emitRoll(room, addLog(room, { kind: 'roll', by: u.key, name: ch.name, isDM: false, secret: false, label: '1d20' + signed(b), rolls: r.rolls, mod: r.mod, total: r.total, sides: 20, mode: 'NORMAL', nat20: r.d === 20, nat1: r.d === 1, reason: 'สำรวจรอบตัว', note: '' }));
            const found = by.filter(q => !r || r.total >= q.ev.dc), seen = traps.filter(q => !r || r.total >= q.dc); for (const q of by) if (!found.includes(q)) (q.ev.miss ??= {})[u.key] = 1;
            for (const q of found) { q.hide = false; q.use = true; fx(room, { k: 'ping', x: Math.floor(q.x), y: Math.floor(q.y), tone: 'good' }); } for (const q of seen) { q.found = true; fx(room, { k: 'ping', x: q.x, y: q.y, tone: 'bad' }); }
            const names = [...found.map(q => q.tx || 'บางอย่าง'), ...seen.map(() => 'กับดัก')]; addLog(room, { kind: 'event', text: names.length ? `🔍 ${ch.name} สำรวจรอบตัว เจอ ${names.join(', ')}` : `🔍 ${ch.name} สำรวจรอบตัว ไม่เจออะไร` }); return { found: names };
        },
        // ---- DM ตัดสิน
        RULE(room, u, p) {
            const a = asks(room).find(x => x.id === p.id); if (a?.stage !== 'ask') return 'คำขอนี้ตัดสินไปแล้ว'; const ch = char(room, a.key);
            if (p.verdict === 'no') { const c = B.fightOf(room, a.key); if (c.active && c.res && !c.res.again) { c.res.again = true; asked(room, a.key, -1); } a.stage = 'done'; a.result = { no: true, reason: str(p.reason, 300), ...(p.tell ? { tell: true } : {}) }; sys(room, `✋ DM: ${a.name} ทำแบบนั้นไม่ได้${a.result.reason ? ` เพราะ${a.result.reason}` : ''}`, 'bad'); if (p.tell) narrate(room, a); return; }
            const eff = cleanEff(p.eff), need = eff?.sp || 0; if (need > ch.sp) return `SP ของ ${a.name} ไม่พอ (มี ${ch.sp} ต้องใช้ ${need})`;
            if (p.target !== undefined || p.x !== undefined) { const q = point(room, p); a.target = q.target; a.at = q.at; }
            a.say = str(p.say, 600); a.sayNo = str(p.sayNo, 600); a.tell = !!p.tell; a.act = !!(p.act && a.use); a.give = str(p.give, 60).trim(); a.gift = B.cleanGift(room, p.gift); a.eff = eff; const plan = p.plan && spotOf(room, a); if (plan) { a.plan = true; a.say = a.say || plan.ev.say; a.gift = plan.ev.gift; if (plan.ev.eff) { a.eff = plan.ev.eff; if (!a.eff.size) a.target = 'p:' + a.key; } } a.fail = cleanEff(p.fail); a.cost = p.cost === undefined ? a.cost : !!p.cost; spend(room, a); pay(room, a);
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
            room.calls = calls(room).filter(x => Object.values(x.who).some(r => !r) && !(c.tag && x.tag === c.tag)).slice(-3).concat(c); addLog(room, { kind: 'event', text: c.hide ? `DM ขอให้ทอย${callName(c)}` : `DM ขอให้ทอย${callName(c)} ให้ได้ ${c.dc}+`, desc: [c.reason, keys.map(displayName).join(', ')].filter(Boolean).join(' · ') });
        },
        CALL_ROLL(room, u, p) {
            const c = calls(room).find(x => x.id === p.id && x.who[u.key] === null); if (!c) return 'ไม่มีอะไรให้ทอย'; const ch = char(room, u.key), me = ent(room, 'p:' + u.key), b = callBonus(ch, c); let mode = c.mode; if (p.insp && spark(room, u)) mode = mode === 'DIS' ? 'NORMAL' : 'ADV'; if (!c.save && weak(me)) mode = mode === 'ADV' ? 'NORMAL' : 'DIS';
            const r = d20(b, mode, me), ok = r.d === 20 || (r.d !== 1 && r.total >= c.dc);
            c.who[u.key] = { d: r.d, total: r.total, ok }; S.onCall?.(room, c);
            const l = addLog(room, { kind: 'roll', by: u.key, name: ch.name, isDM: false, secret: false, label: '1d20' + signed(b), rolls: r.rolls, mod: r.mod, total: r.total, sides: 20, mode, nat20: r.d === 20, nat1: r.d === 1, dc: c.hide ? undefined : c.dc, reason: `${c.reason ? `${c.reason} · ` : ''}${callName(c)}${c.hide ? '' : ` ต้องได้ ${c.dc}+`}`, note: ok ? 'ผ่าน' : 'ไม่ผ่าน' }); emitRoll(room, l); if (r.d === 20 || r.d === 1) B.moment(room, u.key, String(r.d));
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
            if (!room.askAny && when(room, u.key) === 'off') return 'รอถึงตาของคุณก่อน ถึงจะขอ DM ได้'; const list = wishes(room); if (list.filter(w => w.key === u.key).length >= 5) return 'รอ DM ดูการ์ดเดิมก่อน'; if ((char(room, u.key).cards || []).length >= 30) return 'มีการ์ดเยอะเกินไปแล้ว';
            list.push({ id: uid('w'), key: u.key, name: displayName(u.key), card: c }); hush(sys(room, `✍️ ${displayName(u.key)} คิดท่าใหม่ "${c.n}" รอ DM ดู`, 'gold'), u.key);
        },
        CARD_OK(room, u, p) {
            const w = wishes(room).find(x => x.id === p.id); if (!w) return 'ไม่พบคำขอนี้'; const ch = char(room, w.key), c = cleanSpell({ ...w.card, ...(p.card || {}) });
            (ch.cards = ch.cards || []).push({ id: uid('cd'), custom: true, ...c }); room.wishes = room.wishes.filter(x => x !== w); hush(sys(room, `🃏 DM อนุมัติท่า "${c.n}" ของ ${w.name}`, 'good'), w.key);
        },
        CARD_NO(room, u, p, isDM) { const w = wishes(room).find(x => x.id === p.id && (isDM || x.key === u.key)); if (!w) return; room.wishes = room.wishes.filter(x => x !== w); if (isDM) hush(sys(room, `✋ DM ยังไม่ให้ใช้ท่า "${w.card.n}"${p.reason ? ` · ${str(p.reason, 160)}` : ''}`, 'bad'), w.key); },
        CARD_GIVE(room, u, p) {
            const ch = char(room, p.key); if (!ch) return 'ไม่พบผู้เล่น'; const src = p.spell ? S.spellsOf(U(room.dm)).find(s => s.id === p.spell) : p.card; if (!src) return 'ไม่พบท่า'; if ((ch.cards || []).length >= 30) return 'การ์ดเต็มแล้ว';
            const c = cleanSpell(src); c.lvl = Math.min(c.lvl || 1, levelFromXp(ch.xp || 0)); (ch.cards = ch.cards || []).push({ id: uid('cd'), custom: true, ...c }); hush(sys(room, `🃏 ${ch.name} ได้ท่าใหม่ "${c.n}"`, 'good'), p.key);
        },
        // DM ปิดท่าที่มีอยู่ หรือปลดล็อกให้ก่อนถึงเลเวล mode: off | early | on (กลับเป็นปกติ)
        SKILL_SET(room, u, p) {
            const ch = char(room, p.key); if (!ch) return 'ไม่พบผู้เล่น'; const s = Spells.allOf(ch, S.spellsOf(U(room.dm))).find(x => x.id === p.id); if (!s) return 'ไม่พบท่า';
            for (const f of ['off', 'early']) { const l = (ch[f] || []).filter(x => x !== s.id); if (p.mode === f) l.push(s.id); if (l.length) ch[f] = l; else delete ch[f]; }
            hush(sys(room, p.mode === 'off' ? `🚫 DM ปิดท่า "${s.n}" ของ ${ch.name}` : p.mode === 'early' ? `🔓 DM ปลดล็อกท่า "${s.n}" ให้ ${ch.name}` : `🃏 ท่า "${s.n}" ของ ${ch.name} กลับมาเป็นปกติ`, p.mode === 'off' ? 'bad' : 'good'), p.key);
        },
        CARD_EDIT(room, u, p) { const ch = char(room, p.key), c = ch?.cards?.find(x => x.id === p.id); if (!c) return 'ไม่พบการ์ด'; Object.assign(c, cleanSpell({ ...c, ...(p.card || {}) })); },
        CARD_DROP(room, u, p, isDM) { const k = isDM ? p.key : u.key, ch = char(room, k); if (!ch?.cards?.some(x => x.id === p.id)) return 'ไม่พบการ์ด'; ch.cards = ch.cards.filter(x => x.id !== p.id); },
        TINT(room, u, p, isDM) { const k = isDM && p.key ? p.key : u.key, i = int(p.i, 0, 7, 0); if (!char(room, k)) return 'ไม่พบผู้เล่น'; if (Object.entries(tints(room)).some(([x, v]) => x !== k && v === i)) return 'มีคนใช้สีนี้แล้ว'; room.tint[k] = i; },
    };
    const DM_ONLY = new Set(['HAND', 'SPOT', 'RULE', 'OUTCOME', 'TELL', 'CALL', 'CALL_END', 'DM_DO', 'CARD_OK', 'CARD_GIVE', 'CARD_EDIT', 'SKILL_SET']);

    // สีประจำตัวผู้เล่น เหมือนเลือกตัวหมากในบอร์ดเกม
    function tints(room) {
        const t = room.tint = room.tint || {}; for (const k of Object.keys(t)) if (!room.members.includes(k)) delete t[k];
        for (const k of room.members) if (t[k] === undefined) { const used = new Set(Object.values(t)); let i = 0; while (used.has(i) && i < 7) i++; t[k] = i; } return t;
    }
    function view(room, me, isDM) {
        const t = tints(room), nm = (id) => id ? (isDM || seenByParty(room, id) ? ent(room, id)?.name || null : '???') : null;
        return {
            mayAsk: isDM ? undefined : char(room, me) ? mayAsk(room, me, asks(room).some(a => a.key === me && a.stage === 'ask')) || undefined : undefined, asks: asks(room).map(a => ({ ...a, card: isDM || a.key === me || a.stage === 'done' ? a.card : null, targetName: nm(a.target), eff: isDM ? a.eff : undefined, fail: isDM ? a.fail : undefined, say: isDM ? a.say : undefined, sayNo: isDM ? a.sayNo : undefined, act: isDM ? a.act : undefined, give: isDM ? a.give : undefined, gift: isDM ? a.gift : undefined, plan: undefined, use: a.use && isDM ? { ...a.use, ...hint(room, a) } : a.key === me || a.stage === 'done' || a.use?.prop ? a.use : undefined, rule: !a.rule || isDM ? a.rule : a.key !== me ? { dc: a.rule.hide ? null : a.rule.dc } : a.rule.hide ? { ...a.rule, dc: null } : a.rule })),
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
