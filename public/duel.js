// จอสู้แบบประจันหน้า: ถึงตาเรา หรือมีใครตีกับเรา จอเปลี่ยนเป็นตัวเรากับศัตรูตัวต่อตัว จบเทิร์นแล้วกลับเป็นแมพตามปกติ
// ตาเพื่อน: คนอื่นได้ดูภาพตีของเพื่อนแบบไม่มีปุ่ม ไม่เห็น SP และไม่เห็นรายการท่า แล้วกลับเป็นแมพ
const DU = { on: false, play: null, send: false, busy: false, turn: '', at: null, hp: {}, mon: {}, cap: '', pend: '' };
const DU_ROWS = 142, DU_STEP = { 'สมบูรณ์ดี': 1, 'บาดเจ็บเล็กน้อย': .75, 'บาดเจ็บหนัก': .5, 'ใกล้ตาย': .25, 'ล้มลงแล้ว': 0 };
const DU_DOM = `<canvas class="du-bg"></canvas><canvas class="du-pad foe"></canvas><canvas class="du-pad me"></canvas><div class="du-pic foe"><canvas></canvas></div><div class="du-pic me"><canvas></canvas></div>
  <div class="du-box foe"><b class="n"></b><span class="q"></span><span class="hb"><em>HP</em><span class="tr"><i></i></span></span><small class="m"></small></div>
  <div class="du-box me"><b class="n"></b><span class="q"></span><span class="hb"><em>HP</em><span class="tr"><i></i></span></span><span class="hb s"><em>SP</em><span class="tr"><i></i></span><span class="sv"></span></span></div>
  <div class="du-num" aria-hidden="true"></div><p class="du-cap hidden" aria-live="polite"></p>`;
const duId = () => 'p:' + myKey(), duWait = (ms) => new Promise(r => setTimeout(r, ms)), duSlow = () => !calmNow(), duHold = (ms) => duWait(prefs.anim ? ms : ms * .6);
const duPal = (k) => k === myKey() ? myChar() : ROOM.party?.find(p => p.key === k)?.char;
const duMon = (id) => (ROOM.monsters || []).find(m => 'm:' + m.id === id) || DU.mon[id];

// ---------- ตอนนี้ควรเปิดจอสู้ไหม และสู้กับใคร
const duFight = () => !!ROOM && !isDM() && ROOM.watch !== '*' && prefs.duel !== false && !!ROOM.combat?.active && !ROOM.combat.won && !!myChar() && !!ROOM.map?.tokens?.[duId()] && ROOM.combat.order.some(o => o.type === 'player' && o.id === myKey());
const duFoes = () => { const T = ROOM.map?.tokens || {}, me = T[duId()]; return me ? (ROOM.monsters || []).filter(m => !m.down && !m.ally && !m.owner && T['m:' + m.id]).sort((a, b) => Grid.dist(me, T['m:' + a.id]) - Grid.dist(me, T['m:' + b.id])) : []; };
const duFoe = () => { const l = duFoes(); return l.find(m => m.id === UI.duel.foe) || l[0] || null; };
function duView() { if (!duFight() || !myTurn() || UI.duel.off || ROOM.combat.oa || ROOM.combat.warn || myChar().hp <= 0 || (BattleMap.mode && !DU.send) || !duFoe()) return false; const s = sideAsk(); return !(s && UI.side === s.id); }
const duMenuOn = () => DU.on && !ROOM.watch && duView();
const duBack = (end) => end && UI.duel.off && duFight() && myChar().hp > 0 && duFoe() ? '<button class="btn btn-lg btn-me" data-do="duel">กลับจอสู้</button>' : '';
const duReach = (f, w) => { const T = ROOM.map.tokens, a = T[duId()], b = T['m:' + f.id]; return BattleMap.stepTo('m:' + f.id, w.range) || (w.range > 10 && a && b && Grid.dist(a, b) * 5 <= w.range * 3 ? { here: true } : null); };
// เรียกก่อนวาดทุกครั้ง: ขึ้นเทิร์นใหม่ให้กลับมาจอสู้เอง และเก็บ HP ที่กำลังโชว์ไว้จนกว่าภาพตีจะจบ
function duSync() {
  const f = duFight(), t = f ? `${ROOM.combat.round}:${ROOM.combat.turn}` : '', idle = !BattleMap.busy() && !DU.play;
  if (t !== DU.turn) { DU.turn = t; UI.duel.off = false; UI.duel.tab = ''; }
  if (f && !DU.at) { const p = ROOM.map.tokens[duId()]; DU.at = { x: p.x + .5, y: p.y + .5 }; }
  if (!f && !DU.play) { DU.at = null; UI.duel.foe = ''; }
  DU.on = !!DU.play || (duView() && (DU.on || idle)); if (DU.on && !DU.play) UI.duel.foe = duFoe()?.id || '';
  if (idle) { DU.hp = {}; for (const p of ROOM.party || []) DU.hp['p:' + p.key] = p.char?.hp; DU.mon = {}; for (const m of ROOM.monsters || []) { DU.hp[m.id] = { hp: m.hp, cond: m.cond }; DU.mon['m:' + m.id] = m; } }
}
const duSettle = () => { if (!ROOM || DU.play) return; const was = !!$('#board .du-cmd'); duSync(); if (was !== duMenuOn() && !UI.try) draw(true); else drawDuel(); };

