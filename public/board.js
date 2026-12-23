/* =====================================================================
   กระดานล่าง
   ผู้เล่น: กระดานตัวเอง + การ์ดในมือ โดยใบแรกคือการ์ดเปล่า "ทำอะไรก็ได้"
   DM: คำขอของผู้เล่น + ตัดสิน + ทำให้เกิดเรื่องบนแมพ
   ===================================================================== */
const STAT_WORD = { STR: 'แรง', DEX: 'ความคล่อง', CON: 'ความอึด', INT: 'ความฉลาด', WIS: 'การสังเกต', CHA: 'เสน่ห์' };
const LADDER = [[5, 'ง่ายมาก'], [10, 'ง่าย'], [15, 'ปานกลาง'], [20, 'ยาก'], [25, 'ยากมาก'], [30, 'แทบเป็นไปไม่ได้']];
const MODES = [['NORMAL', 'ปกติ'], ['ADV', 'ได้เปรียบ', 'ทอยสองลูก เอาลูกที่สูง'], ['DIS', 'เสียเปรียบ', 'ทอยสองลูก เอาลูกที่ต่ำ']];
const VERBS = ['ผลัก', 'ปีนขึ้นไปบน', 'ซ่อนตัวหลัง', 'ขว้าง', 'ข่มขู่', 'หลอกว่า', 'สำรวจ', 'จับล็อก', 'กระโดดข้าม', 'ช่วย'];

// ---------- ผู้เล่น
function weaponOf(c) {
  const w = c.weapon, r = w?.range || 5, ab = r > 10 ? mod(c.stats.DEX) : Math.max(mod(c.stats.STR), mod(c.stats.DEX));
  return { name: w?.name || 'มือเปล่า', icon: w?.icon || 'punch', range: r, hit: c.prof + ab, dmg: (w?.damage || '1d4') + (ab ? fmt(ab) : '') };
}
const tokenId = () => 'p:' + myKey(), myAsk = () => (ROOM.asks || []).find(a => a.key === myKey());
// ตีด้วยอาวุธได้หลายครั้งต่อเทิร์นเมื่อเลเวลสูงขึ้น
const spent = () => { const r = ROOM.combat.res; return !!r?.acted && !(r.left > 0); };
const armed = () => { const m = BattleMap.mode; return m && ['attack', 'spell'].includes(m.k) ? m : null; };
BattleMap.hooks.quickAttack = (id) => {
  if (spent()) return toast('ใช้แอ็กชันของเทิร์นนี้ไปแล้ว', 'bad');
  if (isDM()) { const o = curOrder(); if (o?.type === 'monster') act('MON_ATTACK', { monsterId: o.id, target: id.slice(2) }); } else act('ATK_DECLARE', { target: id.slice(2), using: weaponOf(myChar()).name });
};
BattleMap.hooks.mode = () => { if (ROOM) draw(true); };
BattleMap.hooks.marks = () => {
  const out = [], col = (k) => tintOf(k)[1]; if (UI.try && (UI.try.target || UI.try.x != null)) out.push({ id: UI.try.target, x: UI.try.x, y: UI.try.y, color: col(myKey()), from: tokenId() });
  for (const a of ROOM.asks || []) if (a.stage !== 'done' && (isDM() || a.key === myKey())) out.push({ id: a.target, x: a.at?.x, y: a.at?.y, color: col(a.key), from: 'p:' + a.key });
  if (UI.panel === 'do' && UI.doo) out.push({ id: UI.doo.target, x: UI.doo.x, y: UI.doo.y, color: '#f0b51e' }); return out;
};
const openTry = (o = {}) => { BattleMap.setMode(null); UI.try = { text: '', target: null, x: null, y: null, card: null, ...o }; draw(true); setTimeout(() => $('#i-try-text')?.focus(), 30); };
Object.assign(DO, {
  try() { openTry(); },
  tryon(id) { openTry({ target: id }); }, tryitem(n) { openTry({ text: `ใช้${n} ` }); },
  verb(v) { const t = UI.try.text || ''; UI.try.text = (t && !t.endsWith(' ') ? t + ' ' : t) + v; draw(true); const i = $('#i-try-text'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); },
  trypick() { BattleMap.setMode({ k: 'pick', go(id, x, y) { Object.assign(UI.try, id ? { target: id, x: null, y: null } : { target: null, x, y }); BattleMap.setMode(null); } }); },
  tryclear() { Object.assign(UI.try, { target: null, x: null, y: null }); draw(true); },
  async trysend() { const t = UI.try; if (!t) return; if (await act('TRY', { text: t.text, target: t.target || undefined, x: t.target ? undefined : t.x ?? undefined, y: t.target ? undefined : t.y ?? undefined, card: t.card || undefined })) { UI.try = null; UI.seenAsk = null; document.activeElement?.blur(); draw(true); } },
  tryedit() { const a = myAsk(); openTry({ text: a.text, target: a.target, x: a.at?.x ?? null, y: a.at?.y ?? null, card: a.card?.id }); },
  trydone() { UI.seenAsk = myAsk()?.id; draw(true); },
  card(id) {
    const c = myChar(), s = Spells.known(c, ROOM.spells).find(x => x.id === id); if (!s) return; if (armed()?.spell?.id === id) return BattleMap.setMode(null);
    if (c.level < s.lvl) return toast(`ต้องเลเวล ${s.lvl} ก่อน`, 'bad'); if (c.sp < s.cost) return toast(`SP ไม่พอ ต้องใช้ ${s.cost}`, 'bad');
    const now = ROOM.combat.active ? myTurn() && (!ROOM.combat.res?.acted || (s.range === 'W' && !spent())) : ['heal', 'buff', 'teleport'].includes(s.kind);
    if (s.kind === 'free' || !now) return openTry({ card: s.id });      // ยังไม่ถึงตา หรือใช้นอกการต่อสู้: ขอ DM ได้เสมอ
    UI.try = null; if (!s.shape && s.range === 0) return act('CAST', { spell: id }); BattleMap.setMode({ k: 'spell', spell: s, range: s.range === 'W' ? weaponOf(c).range : s.range, from: tokenId() });
  },
  upc(n) { const m = armed(); if (m) { m.up = +n; draw(true); } }, moremv() { UI.moreMv = !UI.moreMv; draw(true); },
  grap() { if (armed()?.grap) return BattleMap.setMode(null); UI.try = null; UI.how ??= 'trip'; BattleMap.setMode({ k: 'attack', grap: true, range: 5, from: tokenId(), go: (id) => act('GRAPPLE', { target: id, how: UI.how }) }); },
  helpmv() { const l = ROOM.party.filter(p => p.key !== myKey() && p.char.hp > 0); if (!l.length) return toast('ยังไม่มีเพื่อนให้ช่วย', 'bad'); if (l.length === 1) return act('HELP', { key: l[0].key }); toast('คลิกเพื่อนบนแมพที่จะช่วย'); BattleMap.setMode({ k: 'pick', go(id) { if (id?.[0] !== 'p') return toast('คลิกที่เพื่อน', 'bad'); act('HELP', { key: id.slice(2) }); BattleMap.setMode(null); } }); },
  weapon() { const w = weaponOf(myChar()); if (!ROOM.combat.active || !myTurn()) return openTry({ text: `ใช้${w.name} ` }); if (spent()) return toast('ใช้แอ็กชันของเทิร์นนี้ไปแล้ว', 'bad'); if (armed()?.k === 'attack') return BattleMap.setMode(null); UI.try = null; BattleMap.setMode({ k: 'attack', range: w.range, from: tokenId(), go: (id) => act('ATK_DECLARE', { target: id.slice(2), using: w.name }) }); },
  twist() { const m = armed(), s = m?.spell; openTry(s ? { card: s.id, text: '' } : { text: `ใช้${weaponOf(myChar()).name} ` }); },
  disarm() { BattleMap.setMode(null); }, death() { rollDice({ sides: 20, count: 1, mod: 0, mode: 'NORMAL', reason: 'ทอยรอดตาย', purpose: 'death' }); },
});
document.addEventListener('keydown', e => { if (e.target.id === 'i-try-text' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); DO.trysend(); } });

