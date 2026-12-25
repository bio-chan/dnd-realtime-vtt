// =====================================================================
//  คุยกับ NPC ได้อิสระ
//  ผู้เล่นพิมพ์อะไรก็ได้ -> NPC ตอบจากสิ่งที่ตัวเองรู้ (หรือ DM พิมพ์แทน หรือ DM เอไอตอบ)
//  ทุกบรรทัดจำว่าใครได้ยิน (ears) เรื่องที่กระซิบจึงไม่หลุดไปจอคนอื่น
// =====================================================================
const Rules = require('./public/rules.js');
const Beasts = require('./content/monsters.js');
const { MINDS, FOLK, ANY } = require('./content/minds.js');

const FEEL = { '-3': 'เกลียดขี้หน้า', '-2': 'ไม่พอใจ', '-1': 'ระแวง', 0: 'เฉย ๆ', 1: 'เป็นมิตร', 2: 'ไว้ใจ', 3: 'รักเหมือนญาติ' };
const DCS = { '-3': 20, '-2': 18, '-1': 15, 0: 13, 1: 11, 2: 9, 3: 8 };
const SAY = {      // เจตนาทั่วไปที่ไม่ใช่เรื่องเฉพาะของ NPC
    rude: /ไอ้|อี(?:บ้า|แก่|โง่)|โง่|งี่เง่า|หุบปาก|สารเลว|ไปตาย|จะฆ่า|ฆ่าเจ้า|ฆ่าแก|น่ารังเกียจ|stupid|idiot|shut up|moron|kill you|bastard|screw you|ugly/i,
    thanks: /ขอบคุณ|ขอบใจ|ขอบพระคุณ|thank|thx|cheers|appreciate/i,
    bye: /ลาก่อน|ไปก่อน|ไปละ|ไปล่ะ|แล้วเจอกัน|บ๊ายบาย|บาย|goodbye|farewell|see you|\bbye\b/i,
    job: /ให้ช่วย|ช่วยอะไร|อยากได้อะไร|ต้องการอะไร|มีงาน|รับงาน|ภารกิจ|รับจ้าง|ค่าจ้าง|need help|help you|any work|\bjobs?\b|quest|what do you want|need anything/i,
    self: /เป็นใคร|คือใคร|ชื่ออะไร|ชื่อไร|ทำอะไรที่นี่|ทำงานอะไร|ทำอาชีพ|แนะนำตัว|เล่าเรื่องตัวเอง|who are you|your name|what do you do|about yourself|introduce/i,
    news: /ข่าว|มีอะไรน่าสนใจ|แถวนี้มีอะไร|เกิดอะไรขึ้น|เรื่องแปลก|ได้ยินอะไร|รู้อะไรบ้าง|เล่าให้ฟัง|rumou?r|\bnews\b|what'?s going on|what happened|anything strange|heard anything|what do you know/i,
    hi: /สวัสดี|หวัดดี|ดีจ้า|ดีครับ|ดีค่ะ|ยินดีที่ได้รู้จัก|\bhello\b|\bhi\b|\bhey\b|greetings|good (?:morning|evening|day)/i,
    yes: /^(?:ตกลง|ได้เลย|ได้สิ|รับ|เอาสิ|โอเค|จัดให้|yes|ok|okay|sure|deal|we'?ll do it|i'?ll do it|accept)/i,
    no: /^(?:ไม่รับ|ไม่เอา|ไม่ล่ะ|ไม่ละ|ไม่สน|ขอผ่าน|no\b|nope|not interested|refuse|pass\b)/i,
};
const LINES = 120, THREADS = 60, NOTES = 80, TEXT = 300;

