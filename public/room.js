/* =====================================================================
   โต๊ะเล่น: แถบบน แผงข้าง บันทึก ร้านค้า ลูกเต๋า และการแยกหน้าจอ DM / ผู้เล่น
   ===================================================================== */
async function joinRoom(code, silent) {
  audio(); const r = await api('joinRoom', { code, lite: true });
  if (r.error) { if (!silent) toast(r.error, 'bad'); store.del('dnd.room'); currentRoomCode = null; if (silent) goHome(); return; }
  currentRoomCode = r.code; store.set('dnd.room', r.code); show('scr-room'); if (UI.mode === 'studio' && UI.st?.scene) api('editScene', { id: UI.st.scene }); else if (UI.mode === 'play' && UI.look) api('editScene', { id: UI.look });
}
async function startWatch() {       // หน้าต่างดูจอผู้เล่น (DM เท่านั้น อ่านอย่างเดียว)
  currentRoomCode = WATCH.code.toUpperCase(); show('scr-room'); const r = await api('watch', { ...WATCH, lite: true });
  if (r.error) { show('scr-auth'); $('.auth-box').innerHTML = `<p>${h(r.error)}</p><p class="hint">หน้านี้ใช้ได้เฉพาะ DM ของห้อง</p>`; }
}
// รายการท่า มอนสเตอร์ และเรื่อง ส่งมาก้อนเดียวตอนเข้าห้อง หลังจากนั้นเซิร์ฟเวอร์บอกแค่ว่าเหมือนเดิม
let LIBC = {}, HOLD = 0;
socket.on('room', v => {
  if (v.lib === 'same') Object.assign(v, LIBC); else LIBC = { spells: v.spells, bestiary: v.bestiary, tales: v.tales };
  if (v.code !== currentRoomCode) return; const first = !ROOM || ROOM.code !== v.code, was = ROOM; ROOM = v; if (LANG === 'en') langNames(v);
  if (first) { UI.tab = v.isDM && !v.watch ? 'tale' : 'log'; feedIds.clear(); $('#feed').innerHTML = ''; }
  if (v.isDM && !v.watch && UI.mode === 'play') UI.look = v.map.id === v.map.liveId ? null : v.map.id;
  v.hasDice = (v.fx || []).some(f => f.dice); BattleMap.update();
  // เต๋ายังกลิ้งอยู่: รอให้หยุดก่อนค่อยเผยผล ทุกจอลุ้นพร้อมกัน
  const show = () => { if (!first) notice(was, v); if (ROOM === v) { draw(); if (modalLive) modalLive(); } }, left = first ? 0 : Math.max(prefs.anim && v.hasDice ? 1050 : 0, HOLD - Date.now()); left > 0 ? setTimeout(show, left) : show();
});
socket.on('rolled', e => { if (e && ROOM) showRoll(e); });
socket.on('kicked', () => { toast('DM เชิญคุณออกจากห้อง', 'bad'); goHome(); });
socket.on('roomClosed', () => { toast('DM ปิดห้องแล้ว', 'bad'); goHome(); });
function resetRoomUi() { Talk.reset(); Object.assign(UI, { mode: 'play', look: null, go: null, tab: 'log', panel: null, sel: null, try: null, menu: false, tray: false, peek: null, shop: false, lib: null, st: null, rule: null, duel: { off: false, foe: '', tab: '' } }); BattleMap.edit = false; }

const isDM = () => !!ROOM?.isDM, myChar = () => ROOM?.party.find(p => p.key === myKey())?.char;
const curOrder = () => { const c = ROOM.combat; return c.active ? c.order[c.turn] || null : null; };
const curToken = () => { const o = curOrder(); return o ? (o.type === 'player' ? 'p:' : 'm:') + o.id : null; };
const myTurn = () => curToken() === 'p:' + myKey();
const byId = (id) => !id ? null : id[0] === 'p' ? ROOM.party.find(p => 'p:' + p.key === id) : ROOM.monsters.find(m => 'm:' + m.id === id);
const nameOf = (id) => { const x = byId(id); return x ? x.char?.name || x.name : ''; };
const chance = (dc, bonus, mode) => DiceMath.pct(DiceMath.hitChance(+dc || 1, bonus || 0, mode || 'NORMAL'));
const condList = () => G.CONDITIONS.concat('เชื่องช้า (Slowed)', 'โล่เวท (Shielded)');

// แจ้งเตือนเฉพาะเรื่องที่ต้องทำอะไรต่อ
function notice(a, b) {
  const n = (x, k) => (x[k] || []).length, me = myKey();
  for (const p of b.party) { const q = a.party.find(x => x.key === p.key); if (!q || (p.here === false && p.key !== me)) continue; if (q.char.hp > 0 && p.char.hp <= 0) BattleMap.banner(p.key === me ? 'คุณล้มแล้ว!' : `${p.char.name} ล้มแล้ว!`, 'bad'); else if (q.char.hp <= 0 && p.char.hp > 0) BattleMap.banner(p.key === me ? 'คุณลุกขึ้นได้แล้ว!' : `${p.char.name} ลุกขึ้นแล้ว!`, 'good'); }
  if (!b.isDM && !UI.shop) { const x = a.party.find(p => p.key === me)?.char, y = b.party.find(p => p.key === me)?.char, sum = (c) => (c.inventory || []).reduce((m, i) => m.set(i.name, (m.get(i.name) || 0) + (i.qty || 1)), new Map()); if (x && y) { const o = sum(x), got = [...sum(y)].filter(([k, v]) => v > (o.get(k) || 0)).map(([k]) => k), g = y.gold - x.gold; if (g > 0) got.push(`${g} G`); if (got.length) BattleMap.banner(`ได้ ${got.length > 3 ? `${got.slice(0, 2).join(', ')} และอีก ${got.length - 2} อย่าง` : got.join(', ')}!`, 'gold'); } }
  Talk.notice(a, b);
  if (b.isDM) { const open = (x) => (x.asks || []).filter(q => q.stage === 'ask').length; if (open(b) > open(a)) { const q = b.asks.filter(q => q.stage === 'ask').at(-1); toast(`${q.name}: ${q.text}`, 'gold'); if (UI.mode === 'play' && !UI.panel) UI.panel = null; } if (n(b, 'wishes') > n(a, 'wishes')) toast('มีผู้เล่นคิดท่าใหม่ส่งมาให้ดู', 'gold'); return; }
  if (b.shopOpen && !a.shopOpen) UI.shop = true; if (!b.shopOpen && UI.shop) { UI.shop = false; toast('DM ปิดร้านค้าแล้ว'); }
}

// ชื่อที่คนในโต๊ะตั้งเอง ภาษาอังกฤษก็คงไว้ตามที่พิมพ์
const langNames = v => { const cs = v.party.map(c => c.char).filter(Boolean), own = cs.flatMap(c => [...(c.inventory || []), ...(c.skills || []), c.ultimate]);
  TR.raw([v.name, v.shopName, v.map?.name, ...v.party.map(c => c.username), ...[...cs, ...own, ...v.monsters, ...(v.map?.props || []), ...(v.shop || []), ...(v.bestiary || [])].map(x => x?.name)]); };

