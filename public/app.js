/* =====================================================================
   D&D Table Helper — client
   ===================================================================== */
const socket = io();
const G = window.GAME;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const h = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const api = (ev, data = {}) => new Promise(res => socket.emit(ev, data, r => res(r || {})));
const mod = (s) => Math.floor(((s || 10) - 10) / 2);
const fmt = (n) => (n >= 0 ? '+' : '') + n;
const pct = (a, b) => b > 0 ? Math.max(0, Math.min(100, (a / b) * 100)) : 0;
// ภาพแมพที่มากับเกมมีรูปย่อคู่กัน ใช้ในรายการ จะได้ไม่ต้องโหลดภาพเต็ม
const thumb = (id) => /^art:(place|map)-\w+\.webp$/.test(id || '') ? img(id.replace('.webp', '.s.webp')) : img(id);
const img = (id) => !id ? '' : id.startsWith('art:') ? `/art/${id.slice(4)}${id.includes('.') ? '' : '.svg'}` : `/img/${encodeURIComponent(id)}`;
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } },
  del(k) { try { localStorage.removeItem(k); } catch { } },
};

let ME = null;           // my profile
let ROOM = null;         // current room view
let currentRoomCode = null;
// หน้าต่าง "ดูจอผู้เล่น" ของ DM: ?watch=ชื่อผู้เล่น หรือ * (จอรวมของโต๊ะ) &room=รหัสห้อง
const Q = new URLSearchParams(location.search), WATCH = Q.get('watch') && Q.get('room') ? { as: Q.get('watch'), code: Q.get('room') } : null;
const dice = { count: 1, mod: 0, mode: 'NORMAL' };
const prefs = { sound: !WATCH && store.get('dnd.sound', true), anim: store.get('dnd.anim', true), dim: store.get('dnd.dim', false), read: store.get('dnd.read', false), duel: store.get('dnd.duel', true), fx: store.get('dnd.fx', null) };
// ภาพเคลื่อนไหว: ถ้าไม่ได้เลือกเองในเกม จะทำตามที่เครื่องตั้งไว้
const OSCALM = matchMedia('(prefers-reduced-motion: reduce)'), calmNow = () => prefs.fx == null ? OSCALM.matches : !prefs.fx, applyCalm = () => document.documentElement.classList.toggle('calm', calmNow());
applyCalm(); OSCALM.addEventListener?.('change', applyCalm);
function askCalm() {
  if (prefs.fx != null || !OSCALM.matches || WATCH || $('#calm-ask')) return; const e = document.createElement('div'); e.id = 'calm-ask'; e.setAttribute('role', 'dialog'); e.setAttribute('aria-label', 'เอฟเฟกต์');
  e.innerHTML = '<p>เครื่องนี้ตั้งให้ลดภาพเคลื่อนไหวไว้ เอฟเฟกต์ตอนสู้เลยเบาลง</p><div><button class="btn btn-main" data-fx="1">เปิดเอฟเฟกต์เต็ม</button><button class="btn" data-fx="">แบบเบาก็พอ</button></div>';
  e.addEventListener('click', (ev) => { const b = ev.target.closest('[data-fx]'); if (!b) return; prefs.fx = !!b.dataset.fx; store.set('dnd.fx', prefs.fx); applyCalm(); e.remove(); toast('เปลี่ยนได้ที่เมนู ☰ มุมขวาบน'); }); document.body.append(e);
}
const applyDim = () => document.documentElement.toggleAttribute('data-dim', prefs.dim); applyDim();

// ------------------------------------------------------------------ UI helpers
function show(id) { $$('.screen').forEach(s => s.classList.toggle('hidden', s.id !== id)); window.scrollTo(0, 0); }
function toast(msg, tone = '') {
  const t = document.createElement('div'); t.className = 'toast ' + tone; t.textContent = msg;
  $('#toasts').appendChild(t); setTimeout(() => t.classList.add('out'), 2800); setTimeout(() => t.remove(), 3300);
}
async function call(ev, data, okMsg) {
  const r = await api(ev, data);
  if (r.error) { toast(r.error, 'bad'); return null; }
  if (okMsg) toast(okMsg, 'good');
  return r;
}
const act = (type, data = {}, okMsg) => WATCH ? (toast('หน้านี้ดูได้อย่างเดียว'), null) : (window.onAct?.(type), 0) || call('act', { type, ...data, ...(type === 'AI_SET' && { lang: LANG }) }, okMsg);

let modalLive = null;
function openModal(html, live, cls = '') {
  $('#modal .modal-box').className = 'modal-box ' + cls; $('#modal-body').onclick = null; $('#modal-body').innerHTML = html;
  $('#modal').classList.remove('hidden');
  modalLive = live || null;
  if (modalLive) modalLive();
}
function closeModal() { $('#modal').classList.add('hidden'); $('#modal-body').innerHTML = ''; $('#modal-body').onclick = null; modalLive = null; document.dispatchEvent(new Event('modal-closed')); }
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal' || e.target.closest('[data-close]')) closeModal(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });

// ------------------------------------------------------------------ audio
let actx = null;
function audio() { if (!actx) { const C = window.AudioContext || window.webkitAudioContext; if (C) actx = new C(); } if (actx?.state === 'suspended') actx.resume(); return actx; }
function sfxDice() {
  if (!prefs.sound) return; const c = audio(); if (!c) return;
  [0, .1, .22, .38, .58, .8].forEach((t, i) => {
    const o = c.createOscillator(), g = c.createGain(); o.type = i % 2 ? 'sine' : 'triangle';
    o.frequency.setValueAtTime(180 + Math.random() * 240, c.currentTime + t); o.frequency.exponentialRampToValueAtTime(60, c.currentTime + t + .08);
    g.gain.setValueAtTime((1 - i / 7) * .3, c.currentTime + t); g.gain.exponentialRampToValueAtTime(.001, c.currentTime + t + .08);
    o.connect(g); g.connect(c.destination); o.start(c.currentTime + t); o.stop(c.currentTime + t + .1);
  });
}
function sfxCrit(good) {
  if (!prefs.sound) return; const c = audio(); if (!c) return;
  const notes = good ? [523.25, 659.25, 783.99, 1046.5] : [220, 160, 110];
  notes.forEach((f, i) => {
    const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + i * .12;
    o.type = good ? 'triangle' : 'sawtooth'; o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(.25, t); g.gain.exponentialRampToValueAtTime(.001, t + .45);
    o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + .5);
  });
}

function sfxPop(k) {
  if (!prefs.sound) return; const c = audio(); if (!c) return; const f = k === 'lol' ? [392, 494] : k === 'wow' ? [587, 880] : [440, 587];
  f.forEach((x, i) => { const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + i * .08; o.type = 'triangle'; o.frequency.setValueAtTime(x, t); g.gain.setValueAtTime(.1, t); g.gain.exponentialRampToValueAtTime(.001, t + .16); o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + .18); });
}

// ------------------------------------------------------------------ AUTH
$$('[data-auth]').forEach(b => b.onclick = () => {
  $$('[data-auth]').forEach(x => x.classList.toggle('active', x === b));
  $('#form-login').classList.toggle('hidden', b.dataset.auth !== 'login');
  $('#form-register').classList.toggle('hidden', b.dataset.auth !== 'register');
  $('#auth-err').classList.add('hidden');
});
// บอกว่าผิดตรงไหนใต้ช่องที่เพิ่งกรอก
function authErr(m, form) { const e = $('#auth-err'), code = $('#form-code'); (form || (code.classList.contains('hidden') ? $('#form-login') : code)).append(e); e.textContent = m; e.classList.remove('hidden'); }
$('#form-login').onsubmit = async e => {
  e.preventDefault(); const f = e.target;
  const r = await api('login', { username: f.username.value, password: f.password.value });
  if (r.error) return authErr(r.error, f);
  store.set('dnd.token', r.token); ME = r.me; route();
};
$('#form-register').onsubmit = async e => {
  e.preventDefault(); const f = e.target;
  const r = await api('register', { username: f.username.value, password: f.password.value });
  if (r.error) return authErr(r.error, f);
  store.set('dnd.token', r.token); ME = r.me; route();
};
$$('[data-logout]').forEach(b => b.onclick = async () => {
  await api('logout', { token: store.get('dnd.token') });
  store.del('dnd.token'); store.del('dnd.room'); BattleMap.reset(); ME = null; ROOM = null; currentRoomCode = null; show('scr-auth');
});
socket.on('me', m => { ME = m; if (!$('#scr-home').classList.contains('hidden')) renderHome(); toast('ยศของคุณเปลี่ยนเป็น ' + (m.role === 'dm' ? 'DM' : 'ผู้เล่น'), 'gold'); });