function meter(id) {
  const t = ROOM.map.tokens[id], r = ROOM.combat.res || {}; if (!t) return ''; const max = t.speed * (1 + (r.dash || 0)), left = Math.max(0, max - (r.moved || 0));
  return `<div class="meter">${ROOM.casual ? `<span>${ui('footprints')}เดินได้ทุกที่</span>` : `<span>${ui('footprints')}เดินได้อีก <b>${left * 5}</b> ฟุต</span><i class="track"><i style="width:${pct(left, max)}%"></i></i>`}<span class="act ${r.acted && !(r.left > 0) ? 'used' : ''}">${r.acted ? r.left > 0 ? `ตีได้อีก ${r.left} ครั้ง` : 'ใช้แอ็กชันแล้ว' : 'มีแอ็กชัน 1 ครั้ง'}</span></div>`;
}
function attackResult(a) {
  if (!a?.hit) return ''; const r = a.hit, d = a.dmgResult;
  return `<div class="slip ${r.ok ? 'good' : 'bad'}"><p><b>${h(a.actorName)}</b> ใช้ ${h(a.using)} กับ <b>${h(a.targetName)}</b></p><p>ทอยได้ <b>${r.total}</b> ต้องได้ ${a.dc}, ${r.ok ? (r.crit ? 'คริติคอล!' : 'โดน') : 'พลาด'}${d ? ` ดาเมจ <b>${d.total}</b>` : ''}</p></div>`;
}
const need = (dc) => `<span class="need"><small>ต้องได้</small><b>${dc ?? '?'}</b></span>`;
const why = (a) => (a.why?.length ? `<small>${a.mode === 'ADV' ? 'ได้เปรียบ: ' : a.mode === 'DIS' ? 'เสียเปรียบ: ' : ''}${a.why.map(h).join(', ')}</small>` : '');