// ------------------------------------------------------------------ วาดทั้งหน้า
function draw(force) {
  if (!ROOM) return; const r = $('#scr-room'), dm = isDM();
  r.dataset.role = ROOM.watch === '*' ? 'table' : dm ? 'dm' : 'player'; r.dataset.mode = dm ? UI.mode : 'play'; r.classList.toggle('no-rail', !UI.rail); r.classList.toggle('peeking', dm && !!UI.peek && UI.mode === 'play');
  document.documentElement.dataset.table = dm ? UI.mode === 'play' ? 'dm' : 'edit' : 'player'; if (!dm && myChar()) r.style.cssText = tintCss(myKey()); else r.style.cssText = '';
  duSync(); drawBar(force); drawStage(force); drawRail(force); drawBoard(force); drawShop(force); drawTray(force); drawPeek(); renderFeed(); drawDuel(); const oq = ROOM.combat.oa; if (oq?.mine && UI.oaAt !== oq.id) { UI.oaAt = oq.id; if (!isDM()) { UI.menu = false; closeModal(); Talk.close(true); } navigator.vibrate?.(80); toast('จังหวะตีฉวยโอกาส! เลือกว่าจะตีไหม', 'gold'); } Talk.draw(force);
  if (dm && UI.mode === 'studio') drawStudio(force); if (dm && UI.mode === 'library') drawLibrary(force);
}
function drawBar(force) {
  const c = ROOM.combat, dm = isDM(), cur = curToken(), w = ROOM.watch;
  if (!$('#btn-menu').firstChild) { $('#btn-menu').innerHTML = ui('menu'); $('#form-chat button').innerHTML = ui('send'); }
  $('#room-name').textContent = w ? (w === '*' ? 'จอรวมของห้อง' : `จอของ ${myChar()?.name || ''}`) : ROOM.name; $('#map-name').textContent = ROOM.map.name + (ROOM.map.light === 'dark' ? ' (มืด)' : '');
  paint($('#mode-tabs'), dm ? [['play', 'swords', 'คุมเกม', 'ผู้เล่นเห็นสิ่งที่ทำตรงนี้'], ['studio', 'pencil', 'แก้แมพ', 'วาด ตกแต่ง และเตรียมแมพ'], ['library', 'book-open', 'คลัง', 'ตัวละคร ท่า และของที่เก็บไว้ใช้']].map(([k, i, t, d]) => `<button class="${UI.mode === k ? 'active' : ''}" data-do="mode:${k}" title="${d}" aria-pressed="${UI.mode === k}">${ui(i)}<span>${t}</span>${k === 'library' && ROOM.wishes?.length ? `<i class="dot">${ROOM.wishes.length}</i>` : ''}</button>`).join('') : '');
  paint($('#turn-order'), c.active && UI.mode === 'play' ? `<span class="round">รอบ ${c.round}</span>` + c.order.map((o, i) => { const id = (o.type === 'player' ? 'p:' : 'm:') + o.id, x = byId(id), on = i === c.turn; return `<button class="turn ${on ? 'on' : ''} ${o.down ? 'down' : ''}" data-do="focus:${h(id)}" title="${h(o.name)} ลำดับ ${o.init}">${x ? (o.type === 'player' ? face(x) : mface(x)) : ''}${on ? `<b>${h(o.name)}</b>` : ''}</button>`; }).join('') : '');
  { const o = $('#turn-order'), on = o.querySelector('.on'), k = `${c.round}:${c.turn}`; if (on && o.dataset.k !== k) { o.dataset.k = k; o.scrollLeft = on.offsetLeft - o.offsetLeft - (o.clientWidth - on.offsetWidth) / 2; } }
  Talk.topBtn($('#btn-talk'));
  const s = $('#btn-shop'), hg = dm ? (ROOM.haggles || []).filter(x => x.stage === 'pending').length : 0; s.classList.toggle('hidden', !!w || (dm ? !hg : !ROOM.shopOpen)); s.innerHTML = ui('store') + `<span>${dm ? `ขอต่อราคา ${hg}` : 'เข้าร้าน'}</span>`; s.dataset.do = 'shop';
  const pk = $('#btn-peek'); pk.classList.toggle('hidden', !dm || UI.mode !== 'play'); pk.classList.toggle('active', !!UI.peek); pk.innerHTML = ui('eye') + '<span>จอผู้เล่น</span>'; pk.dataset.do = 'peek';
  // มือถือ: ปุ่มมีชื่อบอกว่าเปิดอะไร
  const rl = $('#btn-rail'), mob = tiny(); rl.className = mob ? 'btn' : 'btn-ic'; rl.innerHTML = mob ? UI.rail ? `${ui('x')}<span>ปิด</span>` : dm ? `${ui('book-open')}<span>เรื่อง</span>` : `${ui('backpack')}<span>กระเป๋า</span>` : ui(UI.rail ? 'chevron-right' : 'chevron-left'); if (mob && !dm) { delete rl.dataset.set; rl.dataset.do = 'mybag'; } else { delete rl.dataset.do; rl.dataset.set = `rail=${!UI.rail}`; } rl.classList.toggle('hidden', UI.mode !== 'play' || w === '*');
  $('#btn-menu').classList.toggle('hidden', !!w); $('#btn-menu').setAttribute('aria-expanded', !!UI.menu); const m = $('#menu'); m.classList.toggle('hidden', !UI.menu);
  if (UI.menu) paint(m, `<div class="menu-code"><small>รหัสห้องนี้</small><button data-do="copycode"><b class="code">${h(ROOM.code)}</b>${ui('copy')}</button></div><button data-do="invite">${ui('send')}ชวนเพื่อน</button>${dm || w || !myChar() ? '' : `<button data-do="look:p:${h(myKey())}">${ui('image-up')}ตัวละครของเรา</button><button data-do="talklist">${ui('message-circle')}คุยกับใคร</button><button data-do="notes">${ui('book-open')}สมุดจด</button>`}${ME?.guest ? `<button data-do="claim">${ui('key')}ตั้งรหัสผ่านไว้เล่นเครื่องอื่น</button>` : ''}
    <button data-do="pref:sound">${ui(prefs.sound ? 'volume-2' : 'volume-x')}${prefs.sound ? 'ปิดเสียง' : 'เปิดเสียง'}</button><button data-do="pref:anim">${ui('dices')}${prefs.anim ? 'ปิดภาพลูกเต๋ากลิ้ง' : 'เปิดภาพลูกเต๋ากลิ้ง'}</button><button data-do="pref:fx">${ui('wand-sparkles')}${calmNow() ? 'เปิดเอฟเฟกต์เต็ม' : 'ลดเอฟเฟกต์และภาพไหว'}</button>${isDM() || !myChar() ? '' : `<button data-do="pref:duel">${ui('swords')}${prefs.duel ? 'สู้บนแมพอย่างเดียว' : 'เปิดจอสู้แบบประจันหน้า'}</button>`}<button data-do="pref:dim">${ui(prefs.dim ? 'sun' : 'moon')}${prefs.dim ? 'เปิดไฟห้อง' : 'หรี่ไฟห้อง'}</button>
    ${w || (!dm && !tiny()) ? '' : `<button data-do="tray">${ui('dices')}ถาดลูกเต๋า</button>`}<button data-do="keys">${ui('circle-question-mark')}ปุ่มลัด</button>${dm ? `<button data-do="roomset">${ui('pencil')}กติกาและชื่อห้อง</button>` : ''}${AI().on && AI().boss ? `<button data-do="aiset">${ui('book-open')}เปลี่ยนเรื่องที่เล่า</button>` : ''}${dm || AI().host === myKey() ? `<button data-do="closeroom">${ui('trash')}ปิดห้องถาวร</button>` : ''}<button data-do="leave">${ui('log-out')}ออกจากห้อง</button>`, force);
}
const inviteBase = () => NET.state === 'on' && NET.url ? NET.url : /^(localhost|127\.|\[::1\])/.test(location.hostname) && ROOM.lan ? ROOM.lan : location.origin;
function shareLink(title, u, note) { openModal(`<h2>${title}</h2><div class="share"><input readonly value="${h(u)}" onfocus="this.select()" aria-label="ลิงก์"><button class="btn btn-main" data-do="copy:${h(u)}">${ui('copy')}คัดลอก</button></div><p class="hint">${note}</p>`); }
document.addEventListener('click', e => { if (UI.menu && !e.target.closest('#menu,#btn-menu')) { UI.menu = false; draw(); } });
$('#btn-menu').onclick = () => { UI.menu = !UI.menu; draw(); };
Object.assign(DO, {
  mode(k, id) { if (UI.mode === k) return; if (k === 'studio') UI.st = { ...(UI.st || {}), scene: typeof id === 'string' ? id : ROOM.map.id }; UI.mode = k; BattleMap.touch = null; UI.panel = null; UI.peek = null; BattleMap.clearMulti(); BattleMap.edit = k === 'studio'; if (k === 'studio') openStudio(); else api('editScene', { id: UI.look || null }); draw(); requestAnimationFrame(() => BattleMap.fit()); if (k !== 'studio') setTimeout(() => BattleMap.center(), 60); },
  focus(id) { const pal = id[0] === 'p' && !ROOM.map.tokens[id] && byId(id); if (pal?.place) toast(`${pal.char.name} อยู่ที่ ${pal.place}`); else BattleMap.center(id); if (isDM()) { UI.sel = id; UI.tab = 'table'; UI.rail = true; BattleMap.pick(id); draw(); } else if (id[0] === 'p') DO.hero(id.slice(2)); },
  hero(k) { const p = ROOM.party.find(x => x.key === k); if (p) openModal(p.char.peek ? friendBoard(p.char, { key: k }) : heroBoard(p.char, { key: k, full: true })); },
  copycode() { navigator.clipboard?.writeText(ROOM.code).then(() => toast('คัดลอกรหัสแล้ว ส่งให้เพื่อนได้เลย', 'good'), () => toast('รหัสห้องคือ ' + ROOM.code)); },
  // บ้านเดียวกันใช้ลิงก์ Wi-Fi ส่วนเพื่อนที่อยู่ที่อื่น DM กดเปิดทางอินเทอร์เน็ตได้จากตรงนี้เลย
  async invite() { UI.menu = false; draw(); store.set('dnd.guide.invite.' + ROOM.code, true); draw(true); const u = `${inviteBase()}/?join=${ROOM.code}`; let ok = false; try { await navigator.clipboard.writeText(u); ok = true; } catch { } if (ok) toast('คัดลอกลิงก์แล้ว วางส่งให้เพื่อนได้เลย', 'good'); if (!isDM() || !HOST) return ok ? 0 : shareLink('ชวนเพื่อนเข้าห้อง', u, 'เพื่อนกดลิงก์ เลือกตัว แล้วเข้าเล่นได้เลย ไม่ต้องสมัคร'); const r = await api('tunnel', {}); if (r.net) NET = r.net; openModal('<div id="inv"></div>', null, 'invite-box'); DO.netui(); },
  netui() {
    const el = $('#inv'); if (!el || $('#inv-pw') && document.activeElement?.closest('#inv')) return; const n = NET, code = `/?join=${ROOM.code}`, home = (ROOM.lan || location.origin) + code;
    const share = (u) => `<div class="share"><input readonly value="${h(u)}" onfocus="this.select()" aria-label="ลิงก์ชวน"><button class="btn btn-main" data-do="copy:${h(u)}">${ui('copy')}คัดลอก</button></div>`;
    el.innerHTML = `<h2>ชวนเพื่อนเข้าห้อง</h2><p>ส่งลิงก์นี้ให้เพื่อน กดแล้วเลือกตัวเข้าเล่นได้เลย ไม่ต้องสมัคร</p>
      <section>${share(home)}<p class="hint">ใช้ได้กับทุกเครื่องที่ต่อ Wi-Fi เดียวกันกับเครื่องนี้</p></section>
      <details ${n.state !== 'off' || n.error || UI.netOpen ? 'open' : ''}><summary>เพื่อนอยู่ที่อื่น ไม่ได้ใช้ Wi-Fi เดียวกัน</summary>${n.state === 'on' ? `${share(n.url + code)}<p class="hint">เปิดอยู่ ผ่านบริการฟรี ${h(n.via)} ลิงก์นี้ใช้ได้จนกว่าจะปิดเกม เปิดใหม่ครั้งหน้าลิงก์จะเปลี่ยน</p><button class="btn" data-do="net:stop">ปิดทางอินเทอร์เน็ต</button>`
        : n.state === 'starting' ? '<p class="wait">กำลังเปิดทางอินเทอร์เน็ต ใช้เวลาไม่กี่วินาที</p><button class="btn" data-do="net:stop">ยกเลิก</button>'
        : `${n.weak ? `<form id="inv-pw" class="share"><input name="password" type="password" minlength="8" required autocomplete="new-password" placeholder="ตั้งรหัสผ่าน DM ก่อน อย่างน้อย 8 ตัว" aria-label="รหัสผ่านใหม่ของ DM"><button class="btn btn-main">ตั้งแล้วเปิดเลย</button></form><p class="hint">ตอนนี้บัญชี DM ยังใช้รหัสที่มากับเกม ใครก็เดาได้ จึงต้องเปลี่ยนก่อนเปิดออกอินเทอร์เน็ต เครื่องนี้ยังเข้าได้โดยไม่ต้องใส่รหัส</p>` : `<button class="btn btn-main" data-do="net:start">${ui('globe')}เปิดให้เข้าจากอินเทอร์เน็ต</button>`}${n.error ? `<p class="note bad">${h(n.error)}</p>` : ''}<p class="hint">ข้อมูลของห้องจะวิ่งผ่านบริการฟรีของคนอื่น (localhost.run หรือ pinggy.io) เปิดเฉพาะตอนเล่นแล้วปิดเมื่อเลิก</p>`}</details>`;
    const f = $('#inv-pw'); if (f) f.onsubmit = async e => { e.preventDefault(); const r = await api('setPassword', { password: f.password.value }); if (r.error) return toast(r.error, 'bad'); toast('ตั้งรหัส DM ใหม่แล้ว จำไว้ใช้ตอนเข้าจากเครื่องอื่น', 'good'); f.remove(); DO.net('start'); };
  },
  async net(op) { const r = await api('tunnel', { op }); if (r.error) return toast(r.error === 'WEAK_PASSWORD' ? 'ตั้งรหัสผ่าน DM ใหม่ก่อน' : r.error, 'bad'); NET = r.net; DO.netui(); },
  copy(u) { const ok = () => toast('คัดลอกลิงก์แล้ว ส่งให้เพื่อนได้เลย', 'good'), no = () => { const i = document.querySelector('.share input'); i?.select(); try { document.execCommand('copy') ? ok() : 0; } catch { } }; navigator.clipboard?.writeText ? navigator.clipboard.writeText(u).then(ok, no) : no(); },
  casual(v) { const on = v === '1'; if (on === !!ROOM.casual) return; act('SET_OPT', { k: 'casual', v: on }, on ? 'โหมดสบาย ๆ: เดินและวางตรงไหนก็ได้ ไม่นับระยะ' : 'โหมดจริงจัง: เดินตามช่อง นับระยะ กำบัง และการโจมตีฉวยโอกาส'); },
  pref(k) { prefs[k] = k === 'fx' ? calmNow() : !prefs[k]; store.set('dnd.' + k, prefs[k]); if (k === 'fx') { applyCalm(); $('#calm-ask')?.remove(); } applyDim(); draw(); },
  async leave() { await api('leaveRoom'); goHome(); },
  async closeroom() { if (confirm('ปิดห้องนี้ถาวร? แมพและบันทึกในห้องจะหายไป ส่วนตัวละครของผู้เล่นยังอยู่') && await call('closeRoom')) goHome(); },
  keys() { UI.menu = false; draw(); openModal(`<h2>ปุ่มลัด</h2><dl class="facts long"><div><dt>คลิก หรือลากตัวเอง</dt><dd>เดินไปตรงนั้น</dd></div><div><dt>ลูกศร หรือ W A S D</dt><dd>เดินทีละก้าว (Q E Z X เดินเฉียง)</dd></div><div><dt>ลากรูปจากเครื่องมาวาง</dt><dd>${isDM() ? 'วางบนตัวละครเพื่อเปลี่ยนรูป วางบนที่ว่างเพื่อใช้เป็นแมพ' : 'เปลี่ยนรูปตัวละครของคุณ'} กด Ctrl V ก็ได้</dd></div>${isDM() ? '<div><dt>Ctrl Z</dt><dd>ย้อนสิ่งที่เพิ่งทำ (Ctrl Y ทำซ้ำ)</dd></div>' : ''}<div><dt>นิ้วกดค้างบนมือถือ</dt><dd>ชี้จุดให้ทุกคนเห็น</dd></div><div><dt>ลากพื้นที่ว่าง</dt><dd>เลื่อนแมพ</dd></div><div><dt>ล้อเมาส์</dt><dd>ซูม</dd></div><div><dt>คลิกขวา</dt><dd>ชี้จุดให้ทุกคนดู หรือยกเลิกการ์ดที่ถืออยู่</dd></div><div><dt>C</dt><dd>กลับไปที่ตัวเอง</dd></div><div><dt>Esc</dt><dd>ยกเลิก</dd></div>${isDM() ? '<div><dt>ลากตัวละคร</dt><dd>ย้ายไปไหนก็ได้ กด Alt ค้างเพื่อสลับระหว่างวางอิสระกับลงช่อง</dd></div><div><dt>Shift ลากคลุม หรือ Shift คลิก</dt><dd>เลือกหลายตัว แล้วลากไปพร้อมกัน</dd></div><div><dt>Ctrl Z, Ctrl Y</dt><dd>ย้อนและทำซ้ำในห้องสร้างแมพ</dd></div>' : ''}</dl>`); },
  zoom(k) { k === 'in' ? BattleMap.zoom(1.25) : k === 'out' ? BattleMap.zoom(.8) : k === 'fit' ? BattleMap.fit() : BattleMap.center(); },
  shop() { if (isDM()) { UI.panel = null; UI.mode = 'play'; return draw(); } UI.shop = !UI.shop; draw(); },
  peek() { UI.peek = UI.peek ? null : ROOM.party[0]?.key || '*'; draw(); requestAnimationFrame(() => BattleMap.center()); },
  peekas(k) { UI.peek = k; draw(); },
  peekout() { window.open(`/?room=${ROOM.code}&watch=${encodeURIComponent(UI.peek)}`, '_blank'); },
});
// DM ดูจอผู้เล่น: เปิดหน้าเว็บจริงของผู้เล่นคนนั้นในกรอบ จึงเห็นตรงกับที่เขาเห็นทุกอย่าง
function drawPeek() {
  const el = $('#peek'), on = isDM() && UI.peek && UI.mode === 'play'; el.classList.toggle('hidden', !on); if (!on) { el.innerHTML = ''; el._h = null; el._as = null; return; }
  if (UI.peek !== '*' && !ROOM.party.some(p => p.key === UI.peek)) UI.peek = '*';
  if (!el.firstChild) el.innerHTML = '<header></header><div class="peek-box"><iframe title="จอของผู้เล่น"></iframe></div>';
  paint(el.firstChild, `<div class="seg wrap">${ROOM.party.map(p => `<button class="${UI.peek === p.key ? 'active' : ''}" data-do="peekas:${h(p.key)}">${h(p.char.name)}</button>`).join('')}<button class="${UI.peek === '*' ? 'active' : ''}" data-do="peekas:*" title="จอสำหรับฉายขึ้นทีวีให้ทุกคนดู">จอรวม</button></div><button class="btn-ic" data-do="peekout" title="เปิดเป็นหน้าต่างแยก" aria-label="เปิดเป็นหน้าต่างแยก">${ui('external-link')}</button><button class="btn-ic" data-do="peek" aria-label="ปิดจอผู้เล่น">${ui('x')}</button>`);
  if (el._as !== UI.peek) { el._as = UI.peek; el.querySelector('iframe').src = `/?room=${ROOM.code}&watch=${encodeURIComponent(UI.peek)}`; }
}
new ResizeObserver(() => { const b = $('.peek-box'); if (b) b.style.setProperty('--k', b.clientWidth / 1200); }).observe($('#peek'));