// มาจากลิงก์ชวน: ไม่ต้องสมัคร ใส่ชื่อ เลือกอาชีพ แล้วเข้าโต๊ะได้เลย
let GUEST = null, HOST = false, NET = { on: false, state: 'off' }, BACK = (Q.get('back') || '').replace(/[^a-f0-9]/g, '');
async function askLogin(plain) {
  if (BACK) { const r = await api('comeBack', { back: BACK }); BACK = ''; if (!r.error) { store.set('dnd.token', r.token); ME = r.me; return route(); } show('scr-auth'); return authErr(r.error); }
  if (INVITE && !plain) { if (GUEST && !$('#scr-create').classList.contains('hidden')) return; const r = await api('peekRoom', { code: INVITE }); if (!r.error && !r.full) { GUEST = r; ME = { guest: true, role: 'player', username: '', hasCharacter: false, character: null }; return openCreator(true); } show('scr-auth'); return authErr(r.full ? 'ห้องนี้เต็มแล้ว ถ้าเคยเล่นห้องนี้ให้เข้าสู่ระบบ' : r.error); }
  GUEST = null; ME = null; show('scr-auth'); $('#auth-host').classList.toggle('hidden', !HOST || !!INVITE); $('#form-code').classList.toggle('hidden', !!INVITE); if (INVITE) { $('#auth-invite').classList.remove('hidden'); $('#auth-invite').innerHTML = `เข้าสู่ระบบแล้วจะพาเข้าห้อง <b class="code">${h(INVITE)}</b> ให้เลย`; }
}
async function beGuest() { if (!GUEST || store.get('dnd.token')) return true; const r = await api('guest', { code: INVITE, name: $('#cr-name').value.trim() }); if (r.error) { toast(r.error, 'bad'); return false; } store.set('dnd.token', r.token); ME = r.me; return true; }
$('#form-code').onsubmit = async e => { e.preventDefault(); const c = $('#auth-code').value.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (c.length !== 5) return authErr('รหัสห้องมี 5 ตัว'); INVITE = c; await askLogin(); if (!GUEST) { INVITE = ''; $('#form-code').classList.remove('hidden'); $('#auth-invite').classList.add('hidden'); } };
$('#btn-host').onclick = async () => { audio(); const r = await api('hostStart'); if (r.error) return authErr(r.error); store.set('dnd.token', r.token); ME = r.me; const mine = await api('myRooms'); if (mine.rooms?.length) return enter(); const n = await api('createRoom', {}); n.code ? joinRoom(n.code) : enter(); };
socket.on('net', n => { NET = n; if (typeof DO.netui === 'function') DO.netui(); if (ROOM) draw(true); });
function route() {
  if (!ME) return show('scr-auth');
  if (!ME.hasCharacter && ME.role !== 'dm') return openCreator(true);
  enter();
}
// ลิงก์ชวน /?join=รหัส เข้าโต๊ะให้เลยหลังล็อกอินหรือสร้างตัวละครเสร็จ
let INVITE = (Q.get('join') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
function enter() {
  const to = INVITE || store.get('dnd.room', null); if (INVITE) { INVITE = ''; history.replaceState(null, '', location.pathname); return joinRoom(to).then(() => { if (!currentRoomCode) goHome(); }); }
  if (to) return joinRoom(to, true); goHome();
}

socket.on('connect', async () => {
  if (document.readyState === 'loading') await new Promise(r => document.addEventListener('DOMContentLoaded', r, { once: true })); // รอสคริปต์ที่เหลือโหลดครบก่อน ไม่งั้นลิงก์เชิญเปิดครั้งแรกแล้วหน้าเลือกตัวพัง
  const hi = await api('hello'); HOST = !!hi.host; const token = store.get('dnd.token'); if (BACK && token) store.del('dnd.token'); if (!token || BACK) return askLogin();
  const r = await api('resume', { token });
  if (r.error) { store.del('dnd.token'); return askLogin(); }
  const wasIn = currentRoomCode;
  ME = r.me; if (WATCH) return startWatch();
  if (wasIn) joinRoom(wasIn, true); else if (!ROOM) route();
});

// ------------------------------------------------------------------ ชิ้นส่วนที่ใช้ทุกหน้า: ไอคอน สีผู้เล่น กระดานตัวละคร การ์ดท่า
const EMOJI = { '🔥': 'small-fire', '❄': 'snowflake-1', '🟣': 'magic-swirl', '💀': 'death-skull', '✨': 'sparkles', '🌿': 'vines', '🎵': 'lyre', '🎶': 'lyre', '☠': 'skull-crossed-bones', '💥': 'sword-clash', '🗡': 'plain-dagger', '🎯': 'bullseye', '👊': 'punch', '⚜': 'holy-symbol', '🌀': 'whirlwind',
  '🔫': 'pistol-gun', '🐺': 'wolf-head', '💣': 'molotov', '💫': 'rainbow-star', '🌩': 'lightning-storm', '💚': 'healing', '💪': 'muscle-up', '🌟': 'sunbeams', '🛡': 'round-shield', '🔰': 'round-shield', '🌱': 'plant-roots', '🔔': 'ringing-bell', '🌫': 'teleport', '⛓': 'manacles', '🩸': 'bleeding-wound', '☄': 'burning-meteor',
  '⚡': 'lightning-arc', '🌈': 'health-increase', '🧪': 'health-potion', '❤‍🔥': 'potion-ball', '🔷': 'round-bottom-flask', '⚔': 'broadsword', '🪓': 'battle-axe', '🏹': 'bow-arrow', '🪄': 'wizard-staff', '🦺': 'leather-armor', '🪢': 'rope-coil', '🍖': 'meat', '📦': 'swap-bag', '💎': 'gems', '👺': 'goblin-head', '🥷': 'bandit', '👹': 'orc-head',
  '🧌': 'ogre', '🐉': 'spiked-dragon-head', '👾': 'slime', '🕷': 'spider-alt', '🧟': 'shambling-zombie', '👻': 'ghost', '🦇': 'bat', '🐀': 'rat', '🐍': 'snake', '🧛': 'vampire-dracula', '🐻': 'bear-head', '🔑': 'key', '🗝': 'key', '📜': 'scroll-unfurled', '📖': 'spell-book', '🍺': 'beer-stein', '❔': 'hidden' };
const iconName = (v) => { const s = String(v || ''); return ICONS[s] ? s : EMOJI[s.replace(/\uFE0F/g, '')] || null; };
const ic = (v, cls = '') => { const n = iconName(v); return n ? `<svg class="ic ${cls}" viewBox="0 0 512 512" aria-hidden="true"><path d="${ICONS[n]}"/></svg>` : `<span class="ic-t ${cls}">${h(v || '')}</span>`; };
const ui = (n) => `<svg class="ui" viewBox="0 0 24 24" aria-hidden="true">${UI_ICONS[n] || ''}</svg>`;
// สีประจำตัวเหมือนตัวหมากในบอร์ดเกม: [ชื่อ, พื้น, ตัวหนังสือบนพื้น]
const TINTS = [['แดง', '#c8322b', '#ffffff'], ['น้ำเงิน', '#1f63b5', '#ffffff'], ['เหลือง', '#f0b51e', '#1b221e'], ['ม่วง', '#7a48b0', '#ffffff'], ['ส้ม', '#e97a2b', '#1b221e'], ['ฟ้า', '#27a7b8', '#10201f'], ['ชมพู', '#e56a9f', '#26101a'], ['ขาว', '#e9ece6', '#1b221e']];
const tintOf = (key) => TINTS[ROOM?.tint?.[key] ?? 0] || TINTS[0];
const tintCss = (key) => { const t = tintOf(key); return `--pc:${t[1]};--pi:${t[2]}`; };
const FXC = { fire: '#d04a26', ice: '#2f86ba', lightning: '#4a5cc4', holy: '#c98d14', necro: '#553768', arcane: '#8244ac', poison: '#5f7f1c', nature: '#3a7a39', thunder: '#4d6d88', heal: '#258757', slash: '#565c64', arrow: '#856337' };

function avatar(c, cls = '') {
  const pic = c?.look?.img || c?.portrait; if (pic) return `<img class="${cls}" src="${img(pic)}" alt="">`;
  const nm = (c?.name || '?').trim(), ch = (/^[เแโใไ]/.test(nm) ? nm.slice(0, 2) : nm.charAt(0)).toUpperCase();
  return `<span class="${cls} ava-ph">${h(ch)}</span>`;
}
const face = (p) => `<span class="face" style="${tintCss(p.key)}">${avatar(p.char)}</span>`;
const foePic = (m) => m.look?.img || m.img, foeArt = (m) => foePic(m) ? `<img src="${img(foePic(m))}" alt="">` : ic(m.icon);
const mface = (m) => `<span class="face foe">${foeArt(m)}</span>`;
function bar(kind, cur, max, hidden) {
  if (hidden) return `<div class="bar-m ${kind} veiled"><span>${h(hidden)}</span></div>`;
  const p = pct(cur, max); return `<div class="bar-m ${kind} ${kind === 'hp' && p <= 25 ? 'low' : ''}"><i style="width:${p}%"></i><span>${kind.toUpperCase()} ${cur}/${max}</span></div>`;
}
const condName = (s) => String(s).replace(/\s*\([A-Za-z ]+\)\s*$/, '');
const tags = (list, rm, effs) => (list || []).map(s => rm ? `<button class="tag" data-rm="${h(s)}" title="เอาออก">${h(condName(s))}${ui('x')}</button>` : `<span class="tag"${effs?.[s] ? ` title="${h(effs[s])}"` : ''}>${h(condName(s))}${effs?.[s] ? `<small>${h(effs[s])}</small>` : ''}</span>`).join('');

// กระดานตัวละคร
function heroBoard(c, o = {}) {
  if (!c) return '<div class="hero hero-empty">ยังไม่มีตัวละคร</div>'; const lv = c.level || 1, known = Rules.skillsOf(c);
  const st = o.key ? tintCss(o.key) : o.style || '', row = (k, v) => v ? `<div><dt>${k}</dt><dd>${v}</dd></div>` : '';
  return `<article class="hero" style="${st}">
    <header><span class="hero-face">${avatar(c)}</span><div class="hero-id"><b>${h(c.name)}</b><span>${h(c.race || 'ไม่ระบุเผ่า')} ${h(c.charClass || '')}</span><span>เลเวล ${c.level}</span></div><div class="hero-ac"><span>AC</span><b>${c.ac}</b></div></header>
    ${bar('hp', c.hp, c.maxHp)}${bar('sp', c.sp, c.maxSp)}
    ${c.hp <= 0 && c.deathSaves ? `<p class="note bad">หมดสติ ทอยรอดแล้ว ${c.deathSaves.s}/3 พลาด ${c.deathSaves.f}/3</p>` : ''}
    ${c.statuses?.length || c.thp || c.conc || c.insp ? `<div class="row wrap gap4">${c.insp ? '<span class="tag gold" title="ใช้ทอยแบบได้เปรียบได้หนึ่งครั้ง">มีแรงบันดาลใจ</span>' : ''}${c.thp ? `<span class="tag" title="หายก่อน HP จริง">HP ชั่วคราว ${c.thp}</span>` : ''}${c.conc ? `<span class="tag" title="โดนตีแรงอาจหลุด">เพ่งสมาธิ ${h(c.conc)}</span>` : ''}${tags(c.statuses, false, c.effs)}</div>` : ''}${o.rollable && c.pick > 0 ? `<button class="btn btn-main w100" data-do="lvpick">เลเวลอัป เลือกความสามารถใหม่ ${c.pick} อย่าง</button>` : ''}
    <div class="stats6">${G.STATS.map(s => `<${o.rollable ? `button data-check="${s}"` : 'div'} class="stat" title="${G.STAT_TH[s]}"><span>${G.STAT_TH[s]}</span><b>${fmt(mod(c.stats[s]))}</b><small>${s} ${c.stats[s]}</small>${o.full ? `<small class="${Rules.savesOf(c).includes(s) ? 'good' : ''}">ป้องกัน ${fmt(Rules.saveBonus(c, s, lv))}</small>` : ''}</${o.rollable ? 'button' : 'div'}>`).join('')}</div>${o.rollable ? '<p class="hint">กดค่าพลังหรือทักษะเพื่อทอย</p>' : ''}${o.full ? `<div class="skills">${(o.rollable ? known : Rules.SKILLS.map(s => s.k)).map(k => { const s = Rules.SKILL[k], b = Rules.skillBonus(c, k, lv); return s ? `<${o.rollable ? `button data-skill="${k}"` : 'span'} class="${b.expert ? 'expert' : o.rollable || known.includes(k) ? '' : 'plain'}">${h(s.n)} <b>${fmt(b.n)}</b></${o.rollable ? 'button' : 'span'}>` : ''; }).join('')}</div>` : ''}
    <dl class="facts">${row('อาวุธ', c.weapon ? `${h(c.weapon.name)} ${h(c.weapon.damage || '')}` : '')}${c.attacks > 1 ? row('ตีต่อเทิร์น', `${c.attacks} ครั้ง`) : ''}${row('ชุดเกราะ', c.armor ? `${h(c.armor.name)} +${c.armor.acBonus}` : '')}${row('โล่', c.shield ? `${h(c.shield.name)} +${c.shield.acBonus}` : '')}${row('เดินได้', h(String(c.speed || '30ft').replace(/\s*ft$/, LANG === 'en' ? ' ft' : ' ฟุต')))}${row('เครื่องประดับ', (c.inventory || []).filter(i => c.equipped?.worn?.includes(i.uid)).map(i => h(i.name)).join(', '))}${row('ช่างสังเกต', 10 + Rules.skillBonus(c, 'perception', lv).n)}${o.full ? row('ความชำนาญ', fmt(Rules.profOf(lv))) + row('ลำดับเริ่มสู้', fmt(Rules.initBonus(c, lv))) : ''}${c.resist?.length ? row('ทนทาน', c.resist.map(x => h(Rules.TYPES[x] || x)).join(', ')) : ''}${c.hd !== undefined && o.full ? row('พักสั้นได้อีก', `${c.hd} จาก ${lv} ลูก (d${Rules.hitDie(c)})`) : ''}${c.gold !== undefined ? row('เงิน', `${c.gold} G`) : ''}${row('ประสบการณ์', `${c.xp}${c.nextXp ? ` / ${c.nextXp}` : ''} XP`)}</dl>
    ${o.full && c.feats?.length ? `<dl class="facts long">${c.feats.map(k => Rules.FEAT[k]).filter(Boolean).map(f => row(h(f.n), h(f.d))).join('')}</dl>` : ''}${o.full ? `<dl class="facts long">${row('ท่าไม้ตาย', h(c.ultimate))}${row('ท่าที่รู้เพิ่ม', h(c.skills))}${row('เรื่องราว', h(c.background))}${row('ข้อดี', h(c.pros))}${row('ข้อเสีย', h(c.cons))}${row('แนวทาง', h(c.alignment))}${row('ส่วนสูง', h(c.height))}</dl>` : ''}
  </article>`;
}

// ดูเพื่อนร่วมทีม: เห็นหน้า เลือด อาวุธ และสถานะ ไม่เห็นท่า ค่าพลัง และของในกระเป๋า
function friendBoard(c, o = {}) {
  const row = (k, v) => v ? `<div><dt>${k}</dt><dd>${h(v)}</dd></div>` : '';
  return `<article class="hero" style="${o.key ? tintCss(o.key) : ''}">
    <header><span class="hero-face">${avatar(c)}</span><div class="hero-id"><b>${h(c.name)}</b><span>${h(c.race || 'ไม่ระบุเผ่า')} ${h(c.charClass || '')}</span><span>เลเวล ${c.level}</span></div><div class="hero-ac"><span>AC</span><b>${c.ac}</b></div></header>
    ${bar('hp', c.hp, c.maxHp)}${c.hp <= 0 && c.deathSaves ? `<p class="note bad">หมดสติ ทอยรอดแล้ว ${c.deathSaves.s}/3 พลาด ${c.deathSaves.f}/3</p>` : ''}
    ${c.statuses?.length ? `<div class="row wrap gap4">${tags(c.statuses)}</div>` : ''}
    <dl class="facts">${row('ถืออยู่', c.weapon?.name)}${row('ชุดเกราะ', c.armor?.name)}${row('โล่', c.shield?.name)}</dl>
    <p class="hint">ท่า ค่าพลัง และของในกระเป๋าเป็นความลับของเจ้าตัว</p>
  </article>`;
}

// การ์ดท่า: หน้าตาเดียวกันทั้งในมือ ในคลัง และตอนสร้าง
const dmgText = (s) => (s.dmg || '').replace(/W/g, 'อาวุธ');
function cardMeta(s) {
  if (s.kind === 'free') return ROOM?.ai?.on ? 'ทอยแล้วดูผล' : 'ให้ DM ตัดสิน'; if (s.kind === 'react') return { hit: 'กันตอนจะโดนตี', ally: 'กันให้เพื่อน', dmg: 'ลดดาเมจ', hurt: 'สวนกลับ', cast: 'ขัดท่าศัตรู' }[s.when] || 'สวนกลับ'; if (s.kind === 'summon') return `เรียก${s.count > 1 ? ` ${s.count} ตัว` : 'มาช่วยสู้'}`;
  const area = s.shape ? `${Spells.SHAPES[s.shape]} ${s.size} ฟุต` : '', far = s.range === 'W' ? 'ด้วยอาวุธ' : !s.range ? 'ตัวเอง' : typeof ROOM !== 'undefined' && ROOM?.casual ? '' : `ไกล ${s.range} ฟุต`;
  return [dmgText(s) && (s.kind === 'heal' ? 'ฟื้น ' : '') + dmgText(s), s.shape && s.shape !== 'circle' ? area : area || far].filter(Boolean).join(' ');
}
function cardTip(s) {
  return [s.desc, s.quick ? 'ท่าเร็ว ใช้แล้วยังตีหรือร่ายอย่างอื่นได้อีก' : '', s.again ? 'จ่าย SP ครั้งเดียว แล้วใช้ซ้ำได้ฟรีทุกตา' : '', s.kind === 'react' ? 'กดเปิดรอไว้ ระบบใช้ให้เองเมื่อถึงจังหวะ' : '', s.kind === 'zone' ? `ค้างอยู่บนแมพ${s.rounds ? ` ${s.rounds} รอบ` : ''}` : '', s.kind === 'summon' && s.pet ? `${s.pet.n} HP ${s.pet.hp} AC ${s.pet.ac} ตี ${s.pet.dmg} เล่นเองต่อจากตาคุณ${s.rounds ? ` อยู่ ${s.rounds} รอบ` : ''}` : '', s.mod ? Rules.modText(s.mod).join(', ') : '', s.kind === 'save' ? `ศัตรูทอยหลบด้วย ${s.save}${s.half ? ' หลบได้ยังโดนครึ่งหนึ่ง' : ''}` : '', s.status ? `ทำให้ ${condName(s.status)}${s.rounds ? ` ${s.rounds} เทิร์น` : ''}` : '', s.push ? `ผลัก ${s.push * 5} ฟุต` : '', s.drain ? 'ดูดเลือดกลับครึ่งหนึ่ง' : '', s.conc ? 'ต้องเพ่งสมาธิ ใช้ได้ทีละหนึ่งท่า' : '', s.up ? `อัดพลังได้ เพิ่ม ${s.up} ต่อ 1 SP` : '', s.cure ? 'ล้างสถานะไม่ดี' : '', s.temp ? 'เป็น HP ชั่วคราว' : '', s.shape && s.shape === 'circle' && s.range !== 'W' && s.range ? `ร่ายได้ไกล ${s.range} ฟุต` : ''].filter(Boolean).join('\n');
}
function card(s, o = {}) {
  const tag = o.tag || 'button';
  return `<${tag} class="card ${o.on ? 'on' : ''} ${o.off ? 'off' : ''} ${o.cls || ''}" style="--fx:${FXC[s.fx] || FXC.arcane}" ${o.attr || ''} ${o.off && tag === 'button' ? `aria-disabled="true"` : ''} title="${h(o.tip ?? cardTip(s))}">
    <span class="card-art">${ic(s.icon)}${o.free ? '<i class="card-cost">ฟรี</i>' : s.cost ? `<i class="card-cost">${s.cost} SP</i>` : ''}${o.flag || s.quick ? `<i class="card-flag">${o.flag || 'เร็ว'}</i>` : ''}</span><b>${h(s.n || 'ยังไม่มีชื่อ')}</b><small>${h(o.off || cardMeta(s))}</small></${tag}>`;
}
const iconPicker = (cur) => { const on = iconName(cur); return `<div class="icon-pick" role="listbox" aria-label="เลือกภาพ">${Object.keys(ICONS).map(n => `<button type="button" data-icon="${n}" class="${n === on ? 'on' : ''}" aria-label="${n}">${ic(n)}</button>`).join('')}</div>`; };

// ------------------------------------------------------------------ สถานะหน้าจอและการวาด
// UI = สิ่งที่อยู่บนจอนี้คนเดียว · data-set="a.b=ค่า" เปลี่ยนค่า · data-bind="a.b" ผูกกับช่องกรอก · data-do="ชื่อ:ค่า" เรียก DO[ชื่อ] · data-act="TYPE" ส่งคำสั่งไปเซิร์ฟเวอร์
// จอที่แผงข้างต้องพับเก็บ ตรงกับ style.css: DM พับแค่มือถือ ผู้เล่นพับบนแท็บเล็ตด้วย เพราะแมพต้องได้ที่ก่อน
const TABLET = matchMedia('(max-width: 1180px), (max-height: 500px), (pointer: coarse) and (max-width: 1400px)');
const tiny = () => TABLET.matches, refold = () => { UI.rail = !tiny(); if (ROOM) draw(true); };
const UI = { duel: { off: false, foe: '', tab: '' }, mode: 'play', tab: 'log', rail: !tiny(), amt: 5 }, DO = {}, LIVE = {};
TABLET.addEventListener('change', refold);      // หมุนจอแล้วแผงข้างไม่ค้างบังแมพ
const myKey = () => (ROOM?.watch && ROOM.watch !== '*' ? ROOM.watch : ME?.key);
const uiGet = (p) => p.split('.').reduce((o, k) => o?.[k], UI);
function uiSet(p, v) { const k = p.split('.'), l = k.pop(); let o = UI; for (const x of k) o = o[x] ??= {}; o[l] = v; }
const uiVal = (s) => s === 'true' ? true : s === 'false' ? false : s === 'null' ? null : /^-?\d{1,6}$/.test(s) ? +s : s;
const isText = (e) => e && (/^(TEXTAREA|SELECT)$/.test(e.tagName) || (e.tagName === 'INPUT' && !/checkbox|radio|file|button/.test(e.type)));
const waiting = new Map(); let pointerDown = false;
// วาดเฉพาะเมื่อเนื้อหาเปลี่ยน และไม่แย่งช่องที่กำลังพิมพ์อยู่
function paint(el, html, force) {
  if (!el || el._h === html) { waiting.delete(el); return; }
  const a = document.activeElement, inside = el.contains(a) && isText(a);
  if (inside && !force) { waiting.set(el, html); return; }
  waiting.delete(el); const id = inside && a.id, sel = id && a.selectionStart, keep = [...el.querySelectorAll('[data-scroll]')].map(x => [x.dataset.scroll, x.scrollLeft, x.scrollTop]), top = el.scrollTop;
  el.innerHTML = html; el._h = html; el.scrollTop = top; for (const [k, x, y] of keep) { const n = el.querySelector(`[data-scroll="${k}"]`); if (n) { n.scrollLeft = x; n.scrollTop = y; } }
  if (id) { const n = document.getElementById(id); if (n) { n.focus(); try { n.setSelectionRange(sel, sel); } catch { } } }
}
const flush = () => { for (const [el, html] of [...waiting]) paint(el, html); };
addEventListener('pointerdown', () => { pointerDown = true; }, true);
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { pointerDown = false; setTimeout(flush, 0); }, true);
document.addEventListener('focusout', () => setTimeout(() => { if (!pointerDown) flush(); }, 0));
const bindIn = (e) => { const t = e.target, p = t.dataset?.bind; for (let n = t; n; n = n.parentElement) if (n._h) n._h = ' '; if (!p) return false; uiSet(p, t.type === 'checkbox' ? t.checked : t.type === 'number' ? (t.value === '' ? '' : +t.value) : t.value); if (t.dataset.live && e.type === 'input') LIVE[t.dataset.live]?.(); return true; };
document.addEventListener('input', bindIn);
document.addEventListener('change', e => { if (bindIn(e) && (e.target.tagName === 'SELECT' || e.target.type === 'checkbox')) setTimeout(() => draw(true), 0); });
document.addEventListener('click', e => {
  const b = e.target.closest('[data-do],[data-act],[data-set]'); if (!b || b.disabled) return;
  if (b.dataset.set) { const i = b.dataset.set.indexOf('='); uiSet(b.dataset.set.slice(0, i), uiVal(b.dataset.set.slice(i + 1))); draw(true); }
  if (b.dataset.do) { const [k, ...a] = b.dataset.do.split(':'); DO[k]?.(a.join(':'), b, e); }
  if (b.dataset.act) { if (b.dataset.ask && !confirm(b.dataset.ask)) return; audio(); act(b.dataset.act, b.dataset.p ? JSON.parse(b.dataset.p) : {}); }
});
const P = (o) => h(JSON.stringify(o));
// ปุ่มเลือกหนึ่งอย่าง
const seg = (path, list, cls = '') => { const v = uiGet(path); return `<div class="seg ${cls}">${list.map(([k, t, tip]) => `<button type="button" class="${String(v ?? '') === String(k) ? 'active' : ''}" aria-pressed="${String(v ?? '') === String(k)}" data-set="${path}=${h(k)}" ${tip ? `title="${h(tip)}"` : ''}>${t}</button>`).join('')}</div>`; };
const field = (label, html, cls = '') => `<div class="field ${cls}"><span class="lbl">${label}</span>${html}</div>`;
const inp = (path, o = {}) => `<input id="i-${path.replace(/\W/g, '-')}" data-bind="${path}" value="${h(uiGet(path) ?? '')}" ${o.type ? `type="${o.type}"` : ''} ${o.ph ? `placeholder="${h(o.ph)}"` : ''} ${o.max ? `maxlength="${o.max}"` : ''} ${o.label ? `aria-label="${h(o.label)}"` : ''} ${o.live ? `data-live="${o.live}"` : ''} ${o.list ? `list="${o.list}"` : ''} class="${o.cls || ''}">`;
const area = (path, o = {}) => `<textarea id="i-${path.replace(/\W/g, '-')}" data-bind="${path}" rows="${o.rows || 2}" ${o.ph ? `placeholder="${h(o.ph)}"` : ''} maxlength="${o.max || 400}" ${o.label ? `aria-label="${h(o.label)}"` : ''} ${o.live ? `data-live="${o.live}"` : ''} class="${o.cls || ''}">${h(uiGet(path) ?? '')}</textarea>`;
const pick1 = (path, list, o = {}) => `<select id="i-${path.replace(/\W/g, '-')}" data-bind="${path}" ${o.label ? `aria-label="${h(o.label)}"` : ''}>${list.map(([v, t]) => `<option value="${h(v)}" ${String(uiGet(path) ?? '') === String(v) ? 'selected' : ''}>${h(t)}</option>`).join('')}</select>`;
const tick = (path, text) => `<label class="check"><input type="checkbox" id="i-${path.replace(/\W/g, '-')}" data-bind="${path}" ${uiGet(path) ? 'checked' : ''}> ${text}</label>`;