// ---------- วาดเวที
const DU_TONES = ['#b5533c', '#7d63a8', '#5f8d45', '#b07a35', '#4c82a3', '#a34a72'], duTone = (n) => DU_TONES[[...String(n)].reduce((a, c) => (a * 31 + c.codePointAt(0)) >>> 0, 7) % DU_TONES.length];
const duLay = (el, c) => { el.width = c.width; el.height = c.height; el.getContext('2d').drawImage(c, 0, 0); };
// มีรูปใช้รูปนั้น (รูปที่ผู้เล่นใส่เองก็ได้) ไม่มีรูปก็ปั้นจากไอคอนของมัน
function duPic(side, id, H) {
  const el = $(`#duel .du-pic.${side} canvas`), i = BattleMap.info(id); if (!i) return;
  const pic = i.look?.img || i.portrait, flip = !!i.look?.flip, name = iconName(duMon(id)?.icon), key = [id, pic || name, flip, H].join('|'); if (el.dataset.k === key) return; el.dataset.k = key;
  const put = (c) => { if (el.dataset.k !== key) return; duLay(el, c); el.style.setProperty('--h', (c.height > H * 1.5 ? H : c.height) / DU_ROWS); };
  const icon = () => { return name && side !== 'me' ? PixelArt.carve(ICONS[name], 512, Math.round(H * .92), duTone(i.name || id), flip) : PixelArt.figure(H, side === 'me' ? tintOf(id.slice(2))[1] : duTone(i.name || id), flip); };
  (pic ? PixelArt.sprite(img(pic), H, flip).catch(icon) : icon()).then(put).catch(e => console.error(e));
}
function duScene() {
  const bg = $('#duel .du-bg'), M = ROOM?.map; if (!bg || !DU.on || !M) return; const at = DU.at || { x: M.w / 2, y: M.h / 2 }, key = [M.id, M.bg, M.theme, M.light, at.x, at.y].join('|'); if (bg.dataset.k === key) return; bg.dataset.k = key;
  PixelArt.scene({ theme: M.theme, dark: M.light === 'dark', bg: M.bg ? img(M.bg) : '', cols: M.w, x: at.x, y: at.y }).then(({ c, tone }) => { if (bg.dataset.k !== key) return; duLay(bg, c); duLay($('#duel .du-pad.foe'), PixelArt.disc(tone, 58, 10)); duLay($('#duel .du-pad.me'), PixelArt.disc(tone, 74, 14)); }).catch(e => console.error(e));
}
function drawDuel() {
  const r = $('#scr-room'), el = $('#duel'); if (!el) return; const was = !el.classList.contains('hidden');
  r.classList.toggle('dueling', DU.on); r.classList.toggle('du-menu', !!$('#board .du-cmd')); el.classList.toggle('hidden', !DU.on); if (!DU.on) return;
  if (!el.firstChild) { el.innerHTML = DU_DOM; for (const e of ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'touchstart', 'touchmove']) el.addEventListener(e, x => x.stopPropagation(), { passive: true }); }
  const who = DU.play?.who || myKey(), own = who === myKey(), c = duPal(who), f = DU.play?.foe || duFoe(); if (!c || !f) return;
  const q = (s) => $(s, el), put = (s, t) => { const n = q(s); if (n.textContent !== String(t)) n.textContent = t; }, to = (s, v) => { const i = q(s); i.style.width = `${Math.round(Math.max(0, Math.min(1, v || 0)) * 100)}%`; i.className = v > .5 ? '' : v > .25 ? 'mid' : 'low'; };
  const hp = DU.hp['p:' + who] ?? c.hp, now = DU.hp[f.id] || f, sure = now.hp != null && f.maxHp > 0, rest = duFoes().filter(m => m.id !== f.id).length, size = ROOM.map?.tokens?.['m:' + f.id]?.size || f.size || 1;
  put('.du-box.foe .n', f.name); put('.du-box.foe .q', sure ? `${now.hp}/${f.maxHp}` : now.cond || ''); put('.du-box.foe .m', rest ? `อีก ${rest} ตัวรออยู่` : ''); q('.du-box.foe').classList.toggle('step', !sure); to('.du-box.foe i', sure ? now.hp / f.maxHp : DU_STEP[now.cond] ?? 1);
  put('.du-box.me .n', c.name); put('.du-box.me .q', `${hp}/${c.maxHp}`); to('.du-box.me i', hp / c.maxHp); q('.du-box.me').classList.toggle('pal', !own); if (own) { put('.du-box.me .sv', `${c.sp}/${c.maxSp}`); q('.du-box.me .s i').style.width = `${c.maxSp ? Math.round(c.sp / c.maxSp * 100) : 0}%`; }
  put('.du-cap', DU.cap); q('.du-cap').classList.toggle('hidden', !DU.cap); el.setAttribute('aria-label', `${c.name} สู้กับ ${f.name}`);
  duPic('me', 'p:' + who, 98); duPic('foe', 'm:' + f.id, size > 2 ? 86 : size > 1 ? 78 : 66); duScene(); DuFx.setAura('me', c.statuses); DuFx.setAura('foe', (duMon('m:' + f.id) || f).statuses);
  if (!was && duSlow()) { el.classList.remove('enter'); void el.offsetWidth; el.classList.add('enter'); }
}