// สิ่งที่ต้องทำก่อนอย่างอื่น: DM เรียกทอย > ทอยตามที่ DM ตัดสิน > ทอยโจมตี > ทอยรอดตาย
function spotlight(c) {
  const me = myKey(), w = !!ROOM.watch, call1 = (ROOM.calls || []).find(x => x.who[me] === null), a = ROOM.action, ask = myAsk();
  const spark = (t, d = {}) => c.insp ? `<button class="btn" data-act="${t}" data-p="${P({ ...d, insp: true })}" title="ทอยสองลูก เอาลูกที่สูง ใช้แล้วหมดไป">${ui('sparkles')}ใช้แรงบันดาลใจ</button>` : '';
  const big = (l, dc, body, btn) => `<div class="spot">${need(dc)}<div class="spot-b"><b>${l}</b>${body}</div>${w ? '' : btn}</div>`;
  if (call1) { const b = call1.bonus?.[me] ?? mod(c.stats[call1.stat]) + (call1.prof ? c.prof : 0); return big(`DM ขอให้ทอย${callLabel(call1)}`, call1.dc, `<p>${h(call1.reason || '')}</p><small>${call1.dc ? `โอกาสผ่าน ${chance(call1.dc, b, call1.mode)}, ` : ''}บวก ${fmt(b)}${call1.fail?.dmg ? `, ไม่ผ่านโดน ${h(call1.fail.dmg)}` : ''}</small>`, `${spark('CALL_ROLL', { id: call1.id })}<button class="btn btn-me btn-lg" data-act="CALL_ROLL" data-p="${P({ id: call1.id })}">ทอยเลย</button>`); }
  if (ask?.stage === 'roll') { const k = ask.rule; return big(`ทอย${callLabel(k)}${k.contest ? ` สู้กับ ${h(k.contest)}` : ''}`, k.dc, `<p class="pen">${h(ask.text)}</p><small>${k.dc ? `โอกาสสำเร็จ ${chance(k.dc, k.bonus, k.mode)}, ` : ''}บวก ${fmt(k.bonus)}${k.mode === 'ADV' ? ', ได้เปรียบ' : k.mode === 'DIS' ? ', เสียเปรียบ' : ''}</small>`, `${spark('TRY_ROLL')}<button class="btn btn-me btn-lg" data-act="TRY_ROLL">ทอยเลย</button>`); }
  if (a && a.stage !== 'done' && a.actor.type === 'player' && a.actor.id === me) {
    if (a.stage === 'pending') return `<div class="spot"><div class="spot-b"><b>รอ DM ตั้งเกณฑ์</b><p>${h(a.using)} ใส่ ${h(a.targetName)}</p></div>${w ? '' : '<button class="btn" data-act="ATK_CANCEL">เปลี่ยนใจ</button>'}</div>`;
    if (a.stage === 'roll_hit') return big(`${h(a.using)} ใส่ ${h(a.targetName)}`, a.dc, `<p>โอกาสโดน ${chance(a.dc, a.bonus, a.mode)}, บวก ${fmt(a.bonus)}</p>${why(a)}`, `${spark('ATK_HIT')}<button class="btn btn-me btn-lg" data-act="ATK_HIT">ทอยโจมตี</button>`);
    return `<div class="spot">${attackResult(a)}<div class="spot-b"></div>${w ? '' : `<button class="btn btn-me btn-lg" data-act="ATK_DMG">ทอยดาเมจ ${h(a.dmg)}</button>`}</div>`;
  }
  if (c.hp <= 0) { const d = c.deathSaves, over = d.f >= 3 || d.s >= 3 || ROOM.combat.res?.death; return `<div class="spot">${need(10)}<div class="spot-b"><b>คุณหมดสติอยู่</b><p>รอดแล้ว ${d.s}/3 พลาด ${d.f}/3 ครบ 3 รอดก่อนอาการจะคงที่ เพื่อนใช้ท่ารักษาปลุกได้</p></div>${!w && !over && (!ROOM.combat.active || myTurn()) ? '<button class="btn btn-me btn-lg" data-do="death">ทอยรอดตาย</button>' : ''}</div>`; }
  return '';
}
function composer(c) {
  const t = UI.try, s = t.card && Spells.known(c, ROOM.spells).find(x => x.id === t.card), where = t.target ? nameOf(t.target) : t.x != null ? 'จุดที่ปักไว้' : null, picking = BattleMap.mode?.k === 'pick';
  return `<div class="compose">${s ? card(s, { tag: 'div' }) : ''}<div class="compose-b">
    ${area('try.text', { rows: 2, max: 240, cls: 'pen', label: 'อยากทำอะไร', ph: s ? `จะใช้ "${s.n}" ยังไงให้ไม่เหมือนเดิม` : 'อยากทำอะไร พิมพ์ได้เลย เช่น เตะโต๊ะใส่ก็อบลินแล้วกระโดดขึ้นโคมไฟ' })}
    <div class="row wrap gap4 verbs">${VERBS.map(v => `<button class="btn btn-quiet" data-do="verb:${v}">${v}</button>`).join('')}</div></div>
    <div class="compose-e"><button class="btn ${picking ? 'active' : ''}" data-do="trypick">${ui('crosshair')}${picking ? 'คลิกบนแมพ' : where ? h(where) : 'ชี้เป้าบนแมพ'}</button>${where ? '<button class="btn btn-quiet" data-do="tryclear">ไม่ต้องมีเป้า</button>' : ''}<button class="btn btn-quiet" data-set="try=null">ยกเลิก</button><button class="btn btn-me" data-do="trysend">บอก DM</button></div></div>`;
}
function hand(c) {
  const inF = ROOM.combat.active, mine = myTurn(), used = spent(), w = weaponOf(c), m = armed(), prone = c.statuses.some(s => /Prone/.test(s)), can = mine && !ROOM.combat.res?.acted, deep = !ROOM.casual;
  const md = (d, icon, n, tip, on) => `<button class="card move ${on ? 'on' : ''}" data-do="${d}" title="${h(tip)}"><span class="card-art">${ic(icon)}</span><b>${n}</b><small>${h(tip)}</small></button>`;
  const mv = (t, icon, n, tip) => `<button class="card move" data-act="${t}" title="${h(tip)}"><span class="card-art">${ic(icon)}</span><b>${n}</b><small>${h(tip)}</small></button>`;
  return `<div class="hand" data-scroll="hand"><button class="card blank" data-do="try"><span class="pen">ทำอะไรก็ได้</span><small>พิมพ์บอก DM</small></button>
    ${card({ n: w.name, icon: w.icon, fx: w.range > 10 ? 'arrow' : 'slash' }, { attr: 'data-do="weapon"', on: m?.k === 'attack' && !m.grap, cls: mine && used ? 'faded' : '', off: `${w.dmg} ${w.range > 10 ? `ไกล ${w.range} ฟุต` : 'ระยะประชิด'}`, tip: `โอกาสโดนบวก ${fmt(w.hit)}` }).replace(' off ', ' ').replace('aria-disabled="true"', '')}
    ${Spells.known(c, ROOM.spells).map(s => { const no = c.level < s.lvl ? `เลเวล ${s.lvl}` : c.sp < s.cost ? 'SP ไม่พอ' : ''; return card(s, { attr: `data-do="card:${h(s.id)}"`, on: m?.spell?.id === s.id, off: no, cls: `${s.custom ? 'hand-made' : ''} ${mine && used ? 'faded' : ''}` }); }).join('')}
    ${inF && can ? mv('DASH', 'run', 'พุ่งตัว', 'เดินได้เพิ่มอีกเท่า') + mv('DISENGAGE', 'return-arrow', 'ถอยฉาก', 'หนีโดยไม่โดนตี') + mv('DODGE', 'dodging', 'ตั้งท่าหลบ', 'โดนตียากขึ้น') : ''}${inF && deep && mine && !used ? md('grap', 'manacles', 'จับหรือผลัก', 'ล็อกไว้ ผลักล้ม หรือดันออก', m?.grap) : ''}${inF && deep && can ? md('helpmv', 'shaking-hands', 'ช่วยเพื่อน', 'เพื่อนตีครั้งหน้าได้เปรียบ') + mv('HIDE', 'hidden', 'ซ่อนตัว', 'ผ่านแล้วตีครั้งหน้าได้เปรียบ') + mv('READY', 'hourglass', 'รอจังหวะ', 'ตีศัตรูตัวแรกที่เข้ามาใกล้') : ''}${inF && mine && prone ? mv('STAND', 'person', 'ลุกขึ้น', 'ใช้ระยะเดินครึ่งหนึ่ง') : ''}</div>`;
}
function prompt1(c) {
  const m = armed(), o = curOrder(), a = myAsk();
  const max = m?.spell?.up && m.spell.cost && !ROOM.casual ? Math.min(3, Math.ceil(c.level / 2), c.sp - m.spell.cost) : 0;
  if (m?.grap) return `<b>คลิกศัตรูที่ยืนติดกัน</b>${seg('how', [['trip', 'ผลักให้ล้ม'], ['hold', 'จับล็อก'], ['push', 'ดันออกไป']])}<button class="btn btn-quiet" data-do="disarm">วางการ์ดลง</button>`;
  if (m) return `<b>${m.k === 'attack' ? 'คลิกเป้าหมายที่จะโจมตี' : m.spell.shape ? 'เล็งบนแมพแล้วคลิก' : m.spell.kind === 'teleport' ? 'คลิกช่องที่จะไปโผล่' : m.friendly ? 'คลิกเพื่อนที่จะช่วย' : 'คลิกเป้าหมาย'}</b>${max > 0 ? `<span class="upc">อัดพลัง <span class="seg">${Array.from({ length: max + 1 }, (_, i) => `<button class="${(m.up || 0) === i ? 'active' : ''}" data-do="upc:${i}" title="${i ? `ใช้ SP เพิ่ม ${i}` : 'ตามปกติ'}">${i ? '+' + i : 'ปกติ'}</button>`).join('')}</span></span>` : ''}<button class="btn" data-do="twist">พลิกแพลงท่านี้</button><button class="btn btn-quiet" data-do="disarm">วางการ์ดลง</button>`;
  if (a?.stage === 'ask') return `<span>บอก DM แล้วว่า <q class="pen">${h(a.text)}</q></span><button class="btn" data-do="tryedit">แก้</button><button class="btn btn-quiet" data-act="TRY_CANCEL">ถอนคืน</button>`;
  if (c.pick > 0 && !ROOM.combat.active) return `<b>เลเวล ${c.level} แล้ว เลือกความสามารถใหม่ได้ ${c.pick} อย่าง</b><button class="btn btn-me" data-do="lvpick">เลือกเลย</button>`;
  if (!ROOM.combat.active) return ROOM.lockMove ? '<span>DM กำลังเล่าเรื่อง ยังเดินไม่ได้ แต่บอกสิ่งที่อยากทำได้</span>' : `<span>${ROOM.casual ? 'คลิกตรงไหนก็เดินไปตรงนั้น หรือลากตัวเองไปวาง' : 'คลิกช่องบนแมพเพื่อเดิน'} คลิกประตูหรือหีบเพื่อเปิด หรือเล่นการ์ด</span>`;
  if (myTurn()) return spent() ? '<b>เดินต่อได้ หรือจบเทิร์น</b>' : ROOM.combat.res?.acted ? `<b>ตีด้วยอาวุธได้อีก ${ROOM.combat.res.left} ครั้ง</b>` : '<b>ตาของคุณ เดิน แล้วเล่นการ์ดหนึ่งใบ</b>';
  return `<span>ตาของ <b>${h(o?.name)}</b> ระหว่างรอ พิมพ์บอก DM ได้</span>`;
}
// ผลล่าสุดโชว์แค่ตานั้น ไม่ค้างบังการ์ด
const born = {}, stillNew = (id) => { const sig = `${ROOM.combat.active}:${ROOM.combat.round}:${ROOM.combat.turn}`, b = born[id] ??= { sig, t: Date.now() }; return b.sig === sig && Date.now() - b.t < 45000; };
function askResult(a) {
  if (!a || a.stage !== 'done' || UI.seenAsk === a.id || armed() || !stillNew(a.id)) return ''; const r = a.result;
  return `<div class="slip ${r.no ? 'bad' : r.ok ? 'good' : 'bad'}"><p><q class="pen">${h(a.text)}</q></p><p><b>${r.no ? 'DM บอกว่าทำไม่ได้' : r.ok ? 'สำเร็จ' : 'ไม่สำเร็จ'}</b>${r.total ? ` ทอยได้ ${r.total}${r.dc ? ` ต้องได้ ${r.dc}` : ''}${r.vs ? `, ${h(r.vs)}` : ''}` : ''}${r.reason ? ` เพราะ${h(r.reason)}` : ''}</p>${(r.lines || []).map(x => `<small>${h(x)}</small>`).join('')}<button class="btn-ic" data-do="trydone" aria-label="ปิดผล">${ui('x')}</button></div>`;
}
function playerBoard() {
  const c = myChar(); if (!c) return '<div class="board-b"><p>ตัวละครยังไม่ได้อยู่ในห้องนี้</p></div>'; const sp = spotlight(c), a = ROOM.action, last = a?.stage === 'done' ? attackResult(a) : '', mine = myTurn(), w = !!ROOM.watch;
  return `<button class="mat" data-set="tab=me">${face({ key: myKey(), char: c })}<span class="mat-b"><b>${h(c.name)}</b>${bar('hp', c.hp, c.maxHp)}${bar('sp', c.sp, c.maxSp)}</span><span class="mat-ac"><small>AC</small><b>${c.ac}</b></span>${c.statuses.length || c.conc || c.thp || c.insp ? `<span class="mat-st">${c.insp ? '<span class="tag gold">แรงบันดาลใจ</span>' : ''}${c.thp ? `<span class="tag">HP ชั่วคราว ${c.thp}</span>` : ''}${c.conc ? `<span class="tag">เพ่ง ${h(c.conc)}</span>` : ''}${tags(c.statuses)}</span>` : ''}</button>
    <div class="board-b"><div class="prompt">${sp ? '' : UI.try && !w ? '<b>เขียนลงการ์ดเปล่า แล้ว DM จะบอกว่าต้องทอยไหม</b>' : w ? prompt1(c).replace(/<button.*?<\/button>/g, '') : prompt1(c)}${mine && !sp && !UI.try ? meter(tokenId()) : ''}</div>${sp || `${UI.try && !w ? composer(c) : `<div class="hand-row">${last || askResult(myAsk())}${hand(c)}</div>`}`}</div>
    <div class="board-e">${mine && !w ? `<button class="btn ${spent() ? 'btn-me' : ''}" data-act="END_TURN">จบเทิร์น</button>` : ''}${w ? '' : `<button class="btn ${UI.tray ? 'active' : ''}" data-set="tray=${!UI.tray}">${ui('dices')}ลูกเต๋า</button>`}</div>`;
}