// ------------------------------------------------------------------ CHARACTER CREATOR
const cr = { base: {}, portrait: null, creating: true };
function fillSelect(sel, items, val) { sel.innerHTML = items.map(i => `<option value="${h(i.k)}">${h(i.n)}</option>`).join(''); if (val) sel.value = val; }
fillSelect($('#cr-race'), G.RACES);
fillSelect($('#cr-class'), G.CLASSES);
$('#cr-align').innerHTML = G.ALIGN.map(a => `<option value="${h(a)}">${h(a || '— ไม่ระบุ —')}</option>`).join('');

const raceOf = () => G.RACES.find(r => r.k === $('#cr-race').value) || G.RACES.at(-1);
const classOf = () => G.CLASSES.find(r => r.k === $('#cr-class').value) || G.CLASSES.at(-1);
const finalStat = (s) => Math.min(30, (cr.base[s] || 10) + (raceOf().b[s] || 0));
const labelOf = (x) => x.k === 'custom' ? '' : `${x.n} (${x.en})`;
const bonusText = (b) => Object.keys(b).length === 6 && Object.values(b).every(v => v === 1) ? 'ทุกค่าพลัง +1'
  : Object.entries(b).map(([k, v]) => `${k} +${v}`).join(', ') || 'ไม่มีโบนัส';

