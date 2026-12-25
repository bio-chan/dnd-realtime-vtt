// คุยกับ NPC: จอบทสนทนาของผู้เล่น สมุดจด และแผงพูดเป็น NPC ของ DM (ข้อมูลมาจาก ROOM.talks กับ ROOM.notes)
// ข้อความที่คนพิมพ์อยู่ใน data-raw เสมอ ข้อความสำเร็จรูป (x) อยู่ในกล่องของตัวเองเพื่อให้แปลตรงตัวได้
const Talk = (() => {
  const S = { id: null, how: '', hush: {}, d: {}, seen: {}, mute: {}, init: false, busy: false, typed: '', dd: {} };
  const WAYS = [['', 'พูดปกติ', 'พิมพ์คุยอะไรก็ได้'], ['do', 'ทำท่า', 'พิมพ์ว่าทำท่าอะไร'], ['persuade', 'โน้มน้าว', 'พูดให้เขาคล้อยตาม'], ['threaten', 'ขู่', 'พูดขู่ว่าอะไร'], ['deceive', 'หลอก', 'โกหกเขาว่าอะไร'], ['insight', 'อ่านใจ', 'อยากรู้อะไรจากท่าทีของเขา']];
  const HOW = [['free', 'บอกได้เลย'], ['warm', 'บอกเมื่อสนิท'], ['roll', 'ต้องทอยให้ผ่าน'], ['dm', 'DM กดบอกเองเท่านั้น']], HOWN = Object.fromEntries(HOW);
  const all = () => ROOM?.talks || [], get = (id) => all().find(t => t.id === id), mon = (id) => ROOM?.monsters?.find(m => m.id === id), last = (t) => t?.lines?.[t.lines.length - 1], lastAt = (t) => last(t)?.at || 0;
  const nm = (id) => mon(id)?.name || get(id)?.name || '';
  const cut = (s, n) => { const a = [...String(s ?? '')]; return a.length > n ? a.slice(0, n).join('') + '…' : a.join(''); };
  const show = (l) => l.x && LANG === 'en' ? TR(l.t) : l.t;
  const words = (l, n) => `<span${l.x ? '' : ' data-raw'}>${h(n ? cut(l.t, n) : l.t)}</span>`;
  const fresh = (t) => (t.lines || []).filter(l => l.w === 'npc' && l.at > (S.seen[t.id] || 0)).length;
  // คุยกับเรา หรือแค่ได้ยินคนอื่นคุย
  const forMe = (t) => t.mine || !(t.who || []).length || (t.lines || []).some(l => l.w === 'npc' && l.hush && l.at > (S.seen[t.id] || 0));
  const seeAll = () => (ROOM.monsters || []).filter(m => !m.away && !m.down && ROOM.map.tokens['m:' + m.id]);
  const byNear = () => { const T = ROOM.map.tokens, me = T['p:' + myKey()], d = (m) => me ? Grid.dist(me, T['m:' + m.id]) : 999; return seeAll().map(m => ({ m, d: d(m) })).sort((a, b) => a.d - b.d); };
  const rawToast = (s, tone) => { toast(s, tone); const e = $('#toasts').lastElementChild; if (e) e.dataset.raw = ''; };
  const feel = (t) => t?.feel ? `<span class="tk-feel ${t.mood > 0 ? 'good' : t.mood < 0 ? 'bad' : ''}">${h(t.feel)}</span>` : '';
  const mark = (t) => { if (t) S.seen[t.id] = Math.max(S.seen[t.id] || 0, lastAt(t)); };
  const reward = (j) => [+j.gold ? `<span class="tk-rw">${ic('two-coins')}<span>${+j.gold} G</span></span>` : '', +j.xp ? `<span class="tk-rw"><span>${+j.xp} XP</span></span>` : '', j.item ? `<span class="tk-rw">${ui('gift')}<span>${h(j.item)}</span></span>` : ''].join('');
  const line = (t, l, dm) => {
    if (l.w === 'sys' || l.k === 'sys' || l.k === 'roll') return `<li class="sys">${words(l)}</li>`;
    const me = l.w === myKey() && !dm, npc = l.w === 'npc';
    return `<li class="${npc ? 'npc' : me ? 'me' : 'pal'} ${l.k === 'do' ? 'do' : ''}" ${!npc && ROOM.tint?.[l.w] != null ? `style="${tintCss(l.w)}"` : ''}>${me ? '<b>คุณ</b>' : npc ? `<b>${h(t.name)}</b>` : `<b data-raw>${h(l.n)}</b>`}${l.hush ? '<small class="tk-h">กระซิบ</small>' : ''}${dm && l.hush && l.ears?.length ? `<small class="tk-e" data-raw>${h(l.ears.join(', '))}</small>` : ''}${words(l)}</li>`;
  };

  // ------------------------------------------------------------------ จอคุยของผู้เล่น: สร้างครั้งเดียวแล้วอัปเดตทีละส่วน ช่องพิมพ์จึงไม่ถูกวาดทับ
  const root = $('#talk'), q = (s) => root.querySelector(s);
  function build() {
    if (q('.tk-in')) return;
    root.innerHTML = `<canvas class="tk-bg" aria-hidden="true"></canvas><div class="tk-in">
      <header class="tk-top"></header>
      <div class="tk-who" aria-hidden="true"><canvas></canvas></div>
      <div class="tk-main">
        <ol class="tk-log" tabindex="0" aria-label="ที่คุยกันมา"></ol>
        <section class="tk-say" data-do="tkskip"><div class="tk-name"></div><p class="tk-text"></p><ol class="tk-after"></ol></section>
        <div class="tk-acts"></div>
        <form class="tk-form"><div class="tk-ways" role="group" aria-label="วิธีพูด"></div>
          <div class="tk-row"><textarea id="tk-t" rows="1" maxlength="300" enterkeyhint="send" autocomplete="off" aria-label="พิมพ์คุย"></textarea><button type="submit" class="btn btn-main tk-send" aria-label="ส่ง">${ui('send')}<span>ส่ง</span></button></div>
          <div class="tk-foot"></div></form>
        <p class="tk-no hidden"></p>
      </div></div><p class="tk-live" aria-live="polite" data-raw></p>`;
    const i = q('#tk-t');
    i.addEventListener('input', () => { S.d[S.id] = i.value; grow(); });
    i.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } });
    i.addEventListener('focus', () => setTimeout(fit, 60)); i.addEventListener('blur', () => setTimeout(fit, 60));
    q('.tk-form').addEventListener('submit', e => { e.preventDefault(); send(); });
  }
  const grow = () => { const i = q('#tk-t'); i.style.height = 'auto'; i.style.height = Math.min(110, Math.max(46, i.scrollHeight + 4)) + 'px'; };
  // แป้นพิมพ์บนจอเปิด: ย่อทั้งจอให้เหลือเท่าที่มองเห็นจริง
  function fit() { const v = window.visualViewport; if (!v || !S.id || v.scale > 1.01) return; root.style.setProperty('--vh', Math.round(v.height) + 'px'); root.style.setProperty('--vt', Math.round(v.offsetTop) + 'px'); bottom(); }
  window.visualViewport?.addEventListener('resize', fit); window.visualViewport?.addEventListener('scroll', fit);
  const bottom = () => { const l = q('.tk-log'), a = q('.tk-say'); if (l) { l.scrollTop = l.scrollHeight; l.classList.toggle('thin', l.clientHeight < 56); } if (a && !tw) a.scrollTop = a.scrollHeight; };
  const dim = () => { const b = q('.tk-send'); if (b) b.disabled = S.busy; };

  async function send() {
    const i = q('#tk-t'), t = i.value.trim(), id = S.id, how = S.how; if (S.busy) return; if (!t) return i.focus(); S.busy = true; dim();
    const r = await act('TALK_SAY', { id, t, hush: !!S.hush[id], ...(how === 'do' ? { k: 'do' } : how ? { how } : {}) }); S.busy = false;
    if (r) { if ((S.d[id] ?? '').trim() === t) S.d[id] = ''; if (S.id === id) { if (i.value.trim() === t) i.value = ''; S.how = ''; } }
    dim(); if (S.id === id) { grow(); drawTalk(true); if (r) bottom(); }
  }

  // ตัวละครกับฉากหลังใช้ภาพพิกเซลชุดเดียวกับจอสู้
  function art() {
    const M = ROOM.map, id = 'm:' + S.id, bg = q('.tk-bg'), c = q('.tk-who canvas'), at = M.tokens[id] || { x: M.w / 2, y: M.h / 2 }, k1 = [M.id, M.bg, M.theme, M.light, at.x, at.y].join('|');
    if (bg.dataset.k !== k1) { bg.dataset.k = k1; PixelArt.scene({ theme: M.theme, dark: M.light === 'dark', bg: M.bg ? img(M.bg) : '', cols: M.w, x: at.x, y: at.y }).then(r => { if (bg.dataset.k === k1) duLay(bg, r.c); }).catch(e => console.error(e)); }
    const m = mon(S.id), i = BattleMap.info(id), pic = i?.look?.img || i?.portrait, name = m && iconName(m.icon), H = 112, k2 = [id, pic || name, H].join('|'); if (c.dataset.k === k2) return; c.dataset.k = k2;
    const icon = () => name && ICONS[name] ? PixelArt.carve(ICONS[name], 512, H, duTone(name), false) : PixelArt.figure(H, '#5b6b7a', false);
    Promise.resolve(pic ? PixelArt.sprite(img(pic), H, !!i?.look?.flip).catch(icon) : icon()).then(r => { if (c.dataset.k === k2) duLay(c, r); }).catch(e => console.error(e));
  }

  // ตัวหนังสือค่อย ๆ ขึ้น แตะเพื่อให้ขึ้นครบ
  let tw = null;
  const settle = () => { if (!tw) return; clearInterval(tw.t); tw.el.innerHTML = tw.html; tw = null; };
  function speech(t, l) {
    const el = q('.tk-text'), key = `${S.id}:${l ? l.id : 'none'}`; el.classList.toggle('do', l?.k === 'do'); if (S.typed === key) return;
    settle(); S.typed = key; if (!l) { el.innerHTML = ''; return; }
    const old = l.at <= (S.seen[t.id] || 0), txt = show(l), html = words(l); q('.tk-say').scrollTop = 0; if (!old) q('.tk-live').textContent = `${t.name}: ${txt}`;
    if (old || calmNow()) { el.innerHTML = html; return; }
    const cs = window.Intl?.Segmenter ? [...new Intl.Segmenter('th', { granularity: 'grapheme' }).segment(txt)].map(s => s.segment) : [...txt], step = Math.max(1, Math.ceil(cs.length / 110)); let n = 0;
    el.innerHTML = '<span data-raw><span></span><span class="tk-rest"></span></span>'; const [a, b] = el.firstChild.children; b.textContent = txt;
    tw = { el, html, t: setInterval(() => { n += step; if (n >= cs.length) return settle(); a.textContent = cs.slice(0, n).join(''); b.textContent = cs.slice(n).join(''); }, 28) };
  }

  const bonus = (k) => { const c = myChar(); return c && Rules.SKILL[k] ? fmt(Rules.skillBonus(c, k, c.level).n) : ''; };
  const pull = () => { const c = myChar(); if (!c) return ''; return myTurn() ? 'ถึงตาคุณแล้ว' : spotlight(c) ? 'มีทอยรอคุณอยู่' : reading() ? 'มีเรื่องใหม่ให้อ่าน' : ''; };
  function drawTalk(force) {
    if (!root || !ROOM) return; if (!S.init) { S.init = true; all().forEach(mark); }
    if (isDM()) { if (S.id) close(true); return desk(force); }
    const id = S.id; if (!id) return; if (ROOM.watch || !get(id) && !mon(id)) return close(true);
    build(); art(); const t = get(id), L = t?.lines || [], li = L.map(l => l.w).lastIndexOf('npc'), said = L[li], hush = !!S.hush[id];
    const others = unread(), note = pull(), notes = (ROOM.notes || []).length;
    paint(q('.tk-top'), `<button class="btn tk-out" data-do="talkout">${ui('arrow-left')}<span>กลับไปที่แมพ</span></button>${note ? `<button class="btn btn-me tk-pull" data-do="talkout">${note}</button>` : ''}<span class="tk-gap"></span><button class="btn" data-do="talklist" aria-label="คุยกับใคร">${ui('users')}<span class="tk-l">คุยกับใคร</span>${others ? `<i class="tk-n">${others}</i>` : ''}</button><button class="btn" data-do="notes" aria-label="สมุดจด">${ui('book-open')}<span class="tk-l">สมุดจด</span>${notes ? `<i class="tk-c">${notes}</i>` : ''}</button>`, force);
    const who = (t?.who || []).filter(n => n !== myChar()?.name);
    paint(q('.tk-name'), `<b>${h(nm(id))}</b>${t?.role ? `<span class="tk-role">${h(t.role)}</span>` : ''}${feel(t)}${said?.hush ? '<small class="tk-h">กระซิบกับคุณ</small>' : ''}${who.length ? `<span class="tk-with"><small>คุยอยู่ด้วย</small> <small data-raw>${h(who.join(', '))}</small></span>` : ''}`, force);
    speech(t, said);
    // หลังประโยคล่าสุดของ NPC: สิ่งที่เราเพิ่งพูด แล้วรอคำตอบ
    const aft = q('.tk-after'), was2 = aft._h, wait = t ? t.wait : !S.err;
    paint(aft, L.slice(li + 1).slice(-3).map(l => line(t, l)).join('') + (S.err ? '<li class="sys"><span>ตอนนี้ยังคุยกับเขาไม่ได้</span></li>' : wait ? `<li class="tk-think"><span>${t && ROOM.npcAuto === false && !AI().on ? 'รอ DM ตอบ' : 'กำลังคิด'}</span><i></i><i></i><i></i></li>` : ''), force);
    const log = q('.tk-log'), tall = log.clientHeight, hist = (li > 0 ? L.slice(0, li) : []).map(l => line(t, l)).join(''), was = log._h; paint(log, hist, force); log.classList.toggle('none', !hist); if (was !== log._h || was2 !== aft._h) bottom();
    const r = t?.roll, j = t?.job, no = t?.shut ? 'ตอนนี้เขาไม่อยากคุย' : t?.here === false ? 'เขาอยู่คนละฉากกับคุณ' : S.err ? 'ลองคุยกับคนอื่นก่อน' : !isDM() && ROOM.combat.active && !ROOM.askAny && !myTurn() ? 'รอถึงตาของคุณก่อน ถึงจะคุยได้' : '';
    paint(q('.tk-acts'), `${r ? r.mine ? `<button class="tk-roll" data-do="tkroll">${ui('dices')}<b>ทอย</b>${Rules.SKILL[r.skill] ? `<span>${h(Rules.SKILL[r.skill].n)}</span><em>${bonus(r.skill)}</em>` : ''}</button>` : `<p class="tk-line"><span data-raw>${h(r.name)}</span> <span>กำลังจะทอย</span></p>` : ''}
      ${j?.state === 'offer' && !no && !r?.mine ? `<div class="tk-job"><small>มีเรื่องอยากให้ช่วย</small><b${j.x ? '' : ' data-raw'}>${h(j.t)}</b><div class="tk-rws">${reward(j)}</div><div class="tk-jb"><button class="btn btn-main" data-do="tkjob:1">รับ</button><button class="btn" data-do="tkjob:0">ไม่รับ</button></div></div>` : j?.state === 'on' ? `<div class="tk-job on"><small>รับปากไว้แล้ว</small><b${j.x ? '' : ' data-raw'}>${h(j.t)}</b><div class="tk-rws">${reward(j)}</div></div>` : ''}
      ${!no && !r?.mine && t?.chips?.length ? `<div class="tk-chips" data-scroll="tkc">${t.chips.map(c => `<button data-do="tkask:${h(c.f)}">${h(c.q)}</button>`).join('')}</div>` : ''}`, force);
    q('.tk-form').classList.toggle('hidden', !!no); const n = q('.tk-no'); n.classList.toggle('hidden', !no); if (n._no !== no) { n.textContent = no; n._no = no; }
    paint(q('.tk-ways'), WAYS.map(([k, w]) => `<button type="button" class="${S.how === k ? 'on' : ''}" aria-pressed="${S.how === k}" data-do="tkhow:${k}"><span>${w}</span>${k && k !== 'do' ? `<em>${bonus(k)}</em>` : ''}</button>`).join(''), force);
    paint(q('.tk-foot'), `<button type="button" class="tk-hush ${hush ? 'on' : ''}" aria-pressed="${hush}" data-do="tkhush">${ui(hush ? 'volume-x' : 'volume-2')}<b>กระซิบ</b><small>${hush ? byAI('มีแค่คุณ เขา และ DM ที่ได้ยิน', 'มีแค่คุณกับเขาที่ได้ยิน') : 'ทุกคนในฉากได้ยิน'}</small></button><button type="button" class="btn tk-give" data-do="tkgift">${ui('gift')}<span>ให้ของหรือเงิน</span></button>`, force);
    const i = q('#tk-t'); if (i.dataset.ph !== S.how + '.') { i.dataset.ph = S.how + '.'; i.placeholder = WAYS.find(w => w[0] === S.how)[2]; } i.classList.toggle('hush', hush); dim(); mark(t); if (log.clientHeight !== tall) bottom();
  }
  function open(id, listen) {
    if (ROOM.watch) return; if (isDM()) return DO.dmtalk(id); if (!get(id) && !mon(id)) return toast('ไม่เห็นเขาแล้ว', 'bad');
    if (S.id) settle(); Object.assign(S, { id, how: '', err: false, typed: '' }); delete S.mute[id]; UI.menu = false; closeModal(); if (BattleMap.selected) BattleMap.pick(null);
    build(); const i = q('#tk-t'); i.value = S.d[id] || ''; root.classList.remove('hidden'); $('#scr-room').inert = true; fit(); draw(true); grow(); bottom();
    if (matchMedia('(pointer: fine)').matches && !tiny()) i.focus(); else root.focus();
    if (!listen) act('TALK_OPEN', { id }).then(r => { if (S.id !== id) return; if (!r && !get(id)) S.err = true; drawTalk(true); });
  }
  function close(quiet) { if (!S.id) return; settle(); S.id = null; S.typed = ''; root.classList.add('hidden'); $('#scr-room').inert = false; root.style.removeProperty('--vh'); root.style.removeProperty('--vt'); if (!quiet) draw(true); }
  // เปิดจอคุยอยู่: ปุ่มลัดของแมพต้องไม่ทำงาน
  addEventListener('keydown', e => {
    if (!S.id || !$('#modal').classList.contains('hidden')) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); } else if (!root.contains(e.target)) e.stopImmediatePropagation();
  }, true);
  root?.addEventListener('keydown', e => e.stopPropagation());

  // ------------------------------------------------------------------ ทางเข้า: ใกล้ตัว รายชื่อ แถบได้ยินคนอื่นคุย และแจ้งเตือน
  const near = (b) => { const l = byNear(), n = l.filter(x => x.d <= 4 || x.m.ally && x.d <= 8).slice(0, 2); return n.map(({ m }) => b(`talk:${h(m.id)}`, 'message-circle', `คุยกับ${h(m.name)}`)).concat(l.length > n.length ? [b('talklist', 'users', 'คุยกับใคร')] : []); };
  const pic = (id) => mon(id) ? mface(mon(id)) : `<span class="face foe">${ui('user')}</span>`;
  const listRow = (id, note, n) => { const t = get(id); return `<li><button data-do="talk:${h(id)}">${pic(id)}<span class="tk-lb"><b>${h(nm(id))}</b>${t?.role ? `<small>${h(t.role)}</small>` : ''}</span>${feel(t)}${note || ''}${n ? `<i class="tk-n">${n}</i>` : ''}${ui('chevron-right')}</button></li>`; };
  function peopleModal() {
    UI.menu = false; draw(true); openModal('<div id="tk-people"></div>', () => {
      const el = $('#tk-people'); if (!el) return; const l = byNear().map(x => x.m.id), un = (id) => { const t = get(id); return t && forMe(t) ? fresh(t) : 0; }, ids = [...l.filter(un), ...l.filter(x => !un(x))], far = all().filter(t => t.mine && !l.includes(t.id));
      paint(el, `<h2>คุยกับใคร</h2>${ids.length ? `<ul class="tk-list">${ids.map(id => listRow(id, id === S.id ? '<small class="tk-m">คุยอยู่</small>' : '', un(id))).join('')}</ul>` : '<p class="empty">ตอนนี้ไม่เห็นใครให้คุยด้วย</p>'}${far.length ? `<h3>เคยคุยไว้</h3><ul class="tk-list">${far.map(t => listRow(t.id, '<small class="tk-m">ไม่อยู่ตรงนี้</small>', fresh(t))).join('')}</ul>` : ''}<button class="btn w100 tk-big" data-do="notes">${ui('book-open')}<span>สมุดจด</span></button>`);
    });
  }
  function bar() {
    if (ROOM.watch || isDM()) return ''; const out = [];
    for (const t of all()) {
      if (!fresh(t) || t.id === S.id) continue;
      if (forMe(t)) out.unshift(`<div class="tk-bar me"><span><b>${h(t.name)}</b> <span>${t.mine ? 'ตอบคุณแล้ว' : 'พูดกับคุณ'}</span></span><button class="btn btn-me" data-do="talk:${h(t.id)}">${ui('message-circle')}<span>เปิดดู</span></button></div>`);
      else if (!S.mute[t.id] && t.here !== false && Date.now() - lastAt(t) < 18e4) out.push(`<div class="tk-bar"><span><b data-raw>${h((t.who || []).join(', '))}</b> <span>กำลังคุยกับ</span> <b>${h(t.name)}</b></span><button class="btn" data-do="talkhear:${h(t.id)}">ฟังด้วย</button><button class="btn-ic" data-do="talkmute:${h(t.id)}" aria-label="ไม่ฟัง" title="ไม่ฟัง">${ui('x')}</button></div>`);
    }
    return out.slice(0, 2).join('');
  }
  const unread = () => all().filter(t => t.id !== S.id && forMe(t)).reduce((n, t) => n + fresh(t), 0);
  function topBtn(el) {
    if (!el) return; const dm = isDM(), n = dm ? waiting().length : unread(), on = !ROOM.watch && (dm ? n > 0 && UI.mode === 'play' : myChar() && (n > 0 || !tiny() && seeAll().length > 0)), w = dm ? 'NPC รอตอบ' : 'คุยกับใคร';
    el.classList.toggle('hidden', !on); el.classList.toggle('btn-me', n > 0); el.dataset.do = dm ? 'dmtalk' : 'talklist'; const html = `${ui('message-circle')}<span>${w}</span>${n ? `<i class="tk-n">${n}</i>` : ''}`; if (el._t !== html) { el._t = html; el.innerHTML = html; el.setAttribute('aria-label', w); }
  }
  function notice(a, b) {
    for (const t of b.talks || []) {
      const p = (a?.talks || []).find(x => x.id === t.id);
      if (b.isDM) { if (t.wait && !p?.wait && !t.thinking && !b.npcAuto && !(UI.panel === 'talk' && UI.tkd?.id === t.id)) { const l = [...t.lines].reverse().find(x => x.w !== 'npc' && x.w !== 'sys'); if (l) rawToast(`${l.n} > ${t.name}: ${cut(show(l), 90)}`, 'gold'); } continue; }
      if (b.watch || S.id === t.id || !forMe(t)) continue; const l = (t.lines || []).filter(x => x.w === 'npc' && x.at > lastAt(p)).pop(); if (l && l.at > (S.seen[t.id] || 0)) rawToast(`${t.name}: ${cut(show(l), 90)}`, 'gold');
    }
    if (!b.isDM && !b.watch && a?.notes && (b.notes || []).length > a.notes.length) toast('จดลงสมุดแล้ว', 'good');
  }

  // ------------------------------------------------------------------ สมุดจด
  function notesModal() {
    UI.menu = false; draw(true); openModal('<div id="tk-notes"></div>', () => {
      const el = $('#tk-notes'), l = ROOM.notes || []; if (!el) return;
      paint(el, `<h2>สมุดจด</h2><p class="hint">เรื่องที่คุณได้ยินจากคนต่าง ๆ จดให้เอง</p>${l.length ? `<ul class="tk-notes">${l.map(n => `<li><div><b>${h(n.npc)}</b>${n.sc ? `<small>${h(n.sc)}</small>` : ''}</div><p${n.x ? '' : ' data-raw'}>${h(n.t)}</p>${ROOM.watch ? '' : `<button class="btn-ic" data-act="TALK_NOTE_DEL" data-p="${P({ id: n.id })}" aria-label="ลบ" title="ลบ">${ui('x')}</button>`}</li>`).join('')}</ul>` : '<p class="empty">ยังไม่มีอะไร ลองคุยกับคนแถวนี้ดู</p>'}`);
    });
  }

  // ------------------------------------------------------------------ ให้ของหรือเงิน: เลือกก่อน แล้วค่อยกดให้
  function giftModal() {
    const id = S.id; if (!id) return; UI.tkg = { n: '', item: '' }; openModal('<div id="tk-gift"></div>', () => giftDraw());
  }
  function giftDraw(force) {
    const el = $('#tk-gift'), c = myChar(), id = S.id; if (!el || !c) return; const inv = c.inventory || [], g = UI.tkg, pickd = g.item && inv.find(i => i.uid === g.item);
    paint(el, `<h2>ให้ของหรือเงิน</h2><p class="tk-to"><small>ให้กับ</small> <b>${h(nm(id))}</b></p><h3>เงิน</h3><div class="tk-money"><span>${ic('two-coins')}<b>${+c.gold || 0} G</b></span>${inp('tkg.n', { type: 'number', cls: 'num', label: 'จำนวนเงินที่จะให้', ph: '0' })}<button class="btn btn-main" data-do="tkgold">ให้เงิน</button></div><h3>ของในกระเป๋า</h3>${inv.length ? `<div class="tk-inv" data-scroll="tkinv">${inv.map((i, n) => `<button class="${g.item === i.uid ? 'on' : ''}" aria-pressed="${g.item === i.uid}" data-do="tkitem:${n}">${ic(i.icon)}<b>${h(i.name)}</b>${i.qty > 1 ? `<small>x${+i.qty}</small>` : ''}</button>`).join('')}</div>${pickd ? `<div class="tk-sure"><b>${h(pickd.name)}</b><button class="btn btn-main" data-do="tkgive">ให้เลย</button></div>` : ''}` : '<p class="empty">กระเป๋าว่างอยู่</p>'}`, force);
  }
  const give = async (p) => { if (await act('TALK_GIVE', { id: S.id, ...p })) closeModal(); };

  // ------------------------------------------------------------------ DM: พูดเป็น NPC ตัวไหนก็ได้
  // หน้าแก้ตัวตนโชว์คำแปล แต่ช่องที่ไม่ได้แก้ต้องส่งต้นฉบับไทยกลับ ไม่งั้นคนที่ใช้ภาษาไทยจะเห็นเป็นอังกฤษ
  let origin = new Map();
  const eachText = (o, f) => { for (const [k, v] of Object.entries(o)) if (v && typeof v === 'object') eachText(v, f); else if (typeof v === 'string' && !['id', 'how', 'skill'].includes(k)) o[k] = f(v); return o; };
  const showIn = m => { origin = new Map(); if (LANG === 'en') eachText(m, v => { const s = TR(v); if (s !== v) origin.set(s, v); return s; }); };
  const showBack = m => eachText(structuredClone(m), v => origin.get(v) ?? v);
  const waiting = () => all().filter(t => t.wait && !t.thinking && !t.shut);
  const D = () => UI.tkd ??= { id: null, t: '', k: '', to: '', key: '', skill: 'persuade', dc: 13 };
  function deskList() {
    const w = (t) => t.wait && !t.thinking, l = [...all()].sort((a, b) => !!w(b) - !!w(a) || (b.at || lastAt(b)) - (a.at || lastAt(a))), rest = (ROOM.monsters || []).filter(m => !m.away && !m.down && !get(m.id));
    return `<div class="panel tkd"><header><b>คุยเป็น NPC</b><button class="btn-ic" data-set="panel=null" aria-label="ปิด">${ui('x')}</button></header><div class="cols"><section><h3>ที่คุยกันอยู่</h3>${l.length ? `<ul class="tk-list">${l.map(t => { const x = last(t); return `<li><button data-do="dmtalk:${h(t.id)}" class="${w(t) ? 'hot' : ''}">${pic(t.id)}<span class="tk-lb"><b>${h(t.name)}</b>${x ? `<small>${x.w === 'npc' || x.w === 'sys' ? '' : `<span data-raw>${h(x.n)}</span> `}<span${x.x ? '' : ' data-raw'}>${h(x.x ? x.t : cut(x.t, 70))}</span></small>` : ''}</span>${t.wait ? `<span class="tag ${t.thinking ? '' : 'gold'}">${t.thinking ? 'กำลังคิด' : 'รอคุณตอบ'}</span>` : ''}${t.shut ? '<span class="tag">ปิดอยู่</span>' : ''}${t.here === false ? '<span class="tag">คนละฉาก</span>' : ''}${ui('chevron-right')}</button></li>`; }).join('')}</ul>` : '<p class="empty">ยังไม่มีใครคุยกับ NPC</p>'}</section>
      <section><h3>เริ่มพูดเป็นตัวไหน</h3>${rest.length ? `<div class="row wrap gap8">${rest.map(m => `<button class="pick" data-do="dmtalk:${h(m.id)}">${mface(m)}<span>${h(m.name)}</span></button>`).join('')}</div>` : '<p class="hint">เสกตัวละครลงแมพก่อน</p>'}<button class="btn tkd-auto" aria-pressed="${!!ROOM.npcAuto}" data-act="SET_OPT" data-p="${P({ k: 'npcAuto', v: !ROOM.npcAuto })}">${ui(ROOM.npcAuto ? 'check' : 'x')}<span>${ROOM.npcAuto ? 'NPC ตอบเองอยู่' : 'คุณตอบแทน NPC เอง'}</span></button></section></div></div>`;
  }
  // ผู้เล่นกระซิบมา คำตอบก็กระซิบกลับคนนั้นไว้ก่อน DM เปลี่ยนได้ และไม่เปลี่ยนให้ระหว่างที่พิมพ์ค้างอยู่
  function aim(t) {
    const d = D(), l = [...(t?.lines || [])].reverse().find(x => x.w !== 'npc' && x.w !== 'sys'), k = l ? l.id : ''; if (d.at === k || String(d.t || '').trim()) return; d.at = k;
    if (l?.hush && ROOM.party.some(p => p.key === l.w)) { d.to = l.w; d.auto = true; } else if (d.auto) { d.to = ''; d.auto = false; } const s = $('#i-tkd-to'); if (s && s.value !== d.to) s.value = d.to;
  }
  // โครงแผงอยู่นิ่ง ส่วนที่เปลี่ยนบ่อย (หัว ประวัติ แผงขวา) วาดแยก จึงเห็นข้อความใหม่ได้ระหว่างพิมพ์
  function panel() {
    const d = D(); if (d.id && !get(d.id) && !mon(d.id)) d.id = null; if (!d.id) return deskList(); if (d.to && !ROOM.party.some(p => p.key === d.to)) d.to = ''; aim(get(d.id));
    return `<div class="panel tkd one"><header><div id="tkd-top"></div><button class="btn-ic" data-set="panel=null" aria-label="ปิด">${ui('x')}</button></header><div class="cols"><section><ol id="tkd-log" class="tkd-log" tabindex="0" aria-label="ที่คุยกันมา"></ol>
      <div class="tkd-say"><div class="row wrap gap8">${seg('tkd.k', [['', 'พูด'], ['do', 'ทำท่า']])}<label class="tkd-to"><span>ใครได้ยิน</span>${pick1('tkd.to', [['', 'ทุกคนในฉาก'], ...ROOM.party.map(p => [p.key, p.char.name])], { label: 'ใครได้ยิน' })}</label></div><div class="tkd-row">${area('tkd.t', { ph: d.k === 'do' ? 'เขาทำอะไร' : 'พูดเป็นตัวนี้', max: 300, rows: 2, label: 'พูดเป็นตัวนี้' })}<button class="btn btn-main" data-do="tkdsay">${ui('send')}<span>พูด</span></button></div></div><div id="tkd-drafts"></div></section><section id="tkd-side"></section></div></div>`;
  }
  function desk(force) {
    const top = $('#tkd-top'); if (UI.panel !== 'talk' || !top) return; const d = D(), id = d.id, t = get(id), M = t?.mind, p = (o) => P({ id, ...o }), eye = `<small class="tkd-dm">${ui('eye-off')}<span>เฉพาะ DM เห็น</span></small>`; aim(t);
    paint(top, `<button class="btn-ic" data-do="dmtalk" aria-label="กลับไปรายชื่อ" title="กลับไปรายชื่อ">${ui('arrow-left')}</button>${pic(id)}<span class="tkd-n"><b>${h(nm(id))}</b>${t?.role ? `<small>${h(t.role)}</small>` : ''}</span><span class="tkd-mood"><button class="btn-ic" data-act="TALK_SET" data-p="${p({ mood: Math.max(-3, (t?.mood || 0) - 1) })}" aria-label="ชอบน้อยลง" title="ชอบน้อยลง">${ui('minus')}</button>${feel(t)}<button class="btn-ic" data-act="TALK_SET" data-p="${p({ mood: Math.min(3, (t?.mood || 0) + 1) })}" aria-label="ชอบมากขึ้น" title="ชอบมากขึ้น">${ui('plus')}</button></span><button class="btn ${t?.shut ? 'btn-me' : ''}" data-act="TALK_SET" data-p="${p({ shut: !t?.shut })}">${t?.shut ? 'เปิดให้คุย' : 'ปิดไม่ให้คุย'}</button>`, force);
    const log = $('#tkd-log'), was = log._h; paint(log, ((t?.lines || []).map(l => line(t, l, true)).join('') + (t?.thinking ? '<li class="tk-think"><span>กำลังคิด</span><i></i><i></i><i></i></li>' : t?.wait ? '<li class="sys"><span>รอคุณตอบ</span></li>' : '')) || '<li class="sys"><span>ยังไม่ได้คุยกัน พิมพ์ข้างล่างเพื่อเริ่มก่อนได้เลย</span></li>', force); if (was !== log._h) log.scrollTop = log.scrollHeight;
    paint($('#tkd-drafts'), t?.drafts?.length ? `<small class="tkd-dm">${ui('eye-off')}<span>คำตอบที่เตรียมให้ แตะเพื่อพูดเลย</span></small>${t.drafts.map((x, i) => `<div class="tkd-d"><button data-do="tkddraft:${i}">${h(x.t)}</button><button class="btn-ic" data-do="tkdfix:${i}" aria-label="แก้ก่อนพูด" title="แก้ก่อนพูด">${ui('pencil')}</button></div>`).join('')}` : '', force);
    const has = (k) => ROOM.party.some(x => x.key === k); if (ROOM.party.length && !has(d.key)) d.key = (t?.lines || []).map(l => l.w).reverse().find(has) || ROOM.party[0].key;
    const j = t?.job || M?.job, r = t?.roll, K = M?.knows || [], J = { offer: 'เสนอไว้', on: 'รับแล้ว', done: 'เสร็จแล้ว' };
    paint($('#tkd-side'), `<div class="tkd-sec"><header><b>เรื่องที่เขารู้</b>${eye}</header>${K.length ? `<ul class="tkd-k">${K.map(k => `<li class="${k.told ? 'told' : ''}"><div><small>${HOWN[k.how] || ''}</small>${k.how === 'roll' && k.dc ? ` <small>DC ${+k.dc}</small>` : ''}${k.told ? ' <small class="ok">บอกไปแล้ว</small>' : ''}<p>${h(k.t)}</p></div><button class="btn" data-do="tkdfact:${h(k.id)}">${k.told ? 'บอกอีกครั้ง' : 'บอกเรื่องนี้'}</button></li>`).join('')}</ul>` : '<p class="hint">ยังไม่ได้ใส่ พิมพ์ตอบเองได้ทุกเมื่อ</p>'}</div>
      <div class="tkd-sec"><header><b>ขอให้ทอย</b></header>${r ? `<p><b data-raw>${h(r.name)}</b> <span>กำลังจะทอย</span> <span>${h(Rules.SKILL[r.skill]?.n || '')}</span>${r.dc ? ` <span>DC ${+r.dc}</span>` : ''}</p>` : ''}${ROOM.party.length ? `<div class="tkd-call">${pick1('tkd.key', ROOM.party.map(x => [x.key, x.char.name]), { label: 'ใครทอย' })}${pick1('tkd.skill', Rules.SKILLS.map(s => [s.k, s.n]), { label: 'ทักษะ' })}<label><span>ต้องได้</span>${inp('tkd.dc', { type: 'number', cls: 'num', label: 'ต้องได้' })}</label><button class="btn" data-do="tkdcall">${ui('dices')}<span>ขอให้ทอย</span></button></div>` : '<p class="hint">ยังไม่มีผู้เล่นในห้อง</p>'}</div>
      ${j?.t ? `<div class="tkd-sec"><header><b>เรื่องที่ขอให้ช่วย</b>${J[j.state] ? `<span class="tag">${J[j.state]}</span>` : ''}</header><p${j.x ? '' : ' data-raw'}>${h(j.t)}</p>${j.who?.length ? `<p class="tk-m"><span>คนที่รับ</span> <span data-raw>${h(j.who.join(', '))}</span></p>` : ''}<div class="tk-rws">${reward(j)}</div>${j.state === 'done' ? '' : `<button class="btn ${j.state === 'on' ? 'btn-main' : ''}" data-act="TALK_PAID" data-p="${p({})}" ${j.state === 'on' ? '' : 'data-ask="ยังไม่มีใครรับ จ่ายรางวัลเลยไหม"'}>${ui('check')}<span>ช่วยสำเร็จ จ่ายรางวัล</span></button>`}</div>` : ''}
      ${t?.got?.length ? `<div class="tkd-sec"><header><b>ของที่ได้จากผู้เล่น</b></header><div class="tk-rws">${t.got.map(x => `<span class="tk-rw"><span>${h(x)}</span></span>`).join('')}</div></div>` : ''}
      <div class="tkd-sec"><header><b>ตัวตนของเขา</b>${eye}</header>${M ? `<dl class="tkd-m">${[['นิสัย', M.voice], ['อยากได้', M.wants], ['ความลับ', M.secret]].filter(x => x[1]).map(([a, b]) => `<dt>${a}</dt><dd>${h(b)}</dd>`).join('')}</dl>` : ''}<div class="row wrap gap8"><button class="btn" data-do="tkdmind">${ui('pencil')}<span>แก้ตัวตนและเรื่องที่รู้</span></button>${M?.own ? `<button class="btn btn-quiet" data-act="TALK_SET" data-ask="ทิ้งที่แก้ไว้ แล้วใช้ตัวตนเดิม?" data-p="${p({ mind: null })}">${ui('undo-2')}<span>ใช้ตัวตนเดิม</span></button>` : ''}<button class="btn btn-quiet" data-act="TALK_CLEAR" data-ask="ลบที่คุยกันทั้งหมด?" data-p="${p({})}">${ui('trash')}<span>ล้างที่คุยกัน</span></button></div></div>`, force);
    mark(t);
  }
  const sayAs = (p) => { const d = D(); return act('TALK_AS', { id: d.id, ...p, to: d.to || '' }); };
  async function deskSay() {
    const d = D(), t = String(d.t || '').trim(), id = d.id; if (!t || S.dbusy) return; S.dbusy = true; const r = await sayAs({ t, ...(d.k && { k: d.k }) }); S.dbusy = false; if (!r) return;
    if (d.id === id) { const i = $('#i-tkd-t'); if (String(d.t).trim() === t) { d.t = ''; if (i) i.value = ''; } draw(true); $('#i-tkd-t')?.focus(); } else if (String(S.dd[id] || '').trim() === t) S.dd[id] = '';
  }
  document.addEventListener('keydown', e => { if (e.target.id === 'i-tkd-t' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); D().t = e.target.value; deskSay(); } });
  // แก้ตัวตน: ฟอร์มนิ่ง ไม่วาดใหม่ตามห้อง ที่พิมพ์ไว้จึงไม่หาย
  function mindForm() {
    const el = $('#tk-mind'), F = UI.mind; if (!el) return;
    paint(el, `<h2>แก้ตัวตนและเรื่องที่รู้</h2><p class="tkd-dm">${ui('eye-off')}<span>เฉพาะ DM เห็น</span></p><div class="stack">${field('บทบาท', inp('mind.role', { max: 60, ph: 'เช่น เจ้าของโรงเตี๊ยม' }))}${field('นิสัยและน้ำเสียง', area('mind.voice', { max: 300 }))}${field('อยากได้อะไร', area('mind.wants', { max: 300 }))}${field('ความลับ', area('mind.secret', { max: 400 }))}
    <h3>เรื่องที่เขารู้</h3>${F.knows.map((k, i) => `<div class="tkm-k">${field('คำถามให้ผู้เล่นแตะ', inp(`mind.knows.${i}.q`, { max: 60, ph: 'เช่น เกิดอะไรขึ้นที่นี่' }))}${field('คำตอบของเขา', area(`mind.knows.${i}.t`, { max: 400 }))}<div class="tkm-r">${pick1(`mind.knows.${i}.how`, HOW, { label: 'บอกเมื่อไหร่' })}<label><span>ต้องได้</span>${inp(`mind.knows.${i}.dc`, { type: 'number', cls: 'num', label: 'ต้องได้' })}</label><button class="btn btn-quiet" data-do="tkmdel:${i}">${ui('trash')}<span>เอาออก</span></button></div></div>`).join('')}<button class="btn" data-do="tkmadd">${ui('plus')}<span>เพิ่มเรื่องที่รู้</span></button>
    <h3>เรื่องที่ขอให้ช่วย</h3>${field('ขอให้ช่วยอะไร', inp('mind.job.t', { max: 200, ph: 'เว้นว่างถ้าไม่มี' }))}<div class="tkm-j">${field('เงิน (G)', inp('mind.job.gold', { type: 'number', cls: 'num' }))}${field('XP', inp('mind.job.xp', { type: 'number', cls: 'num' }))}${field('ไอเทม', inp('mind.job.item', { max: 60 }))}</div><button class="btn btn-main" data-do="tkmsave">บันทึก</button></div>`, true);
  }

  Object.assign(DO, {
    talk: (id) => open(id), talkhear: (id) => open(id, true), talkout: () => close(), talklist: peopleModal, talkmute(id) { S.mute[id] = true; mark(get(id)); draw(true); }, notes: notesModal,
    tkskip: () => settle(), tkhow(k) { S.how = S.how === k ? '' : k; drawTalk(true); q('#tk-t').focus(); }, tkhush() { S.hush[S.id] = !S.hush[S.id]; drawTalk(true); },
    tkask(f, b) { b.disabled = true; act('TALK_ASK', { id: S.id, f, hush: !!S.hush[S.id] }).then(() => { b.disabled = false; }); }, tkroll(_, b) { b.disabled = true; act('TALK_ROLL', { id: S.id }).then(() => { b.disabled = false; }); }, tkjob(v) { act('TALK_JOB', { id: S.id, ok: v === '1' }); },
    tkgift: giftModal, tkgold() { const n = Math.floor(+UI.tkg?.n || 0); if (n < 1) return toast('ใส่จำนวนเงินก่อน', 'bad'); give({ gold: n }); }, tkitem(i) { const x = (myChar()?.inventory || [])[+i]; UI.tkg.item = !x || UI.tkg.item === x.uid ? '' : x.uid; giftDraw(true); }, tkgive() { if (UI.tkg?.item) give({ item: UI.tkg.item }); },
    dmtalk(id) {
      if (!isDM() || ROOM.watch) return; document.activeElement?.blur?.(); const d = D(); if (d.id) S.dd[d.id] = d.t; Object.assign(d, { id: id || null, t: id && S.dd[id] || '', k: '', to: '', key: '', at: null, auto: false }); UI.menu = false; UI.mode = 'play'; UI.panel = 'talk';
      if (BattleMap.selected) BattleMap.pick(null); if (!$('#modal').classList.contains('hidden')) closeModal(); if (id && !get(id)) api('act', { type: 'TALK_SET', id }); draw(true); if (id && matchMedia('(pointer: fine)').matches) $('#i-tkd-t')?.focus();
    },
    tkdsay: deskSay, tkdfact(f) { const d = D(); act('TALK_FACT', { id: d.id, f, to: d.to || '' }); }, tkddraft(i) { const x = get(D().id)?.drafts?.[+i]; if (x) x.f ? DO.tkdfact(x.f) : sayAs({ t: x.t }); }, tkdfix(i) { const x = get(D().id)?.drafts?.[+i]; if (!x) return; document.activeElement?.blur?.(); D().t = LANG === 'en' ? TR(x.t) : x.t; draw(true); $('#i-tkd-t')?.focus(); },
    tkdcall() { const d = D(); act('TALK_CALL', { id: d.id, key: d.key, skill: d.skill, dc: +d.dc || 13 }, 'ขอให้ทอยแล้ว'); },
    tkdmind() { const t = get(D().id), M = t?.mind || {}, j = M.job || t?.job || {}; UI.mind = { id: D().id, role: M.role || t?.role || '', voice: M.voice || '', wants: M.wants || '', secret: M.secret || '', knows: (M.knows || []).map(k => ({ ...k, dc: k.dc ?? 13 })), job: { t: j.t || '', gold: j.gold || '', xp: j.xp || '', item: j.item || '' } }; showIn(UI.mind); openModal('<div id="tk-mind"></div>', null, 'wide'); mindForm(); },
    tkmadd() { UI.mind.knows.push({ t: '', q: '', how: 'free', dc: 13 }); mindForm(); }, tkmdel(i) { UI.mind.knows.splice(+i, 1); mindForm(); },
    async tkmsave() {
      const { id, role, voice, wants, secret, knows, job: j } = showBack(UI.mind), job = String(j.t).trim() ? { t: j.t.trim(), gold: +j.gold || 0, xp: +j.xp || 0, item: String(j.item || '').trim() } : null;
      if (await act('TALK_SET', { id, mind: { role, voice, wants, secret, knows: knows.filter(k => k.t.trim()).map(k => ({ ...(k.id && { id: k.id }), t: k.t.trim(), q: String(k.q || '').trim(), how: k.how, dc: +k.dc || 13, ...(k.skill && { skill: k.skill }) })), job } }, 'บันทึกแล้ว')) closeModal();
    },
  });
  // คำขอในกล่องงานของ DM: มีคนรอ NPC ตอบ
  const inbox = () => waiting().map(t => { const l = [...(t.lines || [])].reverse().find(x => x.w !== 'npc' && x.w !== 'sys' && x.k !== 'roll'); return `<div class="slip ask" ${l && ROOM.tint?.[l.w] != null ? `style="${tintCss(l.w)}"` : ''}><p><b data-raw>${h(l?.n || '')}</b> <span>คุยกับ</span> <b>${h(t.name)}</b></p>${l ? `<q class="pen"${l.x ? '' : ' data-raw'}>${h(l.t)}</q>` : ''}<div class="row wrap gap4 ask-b"><button class="btn btn-main" data-do="dmtalk:${h(t.id)}">${ui('message-circle')}<span>ตอบเป็นตัวนี้</span></button></div></div>`; });
  const reset = () => { close(true); Object.assign(S, { how: '', hush: {}, d: {}, seen: {}, mute: {}, init: false, dd: {} }); UI.tkd = null; UI.mind = null; };
  return { draw: drawTalk, near, bar, topBtn, notice, panel, inbox, waiting: () => waiting().length, reset, open, close, get on() { return S.id; } };
})();