module.exports = (S) => {
    const { U, uid, int, str, rand, levelFromXp, addLog, sys, emitRoll, displayName, removeFromInv, gainXp, socketsIn, broadcast, save, Battle: B, Stories, Ai, env = process.env } = S;
    const PACE = env.TALK_PACE === undefined ? 1 : Math.max(0, +env.TALK_PACE || 0), WAIT = 45000 * PACE;
    const timers = new Map(), signed = n => (n < 0 ? '' : '+') + n, clamp = n => Math.max(-3, Math.min(3, n)), pick = list => list?.length ? list[rand(list.length) - 1] : '';
    const mon = (room, id) => room.monsters.find(m => m.id === id), threads = room => room.talks = Array.isArray(room.talks) ? room.talks : [];
    const homeOf = (room, id) => room.scenes.find(s => s.tokens['m:' + id])?.id || null;
    const near = (room, k) => room.members.filter(x => U(x)?.character && B.whereIs(room, x) === B.whereIs(room, k));
    const crowd = (room, id) => { const sc = homeOf(room, id); return room.members.filter(k => U(k)?.character && (!sc || B.whereIs(room, k) === sc)); };
    const human = room => !room.host && !room.ai?.on && socketsIn(room.code).some(s => s.data.user === room.dm && !s.data.watch);
    const auto = room => room.npcAuto !== false || !human(room);
    // มองเห็นตัวนี้จากที่ที่ฉันยืนอยู่หรือไม่
    const sees = (room, key, id) => { const at = B.whereIs(room, key), sc = homeOf(room, id); if (sc && sc !== at) return false; return B.on(room, at, () => B.seenByParty(room, 'm:' + id)); };

    // ---------------------------------------------------------------- สิ่งที่ NPC คิดและรู้
    const kindOf = new Map(Beasts.list.map(b => [b.name, b.kind]));
    // DM ที่ใช้ภาษาอังกฤษตั้งชื่อ NPC เองได้ เช่น Blacksmith หรือ Old Farmer
    const FOLK_EN = { goblin: 'goblins?', dragon: 'dragon', ghost: 'ghost|spirit', fortune: 'fortune ?teller|seer', child: 'child|kid|boy|girl', guard: 'guard|soldier|knight', sailor: 'sailor|captain|pirate', thief: 'thief|rogue|pickpocket', bandit: 'bandit|robber', scholar: 'scholar|librarian|wizard|professor', priest: 'priest|priestess|monk|nun', healer: 'healer|doctor|nurse|herbalist', innkeeper: 'innkeeper|barkeep|bartender|waiter|waitress', cook: 'cook|chef|baker', smith: '(?:black)?smith', miner: 'miner', hunter: 'hunter|ranger|guide', fisher: 'fisher(?:man|woman)?', farmer: 'farmer|shepherd', noble: 'noble|lord|lady|baron|king|queen|prince|princess', bard: 'bard|singer|musician', merchant: 'merchant|trader|shopkeeper|seller|peddler', beggar: 'beggar', elder: 'elder|mayor|chief', villager: 'villager|townsfolk|commoner' };
    const enName = Object.fromEntries(Object.entries(FOLK_EN).map(([k, v]) => [k, new RegExp(`\\b(?:${v})\\b`, 'i')]));
    function base(room, m) {
        const story = m.cast && Object.keys(MINDS).filter(k => k.endsWith('.' + m.cast)), own = story?.find(k => k === `${room.story?.id}.${m.cast}`) || story?.[0]; if (own) return { key: own, ...MINDS[own] };
        const name = `${m.name} ${m.baseName || ''}`, f = FOLK.find(x => x.match.test(name)) || FOLK.find(x => enName[x.id]?.test(name)); if (f) return { key: 'folk.' + f.id, ...f };
        const kind = kindOf.get(m.baseName) || kindOf.get(m.name), k = /^(สัตว์|พืช)$/.test(kind) ? 'beast' : !m.ally ? 'foe' : !kind || kind === 'คน' ? 'town' : 'talker'; return { key: 'any.' + k, ...ANY[k] };
    }
    function mindOf(room, m) {
        const b = base(room, m), own = room.minds?.[m.id]; if (!own) return b;
        return { ...b, ...own, knows: own.knows || b.knows, job: own.job === undefined ? b.job : own.job || undefined };
    }
    const all = mind => [mind.hi, mind.bye, mind.thanks, mind.rude, mind.self, mind.dunno].flat().concat((mind.knows || []).flatMap(f => [f.t, f.no, f.q]), mind.jobYes, mind.jobNo, mind.jobDone, mind.job?.t).filter(Boolean);
    const ready = (room, m, t) => all(base(room, m)).includes(t);

    // ---------------------------------------------------------------- บทสนทนา
    function thread(room, m, make) {
        let th = threads(room).find(x => x.id === m.id); if (th || !make) return th;
        const mind = mindOf(room, m), mood = mind.mood ?? 0;
        // คนที่ DM เสกเองและชื่อบอกว่าเป็นชาวบ้าน ไม่ใช่ศัตรู ถ้าตอนนั้นไม่ได้สู้กันอยู่
        const calm = m.ally || (!room.combat?.active && !kindOf.has(m.baseName) && !kindOf.has(m.name) && String(mind.key).startsWith('folk.')); th = { id: m.id, name: m.name, lines: [], mood: clamp(calm ? mood : Math.min(mood, -2)), told: {}, asked: {}, tried: {}, met: {}, at: Date.now() };
        room.talks.push(th); if (room.talks.length > THREADS) room.talks.splice(0, room.talks.length - THREADS); return th;
    }
    function add(room, th, l) { th.at = Date.now(); const line = { id: uid(), at: th.at, k: 'say', ...l }; line.hush = line.hush || undefined; th.lines.push(line); if (th.lines.length > LINES) th.lines.splice(0, th.lines.length - LINES); return line; }
    const ears = (room, id, key, hush) => hush ? [key] : [...new Set([key, ...near(room, key)])];
    const npc = (room, th, m, t, who, o = {}) => t && add(room, th, { w: 'npc', t, ears: who, x: ready(room, m, t) || o.x ? 1 : undefined, ...o });
    const note = (room, who, o) => {
        const list = room.notes = Array.isArray(room.notes) ? room.notes : [], had = list.find(n => n.npcId === o.npcId && n.t === o.t); if (had) { had.ears = [...new Set([...had.ears, ...who])]; return; }
        list.push({ id: uid(), at: Date.now(), ears: who, ...o }); if (list.length > NOTES) list.splice(0, list.length - NOTES);
    };
    const knows = (th, f, key) => !!th.told[f.id]?.includes(key), open = (th, f) => f.how === 'free' || (f.how === 'warm' && th.mood >= 1);
    const askable = (mind, th, key) => (mind.knows || []).filter(f => f.how !== 'dm' && (!f.after || knows(th, { id: f.after }, key)));
    // บอกเรื่องหนึ่งให้ฟัง จดลงสมุด และเปิดเบาะแสของเรื่องหลักถ้าพูดกันต่อหน้าทุกคน
    function tell(room, th, m, f, who, hush) {
        npc(room, th, m, f.t, who, { hush, f: f.id }); th.told[f.id] = [...new Set([...(th.told[f.id] || []), ...who])];
        const x = ready(room, m, f.t) ? 1 : undefined; note(room, who, { npcId: m.id, npc: m.name, t: f.t, x, sc: room.scenes.find(s => s.id === homeOf(room, m.id))?.name });
        const st = room.story; if (f.clue && !hush && st && mindOf(room, m).key === `${st.id}.${m.cast}` && !st.clues?.includes(f.clue)) Stories.handle(room, { type: 'STORY_CLUE', id: f.clue });
    }
    const need = (th, skill) => Math.min(25, DCS[th.mood] + 3 * (th.tried[skill] || 0));
    const stopWait = (room, th) => { th.wait = th.thinking = undefined; const k = room.code + th.id; clearTimeout(timers.get(k)); timers.delete(k); };
    function hold(room, th, key, hush) {
        stopWait(room, th); th.wait = { key, hush: !!hush, at: Date.now() }; if (room.npcAuto === false && human(room)) return;
        const k = room.code + th.id, t = setTimeout(() => { timers.delete(k); const m = mon(room, th.id); if (!m || !th.wait) return; const w = th.wait; th.wait = undefined; npc(room, th, m, pick(mindOf(room, m).dunno), ears(room, m.id, w.key, w.hush), { hush: w.hush }); save(); broadcast(room); }, WAIT); t.unref?.(); timers.set(k, t);
    }

    // ---------------------------------------------------------------- เข้าใจสิ่งที่พิมพ์มา
    const flat = t => String(t || '').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '');
    const pairs = t => { const s = flat(t), out = new Set(); for (let i = 0; i < s.length - 2; i++) out.add(s.slice(i, i + 3)); return out; };
    function match(mind, th, key, text) {
        const low = ' ' + text.toLowerCase() + ' ', f0 = flat(text), said = pairs(text); let best = null;
        for (const f of askable(mind, th, key)) {
            let n = 0; for (const w of f.w || []) { const k = String(w).toLowerCase(); if (/^[a-z' -]+$/.test(k) ? new RegExp(`\\b${k}`).test(low) : f0.includes(flat(k))) n += 2 + Math.min(4, flat(k).length / 3); }
            const q = pairs(f.q); if (q.size) { let same = 0; for (const p of q) if (said.has(p)) same++; const r = same / q.size; if (r > .45) n += r * 8; }
            if (n && knows(th, f, key)) n *= .6; if (n > (best?.n || 2.5)) best = { f, n };
        }
        return best;
    }
    // ตอบจากบทที่เตรียมไว้ คืน false เมื่อไม่เข้าใจจริง ๆ
    function script(room, th, m, key, text, hush) {
        const mind = mindOf(room, m), who = ears(room, m.id, key, hush), say = (list, o) => { npc(room, th, m, Array.isArray(list) ? pick(list) : list, who, { hush, ...o }); return true; };
        if (th.job?.state === 'offer' && !th.job.who?.includes(key)) { const t = text.trim(); if (SAY.no.test(t)) { job(room, th, m, key, false, hush); return true; } if (SAY.yes.test(t)) { job(room, th, m, key, true, hush); return true; } }
        if (SAY.rude.test(text)) { th.mood = clamp(th.mood - 1); return say(mind.rude); }
        const hit = match(mind, th, key, text); if (hit) { fact(room, th, m, hit.f, key, hush); return true; }
        if (SAY.thanks.test(text)) return say(mind.thanks);
        if (SAY.bye.test(text)) return say(mind.bye);
        if (SAY.job.test(text)) return offer(room, th, m, mind, who, hush);
        if (SAY.self.test(text)) return say(mind.self);
        if (SAY.news.test(text)) { const f = askable(mind, th, key).find(x => open(th, x) && !knows(th, x, key)); if (f) { tell(room, th, m, f, who, hush); return true; } }
        if (SAY.hi.test(text)) return say(mind.hi);
        return false;
    }
    function fact(room, th, m, f, key, hush) {
        const who = ears(room, m.id, key, hush); if (open(th, f) || knows(th, f, key)) return tell(room, th, m, f, who, hush);
        npc(room, th, m, f.no || pick(mindOf(room, m).dunno), who, { hush }); const skill = Object.hasOwn(Rules.SKILL, f.skill || '') ? f.skill : 'persuade';
        th.roll = { key, skill, dc: f.dc || need(th, skill), f: f.id, hush: !!hush };
    }
    function offer(room, th, m, mind, who, hush) {
        const j = mind.job; if (!j?.t) { npc(room, th, m, pick(mind.dunno), who, { hush }); return true; }
        npc(room, th, m, j.t, who, { hush }); if (!th.job || th.job.state === 'done' && th.job.t !== j.t) th.job = { t: j.t, gold: j.gold || 0, xp: j.xp || 0, item: j.item || '', state: 'offer', who: [], ears: who }; else th.job.ears = [...new Set([...(th.job.ears || []), ...who])]; return true;
    }
    function job(room, th, m, key, ok, hush) {
        const mind = mindOf(room, m), who = ears(room, m.id, key, hush), j = th.job; if (!ok) { npc(room, th, m, mind.jobNo || pick(mind.bye), who, { hush }); return; }
        j.who = [...new Set([...(j.who || []), key])]; j.state = 'on'; npc(room, th, m, mind.jobYes || pick(mind.thanks), who, { hush }); note(room, who, { npcId: m.id, npc: m.name, t: j.t, x: ready(room, m, j.t) ? 1 : undefined, sc: room.scenes.find(s => s.id === homeOf(room, m.id))?.name, job: 1 });
    }

    // ---------------------------------------------------------------- ใครเป็นคนตอบ
    function answer(room, th, m, key, text, hush, act) {
        stopWait(room, th);
        if (room.ai?.on && Ai.smart(room)) return think(room, th, m, key, text, hush, act);
        if (!auto(room)) return hold(room, th, key, hush);
        if (!act && script(room, th, m, key, text, hush)) return;
        if (human(room)) return hold(room, th, key, hush);
        npc(room, th, m, pick(mindOf(room, m).dunno), ears(room, m.id, key, hush), { hush });
    }
    async function think(room, th, m, key, text, hush, act) {
        const mind = mindOf(room, m), can = askable(mind, th, key), turn = th.turn = uid(); th.thinking = true;
        const back = (n) => th.lines.filter(l => l.ears.includes(key)).slice(-n).map(l => ({ me: l.w === 'npc', n: l.w === 'npc' ? m.name : displayName(l.w), t: l.t }));
        const r = await Ai.speak(room, { name: m.name, ally: !!m.ally, role: mind.role, voice: mind.voice, wants: mind.wants, feel: FEEL[th.mood], open: can.filter(f => open(th, f)).map(f => ({ id: f.id, t: f.t })), shut: can.filter(f => !open(th, f)).map(f => ({ id: f.id, q: f.q })), job: mind.job?.t && (!th.job || th.job.state === 'offer') ? mind.job.t : null, lines: back(12), who: displayName(key), act: !!act }).catch(() => null);
        const now = mon(room, th.id); if (!now || !threads(room).includes(th) || th.turn !== turn) return; th.thinking = undefined; const who = ears(room, m.id, key, hush);
        if (!r?.say) { if (act || !script(room, th, now, key, text, hush)) npc(room, th, now, pick(mind.dunno), who, { hush }); }
        else {
            npc(room, th, now, str(r.say, 500), who, { hush }); th.mood = clamp(th.mood + int(r.mood, -1, 1, 0));
            const f = can.find(x => x.id === r.fact); if (f && open(th, f)) { th.told[f.id] = [...new Set([...(th.told[f.id] || []), ...who])]; note(room, who, { npcId: m.id, npc: m.name, t: f.t, x: ready(room, m, f.t) ? 1 : undefined, sc: room.scenes.find(s => s.id === homeOf(room, m.id))?.name }); }
            else if (f && Object.hasOwn(Rules.SKILL, r.skill || '')) th.roll = { key, skill: r.skill, dc: f.dc || need(th, r.skill), f: f.id, hush: !!hush };
            if (r.job && mind.job?.t && !th.job) th.job = { t: mind.job.t, gold: mind.job.gold || 0, xp: mind.job.xp || 0, item: mind.job.item || '', state: 'offer', who: [], ears: who };
        }
        save(); broadcast(room);
    }
    // ทอยเพื่อโน้มน้าว ขู่ หลอก หรืออ่านใจ
    function roll(room, th, m, key, { skill, dc, f: fid, hush }, text) {
        const ch = U(key).character, at = B.whereIs(room, key), me = B.on(room, at, () => B.ent(room, 'p:' + key)), mind = mindOf(room, m), who = ears(room, m.id, key, hush);
        const b = Rules.skillBonus(ch, skill, levelFromXp(ch.xp || 0)).n, mode = me?.statuses?.some(s => /Poisoned|Frightened/.test(s)) ? 'DIS' : 'NORMAL', r = B.d20(b, mode, me), ok = r.d === 20 || (r.d !== 1 && r.total >= dc), name = Rules.SKILL[skill].n;
        const l = addLog(room, { kind: 'roll', by: key, name: ch.name, isDM: false, secret: !!hush, label: '1d20' + signed(b), rolls: r.rolls, mod: r.mod, total: r.total, sides: 20, mode, nat20: r.d === 20, nat1: r.d === 1, dc, reason: `${name} ต้องได้ ${dc}+`, note: ok ? 'ผ่าน' : 'ไม่ผ่าน' }); emitRoll(room, l);
        add(room, th, { w: key, k: 'roll', t: `${name} ได้ ${r.total} ต้องได้ ${dc}`, ok, x: 1, ears: who, hush }); th.roll = undefined; if (!ok) th.tried[skill] = (th.tried[skill] || 0) + 1;
        const can = askable(mind, th, key), locked = can.filter(x => !open(th, x) && !knows(th, x, key));
        if (skill === 'insight') {
            const hid = locked[0]; add(room, th, { w: 'sys', k: 'sys', x: 1, ears: [key], hush: true, t: !ok ? 'อ่านสีหน้าไม่ออก' : hid || mind.secret ? 'ท่าทีแบบนี้ยังปิดอะไรไว้แน่ ลองโน้มน้าวหรือถามให้ตรงจุด' : 'ดูแล้วพูดความจริง ไม่ได้ปิดอะไร' });
            if (ok && hid) add(room, th, { w: 'sys', k: 'sys', x: 1, ears: [key], hush: true, t: 'เขาเลี่ยงตาเมื่อถูกถามว่า' }), add(room, th, { w: 'sys', k: 'sys', x: ready(room, m, hid.q) ? 1 : undefined, ears: [key], hush: true, t: hid.q }); return;
        }
        if (skill === 'threaten') th.mood = clamp(th.mood - 1); else if (ok && th.mood < 2) th.mood = clamp(th.mood + 1); else if (!ok && skill === 'deceive') th.mood = clamp(th.mood - 1);
        if (!auto(room) && !fid) return hold(room, th, key, hush);
        const f = can.find(x => x.id === fid) || (text && match({ knows: locked }, th, key, text)?.f) || locked[0];
        if (ok && f) return tell(room, th, m, f, who, hush);
        if (ok) { if (text && !room.ai?.on && script(room, th, m, key, text, hush)) return; if (human(room)) return hold(room, th, key, hush); npc(room, th, m, pick(mind.thanks), who, { hush }); return; }
        npc(room, th, m, f?.no || pick(skill === 'threaten' ? mind.rude : mind.dunno), who, { hush });
    }

    // ---------------------------------------------------------------- คำสั่งจากจอ
    const DM_ONLY = new Set(['TALK_AS', 'TALK_CALL', 'TALK_FACT', 'TALK_SET', 'TALK_PAID', 'TALK_CLEAR']), last = new Map();
    // ระหว่างสู้ คุยได้เฉพาะคนที่ถึงตา เหมือนคำขอ เว้นแต่ DM เปิดให้ขอได้ตลอด
    const OWN_TURN = new Set(['TALK_SAY', 'TALK_ASK', 'TALK_JOB', 'TALK_GIVE']);
    const offTurn = (room, k) => { if (room.askAny) return false; const c = B.fightOf(room, k), o = c.order[c.turn]; return !!c.active && !(o?.type === 'player' && o.id === k); };
    const cleanJob = j => j && str(j.t, TEXT).trim() ? { t: str(j.t, TEXT).trim(), gold: int(j.gold, 0, 99999, 0), xp: int(j.xp, 0, 99999, 0), item: str(j.item, 60).trim() } : null;
    const ACTS = {
        TALK_OPEN(room, u, p, m) {
            const th = thread(room, m, true); if (th.met[u.key]) { th.met[u.key] = Date.now(); return; } th.met[u.key] = Date.now(); if (!auto(room)) return;
            if (!th.lines.some(l => l.w === 'npc' && l.ears.includes(u.key) && Date.now() - l.at < 6e5)) npc(room, th, m, pick(mindOf(room, m).hi), ears(room, m.id, u.key));
        },
        TALK_SAY(room, u, p, m) {
            const t = str(p.t, TEXT).trim(); if (!t) return 'พิมพ์ก่อนว่าจะพูดอะไร'; if (Date.now() - (last.get(u.key) || 0) < 350 * PACE) return 'เร็วไปนิด รอแป๊บเดียว'; last.set(u.key, Date.now());
            const skill = p.how; if (skill && !Object.hasOwn(Rules.SKILL, skill)) return 'ไม่รู้จักทักษะนี้'; if (skill && U(u.key).character.hp <= 0) return 'ล้มอยู่ ทอยตอนนี้ไม่ได้';
            const th = thread(room, m, true), hush = !!p.hush, act = p.k === 'do'; th.met[u.key] = Date.now(); add(room, th, { w: u.key, t, k: act ? 'do' : 'say', ears: ears(room, m.id, u.key, hush), hush });
            if (skill) { stopWait(room, th); return void roll(room, th, m, u.key, { skill, dc: need(th, skill), hush }, t); } answer(room, th, m, u.key, t, hush, act);
        },
        TALK_ASK(room, u, p, m) {
            const mind = mindOf(room, m), th = thread(room, m, true), hush = !!p.hush, who = ears(room, m.id, u.key, hush); th.met[u.key] = Date.now(); const own = p.f === '_self' ? 'ท่านเป็นใคร' : p.f === '_job' ? 'มีอะไรให้ช่วยไหม' : null;
            const f = own ? null : askable(mind, th, u.key).find(x => x.id === p.f); if (!own && !f) return 'ถามเรื่องนี้ไปแล้ว'; stopWait(room, th);
            add(room, th, { w: u.key, t: own || f.q, x: own || ready(room, m, f.q) ? 1 : undefined, ears: who, hush }); th.asked[u.key] = [...new Set([...(th.asked[u.key] || []), p.f])];
            if (!auto(room)) return hold(room, th, u.key, hush); if (f) return void fact(room, th, m, f, u.key, hush); if (p.f === '_job') return void offer(room, th, m, mind, who, hush); npc(room, th, m, pick(mind.self), who, { hush });
        },
        TALK_ROLL(room, u, p, m) { const th = thread(room, m), r = th?.roll; if (!r || r.key !== u.key) return 'ไม่มีอะไรให้ทอยตอนนี้'; if (U(u.key).character.hp <= 0) return 'ล้มอยู่ ทอยตอนนี้ไม่ได้'; stopWait(room, th); roll(room, th, m, u.key, r); },
        TALK_JOB(room, u, p, m) {
            const th = thread(room, m); if (!th?.job || th.job.state === 'done' || !th.job.ears?.includes(u.key)) return 'ไม่มีงานให้รับตอนนี้'; if (p.ok && th.job.who?.includes(u.key)) return 'รับงานนี้ไปแล้ว';
            add(room, th, { w: u.key, t: p.ok ? 'ตกลง รับงานนี้' : 'ขอผ่านก่อนนะ', x: 1, ears: ears(room, m.id, u.key) }); if (!p.ok) th.job.ears = th.job.ears.filter(k => k !== u.key); job(room, th, m, u.key, !!p.ok);
        },
        TALK_GIVE(room, u, p, m) {
            const ch = U(u.key).character, th = thread(room, m, true), who = ears(room, m.id, u.key), mind = mindOf(room, m); th.met[u.key] = Date.now();
            if (p.item) { const it = ch.inventory.find(i => i.uid === p.item || i.name === p.item); if (!it) return 'ไม่มีของชิ้นนี้ในกระเป๋า'; if (Object.values(ch.equipped || {}).flat().includes(it.uid) && it.qty < 2) return 'ถอดออกก่อนถึงจะให้ได้'; removeFromInv(ch, it.uid, 1); add(room, th, { w: u.key, k: 'do', t: `ยื่นให้: ${it.name}`, x: 1, ears: who }); (th.got = th.got || []).push(it.name); }
            else { const n = int(p.gold, 1, 1e6, 0); if (!n) return 'ใส่จำนวนเงินก่อน'; if ((ch.gold || 0) < n) return 'เงินไม่พอ'; ch.gold -= n; m.gold = (m.gold || 0) + n; add(room, th, { w: u.key, k: 'do', t: `ยื่นเงินให้ ${n} G`, x: 1, ears: who }); if (n < 5 && th.mood > 0) return void (auto(room) && npc(room, th, m, pick(mind.thanks), who)); }
            th.mood = clamp(th.mood + 1); if (auto(room)) npc(room, th, m, pick(mind.thanks), who);
        },
        TALK_NOTE_DEL(room, u, p) { const n = (room.notes || []).find(x => x.id === p.id); if (!n || !n.ears.includes(u.key)) return 'ไม่พบบันทึกนี้'; n.ears = n.ears.filter(k => k !== u.key); if (!n.ears.length) room.notes = room.notes.filter(x => x !== n); },
        // ---- DM
        TALK_AS(room, u, p, m) {
            const t = str(p.t, 600).trim(); if (!t) return 'พิมพ์ก่อนว่าจะพูดอะไร'; if (p.to && !room.members.includes(p.to)) return 'ไม่พบผู้เล่น'; const th = thread(room, m, true), w = th.wait, hush = !!(p.to || (p.to === undefined && w?.hush)), to = p.to || (hush ? w.key : null);
            npc(room, th, m, t, to ? [to] : [...new Set([...crowd(room, m.id), ...(w ? [w.key] : [])])], { hush, k: p.k === 'do' ? 'do' : 'say', dm: 1 }); th.mood = clamp(th.mood + int(p.mood, -1, 1, 0)); stopWait(room, th); th.thinking = undefined; th.turn = undefined;
        },
        TALK_CALL(room, u, p, m) { if (!U(p.key)?.character || !room.members.includes(p.key)) return 'ไม่พบผู้เล่น'; if (!Object.hasOwn(Rules.SKILL, p.skill || '')) return 'ไม่รู้จักทักษะนี้'; const th = thread(room, m, true), f = mindOf(room, m).knows?.find(x => x.id === p.f); th.met[p.key] = th.met[p.key] || Date.now(); th.roll = { key: p.key, skill: p.skill, dc: int(p.dc, 1, 40, need(th, p.skill)), f: f?.how === 'dm' ? undefined : f?.id, hush: !!th.wait?.hush }; stopWait(room, th); },
        TALK_FACT(room, u, p, m) { const th = thread(room, m, true), f = mindOf(room, m).knows?.find(x => x.id === p.f); if (!f) return 'ไม่พบเรื่องนี้'; if (p.to && !room.members.includes(p.to)) return 'ไม่พบผู้เล่น'; const w = th.wait, hush = !!(p.to || (p.to === undefined && w?.hush)); tell(room, th, m, f, hush ? [p.to || w.key] : crowd(room, m.id), hush); stopWait(room, th); },
        TALK_SET(room, u, p, m) {
            const th = thread(room, m, true); if (p.mood !== undefined) th.mood = int(p.mood, -3, 3, th.mood); if (p.shut !== undefined) { th.shut = !!p.shut || undefined; stopWait(room, th); }
            if (p.mind === null) { if (room.minds) delete room.minds[m.id]; } else if (p.mind) {
                const q = p.mind, was = mindOf(room, m), own = {}; for (const k of ['role', 'voice', 'wants', 'secret']) if (q[k] !== undefined) own[k] = str(q[k], 400).trim(); else if (room.minds?.[m.id]?.[k] !== undefined) own[k] = room.minds[m.id][k];
                if (Array.isArray(q.knows)) own.knows = q.knows.slice(0, 24).map((f, i) => { const old = was.knows?.find(x => x.id === f?.id), t = str(f?.t, 500).trim(); return t && { ...old, id: old?.id || 'my' + uid(), t, q: str(f.q, 80).trim() || t.slice(0, 40), how: ['free', 'warm', 'roll', 'dm'].includes(f.how) ? f.how : 'free', dc: f.dc ? int(f.dc, 1, 40, 13) : undefined, w: old?.w || str(f.q, 80).split(/[\s,?]+/).filter(x => x.length > 2) }; }).filter(Boolean); else if (room.minds?.[m.id]?.knows) own.knows = room.minds[m.id].knows;
                if (q.job !== undefined) own.job = cleanJob(q.job); else if (room.minds?.[m.id]?.job !== undefined) own.job = room.minds[m.id].job; (room.minds = room.minds || {})[m.id] = own;
            }
        },
        TALK_PAID(room, u, p, m) {
            const th = thread(room, m), j = th?.job; if (!j || j.state === 'done') return 'ยังไม่มีงานที่ต้องจ่าย'; const who = (j.who?.length ? j.who : crowd(room, m.id)).filter(k => room.members.includes(k) && U(k)?.character); if (!who.length) return 'ยังไม่มีใครรับงานนี้';
            const items = j.item ? B.cleanGift(room, { items: [{ name: j.item }] })?.items : undefined; for (const k of who) { B.gift(room, k, { gold: j.gold || 0, items }); if (j.xp) gainXp(room, k, j.xp); }
            j.state = 'done'; th.mood = clamp(th.mood + 1); npc(room, th, m, mindOf(room, m).jobDone || pick(mindOf(room, m).thanks), [...new Set([...who, ...crowd(room, m.id)])]);
            sys(room, `🎁 ${m.name} จ่ายรางวัลให้ ${who.map(displayName).join(', ')}: ${[j.gold && `${j.gold} G`, j.xp && `${j.xp} XP`, j.item].filter(Boolean).join(' · ')}`, 'gold');
        },
        TALK_CLEAR(room, u, p, m) { const th = thread(room, m); if (!th) return; stopWait(room, th); room.talks = room.talks.filter(x => x !== th); },
    };
    function handle(room, u, p) {
        const t = p.type, isDM = room.dm === u.key; if (t === 'TALK_NOTE_DEL') return ACTS[t](room, u, p); const m = mon(room, String(p.id || '').replace(/^m:/, '')); if (DM_ONLY.has(t)) { if (!isDM) return 'คำสั่งนี้สำหรับ DM เท่านั้น'; if (!m) return 'ไม่พบตัวละครนี้'; return ACTS[t](room, u, p, m); }
        if (!room.members.includes(u.key) || !u.character) return isDM ? 'DM พูดเป็น NPC ได้จากแผงคุยเป็น NPC' : 'คุณไม่ได้อยู่ในปาร์ตี้'; if (!m || !sees(room, u.key, m.id)) return 'มองไม่เห็นตัวนี้แล้ว';
        if (m.down) return 'ตัวนี้พูดไม่ได้แล้ว'; if (thread(room, m)?.shut) return 'ตอนนี้เขาไม่อยากคุย'; if (OWN_TURN.has(t) && offTurn(room, u.key)) return 'รอถึงตาของคุณก่อน ถึงจะคุยได้'; return ACTS[t](room, u, p, m);
    }

    // ---------------------------------------------------------------- สิ่งที่แต่ละจอได้เห็น
    function chips(mind, th, key) {
        const had = th.asked[key] || [], out = []; if (!had.includes('_self') && mind.self?.length) out.push({ f: '_self', q: 'ท่านเป็นใคร' });
        for (const f of askable(mind, th, key)) if (!knows(th, f, key) && out.length < 5) out.push({ f: f.id, q: f.q }); if (mind.job?.t && !th.job) out.push({ f: '_job', q: 'มีอะไรให้ช่วยไหม' }); return out;
    }
    function drafts(mind, th) {
        const w = th.wait, l = w && [...th.lines].reverse().find(x => x.w === w.key); if (!l) return []; const out = [], hit = match({ knows: mind.knows?.map(f => ({ ...f, how: 'free', after: undefined })) }, th, w.key, l.t); if (hit) out.push({ f: hit.f.id, t: hit.f.t });
        const i = l.t.length % (mind.dunno?.length || 1); for (const t of [mind.dunno?.[i], mind.dunno?.[(i + 1) % (mind.dunno?.length || 1)]]) if (t && !out.some(x => x.t === t)) out.push({ t }); return out;
    }
    function view(room, me, isDM) {
        const out = []; for (const th of threads(room)) {
            const m = mon(room, th.id), lines = isDM ? th.lines : th.lines.filter(l => l.ears.includes(me)); if (!isDM && !lines.length && !th.met[me]) continue; const mind = m ? mindOf(room, m) : null, sc = m && homeOf(room, m.id), w = th.wait;
            out.push({ id: th.id, name: m?.name || th.name, role: mind?.role || '', mood: th.mood, feel: FEEL[th.mood], sc: sc || null, here: !!m && !m.down && (isDM || sees(room, me, m.id)), mine: !!th.met[me], shut: !!th.shut, at: lines.at(-1)?.at || 0,
                wait: isDM ? !!w : !!(w && (!w.hush || w.key === me) || th.thinking && lines.at(-1)?.w !== 'npc'), who: [...new Set(lines.filter(l => l.w !== 'npc' && l.w !== 'sys' && Date.now() - l.at < 3e5).map(l => l.w))].map(displayName),
                lines: lines.slice(-60).map(({ ears: e, f, dm, ...l }) => ({ ...l, hush: !!l.hush, n: l.w === 'npc' ? m?.name || th.name : l.w === 'sys' ? '' : displayName(l.w), ...(isDM ? { ears: e.map(displayName), dm } : {}) })),
                chips: m && !isDM ? chips(mind, th, me) : [], roll: th.roll && (isDM || th.roll.key === me || !th.roll.hush) ? { mine: th.roll.key === me, name: displayName(th.roll.key), skill: th.roll.skill, ...(isDM || th.roll.key === me ? { dc: th.roll.dc } : {}) } : null,
                job: th.job && (isDM || th.job.ears?.includes(me) || th.job.who?.includes(me)) ? { t: th.job.t, x: m && ready(room, m, th.job.t) ? 1 : undefined, gold: th.job.gold, xp: th.job.xp, item: th.job.item, state: th.job.state === 'on' && !isDM && !th.job.who?.includes(me) ? 'offer' : th.job.state, ...(isDM ? { who: (th.job.who || []).map(displayName) } : {}) } : null,
                ...(isDM && m ? { mind: { own: !!room.minds?.[m.id], role: mind.role, voice: mind.voice, wants: mind.wants, secret: mind.secret, hi: mind.hi, bye: mind.bye, job: mind.job || null, knows: (mind.knows || []).map(f => ({ id: f.id, t: f.t, q: f.q, how: f.how, dc: f.dc, skill: f.skill, told: !!th.told[f.id]?.length })) }, drafts: drafts(mind, th), thinking: !!th.thinking, got: th.got } : {}) });
        }
        return { talks: out.sort((a, b) => b.at - a.at), notes: (room.notes || []).filter(n => n.ears.includes(me)).map(({ ears: e, npcId, ...n }) => n).reverse(), npcAuto: room.npcAuto !== false };
    }
    return { has: t => Object.hasOwn(ACTS, t), handle, view };
};