// ---- race & class pickers (cards + description)
const CLASS_FILTERS = [['all', 'ทั้งหมด'], ['melee', 'สายบู๊ / แทงค์'], ['range', 'ระยะไกล'], ['magic', 'สายเวท'], ['support', 'ซัพพอร์ต / ฮีล'], ['easy', 'เหมาะกับมือใหม่'], ['anime', 'แนวอนิเมะ'], ['folk', 'คนธรรมดา']];
let classFilter = 'all';
function classMatches(c, f) {
  if (f === 'all' || c.k === 'custom') return true;
  if (f === 'easy') return c.diff === 'ง่าย'; if (f === 'anime' || f === 'folk') return c.g === f;
  const r = c.role;
  return f === 'melee' ? /ลุย|แทงค์|ประชิด/.test(r) : f === 'range' ? /ระยะไกล/.test(r) : f === 'magic' ? /เวท|อัญเชิญ/.test(r) : /ซัพพอร์ต|ฮีล/.test(r);
}
function renderPickers() {
  const r = raceOf(), c = classOf();
  $('#cr-race-grid').innerHTML = G.RACES.map(x => `<button type="button" class="pick ${x.k === r.k ? 'sel' : ''}" data-race="${x.k}"><b>${h(x.n)}</b><small>${h(bonusText(x.b))}</small></button>`).join('');
  $('#cr-race-info').innerHTML = `<h3>${h(r.n)} <span>${h(r.en)}</span></h3><p>${h(r.desc)}</p>
    <dl><dt>โบนัสค่าพลัง</dt><dd>${h(bonusText(r.b))}</dd><dt>ความสามารถเด่น</dt><dd>${h(r.trait)}</dd><dt>ความเร็ว</dt><dd>${h(r.spd)}</dd><dt>ขนาดตัว</dt><dd>${h(r.size)}</dd></dl>`;
  $('#cr-class-filter').innerHTML = CLASS_FILTERS.map(([k, n]) => `<button type="button" class="${classFilter === k ? 'active' : ''}" data-cf="${k}">${n}</button>`).join('');
  $('#cr-class-grid').innerHTML = G.CLASSES.filter(x => classMatches(x, classFilter) || x.k === c.k).map(x => `<button type="button" class="pick ${x.k === c.k ? 'sel' : ''}" data-class="${x.k}"><b>${h(x.n)}</b><small>${h(x.role)}</small>${x.diff !== '-' ? `<i class="diff d-${x.diff === 'ง่าย' ? 'easy' : x.diff === 'ยาก' ? 'hard' : 'mid'}">${h(x.diff)}</i>` : ''}</button>`).join('');
  const caster = c.cast ? `ใช้ ${c.cast} (${G.STAT_TH[c.cast]})` : 'ไม่ใช้เวท';
  const gear = [c.wpn[0] && `${c.wpn[0]} ${c.wpn[1]}`, c.arm[0] && `${c.arm[0]} AC +${c.arm[1]}`, `${c.gold} G`].filter(Boolean).join(', ');
  $('#cr-class-info').innerHTML = `<h3>${h(c.n)} <span>${h(c.en)}</span></h3><p>${h(c.desc)}</p>
    <dl><dt>บทบาทในทีม</dt><dd>${h(c.role)}</dd><dt>ความยาก</dt><dd>${h(c.diff)}</dd>
    <dt>ค่าพลังหลัก</dt><dd>${c.main} (${G.STAT_TH[c.main]})</dd><dt>ทักษะที่ถนัด</dt><dd>${Rules.skillsOf({ classKey: c.k }).map(k => Rules.SKILL[k].n).join(', ')}</dd><dt>ร่ายเวท</dt><dd>${caster}</dd>
    <dt>ลูกเต๋าชีวิต</dt><dd>d${c.hd}, HP เริ่มต้น ${c.hd} + CON</dd><dt>ของเริ่มต้น</dt><dd>${h(gear)}</dd></dl>`;
}
$('#cr-race-grid').addEventListener('click', e => { const b = e.target.closest('[data-race]'); if (!b) return; $('#cr-race').value = b.dataset.race; $('#cr-race').dispatchEvent(new Event('change')); });
$('#cr-class-grid').addEventListener('click', e => { const b = e.target.closest('[data-class]'); if (!b) return; $('#cr-class').value = b.dataset.class; $('#cr-class').dispatchEvent(new Event('change')); });
$('#cr-class-filter').addEventListener('click', e => { const b = e.target.closest('[data-cf]'); if (!b) return; classFilter = b.dataset.cf; renderPickers(); });