// ---------- เมนูในเทิร์นของเรา
function duelMenu(c, extra, side, wait) {
  const f = duFoe(), w = weaponOf(c), used = spent(), t = UI.duel.tab, all = duFoes(), go = ROOM.casual || used ? { here: true } : duReach(f, w), left = ROOM.casual ? 0 : BattleMap.moveLeft() * 5;
  const btn = (k, attr, icon, n, s) => `<button class="du-btn ${k}" ${attr}>${icon ? ic(icon) : ''}<span><b>${n}</b>${s ? `<small>${h(s)}</small>` : ''}</span></button>`, head = (s, r) => `<div class="du-top"><button class="btn" data-do="duTab:">กลับ</button><b>${h(s)}</b>${r ? `<span class="du-r">${h(r)}</span>` : ''}</div>`;
  const team = (ROOM.party || []).filter(p => p.char && p.here !== false && p.key !== myKey()).slice(0, 5), use = c.inventory.filter(i => i.type === 'consumable'), odd = c.inventory.filter(i => i.type !== 'consumable').slice(0, 24);
  const st = c.statuses || [], down = st.some(s => /Prone/.test(s)), rest = st.filter(s => !/Prone/.test(s)).map(s => s.replace(/\s*\([^)]*\)/, ''));
  const ill = st.length ? `<p class="du-st">${down ? 'ล้มอยู่ ตีพลาดง่ายขึ้น กด “ท่า” แล้วเลือก “ลุกขึ้น”' : ''}${down && rest.length ? '<br>' : ''}${rest.length ? `ติดสถานะ ${h(rest.join(', '))}` : ''}</p>` : '';
  const say = `<div class="du-say"><p><b>${h(c.name)}</b> ${wait ? '' : used ? 'ตีไปแล้ว ทำอะไรต่อดี' : 'จะทำอะไรดี'}</p>${wait ? `<div class="du-wait">${wait}</div>` : ill}${extra || ''}${all.length > 1 ? `<div class="du-foes" role="group" aria-label="เลือกว่าจะสู้กับตัวไหน"><small>สู้กับ</small>${all.slice(0, 6).map(m => `<button data-do="duFoe:${h(m.id)}" aria-pressed="${m.id === f.id}" title="${h(m.name)}" aria-label="${h(m.name)}">${mface(m)}</button>`).join('')}</div>` : ''}${team.length ? `<div class="du-team"><small>เพื่อน</small>${team.map(p => `<span class="t" title="${h(p.char.name)}">${face(p)}<span class="mb"><i style="width:${Math.round(Math.max(0, p.char.hp) / p.char.maxHp * 100)}%"></i></span></span>`).join('')}</div>` : ''}${side ? '<button class="btn" data-do="sideopen">ทางอื่นนอกจากฟัน</button>' : ''}</div>`;
  let body;
  if (t === 'skill') body = `<div class="du-list">${head(`ท่าพิเศษ ใช้กับ ${f.name}`, `SP ${c.sp}/${c.maxSp}`)}${hand(c)}</div>`;
  else if (t === 'who') body = `<div class="du-list">${head('ใช้กับใคร')}<div class="du-who">${[{ key: myKey(), char: c }, ...team].map(p => `<button class="btn" data-do="duWho:${h(p.key)}">${face(p)}<b>${h(p.char.name)}</b></button>`).join('')}</div></div>`;
  else if (t === 'item') body = `<div class="du-list">${head('ของในกระเป๋า')}<div class="du-its">${use.map(i => `<div class="du-it"><button class="btn" data-do="duUse:${h(i.uid)}">${ic(i.icon)}<span><b>${h(i.name)}${i.qty > 1 ? ` ${i.qty} ชิ้น` : ''}</b><small>ใช้เลย: ${h(itemMeta(i))}</small></span></button><button class="btn" data-do="tryitem:${h(i.name)}">ใช้แบบอื่น</button></div>`).join('')}${odd.length ? `<p class="du-or">${byAI('ของอื่น บอกว่าจะทำอะไรกับมัน แล้ว DM ตัดสิน', 'ของอื่น บอกว่าจะทำอะไรกับมัน')}</p>` : ''}${odd.map(i => `<button class="btn" data-do="tryitem:${h(i.name)}">${ic(i.icon)}<span><b>${h(i.name)}</b><small>ใช้ทำอะไรก็ได้</small></span></button>`).join('')}${use.length + odd.length ? '' : '<p>กระเป๋าว่างอยู่</p>'}</div></div>`;
  else body = `<div class="du-btns">${btn(`hit ${used ? 'off' : ''}`, 'data-do="duHit"', w.icon, 'โจมตี', used ? 'ตีไปแล้วเทิร์นนี้' : !go ? 'ไกลไป เดินบนแมพก่อน' : go.here ? `ตีธรรมดาด้วย ${w.name} ${w.dmg}` : `เดินเข้าไปตีด้วย ${w.name}`)}${btn('skill', 'data-do="duTab:skill"', 'magic-swirl', 'ท่า', 'ท่าพิเศษ เวท สกิล')}${btn('item', 'data-do="duTab:item"', 'knapsack', 'ของ', 'ยาและของในกระเป๋า')}${btn(`free ${noAsk() ? 'off' : ''}`, 'data-do="duTry"', 'sparkles', 'ทำอะไรก็ได้', noAsk() || byAI('พิมพ์เอง แล้ว DM ตัดสิน', 'พิมพ์เอง แล้ว AI เล่าผล'))}${btn('low', 'data-do="duMap"', '', 'ดูแมพ / เดิน', left > 0 ? `เดินได้อีก ${left} ฟุต` : '')}${btn(`low end ${used ? 'go' : ''}`, 'data-act="END_TURN"', '', 'จบเทิร์น', '')}</div>`;
  return `<div class="du-cmd ${t ? 'wide' : ''}">${say}${body}</div>`;
}
Object.assign(DO, {
  duel() { UI.duel.off = false; UI.duel.tab = ''; draw(true); },
  duMap() { UI.duel.off = true; UI.duel.tab = ''; draw(true); },
  duTab(t) { UI.duel.tab = t || ''; draw(true); },
  duFoe(id) { UI.duel.foe = id; draw(true); },
  duTry() { const f = duFoe(); openTry(f ? { target: 'm:' + f.id } : {}); },
  async duUse(uid) { await act('USE', { uid }); UI.duel.tab = ''; draw(true); },
  async duWho(key) { const id = DU.pend; DU.pend = ''; UI.duel.tab = ''; if (!id) return draw(true); DU.send = true; try { await duCard.call(DO, id); if (BattleMap.mode) await BattleMap.targetToken('p:' + key); } finally { DU.send = false; draw(true); } },
  async duHit() {
    const c = myChar(), f = duFoe(); if (!c || !f || DU.busy) return; const w = weaponOf(c), toMap = (t) => { UI.duel.off = true; draw(true); if (t) toast(t); };
    if (spent()) return toast('เทิร์นนี้ตีไปแล้ว ใช้ท่าเร็ว เดิน หรือจบเทิร์นได้เลย'); DU.busy = true;
    try {
      const s = ROOM.casual ? { here: true } : duReach(f, w); if (!s) return toMap(`${f.name} อยู่ไกลเกินเดินถึงในเทิร์นนี้ เดินเข้าไปใกล้ก่อน`);
      if (!s.here && (!await act('MOVE', { x: s.x, y: s.y }) || ROOM.combat.warn || ROOM.combat.oa)) return toMap();
      if (!await act('ATK_DECLARE', { target: f.id, using: w.name })) toMap();
    } finally { DU.busy = false; }
  },
});
// ท่าที่เล็งตัวเดียวใช้กับศัตรูตรงหน้าเลย ท่ารอบตัวใช้ได้ทันที ท่าช่วยเพื่อนเลือกจากหน้า ท่าที่ต้องเลือกจุดยังเล็งบนแมพเหมือนเดิม
const duCard = DO.card;
DO.card = async (id, ...a) => {
  const f = DU.on && !DU.play && !ROOM.watch && duView() ? duFoe() : null; if (!f) return duCard.call(DO, id, ...a); DU.send = true;
  try {
    await duCard.call(DO, id, ...a); const m = BattleMap.mode, s = m?.spell; if (!m || m.k !== 'spell' || !s) return;
    if (s.shape === 'self' && (m.friendly || BattleMap.inAim)) { await BattleMap.castHere(); if (!BattleMap.mode) UI.duel.tab = ''; }
    else if (m.friendly && !s.shape) { DU.pend = id; UI.duel.tab = 'who'; BattleMap.setMode(null); }
    else if (!s.shape && !/summon|tele|step|wall|zone/.test(s.kind)) { await BattleMap.targetToken('m:' + f.id); if (!BattleMap.mode) UI.duel.tab = ''; }
  } finally { DU.send = false; draw(true); }
};