// ------------------------------------------------------------------ DM
// อ่านประโยคของผู้เล่นแล้วเดาว่าควรทอยอะไร ผลเป็นแบบไหน DM เปลี่ยนได้ทุกช่อง
const EFF0 = () => ({ dmg: '', heal: '', status: '', rounds: 0, push: 0, size: 0, move: false, fx: 'slash', sp: 0, half: false });
const HINTS = [[/ผลัก|ถีบ|กระแทก|พุ่งชน/, 'STR', { push: 2, status: 'ล้มลง (Prone)' }, 1], [/จับ|รัด|มัด|ล็อก|กอด/, 'STR', { status: 'ถูกจับ (Grappled)', rounds: 2 }, 1], [/ไฟ|เผา|จุด|ระเบิด|น้ำมัน/, 'DEX', { dmg: '2d6', fx: 'fire', size: 10 }], [/น้ำแข็ง|แช่แข็ง|ลื่น/, 'INT', { status: 'ล้มลง (Prone)', fx: 'ice', size: 10 }], [/สายฟ้า|ฟ้าผ่า/, 'INT', { dmg: '2d8', fx: 'lightning' }],
  [/ขว้าง|ปา|ยิง|เหวี่ยง|โยน/, 'DEX', { dmg: '1d6', fx: 'arrow' }], [/กระโดด|ปีน|โหน|โรยตัว|ไต่|วิ่งขึ้น/, 'DEX', { move: true }], [/ซ่อน|แอบ|ย่อง|พราง/, 'DEX', { status: 'ล่องหน (Invisible)', rounds: 1 }], [/ขู่|ข่ม|คำราม|ตะคอก/, 'CHA', { status: 'หวาดกลัว (Frightened)', rounds: 2 }], [/โน้มน้าว|หลอก|โกหก|เกลี้ยกล่อม|ขอร้อง|คุย|พูด|จีบ|ต่อรอง/, 'CHA', {}],
  [/สำรวจ|มองหา|ค้น|สังเกต|ฟัง|ดม|แกะรอย/, 'WIS', {}], [/รักษา|ปฐมพยาบาล|ทำแผล|ปลุก/, 'WIS', { heal: '1d6', fx: 'heal' }], [/อ่าน|จำ|ไข|ถอดรหัส|รู้จัก|วิเคราะห์|เสก|ร่าย/, 'INT', { fx: 'arcane' }], [/งัด|พัง|ยก|ดัน|แบก|ทุบ/, 'STR', {}], [/ทน|กลั้น|ดื่ม|ฝืน/, 'CON', {}], [/ฟัน|แทง|ต่อย|เตะ|โจมตี|ตี|กัด/, 'STR', { dmg: '1d8' }], [/หลบ|กลิ้ง|ขโมย|ล้วง|ปลดกับดัก|สะเดาะ/, 'DEX', {}]];
const SK_HINT = [[/ผลัก|ถีบ|กระแทก|จับ|รัด|มัด|ปีน|งัด|พัง|ยก|ดัน|แบก/, 'athletics'], [/กระโดด|โหน|โรยตัว|ไต่|หลบ|กลิ้ง|ทรงตัว/, 'acrobatics'], [/ซ่อน|แอบ|ย่อง|พราง/, 'stealth'], [/ขโมย|ล้วง|สะเดาะ|ปลดกับดัก|สับเปลี่ยน/, 'sleight'], [/ขู่|ข่ม|คำราม|ตะคอก/, 'threaten'], [/หลอก|โกหก|ปลอม/, 'deceive'], [/โน้มน้าว|เกลี้ยกล่อม|ขอร้อง|จีบ|ต่อรอง|คุย|พูด/, 'persuade'], [/ร้องเพลง|เต้น|เล่นดนตรี|แสดง/, 'perform'], [/แกะรอย|ล่าสัตว์|หาอาหาร|นำทาง/, 'survival'], [/ค้น|ตรวจ|วิเคราะห์|ไข|ถอดรหัส/, 'investigate'], [/สำรวจ|มองหา|สังเกต|ฟัง|ดม/, 'perception'], [/รักษา|ปฐมพยาบาล|ทำแผล/, 'medicine'], [/อ่านใจ|จับโกหก|ดูท่าที/, 'insight'], [/สวด|ภาวนา/, 'religion'], [/เวท|คาถา|รูน/, 'arcana']];
function suggest1(a) {
  const hit = HINTS.find(([re]) => re.test(a.text)), s = a.card && (ROOM.spells.concat(byId('p:' + a.key)?.char.cards || [])).find(x => x.id === a.card.id), foe = a.target?.[0] === 'm', e = { ...EFF0(), ...(hit?.[2] || {}) };
  if (s) Object.assign(e, { dmg: s.kind === 'heal' ? '' : (s.dmg || '').replace('W', '1d8'), heal: s.kind === 'heal' ? s.dmg : '', status: s.status || e.status, rounds: s.rounds || e.rounds, push: s.push || e.push, size: s.shape ? s.size : e.size, fx: s.fx, sp: s.cost, move: s.kind === 'teleport' || e.move });
  if (!foe && !a.at && e.push) e.push = 0;
  const sk = s ? '' : SK_HINT.find(([re]) => re.test(a.text))?.[1] || '';
  return { id: a.id, verdict: 'roll', skill: sk, stat: Rules.SKILL[sk]?.stat || hit?.[1] || (s ? 'INT' : 'DEX'), dc: 15, mode: 'NORMAL', prof: true, contest: !!(hit?.[3] && foe), hide: false, reason: '', cost: a.when === 'turn', eff: e, bad: '' };
}
function effForm(p, o = {}) {
  const e = uiGet(p), more = UI.more || e.heal || e.size || e.move;
  return `${field('ดาเมจ', `<div class="row gap8 wrap">${seg(p + '.dmg', [['', 'ไม่มี'], ['1d6', '1d6'], ['2d6', '2d6'], ['4d6', '4d6']])}${inp(p + '.dmg', { ph: 'พิมพ์เอง', cls: 'num', label: 'ดาเมจพิมพ์เอง', max: 20 })}</div>`)}
    ${field('ติดสถานะ', `<div class="row gap8">${pick1(p + '.status', [['', 'ไม่มี']].concat(condList().map(c => [c, condName(c)])), { label: 'สถานะ' })}${e.status ? `${inp(p + '.rounds', { type: 'number', cls: 'num', label: 'กี่เทิร์น' })}<span class="hint" title="0 คือจนกว่าจะเอาออก">เทิร์น</span>` : ''}</div>`)}
    ${field('ผลักไป', seg(p + '.push', [[0, 'ไม่ผลัก'], [1, '5 ฟุต'], [2, '10 ฟุต'], [4, '20 ฟุต']]))}
    ${more ? `${field('โดนกว้าง', seg(p + '.size', [[0, 'เป้าเดียว'], [10, '10 ฟุต'], [15, '15 ฟุต'], [20, '20 ฟุต'], [30, '30 ฟุต']], 'wrap'))}${field('ฟื้น HP', seg(p + '.heal', [['', 'ไม่มี'], ['1d6', '1d6'], ['2d6', '2d6'], ['4d6', '4d6']]))}${field('หน้าตาเอฟเฟกต์', pick1(p + '.fx', Object.entries(Spells.FX), { label: 'เอฟเฟกต์' }))}${o.move ? tick(p + '.move', 'ย้ายผู้เล่นไปจุดที่ชี้ไว้') : ''}${o.sp ? field('ใช้ SP', inp(p + '.sp', { type: 'number', cls: 'num', label: 'SP' })) : ''}` : '<button class="btn btn-quiet" data-set="more=true">ผลแบบอื่น: เป็นวงกว้าง ฟื้น HP ย้ายที่</button>'}`;
}
const cleanE = (e) => ({ ...e, rounds: +e.rounds || 0, sp: +e.sp || 0 });
const dcPick = (p) => field('ยากแค่ไหน', `<div class="row gap8 wrap">${seg(p, LADDER.map(([v, t]) => [v, `${t} <small>${v}</small>`]), 'wrap')}${inp(p, { type: 'number', cls: 'num', label: 'ตัวเลขที่ต้องทอยได้' })}</div>`);
const statPick = (p, sk) => field('ทอยด้วย', `<div class="row gap8 wrap">${seg(p, G.STATS.map(s => [s, STAT_WORD[s]]), 'wrap')}${sk ? skillPick(sk) : ''}</div>`);
function rulePanel(a) {
  if (UI.rule?.id !== a.id) { UI.rule = suggest1(a); UI.more = false; } const r = syncSkill(UI.rule), c = byId('p:' + a.key)?.char, b = !c ? 0 : r.skill ? Rules.skillBonus(c, r.skill, c.level).n : mod(c.stats[r.stat]) + (r.prof ? c.prof : 0), foe = a.target?.[0] === 'm';
  return `<div class="panel" style="${tintCss(a.key)}"><header><p>${face(byId('p:' + a.key))}<b>${h(a.name)}</b> อยาก <q class="pen">${h(a.text)}</q>${a.targetName ? ` กับ <b>${h(a.targetName)}</b>` : a.at ? ' ตรงจุดที่ปักไว้' : ''}${a.card ? ` โดยใช้การ์ด <b>${h(a.card.n)}</b>${a.card.cost ? ` (${a.card.cost} SP)` : ''}` : ''}</p><button class="btn-ic" data-set="panel=null" aria-label="พับเก็บ">${ui('chevron-down')}</button></header>
    <div class="verdict">${seg('rule.verdict', [['yes', 'ได้เลย ไม่ต้องทอย'], ['roll', 'ให้ทอย'], ['no', 'ทำไม่ได้']], 'big')}</div>
    ${r.verdict === 'no' ? field('เพราะอะไร', inp('rule.reason', { ph: 'บอกเหตุผล หรือเสนอทางอื่นให้', max: 200, label: 'เหตุผล' })) : `<div class="cols"><section>${r.verdict === 'roll' ? `${statPick('rule.stat', 'rule.skill')}${r.contest ? '' : dcPick('rule.dc')}${field('แบบทอย', seg('rule.mode', MODES))}
        <div class="row wrap gap12">${foe ? tick('rule.contest', `ทอยแข่งกับ ${h(a.targetName)}`) : ''}${r.skill ? `<span class="hint">${Rules.skillBonus(c || { stats: {} }, r.skill, c?.level || 1).known ? 'ถนัดทักษะนี้ บวกให้แล้ว' : 'ไม่ได้ถนัดทักษะนี้'}</span>` : tick('rule.prof', `ถนัดเรื่องนี้ (+${c?.prof || 2})`)}${r.contest ? '' : tick('rule.hide', 'ไม่บอกตัวเลขผู้เล่น')}</div>
        ${r.contest ? '' : `<p class="odds">โอกาสสำเร็จ <b>${chance(r.dc, b, r.mode)}</b> <small>ทอย d20 บวก ${fmt(b)}</small></p>`}
        ${field('ถ้าพลาด ตัวเองโดน', seg('rule.bad', [['', 'ไม่มีอะไร'], ['1d4', '1d4'], ['1d6', '1d6'], ['2d6', '2d6'], ['prone', 'ล้ม']], 'wrap'))}` : ''}${a.when === 'turn' ? tick('rule.cost', 'นับเป็นแอ็กชันของเทิร์นนี้') : ''}</section>
      <section><h4>${r.verdict === 'yes' ? 'ผลที่เกิดขึ้น' : 'ถ้าสำเร็จ'}</h4>${effForm('rule.eff', { move: true, sp: true })}</section></div>`}
    <footer><button class="btn btn-main btn-lg" data-do="rule">${r.verdict === 'yes' ? 'อนุญาตเลย' : r.verdict === 'no' ? 'บอกว่าทำไม่ได้' : 'ให้ทอย'}</button></footer></div>`;
}
const doPanel = () => { const d = UI.doo ??= { text: '', target: null, x: null, y: null, eff: { ...EFF0(), fx: 'fire' } }, where = d.target ? nameOf(d.target) : d.x != null ? 'จุดที่ปักไว้' : null; return `<div class="panel"><header><b>ทำให้เกิดเรื่องบนแมพ</b><button class="btn-ic" data-set="panel=null" aria-label="ปิด">${ui('x')}</button></header>
    <div class="cols"><section>${field('เกิดอะไรขึ้น', area('doo.text', { rows: 2, max: 240, ph: 'เช่น เพดานถล่มลงมา', cls: 'pen' }))}${field('ตรงไหน', `<div class="row gap8"><button class="btn ${BattleMap.mode?.k === 'pick' ? 'active' : ''}" data-do="dopick">${ui('crosshair')}${BattleMap.mode?.k === 'pick' ? 'คลิกบนแมพ' : where ? h(where) : 'เลือกจุดหรือเป้าหมาย'}</button></div>`)}</section><section>${effForm('doo.eff')}</section></div><footer><button class="btn btn-main btn-lg" data-do="dogo">ให้เกิดขึ้นเลย</button></footer></div>`; };