function openCreator(creating) {
  cr.creating = creating; cr.look = undefined;
  const c = ME.character;
  $('#cr-invite').classList.toggle('hidden', !GUEST); $('#scr-create [data-logout]').classList.toggle('hidden', !!GUEST); $('.quick-note').firstChild.textContent = GUEST ? 'ค่าพลังกับของติดตัวตั้งให้ตามอาชีพ ' : 'ใส่รูป ตั้งชื่อ เลือกอาชีพ ก็เล่นได้เลย ค่าพลังกับของติดตัวตั้งให้ตามอาชีพ '; if (GUEST) { $('#cr-invite').innerHTML = `<span><b>${h(GUEST.dm)}</b> ชวนเข้าห้อง <b>${h(GUEST.name)}</b> เลือกตัวที่ชอบแล้วเข้าเล่นได้เลย ไม่ต้องสมัคร</span> <button type="button" class="link" id="cr-login">มีบัญชีอยู่แล้ว</button>`; $('#cr-login').onclick = () => askLogin(true); }
  $('#cr-title').textContent = creating ? 'สร้างตัวละครใหม่' : 'แก้ไขตัวละคร';
  $('#cr-cancel').classList.toggle('hidden', creating && ME.role !== 'dm');
  $('#cr-gear-sec').classList.toggle('hidden', !creating);
  $('#cr-err').classList.add('hidden');
  if (c && !creating) {
    $('#cr-name').value = c.name; $('#cr-race').value = G.RACES.some(r => r.k === c.raceKey) ? c.raceKey : 'custom'; $('#cr-race-name').value = c.race;
    $('#cr-class').value = G.CLASSES.some(x => x.k === c.classKey) ? c.classKey : 'custom'; $('#cr-class-name').value = c.charClass;
    $('#cr-height').value = c.height || ''; $('#cr-align').value = c.alignment || '';
    cr.base = { ...(c.statsBase || c.stats) };
    $('#cr-hp').value = c.maxHp; $('#cr-sp').value = c.maxSp; $('#cr-ac').value = c.baseAc; $('#cr-speed').value = c.speed;
    $('#cr-skills').value = c.skills; $('#cr-ult').value = c.ultimate; $('#cr-bg').value = c.background; $('#cr-pros').value = c.pros; $('#cr-cons').value = c.cons;
    setPortrait(c.look?.img || c.portrait);
  } else {
    $$('#scr-create input, #scr-create textarea').forEach(i => { if (i.type !== 'file') i.value = ''; });
    $('#cr-race').value = 'human'; $('#cr-class').value = 'fighter'; $('#cr-align').value = '';
    $('#cr-race-name').value = labelOf(raceOf()); $('#cr-class-name').value = labelOf(classOf());
    $('#cr-arm-ac').value = 1;
    cr.base = {}; G.STATS.forEach(s => cr.base[s] = 10);
    setPortrait(null);
    applyClassGear(); suggest();
  }
  classFilter = 'all'; crStep = 0; crGo(0); quick(creating);
  renderPickers(); renderStatEditor(); crPreview(); $('#cr-random').classList.toggle('hidden', !creating);
  show('scr-create');
}
// ตัวพร้อมเล่น: รูปกับวิธีเล่นมาคู่กัน มือใหม่เลือกครั้งเดียวจบ รายชื่ออยู่ใน heroes.js
const { LIST: HEROES, TABS: HERO_TABS } = Heroes; let heroTab = '';
function pickHero(i) { heroTab = HEROES[i][4] || '';
  const [art, , cls, , , race] = HEROES[i]; cr.hero = i; $('#cr-race').value = race; $('#cr-race').dispatchEvent(new Event('change')); $('#cr-class').value = cls; $('#cr-class').dispatchEvent(new Event('change')); $('#cr-std').click(); suggest(); cr.look = cr.own ? { ...cr.own } : artLook('art:' + art); setPortrait(cr.look.img); crPreview(); drawHeroes();
}
// รูปของผู้เล่นเอง คู่กับวิธีเล่นของตัวที่เลือกข้างล่าง
function ownCard() {
  const o = cr.own, n = HEROES[cr.hero ?? 0][1];
  return `<div class="hero-own ${o ? 'on' : ''}"><button type="button" data-own>${o ? `<img src="${img(o.img)}" alt="">` : ui('image-up')}<span><b>${o ? 'ใช้รูปของเรา' : 'ใส่รูปของเราเอง'}</b><small>${o ? `เล่นแบบ${n} แตะตัวข้างล่างเพื่อเปลี่ยนวิธีเล่น` : 'รูปอะไรก็ได้ ลบพื้นหลังให้เอง'}</small></span></button>${o ? '<button type="button" class="btn" data-own-off>เอารูปออก</button>' : ''}</div>`;
}
function drawHeroes() {
  const more = $('.creator').classList.contains('more'); $('#cr-name').placeholder = cr.quick && !more ? `ไม่ตั้งก็ชื่อ ${HEROES[cr.hero ?? 0][1]}` : 'เช่น เป็ดไวกิ้ง';
  $('#cr-heroes').innerHTML = `<div class="seg hero-tabs">${HERO_TABS.map(([k, n]) => `<button type="button" class="${heroTab === k ? 'active' : ''}" data-hero-tab="${k}">${n}</button>`).join('')}</div>` + ownCard() + HEROES.map(([art, n, , d, g = ''], i) => g !== heroTab ? '' : `<button type="button" class="${cr.hero === i ? 'on' : ''}" data-hero="${i}" aria-pressed="${cr.hero === i}"><img src="/art/${art}.svg" alt=""><b>${n}</b><small>${d}</small></button>`).join(''); $('#cr-more').textContent = more ? 'กลับไปเลือกตัวพร้อมเล่น' : 'เลือกรูปและอาชีพเอง';
}
$('#cr-heroes').onclick = e => { const t = e.target.closest('[data-hero-tab]'); if (t) return pickHero(HEROES.findIndex(x => (x[4] || '') === t.dataset.heroTab)); if (e.target.closest('[data-own-off]')) { cr.own = null; return pickHero(cr.hero ?? 0); } if (e.target.closest('[data-own]')) return $('#cr-portrait-file').click(); const b = e.target.closest('[data-hero]'); if (b) pickHero(+b.dataset.hero); };
$('#cr-more').onclick = () => { const on = $('.creator').classList.toggle('more'); if (!on) pickHero(cr.hero ?? 0); else drawHeroes(); };
// แบบเร็ว: เลือกตัว ตั้งชื่อ แล้วเข้าเล่นได้เลย ที่เหลือตั้งให้ตามอาชีพ
function quick(on) {
  cr.quick = on; $('.creator').classList.toggle('quick', on); $('.creator').classList.remove('more'); if (on) setTimeout(() => cr.quick && pickHero(Math.random() * HEROES.length | 0)); drawHeroes(); $('#cr-save').textContent = on ? (INVITE ? 'เข้าเล่นเลย' : 'สร้างตัวละคร') : 'บันทึกตัวละคร'; if (on) { $('#cr-std').click(); suggest(); } else crGo(0);
}
$('#cr-detail').onclick = () => quick(false);
function setPortrait(id) {
  cr.portrait = id;
  $('#cr-portrait-img').classList.toggle('hidden', !id); $('#cr-portrait-ph').classList.toggle('hidden', !!id);
  if (id) $('#cr-portrait-img').src = img(id); $('#cr-art').innerHTML = artPick(id);
}
$('#cr-art').onclick = e => { const b = e.target.closest('[data-art]'); if (!b) return; cr.look = artLook(b.dataset.art); setPortrait(b.dataset.art); crPreview(); };
function renderStatEditor() {
  const r = raceOf();
  $('#cr-stats').innerHTML = `<div class="se-head"><span>ค่าพลัง</span><span>ตั้งเอง</span><span>จากเผ่า</span><span>รวม</span><span>บวกตอนทอย</span></div>` +
    G.STATS.map(s => `<div class="se-row">
      <span class="se-name"><b>${G.STAT_TH[s]}</b><small>${s}</small></span>
      <span class="se-base"><button data-se="${s}:-1" aria-label="ลด ${s}">${ui('minus')}</button><input type="number" min="1" max="30" value="${cr.base[s]}" data-sei="${s}"><button data-se="${s}:1" aria-label="เพิ่ม ${s}">${ui('plus')}</button></span>
      <span class="se-race">${r.b[s] ? '+' + r.b[s] : ''}</span>
      <span class="se-final">${finalStat(s)}</span>
      <span class="se-mod ${mod(finalStat(s)) >= 0 ? 'pos' : 'neg'}">${fmt(mod(finalStat(s)))}</span>
    </div>`).join('');
  const vals = G.STATS.map(s => cr.base[s]);
  const inRange = vals.every(v => v >= 8 && v <= 15);
  const used = inRange ? vals.reduce((a, v) => a + G.POINT_COST[v], 0) : null;
  const pb = $('#cr-points');
  pb.textContent = used === null ? 'ตั้งค่าอิสระ' : `ใช้ไป ${used} จาก 27 แต้ม`;
  pb.className = 'pill ' + (used === null ? '' : used > 27 ? 'pill-bad' : used === 27 ? 'pill-good' : '');
}
$('#cr-stats').addEventListener('click', e => {
  const b = e.target.closest('[data-se]'); if (!b) return;
  const [s, d] = b.dataset.se.split(':'); cr.base[s] = Math.max(1, Math.min(30, cr.base[s] + +d));
  renderStatEditor(); crPreview();
});
$('#cr-stats').addEventListener('change', e => {
  const i = e.target.closest('[data-sei]'); if (!i) return;
  cr.base[i.dataset.sei] = Math.max(1, Math.min(30, parseInt(i.value) || 10));
  renderStatEditor(); crPreview();
});
$('#cr-roll4d6').onclick = () => {
  G.STATS.forEach(s => { const r = [1, 2, 3, 4].map(() => 1 + Math.floor(Math.random() * 6)).sort((a, b) => a - b); cr.base[s] = r[1] + r[2] + r[3]; });
  sfxDice(); renderStatEditor(); crPreview();
};
$('#cr-std').onclick = () => {
  // จัดค่ามาตรฐานตามค่าหลักของอาชีพ
  const arr = [15, 14, 13, 12, 10, 8], main = classOf().main, cast = classOf().cast;
  const order = [main, ...(cast && cast !== main ? [cast] : []), 'CON', 'DEX', 'WIS', 'STR', 'INT', 'CHA'].filter((v, i, a) => a.indexOf(v) === i);
  order.slice(0, 6).forEach((s, i) => cr.base[s] = arr[i]);
  renderStatEditor(); crPreview();
};
$('#cr-reset').onclick = () => { G.STATS.forEach(s => cr.base[s] = 10); renderStatEditor(); crPreview(); };
$('#cr-race').onchange = () => { $('#cr-race-name').value = labelOf(raceOf()); $('#cr-speed').value = raceOf().spd; renderPickers(); renderStatEditor(); crPreview(); };
$('#cr-class').onchange = () => { $('#cr-class-name').value = labelOf(classOf()); if (cr.creating) { applyClassGear(); if (cr.quick) $('#cr-std').click(); suggest(); } renderPickers(); crPreview(); };
function applyClassGear() {
  const c = classOf();
  $('#cr-wpn').value = c.wpn[0]; $('#cr-wpn-dmg').value = c.wpn[1]; $('#cr-arm').value = c.arm[0]; $('#cr-arm-ac').value = c.arm[1] || 0; $('#cr-gold').value = c.gold;
}
function suggest() {
  const c = classOf();
  const hp = Math.max(1, c.hd + mod(finalStat('CON')));
  const sp = c.cast ? Math.max(4, 10 + mod(finalStat(c.cast)) * 2) : 5;
  const ac = 10 + mod(finalStat('DEX'));
  $('#cr-hp').value = hp; $('#cr-sp').value = sp; $('#cr-ac').value = ac; $('#cr-speed').value = raceOf().spd;
  $('#cr-suggest-hint').textContent = `HP มาจาก d${c.hd} กับ CON, AC คือ 10 กับ DEX${c.cast ? `, SP มาจาก ${c.cast}` : ''}`;
  crPreview();
}
$('#cr-suggest').onclick = suggest;
$('#scr-create').addEventListener('input', e => { if (!e.target.closest('#cr-stats')) crPreview(); });