const sceneOf = (id) => (ROOM.map.scenes || []).find(s => s.id === id), whoOn = (id) => (sceneOf(id)?.who || []).map(k => ROOM.party.find(p => p.key === k)).filter(Boolean), whoNames = (id) => whoOn(id).length > 1 && whoOn(id).length === ROOM.party.length ? 'ทุกคน' : whoOn(id).map(p => p.char.name).join(', ');
const fightOn = (id) => (id === ROOM.map.id ? ROOM.combat.active : (ROOM.fights || []).some(f => f.id === id));
// DM: แต่ละกลุ่มอยู่แมพไหน กดเพื่อไปดูและคุมตรงนั้น
function areaBox() {
  const M = ROOM.map, l = M.scenes.filter(s => s.id === M.id || whoOn(s.id).length); if (!ROOM.party.length) return '';
  return `<div class="areas" role="group" aria-label="ใครอยู่แมพไหน">${l.map(s => { const w = whoOn(s.id), q = (ROOM.asks || []).filter(a => a.stage === 'ask' && w.some(p => p.key === a.key)).length; return `<button class="area ${s.id === M.id ? 'on' : ''}" data-do="goview:${h(s.id)}" aria-pressed="${s.id === M.id}" title="${s.id === M.id ? 'กำลังดูแมพนี้' : 'ไปดูแมพนี้'}"><span class="area-f">${w.map(face).join('') || ui('eye')}</span><span><b>${h(s.name)}</b><small>${fightOn(s.id) ? 'กำลังสู้กัน' : s.id === M.id ? 'กำลังดู' : 'กดไปดู'}${w.length ? '' : ', ยังไม่มีใครอยู่'}</small></span>${q && s.id !== M.id ? `<i class="dot">${q}</i>` : ''}</button>`; }).join('')}<button class="area-go" data-do="panel:maps">${ui('users')}${ROOM.party.length > 1 ? 'ย้ายแมพหรือแยกกลุ่ม' : 'ย้ายแมพ'}</button></div>`;
}
DO.goview = (id) => { UI.look = id === ROOM.map.liveId ? null : id; UI.panel = null; BattleMap.touch = null; api('editScene', { id: UI.look }); if (UI.mode !== 'play') DO.mode('play'); draw(true); };
DO.sendone = (k) => { UI.go = [k]; UI.panel = 'maps'; draw(true); };
// ---- DM กำลังเล่า: ขึ้นทุกจอ และส่งเสียงจากไมค์ไปหาผู้เล่นได้ถ้าไม่ได้นั่งโต๊ะเดียวกัน
let REC = null, VOICE = null;
function drawTell() {
  const el = $('#tell'), t = ROOM.tell, dm = isDM(); if (!t) VOICE = null; el.classList.toggle('hidden', !t || (dm && UI.mode !== 'play')); if (!t) return;
  paint(el, `<span class="tell-i ${REC ? 'rec' : ''}">${ui('mic')}</span><div><b>${dm ? 'คุณกำลังเล่า' : 'DM กำลังเล่า'}</b>${t.text ? `<p>${t.name ? `${h(t.name)}: ` : ''}${h(t.text)}</p>` : ''}</div>${dm ? `<button class="btn ${REC ? 'active' : ''}" data-do="voice" title="ใช้เมื่อผู้เล่นไม่ได้อยู่ห้องเดียวกันและไม่ได้คุยผ่านโปรแกรมอื่น">${REC ? 'หยุดแล้วส่งเสียง' : 'อัดเสียงส่งให้ผู้เล่น'}</button><button class="btn btn-main" data-do="tellend">เล่าจบแล้ว</button>` : VOICE ? `<button class="btn" data-do="hear">${ui('volume-2')}ฟังเสียง DM</button>` : ''}`);
}
Object.assign(DO, {
  tellend() { if (REC) { REC._drop = true; REC.stop(); } act('TELL', { on: false }); },
  hear() { if (VOICE) new Audio(VOICE).play().catch(() => toast('เบราว์เซอร์นี้เล่นเสียงไม่ได้', 'bad')); },
  async voice() {
    if (REC) return REC.stop(); if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return toast('หน้านี้เปิดไมค์ไม่ได้ ใช้ได้เมื่อเปิดเกมผ่านลิงก์ https หรือบนเครื่องที่รันเกมเอง', 'bad');
    let mic; try { mic = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { return toast('เปิดไมค์ไม่ได้ อนุญาตให้หน้านี้ใช้ไมโครโฟนก่อน', 'bad'); }
    const type = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'].find(t => MediaRecorder.isTypeSupported(t)), r = new MediaRecorder(mic, { mimeType: type, audioBitsPerSecond: 24000 }), parts = []; let end = 0;
    r.ondataavailable = e => parts.push(e.data); r.onstop = async () => { clearTimeout(end); mic.getTracks().forEach(t => t.stop()); REC = null; if (ROOM) draw(true); if (r._drop) return; const a = await api('voice', { data: await new Blob(parts).arrayBuffer(), type }); a.error ? toast(a.error, 'bad') : toast(a.n ? `ส่งเสียงถึงผู้เล่น ${a.n} จอแล้ว` : 'ยังไม่มีผู้เล่นอยู่ในห้อง', a.n ? 'good' : 'bad'); };
    REC = r; r.start(); end = setTimeout(() => REC === r && r.stop(), 120000); draw(true);
  },
});
socket.on('voice', ({ data, type }) => { VOICE = URL.createObjectURL(new Blob([data], { type })); draw(true); if (prefs.sound) new Audio(VOICE).play().catch(() => toast('DM ส่งเสียงมา กด "ฟังเสียง DM" เพื่อเปิด', 'gold')); else toast('DM ส่งเสียงมา กด "ฟังเสียง DM" เพื่อเปิด', 'gold'); });

function drawStage(force) {
  const dm = isDM(), ev = ROOM.event; drawTell(); readEvent(ev);
  paint($('#party-chips'), dm ? `<div class="play-mode" role="group" aria-label="โหมดการเล่น"><button class="${ROOM.casual ? 'on' : ''}" data-do="casual:1" aria-pressed="${!!ROOM.casual}"><b>สบาย ๆ</b><small>เดินอิสระ</small></button><button class="${ROOM.casual ? '' : 'on'}" data-do="casual:0" aria-pressed="${!ROOM.casual}"><b>จริงจัง</b><small>เดินตามช่อง</small></button></div>${UI.mode === 'play' ? areaBox() : ''}` : ROOM.party.map(p => `<button class="chip ${p.key === myKey() ? 'me' : ''} ${p.here === false ? 'far' : ''} ${p.char.hp <= 0 ? 'down' : ''} ${p.online ? '' : 'off'}" data-do="focus:p:${h(p.key)}" style="${tintCss(p.key)}">${face(p)}<span><b>${h(p.char.name)}</b>${p.here === false && p.place ? `<small>อยู่ที่ ${h(p.place)}</small>` : bar('hp', p.char.hp, p.char.maxHp)}</span></button>`).join(''));
  const readers = ROOM.party.filter(p => p.here !== false && p.online), eb = $('#event-banner'); evk = evKey(ev);
  if (ev && UI.evK !== evk) Object.assign(UI, { evK: evk, evT: Date.now(), evM: ROOM.map.id }); else if (ev && UI.evM !== ROOM.map.id && Date.now() - UI.evT > 8000) UI.evSeen = evk;      // ย้ายไปแมพอื่นแล้ว ประกาศเดิมไม่ตามไปบัง
  eb.classList.toggle('mini', dm); eb.classList.toggle('hidden', !ev || UI.mode !== 'play' || UI.evSeen === evk || !dm && !ROOM.watch || dm && (ROOM.combat.active || readers.length > 0 && readers.every(p => ev?.seen?.[p.key]))); if (ev && dm) paint(eb, `<span>ผู้เล่นกำลังอ่าน: <b>${h(ev.name)}</b>${readers.length ? ` อ่านแล้ว ${readers.filter(p => ev.seen?.[p.key]).length} จาก ${readers.length}` : ''}</span><button class="btn" data-act="CLEAR_EVENT">เก็บ</button>`); else if (ev) paint(eb, `${ev.img ? `<img src="${img(ev.img)}" alt="" data-do="bigimg:${h(ev.img)}">` : ''}<div><b>${h(ev.name)}</b>${ev.desc ? `<p>${h(ev.desc)}</p>` : ''}${ev.after?.length ? `<h4>หลังจากนั้น</h4><ul>${ev.after.map(t => `<li>${h(t)}</li>`).join('')}</ul>` : ''}</div>`);
  paint($('#map-zoom'), [['in', 'zoom-in', 'ซูมเข้า'], ['out', 'zoom-out', 'ซูมออก'], ['fit', 'maximize', 'ดูทั้งแมพ'], ['me', 'locate', 'กลับไปที่ตัวละคร']].map(([k, i, t]) => `<button class="btn-ic" data-do="zoom:${k}" title="${t}" aria-label="${t}">${ui(i)}</button>`).join('') + (UI.mode === 'play' && !ROOM.watch ? `<button class="btn-ic ${BattleMap.mode?.k === 'ruler' ? 'active' : ''}" data-do="ruler" title="วัดระยะ" aria-label="วัดระยะ">${ui('ruler')}</button>${dm ? `<button class="btn-ic ${BattleMap.picking ? 'active' : ''}" data-do="many" title="เลือกหลายตัว (กด Shift ค้างก็ได้)" aria-label="เลือกหลายตัว">${ui('box-select')}</button>` : ''}` : ''), force);
  drawTip(force);
}
DO.bigimg = (id) => openModal(`<img class="big-img" src="${img(id)}" alt="">`); DO.ruler = () => BattleMap.setMode(BattleMap.mode?.k === 'ruler' ? null : { k: 'ruler' });
// สิ่งที่ผู้เล่นกดบนแมพ: เลือกว่าจะทำอะไรกับมัน
const USE = { prop: [['สำรวจ', n => `สำรวจ${n}`], ['ใช้', n => `ใช้${n}`], ['หยิบ', n => `หยิบ${n}`]], door: [['ขอเปิด', () => 'เปิดประตู'], ['แอบฟัง', () => 'แอบฟังหลังประตู']], open: [['ขอปิด', () => 'ปิดประตู']], locked: [['ลองพัง', () => 'พังประตูที่ล็อกอยู่'], ['สะเดาะกุญแจ', () => 'สะเดาะกุญแจประตู'], ['แอบฟัง', () => 'แอบฟังหลังประตู']], chest: [['ขอเปิด', () => 'เปิดหีบ'], ['ตรวจหากับดัก', () => 'ตรวจหากับดักที่หีบ']] };
const useKey = (u) => u.prop ? 'p' + u.prop : [u.x, u.y, u.side || ''].join(), useOf = (k) => { if (k[0] === 'p') return { prop: k.slice(1) }; const [x, y, side] = k.split(','); return { x: +x, y: +y, ...(side ? { side } : {}) }; };
function touchTip(t) {
  if (isDM()) { const p = (ROOM.map.props || []).find(q => q.id === t.u.prop); return !p ? '' : `<div class="tip-t"><b>${h(p.tx || 'ของบนแมพ')}</b>${p.note ? `<small>โน้ตลับ: ${h(p.note)}</small>` : ''}${p.ev ? `<small>${p.ev.used ? 'เกิดไปแล้ว: ' : 'จะเกิด: '}${h(Kit.evText(p.ev))}</small>` : ''}</div>${p.ev ? `<button class="tip-b" data-do="spotgo:${h(p.id)}">${ui('sparkles')}${p.ev.used ? 'ตั้งใหม่' : 'ให้เกิดเลย'}</button>` : ''}<button class="tip-b" data-do="spot:${h(p.id)}">${ui('pencil')}${p.ev ? 'แก้เรื่อง' : 'ผูกเรื่อง'}</button><button class="tip-b ${p.hide ? 'on' : ''}" data-act="MAP_PROP" data-p="${P({ ...SC(), id: p.id, hide: !p.hide })}">${ui(p.hide ? 'eye-off' : 'eye')}${p.hide ? 'ซ่อนอยู่' : 'ซ่อน'}</button><button class="tip-b ${p.can ? 'on' : ''}" data-act="MAP_PROP" data-p="${P({ ...SC(), id: p.id, use: !p.can })}" title="ผู้เล่นเห็นเครื่องหมายมือและกดขอทำอะไรกับของชิ้นนี้ได้">${ui('hand')}${p.can ? 'กดขอได้' : 'กดไม่ได้'}</button><button class="tip-b" data-do="editprop:${h(p.id)}">${ui('image-up')}แก้รูปร่าง</button><button class="tip-b" data-act="MAP_PROP_DEL" data-p="${P({ ...SC(), id: p.id })}">${ui('trash')}เอาออก</button>`; }
  return `<div class="tip-t"><b>${h(t.n)}</b>${ROOM.watch ? '' : `<small>${byAI('เลือกแล้วส่งไปขอ DM', 'อยากทำอะไรกับมัน')}</small>`}</div>${ROOM.watch ? '' : `<div class="tip-v">${USE[t.k].map(([n], i) => `<button class="btn ${i ? '' : 'btn-me'}" data-do="useverb:${i}">${n}</button>`).join('')}<button class="btn" data-do="useown">พิมพ์เอง</button>${BattleMap.canGo(t.u) ? '<button class="btn btn-quiet" data-do="usewalk">เดินไป</button>' : ''}</div>`}`;
}
Object.assign(DO, {
  useat(k) { BattleMap.touch = useOf(k); UI.try = null; draw(true); }, usewalk() { BattleMap.goTo(BattleMap.touch); BattleMap.touch = null; draw(true); },
  async useverb(i) {
    const t = BattleMap.thing(); if (!t) return; const d = { type: 'TRY', use: t.u, text: USE[t.k][+i][1](t.n), quick: true }, far = 'เดินเข้าไปใกล้ ๆ ก่อน'; let r = await api('act', d);
    if (r.error === far && BattleMap.canGo(t.u)) { BattleMap.goTo(t.u); toast('กำลังเดินไป'); for (let n = 0; n < 12 && r.error === far; n++) { await new Promise(ok => setTimeout(ok, 350)); r = await api('act', d); } }      // อยู่ไกลก็เดินไปให้เอง แล้วค่อยทำ
    if (r.error) return toast(r.error, 'bad'); BattleMap.touch = null; UI.try = null; UI.seenAsk = null; draw(true);
  },
  useown() { const t = BattleMap.thing(); if (!t) return; BattleMap.touch = null; openTry({ use: t.u, useName: t.n }); },
  editprop(id) { DO.mode('studio', ROOM.map.id); setTimeout(() => { BattleMap.prop = id; draw(true); }, 120); },
});
BattleMap.hooks.touch = (u) => { if (u && isDM()) UI.sel = null; draw(); };
// กล่องเล็กข้างตัวที่คลิก: ของที่ใช้บ่อยอยู่ตรงนี้ ไม่ต้องไปหาในแผงข้าง
function drawTip(force) {
  const el = $('#map-tip'), dm = isDM(), many = dm ? BattleMap.multi : [], id = !BattleMap.mode && !(dm && UI.mode === 'library') && BattleMap.selected, x = byId(id), pick = dm && BattleMap.picking, tc = !many.length && !pick && !BattleMap.mode && (!dm || UI.mode === 'play') && BattleMap.touch ? BattleMap.thing() : null; el.classList.toggle('hidden', !x && !many.length && !pick && !tc); el.dataset.id = many.length || pick ? '' : tc ? '@' : id || ''; if (!many.length && !pick) el.classList.remove('dock');
  if (pick && !many.length) { el.classList.add('dock'); el.style.transform = ''; return paint(el, `<span>ลากคลุมหลายตัว หรือคลิกทีละตัว</span><button class="btn-ic" data-do="manyend" aria-label="เลิกเลือก">${ui('x')}</button>`, force); }
  if (many.length) { el.classList.add('dock'); el.style.transform = ''; return paint(el, `<b>เลือกอยู่ ${many.length} ตัว</b><span>ลากตัวไหนก็ไปด้วยกันหมด</span><button class="btn" data-do="manyhide">${ui('eye-off')}ซ่อนหรือเปิดตัว</button><button class="btn" data-do="manyout">${ui('trash')}เอาออก</button><button class="btn-ic" data-do="manyend" aria-label="เลิกเลือก">${ui('x')}</button>`, force); }
  if (tc) return paint(el, touchTip(tc), force);
  if (!x) return; const foe = id[0] === 'm', c = foe ? x : x.char, own = id === 'p:' + myKey(), tk = ROOM.map.tokens[id];
  if (dm) return paint(el, `<div class="tip-hp"><b>${h(c.name)}</b>${bar('hp', c.hp, c.maxHp)}<div class="tip-n">${[-5, -1, 1, 5].map(n => `<button data-do="tiphp:${n}" aria-label="${n < 0 ? 'ลด' : 'เพิ่ม'} HP ${Math.abs(n)}">${n > 0 ? '+' : '−'}${Math.abs(n)}</button>`).join('')}</div></div><button class="tip-b" data-do="look:${h(id)}">${ui('image-up')}เปลี่ยนรูป</button>${foe ? `<button class="tip-b" data-do="dmtalk:${h(x.id)}">${ui('message-circle')}พูดเป็นตัวนี้</button><button class="tip-b ${tk?.hidden ? 'on' : ''}" data-act="TOKEN_HIDE" data-p="${P({ ...SC(), id })}">${ui(tk?.hidden ? 'eye-off' : 'eye')}${tk?.hidden ? 'ซ่อนอยู่' : 'ซ่อน'}</button><button class="tip-b" data-act="MONSTER_REMOVE" data-ask="เอา ${h(c.name)} ออกจากห้อง?" data-p="${P({ id: x.id })}">${ui('trash')}เอาออก</button>` : `<button class="tip-b" data-do="hero:${h(x.key)}">${ui('user')}ดูตัวละคร</button>`}`, force);
  if (own && !ROOM.watch) return paint(el, `<b>${h(c.name)}</b><button class="tip-b" data-do="look:${h(id)}">${ui('image-up')}เปลี่ยนรูป</button>`, force);
  paint(el, `${foe ? mface(x) : face(x)}<div><b>${h(c.name)}</b>${foe && !x.revealHp ? `<small>${h(x.cond || '')}</small>` : bar('hp', c.hp, c.maxHp)}${c.statuses?.length ? `<div class="row wrap gap4">${tags(c.statuses)}</div>` : ''}</div>${ROOM.watch || id === 'p:' + myKey() ? '' : !foe && c.hp <= 0 ? `<button class="btn btn-me" data-do="rescue:${h(x.key)}">ไปช่วย</button>` : `${foe && !x.down ? `<button class="btn btn-me" data-do="talk:${h(x.id)}">${ui('message-circle')}คุย</button>` : ''}<button class="btn" data-do="tryon:${h(id)}">${foe ? 'ทำอะไรกับตัวนี้' : 'คุยหรือทำอะไรกับคนนี้'}</button>`}`, force);
}
// กล่องตามตัวละครไปบนแมพ ไม่บังตัวและไม่หลุดจอ
BattleMap.hooks.frame = () => {
  const el = $('#map-tip'), id = el.dataset.id; if (!id || el.classList.contains('hidden')) return; const p = id === '@' ? BattleMap.touchPos() : BattleMap.tokenPos(id), out = !p || BattleMap.dragging || p.x < -20 || p.y < -20 || p.x > p.w + 20 || p.y > p.h + 20; el.style.visibility = out ? 'hidden' : ''; if (out) return;
  const w = el.offsetWidth, hh = el.offsetHeight, x = Math.max(8, Math.min(p.w - w - 8, p.x - w / 2)), below = p.y + p.r + 8, y = below + hh > p.h - 8 ? Math.max(8, p.y - p.r * 3.2 - hh) : below, t = `translate(${Math.round(x)}px,${Math.round(y)}px)`; if (el.style.transform !== t) el.style.transform = t;
};
BattleMap.hooks.multi = () => draw();
Object.assign(DO, {
  tiphp(n) { const id = BattleMap.selected; if (id) act(...(id[0] === 'p' ? ['PLAYER', { key: id.slice(2), hpDelta: +n }] : ['MONSTER', { id: id.slice(2), hpDelta: +n }])); },
  many() { BattleMap.picking = !BattleMap.picking; }, manyend() { BattleMap.clearMulti(); }, async manyhide() { for (const id of BattleMap.multi.filter(i => i[0] === 'm')) await act('TOKEN_HIDE', { ...SC(), id }); },
  async manyout() { const l = BattleMap.multi.filter(i => i[0] === 'm'); if (!l.length) return toast('เอาผู้เล่นออกจากแมพไม่ได้ ลากย้ายแทน', 'bad'); if (confirm(`เอา ${l.length} ตัวออกจากแมพ?`)) { BattleMap.clearMulti(); for (const id of l) await act('MONSTER_REMOVE', { id: id.slice(2) }); } },
});

// ------------------------------------------------------------------ แผงข้าง
const railTabs = () => isDM() ? [['tale', 'เนื้อเรื่อง'], ['table', 'ตัวละคร'], ['scene', 'ฉาก'], ['log', 'บันทึก']] : [['log', 'บันทึก'], ['me', 'ตัวฉัน'], ['bag', 'กระเป๋า'], ['cards', 'การ์ด']].concat(ROOM.tale ? [['clue', `เบาะแส${ROOM.tale.clues.length ? ` ${ROOM.tale.clues.length}` : ''}`]] : []);
function drawRail(force) {
  const list = railTabs(); if (!list.some(([k]) => k === UI.tab)) UI.tab = 'log';
  paint($('#rail-tabs'), list.map(([k, t]) => `<button class="tab ${UI.tab === k ? 'active' : ''}" role="tab" aria-selected="${UI.tab === k}" data-set="tab=${k}">${t}</button>`).join(''), force);
  const log = UI.tab === 'log'; if (log) $('#scr-room').dataset.tab = 'log'; $('#rail-log').classList.toggle('hidden', !log); $('#rail-body').classList.toggle('hidden', log); $('#form-chat').classList.toggle('hidden', !!ROOM.watch); if (log) { $('#rail-body')._h = null; return; }
  $('#scr-room').dataset.tab = UI.tab; paint($('#rail-body'), ({ tale: taleTab, clue: clueTab, me: meTab, bag: bagTab, cards: cardsTab, table: tableTab, scene: sceneTab })[UI.tab](), force);
}
function meTab() {
  const c = myChar(); if (!c) return ''; const used = Object.entries(ROOM.tint).filter(([k]) => k !== myKey()).map(([, v]) => v);
  return `${heroBoard(c, { key: myKey(), full: true, rollable: !ROOM.watch })}
    ${field('สีตัวหมาก', `<div class="tints">${TINTS.map((t, i) => `<button class="${ROOM.tint[myKey()] === i ? 'on' : ''}" style="--pc:${t[1]}" data-act="TINT" data-p="${P({ i })}" ${used.includes(i) ? 'disabled' : ''} aria-label="สี${t[0]}" title="สี${t[0]}${used.includes(i) ? ' มีคนใช้แล้ว' : ''}"></button>`).join('')}</div>`)}
    <button class="btn w100" data-do="notes">${ui('book-open')}สมุดจด</button>${ROOM.watch ? '' : `<button class="btn w100" data-do="look:p:${h(myKey())}">${ui('image-up')}แก้รูป ชื่อ และเรื่องราว</button><button class="btn btn-quiet w100" data-do="editme">แก้ค่าพลังหรือเปลี่ยนอาชีพ</button>`}`;
}
document.addEventListener('click', e => { const b = e.target.closest('[data-skill]'), c = b && ROOM && myChar(), k = b?.dataset.skill; if (c) rollDice({ sides: 20, count: 1, mod: Rules.skillBonus(c, k, c.level).n, reason: Rules.SKILL[k].n }); });
document.addEventListener('click', e => { const b = e.target.closest('[data-check]'); if (!b || !ROOM) return; const c = myChar(), s = b.dataset.check; if (c) rollDice({ sides: 20, count: 1, mod: mod(c.stats[s]), reason: `ทดสอบ${G.STAT_TH[s]}` }); });
DO.evseen = () => { const ev = ROOM.event; UI.evSeen = evKey(ev); draw(true); if (ev && !isDM()) act('EVENT_SEEN'); };
DO.editme = async () => { await api('leaveRoom'); const back = currentRoomCode; BattleMap.reset(); ROOM = null; currentRoomCode = null; openCreator(false); store.set('dnd.room', back); };
const extra = (i) => { const d = i.desc || '', dup = [i.damage, i.heal, i.restoreSp, i.acBonus && `AC +${i.acBonus}`].filter(Boolean); return dup.some(x => d.includes(x)) && d.length < 24 ? '' : d; };
const itemMeta = (i) => [i.rar && Rules.RARITY[i.rar], i.damage && `ดาเมจ ${i.damage}${i.xd ? ` และ${Rules.TYPES[i.xt] || ''} ${i.xd}` : ''}`, i.hit && `ตีแม่น +${i.hit}`, i.res && `ทน${Rules.TYPES[i.res] || ''}`, i.sv && `ทอยป้องกัน +${i.sv}`, i.acBonus && `AC +${i.acBonus}`, i.heal && `ฟื้น HP ${i.heal}`, i.restoreSp && `ฟื้น SP ${i.restoreSp}`, i.range > 10 && `ไกล ${i.range} ฟุต`].filter(Boolean).join(', ') || G.ITEM_TYPES[i.type] || '';
function bagTab() {
  const c = myChar(); if (!c) return ''; const on = Object.values(c.equipped || {}).flat(), w = ROOM.watch;
  return `<div class="purse">${ic('two-coins')}<b>${c.gold}</b> G${ROOM.shopOpen && !w ? '<button class="btn" data-do="shop">เข้าร้าน</button>' : ''}</div>
    <ul class="rows">${c.inventory.map(i => `<li>${ic(i.icon)}<div><b>${h(i.name)}${i.qty > 1 ? ` <span class="qty">${i.qty} ชิ้น</span>` : ''}</b><small>${h(itemMeta(i))}${extra(i) ? `${itemMeta(i) ? ', ' : ''}${h(extra(i))}` : ''}</small></div>${w ? '' : i.type === 'consumable' ? `<button class="btn" data-act="USE" data-p="${P({ uid: i.uid })}">ใช้</button>` : ['weapon', 'armor', 'shield', 'trinket'].includes(i.type) ? `<button class="btn ${on.includes(i.uid) ? 'active' : ''}" data-act="EQUIP" data-p="${P({ uid: i.uid })}">${on.includes(i.uid) ? 'ถอด' : 'สวม'}</button>` : `<button class="btn" data-do="tryitem:${h(i.name)}">ใช้ทำอะไร</button>`}</li>`).join('') || '<li class="empty">กระเป๋าว่าง</li>'}</ul>`;
}
// ผู้เล่นคิดท่าเอง: เขียนก่อน ตัวเลขค่อยให้ DM ปรับ
const NEW_CARD = () => ({ n: '', desc: '', icon: 'sparkles', fx: 'arcane', kind: 'free', dmg: '', cost: 1, range: 30, shape: '', size: 10, save: 'DEX', status: '', push: 0 });
function cardsTab() {
  const c = myChar(); if (!c) return ''; const mine = c.cards || [], known = Spells.known(c, ROOM.spells).filter(s => !mine.includes(s)), w = (ROOM.wishes || []).filter(x => x.key === myKey());
  if (UI.wish && !ROOM.watch) return `<form class="stack" data-form="wish"><div class="card-row center" id="wish-card">${card(UI.wish, { tag: 'div', cls: 'hand-made' })}</div>
    ${field('ชื่อท่า', inp('wish.n', { max: 40, ph: 'เช่น หมัดมังกรเมา', live: 'wish' }))}${field('ท่านี้ทำอะไร', area('wish.desc', { rows: 3, ph: 'เขียนเป็นคำพูดได้เลย เช่น หมุนตัวเตะกวาดจนศัตรูรอบตัวล้ม', live: 'wish', cls: 'pen' }))}
    ${field('แรงแค่ไหน', seg('wish.dmg', [['', 'ไม่ใช่ดาเมจ'], ['1d6', '1d6'], ['2d6', '2d6'], ['3d8', '3d8']], 'wrap'))}${field('ใช้ SP', seg('wish.cost', [[0, '0'], [1, '1'], [2, '2'], [3, '3'], [5, '5']]))}
    ${field('ภาพและสี', `<div class="row gap8">${pick1('wish.fx', Object.entries(Spells.FX), { label: 'สีเอฟเฟกต์' })}<button type="button" class="btn" data-set="wishIcons=${!UI.wishIcons}">เลือกภาพ</button></div>`)}${UI.wishIcons ? iconPicker(UI.wish.icon) : ''}
    <div class="row gap8 end"><button type="button" class="btn" data-set="wish=null">ยกเลิก</button><button class="btn btn-main">ส่งให้ DM ดู</button></div></form>`;
  return `${ROOM.watch ? '' : '<button class="btn btn-main w100" data-do="newwish">คิดท่าใหม่ของตัวเอง</button>'}
    ${w.length ? `<h3>รอ DM ดู</h3><ul class="rows">${w.map(x => `<li>${ic(x.card.icon)}<div><b>${h(x.card.n)}</b><small>${h(x.card.desc)}</small></div><button class="btn" data-act="CARD_NO" data-p="${P({ id: x.id })}">ถอนคืน</button></li>`).join('')}</ul>` : ''}
    ${mine.length ? `<h3>ท่าที่ฉันคิด</h3><ul class="rows">${mine.map(s => `<li>${ic(s.icon)}<div><b>${h(s.n)}</b><small>${h(cardMeta(s))}${s.cost ? `, ${s.cost} SP` : ''}</small><small>${h(s.desc)}</small></div>${ROOM.watch ? '' : `<button class="btn-ic" data-act="CARD_DROP" data-ask="ทิ้งการ์ด ${h(s.n)}?" data-p="${P({ id: s.id })}" aria-label="ทิ้งการ์ด ${h(s.n)}">${ui('trash')}</button>`}</li>`).join('')}</ul>` : ''}
    ${bookBox(c)}<h3>ท่าจากอาชีพ</h3><ul class="rows">${known.filter(s => !s.book && !s.path).map(s => `<li class="${s.lvl > c.level ? 'dim' : ''}">${ic(s.icon)}<div><b>${h(s.n)}</b><small>${h(cardMeta(s))}${s.cost ? `, ${s.cost} SP` : ''}${s.lvl > c.level ? `, ใช้ได้ที่เลเวล ${s.lvl}` : ''}</small><small>${h(s.desc)}</small></div></li>`).join('') || '<li class="empty">อาชีพนี้เน้นใช้อาวุธ</li>'}</ul>`;
}
LIVE.wish = () => { const el = $('#wish-card'); if (el) el.innerHTML = card(UI.wish, { tag: 'div', cls: 'hand-made' }); };
DO.newwish = () => { UI.wish = NEW_CARD(); draw(true); };
document.addEventListener('submit', async e => {
  if (e.target.dataset.form !== 'wish') return; e.preventDefault(); const w = UI.wish; if (!w.n.trim()) return toast('ตั้งชื่อท่าก่อน', 'bad');
  if (await act('CARD_ASK', { card: { ...w, kind: w.dmg ? 'attack' : 'free' } }, 'ส่งให้ DM แล้ว')) { UI.wish = null; document.activeElement?.blur(); draw(true); }
});
document.addEventListener('click', e => { const b = e.target.closest('.icon-pick [data-icon]'); if (!b) return; const f = b.closest('[data-pick]')?.dataset.pick || 'wish.icon'; uiSet(f, b.dataset.icon); UI.wishIcons = false; draw(true); });

// ---------- DM: ทุกคนที่อยู่บนโต๊ะ กดเปิดแล้วจัดการได้ในที่เดียว
function tableTab() {
  const foes = ROOM.monsters.filter(m => !m.away), open = UI.sel, row = (id, f, name, c, note) => `<li class="who ${open === id ? 'open' : ''} ${c.down || c.hp <= 0 ? 'down' : ''}"><button class="who-top" data-do="sel:${h(id)}">${f}<span><b>${h(name)}</b>${bar('hp', c.hp, c.maxHp)}</span><em>AC ${c.ac}</em></button>${note || ''}${open === id ? (id[0] === 'p' ? inspectHero(byId(id)) : inspectFoe(byId(id))) : ''}</li>`;
  return `<h3>ผู้เล่น ${ROOM.party.length} คน</h3><ul class="whos">${ROOM.party.map(p => row('p:' + p.key, face(p), p.char.name + (p.online ? '' : ' (ไม่อยู่)'), p.char, ROOM.split ? `<small class="where">อยู่ที่ ${h(p.place || '')}</small>` : '')).join('') || `<li class="empty">ยังไม่มีผู้เล่น ส่งรหัส <b class="code">${h(ROOM.code)}</b> ให้เพื่อน<br><button class="btn" data-do="invite">คัดลอกลิงก์ชวน</button></li>`}</ul>
    <h3>มอนสเตอร์และ NPC ${foes.filter(m => !m.down).length} ตัว</h3><ul class="whos">${foes.map(m => row('m:' + m.id, mface(m), m.name, m)).join('') || '<li class="empty">กด "เสก" ใต้แมพเพื่อเพิ่ม</li>'}</ul>
    ${foes.some(m => m.down) ? '<button class="btn w100" data-act="REWARD_ALL">แจกรางวัลจากตัวที่ล้มทั้งหมด</button>' : ''}${ROOM.party.length ? lootBox() : ''}`;
}
const hpRow = (act1, id) => `<div class="row gap8"><input id="i-amt" type="number" min="1" data-bind="amt" value="${h(UI.amt)}" class="num" aria-label="จำนวน"><button class="btn btn-bad" data-do="hp:-1">โดนดาเมจ</button><button class="btn" data-do="hp:1">ฟื้น HP</button></div>`;
const condRow = (list) => `<div class="row wrap gap4">${tags(list, true)}<select id="i-addcond" data-cond aria-label="ใส่สถานะ"><option value="">ใส่สถานะ</option>${condList().map(c => `<option value="${h(c)}">${h(condName(c))}</option>`).join('')}</select></div>`;
function inspectHero(p) {
  const c = p.char, ed = UI.edit === 'p:' + p.key;
  return `<div class="inspect">${hpRow()}${bar('sp', c.sp, c.maxSp)}${condRow(c.statuses)}
    <div class="row wrap gap8"><button class="btn ${c.insp ? 'active' : ''}" data-act="PLAYER" data-p="${P({ key: p.key, insp: !c.insp })}" title="รางวัลสำหรับการเล่นบทบาทดี ๆ ใช้ทอยแบบได้เปรียบได้หนึ่งครั้ง">${ui('sparkles')}${c.insp ? 'มีแรงบันดาลใจแล้ว' : 'ให้แรงบันดาลใจ'}</button><button class="btn" data-do="hero:${h(p.key)}">ดูกระดานเต็ม</button><button class="btn" data-do="peekof:${h(p.key)}">ดูจอคนนี้</button>${p.here === false && p.at ? `<button class="btn" data-do="goview:${h(p.at)}">ไปดูแมพที่อยู่</button>` : ''}${ROOM.map.scenes.length > 1 ? `<button class="btn" data-do="sendone:${h(p.key)}">ส่งไปแมพอื่น</button>` : ''}<button class="btn" data-do="look:p:${h(p.key)}">เปลี่ยนรูป</button>${c.path ? `<button class="btn" data-act="PATH" data-ask="ให้ ${h(c.name)} เลือกสายอาชีพใหม่?" data-p="${P({ key: p.key })}">ให้เลือกสายใหม่</button>` : ''}<button class="btn ${ed ? 'active' : ''}" data-do="edit:p:${h(p.key)}">ให้ของและปรับค่า</button></div>
    ${ed ? `<div class="stack">${field('เงินและประสบการณ์', `<div class="row gap8">${inp('give.n', { type: 'number', cls: 'num', label: 'จำนวน' })}<button class="btn" data-do="give:gold">ให้เงิน</button><button class="btn" data-do="give:xp">ให้ XP</button><button class="btn" data-do="give:sp">ให้ SP</button></div>`)}
      ${field('ให้ของ', `<div class="row gap8">${pick1('give.item', [['', 'เลือกจากคลัง']].concat(ROOM.shop.map(i => [i.id, i.name])), { label: 'ของในคลัง' })}<button class="btn" data-do="give:item">ให้</button></div><div class="row gap8">${inp('give.name', { ph: 'หรือพิมพ์ชื่อของเอง', max: 60 })}<button class="btn" data-do="give:own">ให้</button></div>`)}
      ${field('ให้การ์ดท่า', `<div class="row gap8">${pick1('give.card', [['', 'เลือกท่า']].concat(ROOM.spells.map(s => [s.id, s.n])), { label: 'ท่าในคลัง' })}<button class="btn" data-do="give:card">ให้</button></div>`)}
      ${c.cards?.length ? `<div class="row wrap gap4">${c.cards.map(s => `<button class="tag" data-act="CARD_DROP" data-ask="เอาการ์ด ${h(s.n)} คืน?" data-p="${P({ key: p.key, id: s.id })}">${h(s.n)}${ui('x')}</button>`).join('')}</div>` : ''}
      ${field('ของในกระเป๋า', `<div class="row wrap gap4">${(c.inventory || []).map(i => `<button class="tag" data-act="TAKE_ITEM" data-p="${P({ key: p.key, uid: i.uid, qty: 1 })}" title="เอาออก 1 ชิ้น">${h(i.name)}${i.qty > 1 ? ' ' + i.qty : ''}${ui('x')}</button>`).join('') || '<span class="hint">ว่าง</span>'}</div>`)}
      ${field('ค่าพลัง', `<div class="stat-edit">${G.STATS.map(s => `<label>${s}<input type="number" min="1" max="30" value="${c.stats[s]}" data-hset="${s}" id="i-h-${s}"></label>`).join('')}<label>HP สูงสุด<input type="number" value="${c.maxHp}" data-hset="maxHp" id="i-h-maxHp"></label><label>SP สูงสุด<input type="number" value="${c.maxSp}" data-hset="maxSp" id="i-h-maxSp"></label></div>`)}
      <div class="row wrap gap8">${c.hp <= 0 ? `<button class="btn" data-act="PLAYER" data-p="${P({ key: p.key, resetDeath: true })}">ล้างผลทอยรอดตาย</button>` : ''}<button class="btn btn-bad" data-act="KICK" data-ask="เชิญ ${h(c.name)} ออกจากห้อง?" data-p="${P({ key: p.key })}">เชิญออกจากห้อง</button>${p.guest ? `<button class="btn" data-do="backlink:${h(p.key)}">ลิงก์พากลับเข้าห้อง</button>` : ''}</div></div>` : ''}</div>`;
}
function inspectFoe(m) {
  const t = ROOM.map.tokens['m:' + m.id], ed = UI.edit === 'm:' + m.id;
  if (m.down) return `<div class="inspect"><div class="row wrap gap8"><button class="btn btn-main" data-do="reward:${h(m.id)}">แจกรางวัล</button><button class="btn" data-do="hp:1">ฟื้นขึ้นมา</button><button class="btn" data-act="MONSTER_REMOVE" data-p="${P({ id: m.id })}">เอาออก</button></div></div>`;
  return `<div class="inspect">${hpRow()}${condRow(m.statuses)}${foeFacts(m)}
    <div class="row wrap gap8">${t ? `<button class="btn ${t.hidden ? 'active' : ''}" data-act="TOKEN_HIDE" data-p="${P({ id: 'm:' + m.id })}">${t.hidden ? 'เปิดตัวให้ผู้เล่นเห็น' : 'ซ่อนจากผู้เล่น'}</button>` : `<button class="btn" data-do="put:${h(m.id)}">วางบนแมพ</button>`}<button class="btn" data-act="MONSTER" data-p="${P({ id: m.id, reveal: !m.revealHp })}">${m.revealHp ? 'ซ่อนเลข HP' : 'ให้ผู้เล่นเห็น HP'}</button><button class="btn ${m.ally ? 'active' : ''}" data-act="MONSTER" data-p="${P({ id: m.id, ally: !m.ally })}">${m.ally ? 'อยู่ฝ่ายเดียวกับปาร์ตี้' : 'ทำให้เป็นพวก'}</button><button class="btn" data-do="look:m:${h(m.id)}">เปลี่ยนรูป</button><button class="btn ${ed ? 'active' : ''}" data-do="edit:m:${h(m.id)}">ปรับค่า</button><button class="btn" data-act="MONSTER_REMOVE" data-ask="เอา ${h(m.name)} ออกจากห้อง?" data-p="${P({ id: m.id })}">เอาออก</button></div>
    ${ed ? `<div class="stat-edit">${[['name', 'ชื่อ', 'text'], ['maxHp', 'HP สูงสุด'], ['ac', 'AC'], ['atk', 'โบนัสโจมตี'], ['dmg', 'ดาเมจ', 'text'], ['speed', 'เดิน (ฟุต)'], ['range', 'ระยะตี (ฟุต)']].map(([k, n, ty]) => `<label>${n}<input type="${ty || 'number'}" value="${h(m[k])}" data-mset="${k}" id="i-m-${k}"></label>`).join('')}</div>` : ''}</div>`;
}
Object.assign(DO, {
  sel(id) { UI.sel = UI.sel === id ? null : id; UI.edit = null; if (UI.sel && ROOM.map.tokens[id]) BattleMap.center(id); BattleMap.pick(UI.sel && ROOM.map.tokens[id] ? id : null); draw(true); },
  edit(id) { UI.edit = UI.edit === id ? null : id; UI.give = { n: 50 }; draw(true); },
  hp(d) { const id = UI.sel, n = Math.abs(+UI.amt || 0) * +d; if (id && n) act(...(id[0] === 'p' ? ['PLAYER', { key: id.slice(2), hpDelta: n }] : ['MONSTER', { id: id.slice(2), hpDelta: n }])); },
  peekof(k) { UI.peek = k; draw(); },
  put(id) { act('PLACE', { id: 'm:' + id, x: BattleMap.cam.x, y: BattleMap.cam.y }); },
  give(k) {
    const key = UI.sel?.slice(2), g = UI.give || {}, n = +g.n || 0; if (k === 'gold') act('GIVE_GOLD', { key, amount: n }); if (k === 'xp') act('GIVE_XP', { key, amount: n }); if (k === 'sp') act('PLAYER', { key, spDelta: n });
    if (k === 'item' && g.item) act('GIVE_ITEM', { key, shopId: g.item, qty: 1 }, 'ให้ของแล้ว'); if (k === 'card' && g.card) act('CARD_GIVE', { key, spell: g.card }); if (k === 'own' && g.name?.trim()) { act('GIVE_ITEM', { key, item: { name: g.name.trim(), icon: 'swap-bag', type: 'misc' } }, 'ให้ของแล้ว'); g.name = ''; draw(true); }
  },
  reward: (id) => rewardModal(id),
});
$('#rail-body').addEventListener('click', e => { const t = e.target.closest('[data-rm]'), id = UI.sel; if (t && id) act(...(id[0] === 'p' ? ['PLAYER', { key: id.slice(2), removeStatus: t.dataset.rm }] : ['MONSTER', { id: id.slice(2), removeStatus: t.dataset.rm }])); });
$('#rail-body').addEventListener('change', e => {
  const t = e.target, id = UI.sel; if (!id) return; const k = id.slice(2), hero = id[0] === 'p';
  if (t.matches('[data-cond]') && t.value) act(...(hero ? ['PLAYER', { key: k, addStatus: t.value }] : ['MONSTER', { id: k, addStatus: t.value }])); if (t.dataset.hset) act('PLAYER', { key: k, set: { [t.dataset.hset]: +t.value } }); if (t.dataset.mset) act('MONSTER', { id: k, set: { [t.dataset.mset]: t.type === 'number' ? +t.value : t.value }, ...(t.dataset.mset === 'ac' ? { ac: +t.value } : {}) });
});
BattleMap.hooks.select = (id) => { if (isDM()) { UI.sel = id; UI.edit = null; if (id) UI.tab = 'table'; } draw(); };

// ---------- DM: ฉากและกติกา
const flip = (k, on, title, desc, data) => `<li><div><b>${title}</b><small>${desc}</small></div><button class="switch ${on ? 'on' : ''}" role="switch" aria-checked="${on}" aria-label="${h(title)}" data-act="${k}" data-p="${P(data)}"></button></li>`;
function sceneTab() {
  const M = ROOM.map;
  return `<h3>แผนที่ของห้องนี้</h3><ul class="rows scenes">${M.scenes.map(s => `<li class="${s.id === M.id ? 'on' : ''}">${ic(THEME_IC[s.theme])}<div><b>${h(s.name)}</b><small>${whoOn(s.id).length ? `${h(whoNames(s.id))} อยู่ที่นี่` : `${s.w} × ${s.h} ช่อง${s.foes ? `, มีมอนสเตอร์ ${s.foes}` : ''}`}</small></div>${s.id === M.id ? '' : `<button class="btn" data-do="goview:${h(s.id)}">ไปดู</button>`}<button class="btn-ic" data-do="editmap:${h(s.id)}" title="แก้แมพนี้" aria-label="แก้แมพ ${h(s.name)}">${ui('pencil')}</button></li>`).join('')}</ul>
    <h3>แมพที่กำลังดู</h3><ul class="switches">${flip('MAP_SET', M.light === 'dark', 'มืด', 'ผู้เล่นเห็นแค่รอบตัวและใกล้กองไฟ', { light: M.light === 'dark' ? 'bright' : 'dark' })}${flip('MAP_SET', M.fog, 'หมอก', 'ที่ยังไม่ได้ไปจะมองไม่เห็น', { fog: !M.fog })}${flip('MAP_SET', M.lines, 'เส้นตาราง', 'วาดเส้นแบ่งช่องทับบนแมพ', { lines: !M.lines })}</ul>${skyPick({})}
    ${M.bg ? '<button class="btn w100" data-do="refit">จัดตารางให้ตรงกับรูปแมพ</button>' : ''}<button class="btn w100" data-do="gather">เรียกทุกคนมารวมที่จุดที่คลิก</button><h3>ร้านค้า</h3><ul class="switches">${flip('TOGGLE_SHOP', ROOM.shopOpen, `เปิด${h(ROOM.shopName)}`, 'ผู้เล่นซื้อ ขาย ต่อราคาได้', {})}</ul>${shopPicker()}`;
}
// กติกาที่ตั้งครั้งเดียว ไม่ต้องกวนใจตอนเล่น
const houseOn = () => Rules.HOUSE.flatMap(g => g[1]).filter(([k]) => ROOM.rules?.[k]);
const skyPick = (sc) => field('อากาศ', `<select data-sky="${P(sc)}" aria-label="อากาศบนแมพ">${Object.entries(Rules.SKY).map(([k, [n, d]]) => `<option value="${k}" ${(ROOM.map.sky || '') === k ? 'selected' : ''}>${n}</option>`).join('')}</select>`) + (ROOM.map.sky ? `<p class="hint">${Rules.SKY[ROOM.map.sky][1]}</p>` : '');
document.addEventListener('change', (e) => { const s = e.target.closest?.('[data-sky]'); if (s) act('MAP_SET', { ...JSON.parse(s.dataset.sky), sky: s.value }); });
DO.roomset = () => { UI.menu = false; UI.panel = null; draw(true); openModal('<div id="rset"></div>', () => {
  const el = $('#rset'), o = (k, t, d) => flip('SET_OPT', !!ROOM[k], t, d, { k, v: !ROOM[k] }); if (!el || el.contains(document.activeElement) && isText(document.activeElement)) return;
  el.innerHTML = `<h2>กติกาและชื่อห้อง</h2><div class="stack">${field('ชื่อห้อง', `<div class="row gap8"><input id="room-rename" value="${h(ROOM.name)}" maxlength="50" aria-label="ชื่อห้อง"><button class="btn" data-do="rename">เปลี่ยน</button></div>`)}<ul class="switches">${o('autoRules', 'คิดเลขให้อัตโนมัติ', 'ใช้ AC และดาเมจอาวุธจริง ถ้าปิด DM ตั้งเกณฑ์เองทุกครั้ง')}${o('autoMon', 'มอนสเตอร์เล่นเอง', 'เดินและโจมตีเองเมื่อถึงตา')}${flip('SET_OPT', !ROOM.roam, 'เดินทีละช่วงนอกการต่อสู้', 'โหมดจริงจัง: เดินได้ช่วงละสองเท่าของระยะเดิน แล้วคุณกดให้เดินต่อ', { k: 'roam', v: !ROOM.roam })}${flip('SET_OPT', !ROOM.askAny, 'ตอนสู้ ขอ DM ได้เฉพาะตาตัวเอง', 'ตาละหนึ่งครั้ง ถ้าปิด ทุกคนขอได้ตลอด', { k: 'askAny', v: !ROOM.askAny })}${o('npcAuto', 'NPC ตอบเองได้', 'ตอบผู้เล่นจากเรื่องที่ NPC รู้ คุณพูดแทนได้ทุกเมื่อ')}${flip('TOGGLE_LOCK', ROOM.lockTurns, 'ทอยได้เฉพาะตาตัวเอง', 'ใช้ตอนต่อสู้', {})}${flip('SET_OPT', !ROOM.lockMove, 'ผู้เล่นเดินเองได้', 'ปิดไว้ตอนอยากเล่าเรื่องก่อน', { k: 'lockMove', v: !ROOM.lockMove })}${flip('SET_OPT', !ROOM.askUse, 'เปิดประตูและหีบเองได้', 'ถ้าปิด ผู้เล่นต้องขอคุณก่อนทุกครั้ง', { k: 'askUse', v: !ROOM.askUse })}</ul>
    <details class="more-f" ${UI.houseOpen ? 'open' : ''} id="house"><summary>กติกาเสริม${houseOn().length ? ` เปิดอยู่ ${houseOn().length} ข้อ` : ''}</summary><p class="hint">ไม่ต้องเปิดก็เล่นได้ครบ เปิดข้อไหน ระบบคิดผลให้เองทั้งหมด</p>${Rules.HOUSE.map(([g, l]) => `<h3>${g}</h3><ul class="switches">${l.map(([k, n, d, grid]) => flip('HOUSE', !!ROOM.rules[k], n, d + (grid && ROOM.casual ? ' มีผลในโหมดจริงจัง' : ''), { k, v: !ROOM.rules[k] })).join('')}</ul>`).join('')}</details></div>`; $('#house').ontoggle = (e) => { UI.houseOpen = e.target.open; };
}); };
const THEME_IC = { dungeon: 'stone-wall', cave: 'cave-entrance', forest: 'pine-tree', tavern: 'beer-stein', temple: 'greek-temple', volcano: 'burning-meteor' };
const leaveFight = () => !(ROOM.combat.active || ROOM.fights?.length) || confirm('กำลังต่อสู้กันอยู่ ถ้าย้ายแมพการต่อสู้จะจบทันที ย้ายเลยไหม?');
Object.assign(DO, {
  goto(id) { if (leaveFight()) act('MAP_SWITCH', { id }); }, editmap(id) { DO.mode('studio', id); }, gather() { toast('คลิกจุดบนแมพนี้ที่จะให้ทุกคนมารวมกัน'); BattleMap.setMode({ k: 'gather' }); },
  rename() { act('RENAME', { name: $('#room-rename').value }, 'เปลี่ยนชื่อห้องแล้ว'); },
});
function rewardModal(id) {
  const m = ROOM.monsters.find(x => x.id === id), party = ROOM.party; if (!m) return;
  openModal(`<h2>รางวัลจาก ${h(m.name)}</h2><p class="hint">เงินและ XP หารเท่ากันให้คนที่เลือก</p><div class="row wrap gap8 mt8">${party.map(p => `<label class="check"><input type="checkbox" value="${h(p.key)}" data-rc checked> ${h(p.char.name)}</label>`).join('')}</div>
    <div class="grid2 mt12"><label>เงินรวม (G)<input type="number" id="rw-gold" value="${m.gold}" min="0"></label><label>XP รวม<input type="number" id="rw-xp" value="${m.xp}" min="0"></label></div>
    ${m.loot.length ? `<h3 class="mt12">ของที่ได้</h3><ul class="rows">${m.loot.map((l, i) => `<li>${ic(l.icon)}<div><b>${h(l.name)}</b><small>${l.qty} ชิ้น</small></div><select data-loot="${i}" aria-label="ให้ใคร"><option value="">ไม่แจก</option>${party.map((p, j) => `<option value="${h(p.key)}" ${j === i % Math.max(1, party.length) ? 'selected' : ''}>${h(p.char.name)}</option>`).join('')}</select></li>`).join('')}</ul>` : ''}
    <div class="row gap8 end mt12"><button class="btn" data-close>ยกเลิก</button><button class="btn btn-main" id="rw-go">แจกรางวัล</button></div>`);
  $('#rw-go').onclick = async () => { if (await act('REWARD', { id, recipients: $$('[data-rc]:checked').map(c => c.value), gold: +$('#rw-gold').value || 0, xp: +$('#rw-xp').value || 0, loot: $$('[data-loot]').filter(s => s.value).map(s => ({ index: +s.dataset.loot, to: s.value })) }, 'แจกรางวัลแล้ว')) closeModal(); };
}

// ------------------------------------------------------------------ เรื่องราว (บันทึก + แชท)
const feedIds = new Set(), strip = (s) => (LANG === 'en' ? TR(String(s || '')) : String(s || '').replace(/ ?\((?:[A-Z][a-z]+ ?)+\)/g, '')).replace(/^(?:\p{Extended_Pictographic}|\uFE0F|\u200D|\s)+/u, '').replace(/([ก-๙]) (?=(?:STR|DEX|CON|INT|WIS|CHA)\b)/g, '$1').replace(/\b(?:STR|DEX|CON|INT|WIS|CHA)\b/g, k => TR(STAT_WORD[k]));
function feedEntry(l) {
  const own = ROOM.party.find(p => p.key === l.by), who = `<b class="who-name" ${own ? `style="${tintCss(l.by)}"` : ''}>${h(l.name)}</b>`, time = `<time>${new Date(l.t).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })}</time>`;
  const one = l.rolls?.filter(r => !r.dropped) || [], plus = l.kind === 'roll' ? l.total - one.reduce((s, r) => s + r.v, 0) : 0;
  if (l.kind === 'roll') return `<div class="fe roll ${l.nat20 ? 'n20' : l.nat1 ? 'n1' : ''} ${l.secret ? 'secret' : ''}"><div class="fe-total">${l.total}</div><div>${who}${l.secret ? ' ทอยลับ' : ''} ${h(strip(l.reason))}<small>${one.length === 1 && one[0].s === 20 ? '' : h(String(l.label).replace(/[+-]\d+$/, '')) + ' '}${LANG === 'en' ? 'rolled' : 'ออก'} ${l.rolls.map(r => `<span class="${r.dropped ? 'dropped' : ''}">${r.v}</span>`).join(' ')}${plus ? ` ${plus > 0 ? '+' : '−'}${Math.abs(plus)}` : ''}${l.mode === 'ADV' ? ' ได้เปรียบ' : l.mode === 'DIS' ? ' เสียเปรียบ' : ''}</small>${l.note ? `<small class="note-line">${h(l.note)}</small>` : ''}</div>${time}</div>`;
  if (l.kind === 'chat') return `<div class="fe chat">${who}${l.isDM ? ' (DM)' : ''} <span data-raw>${h(l.text)}</span>${time}</div>`;
  if (l.kind === 'try') return `<div class="fe try">${who} อยาก <q data-raw>${h(l.text)}</q>${time}</div>`;
  if (l.kind === 'event') return `<div class="fe say"><b>${h(strip(l.text))}</b>${l.desc ? `<p>${h(l.desc)}</p>` : ''}</div>`;
  if (l.kind === 'loot') return `<div class="fe result"><b>${h(strip(l.text))}</b>${(l.lines || []).map(x => `<div>${h(strip(x))}</div>`).join('')}</div>`;
  return `<div class="fe sys ${l.tone || ''}">${h(strip(l.text))}${time}</div>`;
}
function renderFeed() {
  const el = $('#feed'), near = el.scrollHeight - el.scrollTop - el.clientHeight < 80 || !feedIds.size, ids = new Set(ROOM.logs.map(l => l.id)), stale = [...feedIds].some(id => !ids.has(id)); if (stale) { el.innerHTML = ''; feedIds.clear(); }
  const add = ROOM.logs.filter(l => !feedIds.has(l.id)); if (!add.length) return; el.insertAdjacentHTML('beforeend', add.map(feedEntry).join('')); add.forEach(l => feedIds.add(l.id)); if (near || stale || add.some(l => l.by === ME.key)) requestAnimationFrame(() => { el.scrollTop = el.scrollHeight; });
}
$('#form-chat').onsubmit = e => { e.preventDefault(); const i = $('#chat-input'), t = i.value.trim(); if (!t) return; const m = /^\/r(?:oll)?\s+(.+)$/i.exec(t); if (m) rollDice({ expr: m[1] }); else call('chat', { text: t }); i.value = ''; };

// ------------------------------------------------------------------ ถาดลูกเต๋า
UI.dice = { count: 1, mod: 0, mode: 'NORMAL', reason: '', secret: false, s: 20 };
function drawTray(force) {
  const el = $('#dice-tray'); el.classList.toggle('hidden', !UI.tray || !!ROOM.watch); if (!UI.tray) return; const d = UI.dice, st = DiceMath.stats(`${d.count}d${d.s}${d.mod ? fmt(d.mod) : ''}`);
  const step = (k, v) => `<div class="stepper"><button data-do="dstep:${k}:-1" aria-label="ลด">${ui('minus')}</button><b>${v}</b><button data-do="dstep:${k}:1" aria-label="เพิ่ม">${ui('plus')}</button></div>`;
  paint(el, `<header><p><b>ถาดลูกเต๋า</b> <small>${TAP()}ลูกไหน ทอยลูกนั้นเลย</small></p><button class="btn-ic" data-set="tray=false" aria-label="ปิดถาด">${ui('x')}</button></header><div class="dice-row">${[4, 6, 8, 10, 12, 20, 100].map(s => `<button data-do="droll:${s}" class="${d.s === s ? 'on' : ''}">d${s}</button>`).join('')}</div>
    <div class="row gap12 wrap">${field('กี่ลูก', step('count', d.count))}${field('บวกเพิ่ม', step('mod', fmt(d.mod)))}</div>${field('แบบทอย', seg('dice.mode', [['NORMAL', 'ปกติ'], ['ADV', 'ได้เปรียบ'], ['DIS', 'เสียเปรียบ']]))}${inp('dice.reason', { ph: 'ทอยเพื่ออะไร (ไม่ใส่ก็ได้)', max: 80, label: 'เหตุผล' })}${isDM() ? tick('dice.secret', 'ทอยลับ เห็นคนเดียว') : ''}
    <p class="hint">${d.count}d${d.s}${d.mod ? fmt(d.mod) : ''} ออกได้ ${st.min} ถึง ${st.max}, เฉลี่ย ${st.mean}</p>`, force);
}
DO.dstep = (a) => { const [k, d] = a.split(':'), v = UI.dice[k] + +d; UI.dice[k] = k === 'count' ? Math.max(1, Math.min(20, v)) : Math.max(-99, Math.min(99, v)); draw(true); };
DO.droll = (s) => { UI.dice.s = +s; draw(true); rollDice({ sides: +s }); };
function rollDice(o = {}) { if (WATCH) return toast('หน้านี้ดูได้อย่างเดียว'); audio(); const d = UI.dice; call('roll', { sides: o.sides, count: o.count ?? d.count, mod: o.mod ?? d.mod, mode: o.mode ?? d.mode, reason: o.reason ?? d.reason.trim(), expr: o.expr, purpose: o.purpose, secret: isDM() && d.secret }); }
function showRoll(e) {
  if (e.by !== ME.key && !prefs.anim) return; sfxDice(); const ok = window.Dice3D && Dice3D.roll(e.rolls, { nat20: e.nat20, nat1: e.nat1 }), cap = $('#dice-caption'), gap = typeof e.dc === 'number' && !e.nat20 && !e.nat1 ? e.total - e.dc : null, wait = ok && prefs.anim ? 1050 : 0;
  HOLD = Date.now() + wait; const pal = e.by !== ME.key && ROOM.party.find(p => p.key === e.by); if (pal && (e.nat20 || e.nat1 || typeof e.dc === 'number')) { AFTER = { id: e.id, name: pal.char.name, total: e.total, ok: e.nat20 || (!e.nat1 && !(e.dc > e.total)), t: HOLD }; setTimeout(() => ROOM && draw(), wait + 8100); }
  const word = e.nat20 ? 'ออก 20 เต็ม!' : e.nat1 ? 'ออก 1' : gap === null ? '' : gap < -2 ? `ไม่ผ่าน ต้องได้ ${e.dc}` : gap < 0 ? `เกือบแล้ว! ขาดอีก ${-gap}` : gap < 2 ? 'ผ่านฉิวเฉียด!' : 'ผ่าน!', note = gap !== null && /^(ไม่)?ผ่าน$/.test(e.note || '') ? '' : e.note || '';
  cap.className = 'dice-caption hidden ' + (e.nat20 ? 'n20' : e.nat1 ? 'n1' : ''); cap.innerHTML = `<span>${h(e.name)} <span>${h((e.reason || e.label).replace(/ (· )?ต้องได้ \d+\+?/, ''))}</span></span><b>${e.total}</b><span><span>${word}</span> <span>${h(note)}</span></span>`;
  clearTimeout(showRoll.a); clearTimeout(showRoll.b); showRoll.a = setTimeout(() => { cap.classList.remove('hidden'); if (e.nat20) sfxCrit(true); if (e.nat1) sfxCrit(false); }, wait); showRoll.b = setTimeout(() => cap.classList.add('hidden'), 3400);
}
// คำตอบของ DM และเรื่องที่เพื่อนเล่า ขึ้นทุกจอหลังเต๋าหยุด แตะเพื่อปิด
socket.on('punch', p => {
  if (!ROOM || (!ROOM.watch && (p.by === myKey() && !p.late || isDM()))) return; const el = $('#punch'), q = ROOM.party.find(x => x.key === p.by); clearTimeout(el._t);
  el._t = setTimeout(() => {
    el.innerHTML = `${q ? face(q) : ''}<div><small><span>${h(p.name)}${LANG === 'en' && !p.brag && p.text ? ':' : ''}</span> <span>${p.brag ? { 20: 'ออก 20!', 1: 'ออก 1', end: 'ปิดฉากศึกนี้' }[p.k] || '' : h(p.text)}</span></small><p>${p.brag ? `<q>${h(p.say)}</q>` : h(p.say)}</p></div>${p.brag || !p.roll ? '' : `<b class="${p.ok ? 'ok' : 'no'}">${p.ok ? 'สำเร็จ' : 'พลาด'}</b>`}`; el.style.cssText = q ? tintCss(p.by) : '';
    el.classList.remove('hidden'); el._t = setTimeout(() => el.classList.add('hidden'), 4200 + Math.min(5000, p.say.length * 55));
  }, Math.max(0, HOLD - Date.now()));
});
$('#punch').onclick = () => { clearTimeout($('#punch')._t); $('#punch').classList.add('hidden'); };
socket.on('cheer', c => {
  if (!ROOM) return; const q = ROOM.party.find(p => p.key === c.key), el = document.createElement('div'); el.className = 'cheer'; el.style.cssText = `${tintCss(c.key)};--x:${8 + Math.random() * 60 | 0}%`;
  el.innerHTML = `${q ? face(q) : ''}<b>${{ go: 'เอาเลย!', wow: 'เจ๋ง!', lol: 'ฮา!' }[c.k]}</b>`; $('#cheers').append(el); setTimeout(() => el.remove(), 2600); sfxPop(c.k);
});

// ------------------------------------------------------------------ ร้านค้าของผู้เล่น
function drawShop(force) {
  const el = $('#shop-page'), on = UI.shop && ROOM.shopOpen && !isDM(); el.classList.toggle('hidden', !on); if (!on) return; const c = myChar(), hg = (ROOM.haggles || []).find(x => x.key === myKey()), q = UI.qty ??= {};
  const sell = (c?.inventory || []).filter(i => Math.floor((i.value || 0) * ROOM.sellRate) > 0);
  paint(el, `<div class="shop"><header><h2>${h(ROOM.shopName)}</h2><span class="purse">${ic('two-coins')}<b>${c?.gold ?? 0}</b> G</span><button class="btn" data-do="shop">กลับไปที่แมพ</button></header>${hg ? haggleCard(hg) : ''}
    <div class="shop-cols"><section><h3>ของในร้าน</h3><ul class="rows goods">${ROOM.shop.map(i => { const n = q[i.id] || 1, out = i.stock === 0; return `<li class="${out ? 'dim' : ''}">${ic(i.icon)}<div class="g-n"><b>${h(i.name)}</b><small>${h(itemMeta(i))}</small>${extra(i) ? `<small>${h(extra(i))}</small>` : ''}</div><span class="price">${i.price} G<small>${i.stock < 0 ? '' : out ? 'หมดแล้ว' : `เหลือ ${i.stock}`}</small></span>${ROOM.watch ? '' : `<input type="number" min="1" max="99" value="${n}" data-bind="qty.${h(i.id)}" id="q-${h(i.id)}" class="num" aria-label="จำนวน"><button class="btn btn-main" data-do="buy:${h(i.id)}" ${out || (c?.gold ?? 0) < i.price ? 'disabled' : ''}>ซื้อ</button><button class="btn" data-do="haggle:${h(i.id)}" ${out || (hg && hg.stage !== 'done') ? 'disabled' : ''}>ต่อราคา</button>`}</li>`; }).join('') || '<li class="empty">ร้านยังไม่มีของ</li>'}</ul></section>
    <section><h3>ขายของของฉัน</h3><p class="hint">ร้านรับซื้อ ${Math.round(ROOM.sellRate * 100)}% ของราคาเต็ม</p><ul class="rows">${sell.map(i => `<li>${ic(i.icon)}<div><b>${h(i.name)}</b><small>มี ${i.qty}</small></div><button class="btn" data-act="SELL" data-p="${P({ uid: i.uid, qty: 1 })}">ขาย ${Math.floor(i.value * ROOM.sellRate)} G</button></li>`).join('') || '<li class="empty">ไม่มีของที่ขายได้</li>'}</ul></section></div></div>`, force);
}
DO.buy = (id) => act('BUY', { id, qty: +UI.qty[id] || 1 }); DO.haggle = (id) => act('HAGGLE_REQ', { id, qty: +UI.qty[id] || 1 });
function haggleCard(x) {
  const it = x.item; if (!it) return ''; const own = x.key === myKey() && !ROOM.watch, dm = isDM(), d = (UI.hg ??= {})[x.key] ??= { dc: x.dc, discount: x.discount }, head = `<p><b>${h(x.name)}</b> ขอต่อราคา <b>${h(it.name)}</b> ${x.qty} ชิ้น (ชิ้นละ ${it.price} G)</p>`;
  if (x.stage === 'pending') return `<div class="slip">${head}${dm ? `<div class="row wrap gap12">${field('ต้องทอยได้', inp(`hg.${x.key}.dc`, { type: 'number', cls: 'num' }))}${field('ลดให้กี่ %', inp(`hg.${x.key}.discount`, { type: 'number', cls: 'num' }))}<span class="hint">โอกาสสำเร็จ ${chance(d.dc, x.bonus)}</span><button class="btn" data-act="HAGGLE_REJECT" data-p="${P({ key: x.key })}">ไม่ลด</button><button class="btn btn-main" data-do="hgset:${h(x.key)}">ให้ทอยได้</button></div>` : `<p>รอพ่อค้าตัดสินใจ</p>${own ? '<button class="btn" data-act="HAGGLE_CANCEL">เลิกต่อ</button>' : ''}`}</div>`;
  if (x.stage === 'roll') return `<div class="slip">${head}<div class="row wrap gap12"><span class="need"><small>ต้องได้</small><b>${x.dc}</b></span><p>สำเร็จเหลือชิ้นละ <b>${Math.ceil(it.price * (1 - x.discount / 100))} G</b><br><small>โอกาส ${chance(x.dc, x.bonus)}, บวกเสน่ห์ ${fmt(x.bonus)}</small></p>${own ? '<button class="btn btn-main btn-lg" data-act="HAGGLE_ROLL">ทอยต่อราคา</button>' : '<p class="hint">รอผู้เล่นทอย</p>'}</div></div>`;
  const r = x.result || {}; return `<div class="slip ${r.ok ? 'good' : 'bad'}">${head}<p><b>ทอยได้ ${r.total}</b> ${r.ok ? `ต่อสำเร็จ เหลือชิ้นละ ${x.unitPrice} G` : 'ต่อไม่สำเร็จ ราคาเดิม'}</p>${own ? `<div class="row gap8"><button class="btn btn-main" data-act="HAGGLE_BUY">ซื้อ ${x.unitPrice * x.qty} G</button><button class="btn" data-act="HAGGLE_CANCEL">ไม่ซื้อ</button></div>` : ''}</div>`;
}
DO.hgset = (k) => { act('HAGGLE_SET', { key: k, ...UI.hg[k] }); delete UI.hg[k]; };