const callPanel = () => { const c = syncSkill(UI.call ??= { keys: ROOM.party.map(p => p.key), stat: 'WIS', skill: 'perception', save: false, dc: 15, mode: 'NORMAL', reason: '', hide: false, prof: false, dmg: '', half: true, status: '' }); if (c.save) c.skill = c._s = ''; return `<div class="panel"><header><b>ขอให้ผู้เล่นทอย</b><button class="btn-ic" data-set="panel=null" aria-label="ปิด">${ui('x')}</button></header>
    <div class="cols"><section>${field('ใครทอยบ้าง', `<div class="row wrap gap8">${ROOM.party.map(p => `<button class="pick ${c.keys.includes(p.key) ? 'on' : ''}" aria-pressed="${c.keys.includes(p.key)}" data-do="callwho:${h(p.key)}">${face(p)}${h(p.char.name)}</button>`).join('')}</div>`)}${field('เกิดอะไรขึ้น', inp('call.reason', { ph: 'เช่น หินถล่มลงมาจากเพดาน', max: 120, label: 'เหตุผล' }))}${field('ทอยแบบไหน', seg('call.save', [[false, 'ลองทำบางอย่าง'], [true, 'ป้องกันตัว']]))}${statPick('call.stat', c.save ? '' : 'call.skill')}</section>
    <section>${dcPick('call.dc')}${field('แบบทอย', seg('call.mode', MODES))}${field('ใครไม่ผ่านโดน', `<div class="row wrap gap8">${seg('call.dmg', [['', 'ไม่มีดาเมจ'], ['1d6', '1d6'], ['2d6', '2d6'], ['4d6', '4d6'], ['8d6', '8d6']], 'wrap')}${pick1('call.status', [['', 'ไม่ติดสถานะ']].concat(condList().map(x => [x, condName(x)])), { label: 'สถานะ' })}</div>`)}<div class="row wrap gap12">${tick('call.half', 'ผ่านแล้วยังโดนครึ่งหนึ่ง')}${tick('call.hide', 'ไม่บอกตัวเลขผู้เล่น')}</div></section></div><footer><button class="btn btn-main btn-lg" data-do="callgo">ให้ทอย</button></footer></div>`; };