function crData() {
  const stats = {}; G.STATS.forEach(s => stats[s] = finalStat(s));
  return {
    name: $('#cr-name').value.trim(), raceKey: raceOf().k, race: $('#cr-race-name').value.trim() || raceOf().n,
    classKey: classOf().k, charClass: $('#cr-class-name').value.trim() || classOf().n,
    height: $('#cr-height').value, alignment: $('#cr-align').value, portrait: cr.portrait, look: cr.look,
    stats, statsBase: { ...cr.base },
    maxHp: +$('#cr-hp').value || 10, maxSp: +$('#cr-sp').value || 0, ac: +$('#cr-ac').value || 10, speed: $('#cr-speed').value || '30ft',
    skills: $('#cr-skills').value, ultimate: $('#cr-ult').value, background: $('#cr-bg').value, pros: $('#cr-pros').value, cons: $('#cr-cons').value,
    startGold: +$('#cr-gold').value || 0,
    startWeapon: { name: $('#cr-wpn').value.trim(), damage: $('#cr-wpn-dmg').value.trim() },
    startArmor: { name: $('#cr-arm').value.trim(), acBonus: +$('#cr-arm-ac').value || 0 },
  };
}
function crPreview() {
  const d = crData();
  const old = ME?.character;
  const c = {
    ...d, name: d.name || 'ชื่อตัวละคร', level: cr.creating ? 1 : old?.level || 1, xp: cr.creating ? 0 : old?.xp || 0, nextXp: cr.creating ? 300 : old?.nextXp,
    hp: d.maxHp, sp: d.maxSp, ac: d.ac + (cr.creating ? (d.startArmor.name ? d.startArmor.acBonus : 0) : (old ? old.ac - old.baseAc : 0)),
    weapon: cr.creating ? (d.startWeapon.name ? { icon: Rules.iconOfWeapon(d.startWeapon.name), name: d.startWeapon.name, damage: d.startWeapon.damage } : null) : old?.weapon,
    gold: cr.creating ? d.startGold : old?.gold, statuses: [], deathSaves: { s: 0, f: 0 },
  };
  $('#cr-preview').innerHTML = heroBoard({ prof: 2, ...c });
  const known = Spells.known({ classKey: d.classKey, skills: d.skills, cards: old?.cards }, Spells.DEFAULTS); $('#cr-cards').innerHTML = known.map(s => card(s, { tag: 'div', off: s.lvl > c.level ? `เลเวล ${s.lvl}` : '' })).join('') || '<p class="hint">อาชีพนี้ใช้อาวุธเป็นหลัก คิดท่าของตัวเองเพิ่มได้ในห้อง</p>';
}
$('#cr-portrait').onclick = () => $('#cr-portrait-file').click();
$('#cr-portrait-file').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (f) crFile(f);
};
async function crFile(f) {
  if (!await beGuest()) return; const p = await prepLook(f), id = p && await sendCanvas(p.cutOk ? p.cut : p.raw); if (id) { cr.look = { img: id, style: autoStyle(p), scale: 1, flip: false }; cr.own = { ...cr.look }; setPortrait(id); crPreview(); drawHeroes(); }
};
// วางหรือลากรูปมาใส่ได้ตอนสร้างตัวละคร
for (const ev of ['paste', 'drop', 'dragover']) document.addEventListener(ev, e => {
  if ($('#scr-create').classList.contains('hidden')) return; if (ev === 'dragover') return e.preventDefault();
  const f = [...((e.clipboardData || e.dataTransfer)?.files || [])].find(x => x.type.startsWith('image/')); if (f) { e.preventDefault(); crFile(f); }
});
$('#cr-save').onclick = async () => {
  if (cr.quick && !$('.creator').classList.contains('more') && !$('#cr-name').value.trim()) $('#cr-name').value = HEROES[cr.hero ?? 0][1]; const d = crData();
  if (!d.name) { toast('ตั้งชื่อตัวละครก่อน', 'bad'); const e = $('#cr-err'); e.textContent = 'ตั้งชื่อตัวละครก่อน'; e.classList.remove('hidden'); crGo(0); $('#cr-name').focus(); return; }
  if (!await beGuest()) return; const r = await call('saveCharacter', d, cr.creating ? 'สร้างตัวละครแล้ว' : 'บันทึกแล้ว');
  if (!r) return;
  ME = r.me;
  GUEST = null; if (currentRoomCode) return show('scr-room'); const next = HOME_AI.next; await enter(); if (next && !currentRoomCode) openAiHome();
};
$('#cr-name').addEventListener('keydown', e => { if (e.key === 'Enter' && cr.quick && !e.isComposing) $('#cr-save').click(); });
$('#cr-cancel').onclick = () => { if (currentRoomCode) show('scr-room'); else enter(); };