// ---------- ภาพตอนเริ่มสู้ ตอนตี และตอนโดนตี
function duNum(side, text, cls) { const n = $('#duel .du-num'); if (!n) return; n.className = `du-num ${side} ${cls}`; n.textContent = text; void n.offsetWidth; n.classList.add('go'); }
async function duIntro() {
  const f = duFight() && duFoe(); if (!f) return; const n = duFoes().length;
  DU.play = { foe: f }; DU.cap = `${f.name}${n > 1 ? ` กับพวกอีก ${n - 1}` : ''} ขวางทางอยู่!`; duSync(); drawDuel(); await duHold(1900); DU.play = null; DU.cap = ''; setTimeout(duSettle, 40);
}
const duSide = (s) => $(`#duel .du-pic.${s}`);
const duLose = (id, foe, dmg, down) => { if (foe) { const m = duMon('m:' + foe.id) || foe, was = DU.hp[foe.id]?.hp; DU.hp[foe.id] = { hp: m.hp == null ? null : Math.max(m.hp, (was ?? m.hp) - (dmg || 0)), cond: down ? 'ล้มลงแล้ว' : m.cond }; } else DU.hp[id] = Math.max(duPal(id.slice(2))?.hp ?? 0, (DU.hp[id] ?? 0) - (dmg || 0)); };
function duDone(f, gone) {
  for (const s of ['me', 'foe']) duSide(s)?.classList.remove('hop', 'cast', 'hurt', 'fall'); const n = $('#duel .du-num'), k = $('#duel .du-pic.foe canvas'); if (n) n.className = 'du-num'; if (gone && k) { k.width = 1; k.dataset.k = ''; }
  DU.play = null; DU.cap = ''; DU.last = { by: f.by, label: f.label, t: Date.now() }; setTimeout(duSettle, 40);
}
async function duStrike(f, foe, mine, who) {
  const c = duPal(who), own = who === myKey(), id = 'p:' + who, more = DU.last && DU.last.by === f.by && DU.last.label === f.label && !f.dice && Date.now() - DU.last.t < 600, A = mine ? 'me' : 'foe', B = mine ? 'foe' : 'me', an = mine ? c.name : foe.name, bn = mine ? foe.name : c.name;
  try {
    DU.play = { foe, who }; DU.cap = `${an} โจมตี ${bn}`; duSync(); drawDuel(); if (f.dice && prefs.anim) await duWait(1050);
    if (DuFx.far(f.style)) duSide(A).classList.add('cast'); else if (!more) { duSide(A).classList.add('hop'); await duWait(duSlow() ? 210 : 30); }
    await DuFx.cast(f.style || 'slash', A, B, f);
    duNum(B, f.ok ? f.dmg ? `-${f.dmg}` : 'ไม่เข้า' : 'พลาด!', f.ok ? f.crit ? 'crit' : 'hit' : 'miss'); if (f.ok) duSide(B).classList.add('hurt'); duLose(id, mine && foe, f.dmg, f.down);
    DU.cap = f.ok ? `${bn} โดน ${f.dmg || 0}${f.crit ? ' เข้าเต็ม ๆ' : ''}${f.down ? ' ล้มแล้ว!' : ''}` : `${an} พลาด`; drawDuel(); if (f.down) duSide(B).classList.add('fall'); await duHold(f.down ? 1700 : more ? 650 : mine || !own ? 1000 : 1500);
  } finally { duDone(f, f.down && mine); }
}
// เวทวงกว้าง: เห็นคนร่ายกับเป้าหมายหลัก และบอกว่าโดนอีกกี่ตัว
const duAt = (p) => { const T = ROOM.map?.tokens || {}; return Object.keys(T).find(id => { const t = T[id], s = t.size || 1; return p.x >= t.x && p.x < t.x + s && p.y >= t.y && p.y < t.y + s; }) || ''; };
async function duArea(f) {
  const hits = f.hits || [], by = f.from ? duAt(f.from) : '', mine = by[0] === 'p' && !!duPal(by.slice(2)), cast = !mine && by[0] === 'm' ? duMon(by) : null, foes = hits.map(h => ({ h, m: h.id?.[0] === 'm' && duMon(h.id) })).filter(x => x.m && !x.m.ally), pals = hits.filter(h => h.id?.[0] === 'p' && duPal(h.id.slice(2)));
  const cur = duFoe(), F = foes.find(x => cur && x.m.id === cur.id) || foes[0], M = pals.find(h => h.id === duId()) || pals[0], h = mine ? F?.h : M, foe = mine ? F?.m : cast && !cast.ally ? cast : cur, who = mine ? by.slice(2) : M?.id.slice(2); if (!h || !foe || !who) return;
  const A = mine ? 'me' : 'foe', B = mine ? 'foe' : 'me', n = (mine ? foes : pals).length - 1;
  try {
    DU.play = { foe, who }; DU.cap = `${mine ? duPal(who).name : foe.name} ปล่อยพลังวงกว้าง`; duSync(); drawDuel(); if (f.dice && prefs.anim) await duWait(1050); duSide(A).classList.add('cast'); await DuFx.cast(f.style, A, B, { ok: true, crit: true });
    for (const x of foes) duLose('', x.m, x.h.dmg, x.h.down); for (const p of pals) duLose(p.id, null, p.dmg); duNum(B, h.dmg ? `-${h.dmg}` : 'ไม่เข้า', h.dmg ? 'hit' : 'miss'); if (h.dmg) duSide(B).classList.add('hurt');
    DU.cap = `${mine ? foe.name : duPal(who).name} โดน ${h.dmg || 0}${h.down ? ' ล้มแล้ว!' : ''}${n > 0 ? ` และอีก ${n} ${mine ? 'ตัว' : 'คน'}ก็โดนด้วย` : ''}`; drawDuel(); if (h.down) duSide(B).classList.add('fall'); await duHold(1700);
  } finally { duDone(f, h.down && mine); }
}
BattleMap.hooks.covered = () => DU.on; BattleMap.hooks.idle = duSettle;
BattleMap.hooks.show = (f) => {
  if (!ROOM || isDM() || ROOM.watch === '*' || prefs.duel === false || !myChar()) return; const me = duId();
  if (f.k === 'combat') return duIntro();
  // ตีกันระหว่างคนในทีมกับศัตรูที่เห็นอยู่บนแมพเดียวกับเรา ทุกคนได้ดู ไม่ใช่แค่คนตี
  if (f.k === 'hit') {
    const T = ROOM.map?.tokens || {}, pc = (id) => id === me || id?.[0] === 'p' && T[id] && ROOM.combat?.active && duPal(id.slice(2)) ? id.slice(2) : '', mine = !!pc(f.by), who = pc(mine ? f.by : f.id), id = mine ? f.id : f.by, foe = who && id?.[0] === 'm' && duMon(id);
    if (foe && !foe.ally) return duStrike(f, foe, mine, who);
  }
  if (f.k === 'aoe' && ROOM.combat?.active && f.style !== 'heal') return duArea(f);
  if (f.k === 'heal' && DU.on && f.id?.[0] === 'p' && duPal(f.id.slice(2))) {
    const who = f.id.slice(2), foe = duFoe(); if (who !== myKey()) { if (!foe) return; DU.play = { foe, who }; } DU.hp[f.id] = duPal(who).hp; drawDuel(); DuFx.cast('heal', 'me', 'me', { ok: true }); duNum('me', `+${f.amount}`, 'heal');
    return duHold(900).then(() => { const n = $('#duel .du-num'); if (n) n.className = 'du-num'; if (who !== myKey()) { DU.play = null; setTimeout(duSettle, 40); } });
  }
};