const sayPanel = () => { UI.say ??= { name: '', desc: '', img: null }; return `<div class="panel"><header><b>ประกาศให้ทุกคนเห็น</b><button class="btn-ic" data-set="panel=null" aria-label="ปิด">${ui('x')}</button></header><div class="cols"><section>${field('หัวข้อ', inp('say.name', { max: 80, ph: 'เช่น จดหมายจากท่านเจ้าเมือง' }))}${field('ข้อความ', area('say.desc', { rows: 3, max: 600, ph: 'อ่านออกเสียงให้ผู้เล่นฟังด้วยก็ได้' }))}</section><section>${field('รูปประกอบ', `<div class="row gap8 wrap">${UI.say.img ? `<img class="thumb" src="${img(UI.say.img)}" alt="">` : ''}<label class="btn">${ui('image-up')}${UI.say.img ? 'เปลี่ยนรูป' : 'ใส่รูป'}<input type="file" accept="image/*" hidden id="say-img"></label>${UI.say.img ? '<button class="btn" data-set="say.img=null">เอารูปออก</button>' : ''}</div>`)}</section></div><footer><button class="btn btn-main btn-lg" data-do="saygo">ประกาศ</button></footer></div>`; };
const foeKinds = () => [...new Set((ROOM.bestiary || []).map(b => b.kind).filter(Boolean))];
const placeList = () => { const q = (UI.pf?.q || '').trim(), k = UI.pf?.k || '', m = BattleMap.mode, lv = levels(); return `<button class="card blank" data-do="newpic">${ui('image-up')}<b>ตัวใหม่จากรูป</b></button>${(ROOM.bestiary || []).filter(b => (!q || b.name.includes(q)) && (!k || (b.kind || 'ของฉัน') === k)).sort((a, b) => (a.kind ? 1 : 0) - (b.kind ? 1 : 0) || (a.lv || 0) - (b.lv || 0)).map(b => `<button class="card foe ${m?.beast === b.id ? 'on' : ''}" data-do="place:${h(b.id)}" title="HP ${b.hp} AC ${b.ac} ตี ${h(b.dmg)}${b.xp ? `, ${b.xp} XP` : ''}"><span class="card-art">${foeArt(b)}</span><b>${h(b.name)}</b><small>${b.lv !== undefined ? `เลเวล ${lvText(b.lv)}` : `HP ${b.hp}`}${lv.length && b.xp ? `, ${Rules.gauge(lv, b.xp).n}` : ''}</small></button>`).join('')}`; };
LIVE.pf = () => { const el = $('#place-list'); if (el) el.innerHTML = placeList(); };
const placePanel = () => { const m = BattleMap.mode; UI.hidden ??= false; UI.pf ??= { q: '', k: '' }; const mine = (ROOM.bestiary || []).some(b => !b.kind); return `<div class="panel"><header><b>วางตัวละคร</b><span class="hint">${m?.k === 'mon' ? 'คลิกบนแมพเพื่อวาง วางได้เรื่อย ๆ' : 'เลือกตัวแล้วคลิกบนแมพ'}</span>${tick('hidden', 'วางแบบซ่อนไว้ก่อน')}<button class="btn" data-do="libnew:beast">สร้างตัวใหม่</button><button class="btn-ic" data-do="placeend" aria-label="ปิด">${ui('x')}</button></header><div class="place-f">${inp('pf.q', { ph: 'ค้นหาชื่อ', live: 'pf', label: 'ค้นหาตัวละคร' })}${seg('pf.k', [['', 'ทั้งหมด']].concat(mine ? [['ของฉัน', 'ของฉัน']] : [], foeKinds().map(k => [k, k])), 'wrap')}</div><div class="hand" data-scroll="place" id="place-list">${placeList()}</div></div>`; };
// แมพทั้งหมดในที่เดียว: อัปรูป สุ่ม วาดเอง หรือกดไปแมพที่มีอยู่
const mapsPanel = () => { const M = ROOM.map; return `<div class="panel"><header><b>แมพ</b><span class="hint">ลากรูปมาวางบนแมพตรง ๆ ก็ได้</span><button class="btn-ic" data-set="panel=null" aria-label="ปิด">${ui('x')}</button></header><div class="hand maps" data-scroll="maps"><button class="map-c new" data-do="places"><span style="background-image:url('/art/place-harbor.s.webp')"></span><b>แมพสำเร็จรูป</b></button><button class="map-c new" data-do="newmappic"><span>${ui('image-up')}</span><b>อัปรูปแมพ</b></button><button class="map-c new" data-do="stories"><span>${ui('book-open')}</span><b>เรื่องพร้อมเล่น</b></button><button class="map-c new" data-do="mapnew:"><span>${ui('dices')}</span><b>สุ่มแมพ</b></button><button class="map-c new" data-do="mapnew:1"><span>${ui('pencil')}</span><b>วาดเอง</b></button>${M.scenes.map(s => `<div class="map-c ${s.id === M.liveId ? 'on' : ''}"><button data-do="mapgo:${h(s.id)}" ${s.id === M.liveId ? 'disabled' : ''}><span ${s.bg ? `style="background-image:url('${thumb(s.bg)}')"` : ''}>${s.bg ? '' : ic(THEME_IC[s.theme])}</span><b>${h(s.name)}</b><small>${s.id === M.liveId ? 'ปาร์ตี้อยู่ที่นี่' : 'กดเพื่อพาปาร์ตี้ไป'}</small></button><button class="btn-ic" data-do="editmap:${h(s.id)}" aria-label="แก้แมพ ${h(s.name)}" title="แก้แมพนี้">${ui('pencil')}</button></div>`).join('')}</div></div>`; };
// ผจญภัยพร้อมเล่น: บทของฉากนี้อยู่ตรงหน้า DM กดแล้วขึ้นจอผู้เล่น จบฉากก็พาไปฉากต่อไป
const story = () => {
  const M = ROOM.map, s = !ROOM.tale && M.scenes.find(x => x.id === M.liveId)?.story; if (!s || UI.edit || ROOM.combat.active) return ''; const next = M.scenes.find(x => x.story?.of === s.of && x.story.i === s.i + 1), said = ROOM.event?.desc === s.read;
  return `<div class="story"><div><small>${h(s.of)} ฉาก ${s.i} จาก ${s.n}</small><p class="read">${h(s.read)}</p><div class="row wrap gap8"><button class="btn ${said ? '' : 'btn-main'}" data-do="${said ? 'storyoff' : 'storysay'}">${ui('megaphone')}${said ? 'เก็บบทจากจอผู้เล่น' : 'ขึ้นจอให้ผู้เล่นอ่าน'}</button>${next ? `<button class="btn ${said ? 'btn-main' : ''}" data-do="goto:${h(next.id)}">ไปฉาก ${h(next.name)}${ui('chevron-right')}</button>` : ''}</div></div><div class="tip"><b>เห็นเฉพาะ DM</b><p>${h(s.tip)}</p></div></div>`;
};
// ตัวช่วยเริ่มโต๊ะครั้งแรก ทำครบหรือกดปิดแล้วไม่โผล่อีก
function guide() {
  const M = ROOM.map, k = 'dnd.guide.' + ROOM.code; if (ROOM.combat.active || store.get(k)) return ''; const done = [M.scenes.length > 1 || M.scenes.some(s => s.bg), ROOM.party.length > 0, ROOM.monsters.some(m => !m.down)]; if (done.every(Boolean)) return '';
  const now = done.indexOf(false), st = (i, t, d, b) => `<li class="${done[i] ? 'done' : i === now ? 'now' : ''}"><i>${done[i] ? ui('check') : i + 1}</i><div><b>${t}</b><small>${d}</small></div>${done[i] ? '' : `<span>${b}</span>`}</li>`;
  return `<ol class="guide">${st(0, 'เลือกแมพ', 'หยิบแมพสำเร็จรูป ใช้รูปของคุณ หรือเปิดเรื่องที่มีให้ครบแล้ว', `<button class="btn" data-do="places">${ui('map')}แมพสำเร็จรูป</button><button class="btn" data-do="newmappic">${ui('image-up')}อัปรูปแมพ</button><button class="btn" data-do="stories">${ui('book-open')}เรื่องพร้อมเล่น</button>`)}${st(1, 'ชวนเพื่อน', 'ส่งลิงก์ เพื่อนกดแล้วเข้าโต๊ะเลย', `<button class="btn" data-do="invite">${ui('copy')}คัดลอกลิงก์</button>`)}${st(2, 'วางตัวละคร', 'มอนสเตอร์หรือ NPC ลากไปไหนก็ได้', `<button class="btn" data-do="panel:place">${ui('plus')}เลือกตัว</button>`)}<li class="skip"><button class="btn-ic" data-do="guideoff" aria-label="ปิดตัวช่วย">${ui('x')}</button></li></ol>`;
}
const HIST = () => ROOM.hist || {};
Object.assign(DO, {
  mapgo(id) { if (leaveFight()) act('MAP_SWITCH', { id }).then(r => { if (r) { UI.panel = null; draw(true); setTimeout(() => BattleMap.center(), 200); } }); }, mapnew(b) { DO.mode('studio'); UI.st.newMap = true; UI.st.gen.blank = b ? true : ''; draw(true); $('.new-map')?.scrollIntoView({ block: 'start' }); }, guideoff() { store.set('dnd.guide.' + ROOM.code, true); draw(true); },
  panel(k) { UI.panel = UI.panel === k ? null : k; if (BattleMap.mode) BattleMap.setMode(null); draw(true); },
  async rule() { const r = UI.rule, a = ROOM.asks.find(x => x.id === r.id); if (!a) return; if (await act('RULE', { id: r.id, verdict: r.verdict, reason: r.reason, stat: r.stat, skill: r.skill || undefined, dc: +r.dc || 15, mode: r.mode, prof: r.prof, contest: r.contest, hide: r.hide, cost: a.when === 'turn' ? r.cost : false, eff: cleanE(r.eff), fail: r.verdict === 'roll' && r.bad ? (r.bad === 'prone' ? { status: 'ล้มลง (Prone)' } : { dmg: r.bad, fx: 'slash' }) : null })) { UI.rule = null; UI.panel = null; draw(true); } },
  dopick() { BattleMap.setMode({ k: 'pick', size: +UI.doo.eff.size || 0, go(id, x, y) { Object.assign(UI.doo, id ? { target: id, x: null, y: null } : { target: null, x, y }); BattleMap.setMode(null); } }); },
  async dogo() { const d = UI.doo; if (await act('DM_DO', { text: d.text, eff: cleanE(d.eff), target: d.target || undefined, x: d.target ? undefined : d.x ?? undefined, y: d.target ? undefined : d.y ?? undefined })) { UI.doo = null; UI.panel = null; draw(true); } },
  callwho(k) { const l = UI.call.keys; UI.call.keys = l.includes(k) ? l.filter(x => x !== k) : l.concat(k); draw(true); },
  async callgo() { const c = UI.call; if (await act('CALL', { ...c, skill: c.skill || undefined, dc: +c.dc || 15, fail: c.dmg || c.status ? { dmg: c.dmg, status: c.status, rounds: 2, half: c.half, fx: 'thunder' } : null })) { UI.panel = null; UI.call = null; draw(true); } },
  async saygo() { const s = UI.say; if (!s.name.trim() && !s.desc.trim()) return toast('ใส่หัวข้อหรือข้อความก่อน', 'bad'); if (await act('SET_EVENT', { name: s.name.trim() || 'ประกาศ', desc: s.desc, img: s.img })) { UI.say = null; UI.panel = null; draw(true); } },
  place(id) { if (BattleMap.mode?.beast === id) return BattleMap.setMode(null); BattleMap.setMode({ k: 'mon', beast: id, go: (x, y) => act('SUMMON', { beastId: id, count: 1, x, y, hidden: UI.hidden, ...(ROOM.map.live === false ? { scene: ROOM.map.id } : {}) }) }); },
  placeend() { UI.panel = null; BattleMap.setMode(null); draw(true); },
  monatk() { const m = byId(curToken()); if (BattleMap.mode) return BattleMap.setMode(null); BattleMap.setMode({ k: 'attack', range: m.range || 5, from: 'm:' + m.id, go: (id) => act('MON_ATTACK', { monsterId: m.id, target: id.slice(2) }) }); },
  moncast(id) { const m = byId(curToken()), s = (m?.moves || []).concat(ROOM.spells).find(x => x.id === id); if (!m || !s) return; if (!s.shape && s.range === 0) return act('CAST', { spell: id }); BattleMap.setMode({ k: 'spell', spell: s, range: s.range === 'W' ? m.range || 5 : s.range, from: 'm:' + m.id }); },
});
document.addEventListener('change', async e => {
  if (e.target.id === 'say-img') { const f = e.target.files[0], id = f && await uploadImage(f, 1200); if (id) { UI.say.img = id; draw(true); } }
  if (e.target.id === 'mon-spell' && e.target.value) { const v = e.target.value; e.target.value = ''; DO.moncast(v); }
  if (e.target.dataset.atk) { UI.atk = { ...(UI.atk || {}), [e.target.dataset.atk]: e.target.value }; }
});
function monsterTurn() {
  const m = byId(curToken()), a = ROOM.action, used = ROOM.combat.res?.acted; if (!m) return ''; const arm = armed();
  return `<div class="mon-turn"><header>${mface(m)}<b>ตาของ ${h(m.name)}</b>${meter('m:' + m.id)}</header>${a?.stage === 'done' ? attackResult(a) : ''}${ROOM.autoMon ? '<p class="hint">มอนสเตอร์เล่นเองอยู่</p>' : `<div class="row wrap gap8"><button class="btn ${used ? '' : 'btn-main'}" data-act="MON_AUTO" ${used ? 'disabled' : ''}>ให้ระบบเล่นแทน</button><button class="btn ${arm?.k === 'attack' ? 'active' : ''}" data-do="monatk">${arm ? 'คลิกเป้าบนแมพ' : `โจมตี ${h(m.dmg)}`}</button>${(m.moves || []).map(s => `<button class="btn ${arm?.spell?.id === s.id ? 'active' : ''}" data-do="moncast:${h(s.id)}" ${m.cd?.[s.id] ? 'disabled' : ''} title="${h(cardTip(s))}">${h(s.n)} <small>${m.cd?.[s.id] ? 'รอฟื้น' : h(cardMeta(s))}</small></button>`).join('')}<select id="mon-spell" aria-label="ใช้ท่า"><option value="">ใช้ท่าจากคลัง</option>${ROOM.spells.filter(s => s.kind !== 'free').map(s => `<option value="${h(s.id)}">${h(s.n)}</option>`).join('')}</select><button class="btn btn-quiet" data-act="DASH">พุ่งตัว</button><button class="btn btn-quiet" data-act="DISENGAGE">ถอยฉาก</button></div>`}</div>`;
}
function attackPending() {
  const a = ROOM.action; if (a?.stage !== 'pending') return ''; const v = UI.atkId === a.id && UI.atk || (UI.atkId = a.id, UI.atk = { dc: a.dc, dmg: a.dmg });
  return `<div class="slip"><p><b>${h(a.actorName)}</b> ใช้ "${h(a.using)}" กับ <b>${h(a.targetName)}</b></p><div class="row wrap gap8"><label class="row gap4">ต้องได้<input class="num" type="number" value="${h(v.dc)}" data-atk="dc" id="i-atk-dc"></label><label class="row gap4">ดาเมจ<input class="num" value="${h(v.dmg)}" data-atk="dmg" id="i-atk-dmg"></label><button class="btn" data-act="ATK_REJECT">ไม่ให้</button><button class="btn btn-main" data-do="atkok">ให้ทอย</button></div></div>`;
}
DO.atkok = () => act('ATK_APPROVE', { dc: +$('#i-atk-dc').value || undefined, dmg: $('#i-atk-dmg').value });
function inbox() {
  const out = [attackPending()], a = ROOM.action;
  if (!ROOM.autoMon && ROOM.combat.active && curOrder()?.type === 'player') for (const m of ROOM.monsters.filter(q => !q.down && !q.away && q.laLeft > 0 && !q.ally)) out.push(`<div class="slip"><p><b>${h(m.name)}</b> ออกท่าบอสแทรกได้อีก ${m.laLeft} ครั้ง</p><button class="btn" data-act="LEGEND" data-p="${P({ id: m.id })}">${ui('swords')}ตีแทรกตอนนี้</button></div>`);
  for (const x of ROOM.haggles || []) if (x.stage === 'pending') out.push(haggleCard(x));
  for (const x of (ROOM.asks || []).filter(q => q.stage === 'ask')) out.push(`<button class="slip ask" style="${tintCss(x.key)}" data-set="panel=rule:${x.id}"><p>${face(byId('p:' + x.key))}<b>${h(x.name)}</b>${x.when === 'off' ? '<small>นอกตาตัวเอง</small>' : ''}</p><q class="pen">${h(x.text)}</q><span class="go">ตัดสิน${ui('chevron-right')}</span></button>`);
  for (const w of ROOM.wishes || []) out.push(`<button class="slip ask" style="${tintCss(w.key)}" data-do="wishopen:${h(w.id)}"><p>${face(byId('p:' + w.key))}<b>${h(w.name)}</b> คิดท่าใหม่</p><q class="pen">${h(w.card.n)}</q><span class="go">ดูการ์ด${ui('chevron-right')}</span></button>`);
  for (const c of (ROOM.calls || []).filter(c => Object.values(c.who).some(r => !r) || stillNew(c.id))) out.push(`<div class="slip"><p><b>ทอย${callLabel(c)} ต้องได้ ${c.dc}</b> ${h(c.reason)}</p><div class="row wrap gap4">${Object.entries(c.who).map(([k, r]) => `<span class="tag" style="${tintCss(k)}">${h(c.names[k])} ${r ? `${r.total} ${r.ok ? 'ผ่าน' : 'ไม่ผ่าน'}` : 'รอทอย'}</span>`).join('')}</div><button class="btn-ic" data-act="CALL_END" data-p="${P({ id: c.id })}" aria-label="เก็บ">${ui('x')}</button></div>`);
  for (const x of (ROOM.asks || []).filter(q => q.stage === 'roll' || q.stage === 'done' && stillNew(q.id))) out.push(x.stage === 'roll' ? `<div class="slip"><p><b>${h(x.name)}</b> กำลังจะทอย${callLabel(x.rule)}${x.rule.dc ? ` ต้องได้ ${x.rule.dc}` : ''}</p><q class="pen">${h(x.text)}</q><button class="btn-ic" data-act="TRY_CANCEL" data-p="${P({ id: x.id })}" aria-label="ยกเลิก">${ui('x')}</button></div>` : `<div class="slip ${x.result.ok ? 'good' : 'bad'}"><p><b>${h(x.name)}</b> ${x.result.no ? 'ทำไม่ได้' : x.result.ok ? 'สำเร็จ' : 'ไม่สำเร็จ'}${x.result.total ? ` ทอยได้ ${x.result.total}` : ''}</p>${(x.result.lines || []).map(l => `<small>${h(l)}</small>`).join('')}<button class="btn-ic" data-act="TRY_CANCEL" data-p="${P({ id: x.id })}" aria-label="เก็บ">${ui('x')}</button></div>`);
  if (a && a.stage !== 'done' && a.stage !== 'pending') out.push(`<div class="slip"><p><b>${h(a.actorName)}</b> กำลังโจมตี ${h(a.targetName)} ต้องได้ ${a.dc}</p>${a.actor.type === 'monster' ? `<button class="btn btn-main" data-act="${a.stage === 'roll_hit' ? 'ATK_HIT' : 'ATK_DMG'}">${a.stage === 'roll_hit' ? 'ทอยโจมตี' : 'ทอยดาเมจ'}</button>` : '<button class="btn" data-act="ATK_CANCEL">ยกเลิก</button>'}</div>`);
  if (a?.stage === 'done' && a.actor.type === 'player') out.push(attackResult(a));
  return out.filter(Boolean).join('');
}
const restPanel = () => `<div class="panel"><header><b>พักผ่อน</b><button class="btn-ic" data-set="panel=null" aria-label="ปิด">${ui('x')}</button></header><div class="cols"><section>${field('พักสั้น 1 ชั่วโมง', '<p class="hint">คนที่เจ็บใช้ลูกเต๋าชีวิตฟื้น HP เอง และได้ SP คืนบางส่วน</p>')}<button class="btn btn-main" data-do="rest:short">พักสั้น</button></section><section>${field('พักยาวหนึ่งคืน', '<p class="hint">HP และ SP เต็ม ลูกเต๋าชีวิตคืนครบ ความเหนื่อยล้าลดหนึ่งขั้น</p>')}<button class="btn btn-main" data-do="rest:long">พักยาว</button></section></div></div>`;
DO.rest = async (kind) => { if (await act('REST', { kind })) { UI.panel = null; draw(true); } };
function dmBoard() {
  const c = ROOM.combat, o = curOrder(), p = String(UI.panel || ''), a = p.startsWith('rule:') && ROOM.asks.find(x => x.id === p.slice(5) && x.stage === 'ask'); if (p.startsWith('rule:') && !a) UI.panel = null;
  const b = (k, i, t) => `<button class="btn ${UI.panel === k ? 'active' : ''}" data-do="panel:${k}">${ui(i)}${t}</button>`, panel = a ? rulePanel(a) : ({ do: doPanel, call: callPanel, say: sayPanel, place: placePanel, maps: mapsPanel, fight: fightPanel, rest: restPanel })[UI.panel]?.() || '', box = panel ? '' : inbox(), mt = !panel && o?.type === 'monster' ? monsterTurn() : '';
  return `<div class="dm-bar">${b('maps', 'map', 'แมพ')}${b('place', 'plus', 'ตัวละคร')}${b('do', 'sparkles', 'ทำให้เกิดเรื่อง')}${b('call', 'hand', 'ขอให้ทอย')}${b('say', 'megaphone', 'ประกาศ')}<button class="btn-ic ${UI.tray ? 'active' : ''}" data-set="tray=${!UI.tray}" title="ถาดลูกเต๋า" aria-label="ถาดลูกเต๋า">${ui('dices')}</button>
      <span class="gap"></span><button class="btn-ic" data-do="back" ${HIST().u ? '' : 'disabled'} title="${HIST().u ? `ย้อน: ${HIST().u} (Ctrl+Z)` : 'ยังไม่มีอะไรให้ย้อน'}" aria-label="ย้อนสิ่งที่เพิ่งทำ">${ui('undo-2')}</button>${c.active ? `<button class="btn btn-quiet" data-act="COMBAT_END" data-ask="จบการต่อสู้?">จบการต่อสู้</button><button class="btn" data-act="COMBAT_PREV" title="กลับไปเทิร์นก่อนหน้า">เทิร์นก่อน</button><button class="btn btn-main" data-act="COMBAT_NEXT">เทิร์นถัดไป</button>` : `<button class="btn ${UI.panel === 'rest' ? 'active' : ''}" data-do="panel:rest">พัก</button>${foesOut().length ? `<button class="btn gauge-b g${fightGauge().i} ${UI.panel === 'fight' ? 'active' : ''}" data-do="panel:fight" title="ศึกนี้หนักแค่ไหนสำหรับปาร์ตี้ และเลือกให้ฝ่ายไหนไม่ทันตั้งตัว">ศึกนี้${fightGauge().n}</button>` : ''}<button class="btn btn-main" data-act="COMBAT_START">เริ่มต่อสู้</button>`}</div>
    ${panel || (box || mt ? `<div class="inbox" data-scroll="inbox">${mt}${box}</div>` : (ROOM.party.length ? story() || guide() : guide() || story()) || `<p class="dm-idle">${c.active ? `รอ <b>${h(o?.name)}</b> เล่น เมื่อผู้เล่นพิมพ์ว่าจะทำอะไร คำขอจะมาอยู่ตรงนี้` : 'ยังไม่มีคำขอ เมื่อผู้เล่นพิมพ์ว่าอยากทำอะไร คำขอจะมาอยู่ตรงนี้ให้คุณตัดสิน'}${ROOM.tale && !ROOM.tale.over && (UI.tab !== 'tale' || !UI.rail) ? ` <button class="btn" data-do="taletab">${ui('book-open')}กลับไปที่เนื้อเรื่อง</button>` : ''}</p>`)}`;
}
function drawBoard(force) { if (UI.mode !== 'play' && isDM()) return; paint($('#board'), ROOM.watch === '*' ? '' : isDM() ? dmBoard() : playerBoard(), force); }

// ย้อนสิ่งที่ DM เพิ่งทำบนโต๊ะ
socket.on('hist', v => { if (ROOM) { ROOM.hist = v; if (isDM()) drawBoard(true); } });
DO.back = async (fwd) => { const r = await call('act', { type: fwd ? 'REDO' : 'UNDO' }); if (r) toast(`${fwd ? 'ทำซ้ำ' : 'ย้อน'}: ${r.name}`, 'good'); };
document.addEventListener('keydown', e => { if (!(e.ctrlKey || e.metaKey) || !ROOM || !isDM() || UI.mode !== 'play' || isText(document.activeElement) || !$('#modal').classList.contains('hidden')) return; const z = e.code === 'KeyZ', y = e.code === 'KeyY'; if (!z && !y) return; e.preventDefault(); if (y || e.shiftKey) { if (HIST().r) DO.back('1'); } else if (HIST().u) DO.back(''); });
DO.storysay = () => { const s = ROOM.map.scenes.find(x => x.id === ROOM.map.liveId)?.story; if (s) act('SET_EVENT', { name: ROOM.map.name, desc: s.read }); };
DO.storyoff = () => act('CLEAR_EVENT');