// ---- ทีละขั้น ไม่ต้องเห็นทุกช่องพร้อมกัน
const CR_STEPS = [['who', 'ตัวตน'], ['race', 'เผ่า'], ['class', 'อาชีพ'], ['stats', 'ค่าพลัง'], ['kit', 'ท่าและของ']];
var crStep = 0;
function crGo(n) {
  crStep = Math.max(0, Math.min(CR_STEPS.length - 1, n)); $('#cr-steps').innerHTML = CR_STEPS.map(([, t], i) => `<button class="tab ${i === crStep ? 'active' : ''}" data-go="${i}">${t}</button>`).join('');
  $$('.cr-step').forEach(e => e.classList.toggle('hidden', e.dataset.stepId !== CR_STEPS[crStep][0])); $('#cr-prev').disabled = !crStep; $('#cr-next').classList.toggle('hidden', crStep === CR_STEPS.length - 1); window.scrollTo(0, 0);
}
$('#cr-steps').onclick = e => { const b = e.target.closest('[data-go]'); if (b) crGo(+b.dataset.go); };
$('#cr-prev').onclick = () => crGo(crStep - 1); $('#cr-next').onclick = () => crGo(crStep + 1);
const NAMES = ['ขุนทอง', 'มาลัย', 'สิงขร', 'บัวลอย', 'เทวา', 'ก้านกล้วย', 'พยับหมอก', 'ดาวเรือง', 'หินผา', 'นกฮูก', 'ข้าวตู', 'อัคนี', 'ลมหนาว', 'ปลาทอง', 'ทมิฬ', 'กำยาน'];
$('#cr-random').onclick = () => {
  const any = (a) => a[Math.random() * a.length | 0], races = G.RACES.filter(r => r.k !== 'custom'), classes = G.CLASSES.filter(c => c.k !== 'custom');
  if (!$('#cr-name').value.trim()) $('#cr-name').value = any(NAMES); $('#cr-race').value = any(races).k; $('#cr-race').onchange(); $('#cr-class').value = any(classes).k; $('#cr-class').onchange(); $('#cr-std').click(); suggest(); toast('สุ่มแล้ว แก้ตรงไหนก็ได้ก่อนบันทึก', 'good');
};

// ------------------------------------------------------------------ HOME
function goHome() { HOME_AI.next = false; BattleMap.reset(); resetRoomUi(); closeModal(); currentRoomCode = null; ROOM = null; store.del('dnd.room'); renderHome(); show('scr-home'); loadRooms(); if (ME.role === 'dm') loadUsers(); }
function renderHome() {
  const isDM = ME.role === 'dm';
  $('#home-who').innerHTML = `${h(ME.guest ? ME.character?.name || ME.username : ME.username)}${isDM ? ' <span class="pill">DM</span>' : ''}${ME.guest ? ' <button class="link" data-do="claim">ตั้งรหัสผ่านไว้เล่นเครื่องอื่น</button>' : ''}`;
  $('#home-card').innerHTML = ME.character ? heroBoard(ME.character) :
    '<div class="hero hero-empty"><p>ยังไม่มีตัวละคร</p><p class="hint">สร้างไว้ถ้าอยากไปเล่นในห้องของ DM คนอื่น</p></div>';
  $('#btn-edit-char').textContent = ME.character ? 'แก้ไขตัวละคร' : 'สร้างตัวละคร';
  $('#btn-view-char').classList.toggle('hidden', !ME.character);
  $('#create-note').textContent = isDM ? 'เปิดแล้วจะได้รหัส 5 ตัวไว้ส่งให้เพื่อน' : 'ต้องให้ DM คนอื่นเปิดสิทธิ์ให้ก่อน';
  $('#btn-create').disabled = !isDM; $('#create-name').disabled = !isDM;
  $('#dm-users-panel').classList.toggle('hidden', !isDM);
}
$('#btn-edit-char').onclick = () => openCreator(!ME.character);
$('#btn-view-char').onclick = () => openModal(heroBoard(ME.character, { full: true }));
$('#form-join').onsubmit = e => { e.preventDefault(); const c = $('#join-code').value.trim().toUpperCase(); if (c.length < 5) return toast('กรอกรหัสห้อง 5 ตัวอักษร', 'bad'); joinRoom(c); };
$('#join-code').oninput = e => e.target.value = e.target.value.toUpperCase();
$('#form-create').onsubmit = async e => {
  e.preventDefault(); audio();
  const r = await call('createRoom', { name: $('#create-name').value });
  if (r) joinRoom(r.code);
};
async function loadRooms() {
  const r = await api('myRooms'), el = $('#my-rooms'); Object.assign(HOME_AI, { stories: r.stories || HOME_AI.stories, key: !!r.aiKey }); $('#ai-note').textContent = HOME_AI.key ? 'เอไอเล่าเรื่องและตัดสินผลให้ เล่นคนเดียวหรือชวนเพื่อนก็ได้' : 'ระบบเดินเรื่องตามบทให้จนจบ เล่นคนเดียวหรือชวนเพื่อนก็ได้';
  el.innerHTML = r.rooms?.length ? r.rooms.map(x => `<button class="room-item" data-join="${h(x.code)}"><b>${h(x.name)}</b><span class="code">${h(x.code)}</span><small>${x.isDM ? 'คุณเป็น DM' : x.host ? `ห้องของคุณ ${r.aiKey ? 'DM เอไอเล่า' : 'เดินเรื่องตามบท'}` : x.ai ? (r.aiKey ? 'DM เอไอเล่า' : 'เดินเรื่องตามบท') : `DM ${h(x.dm)}`}, ผู้เล่น ${x.players} คน${x.online ? `, อยู่ในห้อง ${x.online}` : ''}</small>${ui('chevron-right')}</button>`).join('') : '<p class="hint">ยังไม่มีห้อง ขอรหัสจาก DM หรือเล่นแบบไม่มี DM ได้เลย</p>';
}
$('#my-rooms').onclick = e => { const b = e.target.closest('[data-join]'); if (b) joinRoom(b.dataset.join); };
let USERS = [];
async function loadUsers() { const r = await api('listUsers'); USERS = r.users || []; renderUsers(); }
function renderUsers() {
  const q = $('#user-filter').value.trim().toLowerCase();
  $('#user-list').innerHTML = USERS.filter(u => !q || u.username.toLowerCase().includes(q) || u.charName.toLowerCase().includes(q)).map(u => `
    <div class="user-item">
      <div><b>${h(u.username)}</b> ${u.charName ? `<span class="muted">(${h(u.charName)})</span>` : ''}</div>
      <div class="row gap6">
        ${u.role === 'dm' ? '<span class="pill">DM</span>' : ''}
        ${HOST && ME.isSeed && !u.guest && u.key !== ME.key ? `<button class="btn btn-quiet" data-do="newpw:${h(u.key)}">ตั้งรหัสใหม่</button>` : ''}${u.isSeed ? '<span class="hint">DM หลัก</span>' : u.key === ME.key ? '<span class="hint">คุณ</span>' :
          u.role === 'dm' ? `<button class="btn" data-role="${h(u.key)}:player">เอาสิทธิ์ออก</button>` : `<button class="btn" data-role="${h(u.key)}:dm">ให้เป็น DM</button>`}
      </div>
    </div>`).join('') || '<p class="muted">ไม่พบผู้ใช้</p>';
}
$('#user-filter').oninput = renderUsers;
$('#user-list').onclick = async e => {
  const b = e.target.closest('[data-role]'); if (!b) return;
  const [key, role] = b.dataset.role.split(':');
  if (role === 'dm' && !confirm(`มอบยศ DM ให้ ${key}?\nผู้ใช้นี้จะสร้างห้องและมอบยศ DM ให้ผู้อื่นได้`)) return;
  if (await call('setRole', { key, role }, role === 'dm' ? 'มอบยศ DM แล้ว' : 'ถอดยศแล้ว')) loadUsers();
};

// ------------------------------------------------------------------ รหัสผ่านและการกลับเข้าโต๊ะ
const askForm = (title, body, go, done) => { openModal(`<h2>${title}</h2><form class="stack" id="ask-form">${body}<p class="err hidden" role="alert"></p><button class="btn btn-main">ตกลง</button></form>`); const f = $('#ask-form'); f.querySelector('input')?.focus(); f.onsubmit = async e => { e.preventDefault(); const r = await go(Object.fromEntries(new FormData(f))); if (r.error) { const x = f.querySelector('.err'); x.textContent = r.error; x.classList.remove('hidden'); return; } done ? done(r) : (closeModal(), toast('เรียบร้อย', 'good')); }; };
DO.claim = () => askForm('ตั้งรหัสผ่าน', '<p>ใช้ชื่อกับรหัสนี้เข้าเล่นต่อจากเครื่องไหนก็ได้ ตัวละครและของอยู่ครบ</p><label>ชื่อผู้ใช้<input name="username" minlength="3" maxlength="24" required autocomplete="username"></label><label>รหัสผ่าน<input name="password" type="password" minlength="4" required autocomplete="new-password"></label>', d => api('claim', d), r => { ME = r.me; closeModal(); toast('ตั้งรหัสผ่านแล้ว', 'good'); if (!ROOM) renderHome(); else draw(true); });
DO.newpw = (key) => askForm(key ? 'ตั้งรหัสใหม่ให้ ' + h(key) : 'เปลี่ยนรหัสผ่าน', (key || HOST && ME.isSeed ? '' : '<label>รหัสเดิม<input name="old" type="password" required autocomplete="current-password"></label>') + '<label>รหัสใหม่<input name="password" type="password" required autocomplete="new-password"></label>', d => api('setPassword', { ...d, key: key || undefined }));
DO.backlink = async (key) => { const r = await api('backLink', { key }); if (r.error) return toast(r.error, 'bad'); shareLink('ลิงก์พากลับเข้าห้อง', `${inviteBase()}/?join=${ROOM.code}&back=${r.back}`, 'ส่งให้เจ้าตัวคนเดียว ใช้ได้ครั้งเดียวภายใน 1 วัน'); };
