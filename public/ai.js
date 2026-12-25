// DM เอไอบนจอ: ตัวเลือกของผู้เล่น แผงของ DM หน้าเปิดโต๊ะ และเสียงอ่าน
const AI = () => ROOM.ai || {}, aiName = () => AI().brain === 'ai' ? 'DM เอไอ' : 'ผู้เดินเรื่อง', aiSay = 'speechSynthesis' in window;
const HOME_AI = { stories: [], key: false }, aiEnd = {};

// ------------------------------------------------------------------ เปิดโต๊ะเล่นโดยไม่ต้องมี DM
const aiNote = (key) => key ? 'เอไอเล่าทุกฉาก ตัดสินสิ่งที่พิมพ์ และคุมมอนสเตอร์ให้' : 'เว็บนี้ยังไม่ได้ต่อเอไอ ตอนนี้จึงอ่านตามบทที่เขียนไว้ แต่เล่นได้จนจบเรื่องเหมือนกัน';
const storyRow = (s, d, on, tag) => `<li><button class="${on ? 'first' : ''}" ${d}>${ic(s.icon)}<span><b>${h(s.name)}</b><small>${tag ? `<em>${tag}</em> ` : ''}${h(s.genre)}, ${h(s.time)}</small></span>${ui('chevron-right')}</button></li>`;
const starter = (l) => { const f = l.find(s => /ครั้งแรก/.test(s.genre)) || l[0]; return f ? [f, ...l.filter(s => s !== f)] : []; };
const freeBox = (d, theme = '') => `<div class="ai-free"><label for="ai-theme">หรือให้เอไอแต่งเรื่องใหม่สด ๆ</label><div class="row gap8"><input id="ai-theme" maxlength="200" value="${h(theme)}" placeholder="อยากได้แนวไหน เช่น สืบสวนในโรงเรียนเวทมนตร์"><button class="btn btn-main" ${d}>แต่งเลย</button></div></div>`;
function openAiHome() {
  if (!ME.character) { toast('เลือกตัวละครก่อน แล้วไปเลือกเรื่องกัน', 'gold'); openCreator(true); HOME_AI.next = true; return; }
  openModal(`<h2>เลือกเรื่องที่จะเล่น</h2><p class="hint">${aiNote(HOME_AI.key)}</p>${HOME_AI.key ? freeBox('data-ainew="free"') : ''}<ul class="tl-list ai-list">${starter(HOME_AI.stories).map((s, i) => storyRow(s, `data-ainew="${h(s.id)}"`, !i, i ? '' : 'แนะนำสำหรับครั้งแรก')).join('')}</ul><p class="hint">เล่นคนเดียวได้ หรือส่งรหัสห้องให้เพื่อนตามมาทีหลัง</p>`);
}
let aiBusy = false;
document.addEventListener('click', async (e) => {
  if (e.target.closest('#btn-ai-home')) return openAiHome(); const b = e.target.closest('[data-ainew]'); if (!b || aiBusy) return; aiBusy = true; audio();
  try { const r = await call('createAiRoom', { lang: LANG, story: b.dataset.ainew, theme: $('#ai-theme')?.value || '' }); if (r) { closeModal(); await joinRoom(r.code); } } finally { aiBusy = false; }
});

// ------------------------------------------------------------------ ตัวเลือก: กดปุ่มเดียว เรื่องเดินต่อ
function aiChoices(dm) {
  const a = AI().ask; if (!a) return ''; const me = a.votes[myKey()], who = (k) => ROOM.party.filter(p => a.votes[p.key] === k).map(p => p.char.name), many = ROOM.party.filter(p => p.online).length > 1;
  if (a.left != null && aiEnd.id !== a.id) Object.assign(aiEnd, { id: a.id, t: Date.now() + a.left }); else if (a.left == null && aiEnd.id === a.id) aiEnd.id = null;
  return `<b>${h(a.title)}${many && a.left != null ? ` <small id="ai-left"></small>` : ''}</b><div class="ai-opts">${a.list.map(x => { const v = who(x.k), s = [x.note, v.length && many ? `${v.join(', ')} เลือกข้อนี้` : ''].filter(Boolean).map(h).join(' · '); return `<button class="${!dm && me === x.k ? 'on' : ''}" ${ROOM.watch ? 'disabled' : `data-act="AI_PICK" data-p="${P({ id: a.id, k: x.k })}"`} aria-pressed="${me === x.k}"><b>${h(x.b)}</b>${s ? `<small>${s}</small>` : ''}</button>`; }).join('')}</div>`;
}
const aiState = () => { const A = AI(); return A.think ? `<p class="ai-think">${ui('hourglass')}${h(A.think)}</p>` : A.err && A.brain === 'ai' ? `<p class="ai-err">${h(A.err)}${A.boss && !ROOM.watch ? ` <button class="btn" data-act="AI_SET" data-p="${P({ again: true })}">ลองใหม่</button>` : ''}</p>` : ''; };
const aiBar = () => { if (!AI().on) return ''; const a = AI().ask, b = aiState() + aiChoices(false); return b ? `<div class="ai-bar ${a?.side ? 'side' : ''}">${b}</div>` : ''; };
setInterval(() => { const el = $('#ai-left'); if (el && aiEnd.id) { const n = Math.max(0, Math.ceil((aiEnd.t - Date.now()) / 1000)); el.textContent = n ? `นับคะแนนใน ${n} วินาที` : 'กำลังนับคะแนน'; } }, 500);

// ------------------------------------------------------------------ จอ DM: ให้เล่าแทน หรือรับช่วงคืน
const aiDesk = () => { const A = AI(); return `<div class="ai-desk"><header><b>${aiName()}กำลังเล่าแทนคุณ</b><button class="btn" data-act="AI_SET" data-p="${P({ on: false })}">ฉันเล่าต่อเอง</button></header>${A.key ? '' : `<p class="hint">ยังไม่ได้ต่อเอไอ จึงอ่านตามบท</p>`}${A.full ? '<p class="hint">ใช้เอไอครบโควตาวันนี้แล้ว ที่เหลืออ่านตามบท</p>' : ''}${aiState()}${A.ask ? aiChoices(true) + '<small>คุณกดเองได้ จะเดินเรื่องทันทีโดยไม่รอผู้เล่น</small>' : !ROOM.party.length ? '<p>รอผู้เล่นเข้าห้องก่อน แล้วจะเริ่มเล่าเอง</p>' : '<p>ดูไปเรื่อย ๆ ได้เลย ถึงทางเลือกเมื่อไหร่จะขึ้นตรงนี้</p>'}</div>`; };
const aiOffer = () => AI().on ? `<button class="more-b w100 on" data-do="aiset">${ui('book-open')}<span><b>${aiName()}กำลังเล่าอยู่</b><small>ตั้งแนวเรื่อง เปลี่ยนเรื่อง หรือรับช่วงคืน</small></span></button>` : `<button class="more-b w100" data-act="AI_SET" data-p="${P({ on: true })}">${ui('book-open')}<span><b>${AI().key ? 'ให้ DM เอไอเล่าแทน' : 'ให้ระบบเดินเรื่องแทน'}</b><small>${AI().key ? 'เล่าเรื่อง ตัดสินผล และคุมมอนสเตอร์ให้' : 'ยังไม่ได้ต่อเอไอ จะอ่านตามบทให้'} รับช่วงคืนได้ทุกเมื่อ</small></span></button>`;
DO.aiset = () => { UI.menu = false; UI.panel = null; draw(true); openModal('<div id="aiset"></div>', () => {
  const el = $('#aiset'), A = AI(); if (!el || el.contains(document.activeElement) && isText(document.activeElement)) return; const l = ROOM.tales?.stories || HOME_AI.stories;
  paint(el, `<h2>${A.on ? 'เปลี่ยนเรื่องที่เล่า' : aiName()}</h2><p class="hint">${aiNote(A.key)}</p>${A.key ? `${freeBox('data-do="aifree"', A.theme)}<p class="hint">วันนี้ห้องนี้ใช้เอไอไป ${A.used || 0} จาก ${A.max || 0} ครั้ง ครบแล้วจะอ่านตามบทต่อจนถึงพรุ่งนี้</p>` : ''}<ul class="tl-list ai-list">${starter(l).map((s) => storyRow(s, `data-do="aistory:${h(s.id)}"`, ROOM.ai?.story === s.id, ROOM.ai?.story === s.id ? 'กำลังเล่นอยู่' : '')).join('')}</ul>${A.on && !A.host ? `<button class="btn w100" data-act="AI_SET" data-p="${P({ on: false })}">ฉันเล่าต่อเอง</button>` : ''}`);
}); };
const aiSwap = async (p) => { const busy = AI().free || AI().story; if (busy && !confirm('เริ่มเรื่องใหม่แทนเรื่องที่เล่นอยู่? ตัวละครและของในกระเป๋ายังอยู่ครบ')) return; if (await act('AI_SET', { on: true, ...p })) closeModal(); };
DO.aistory = (id) => aiSwap({ story: id }); DO.aifree = () => aiSwap({ free: true, theme: $('#ai-theme')?.value || '' });

// ------------------------------------------------------------------ เสียงอ่าน: ใช้เสียงไทยที่มีในเครื่องผู้เล่นเอง
let aiRead = null; const voiceOf = l => speechSynthesis.getVoices().find(v => v.lang.toLowerCase().startsWith(l)); if (aiSay) speechSynthesis.getVoices();
function speak(ev) { if (!aiSay || !ev) return; speechSynthesis.cancel(); for (const t of `${TR(ev.name)}. ${TR(ev.desc || '')}`.match(/[^\n]{1,180}(?=\s|$)|[^\n]{1,180}/g) || []) { const u = new SpeechSynthesisUtterance(t); const l = /[\u0E00-\u0E7F]/.test(t) ? 'th' : 'en'; u.lang = l === 'th' ? 'th-TH' : 'en-US'; u.voice = voiceOf(l) || null; speechSynthesis.speak(u); } }
function readEvent(ev) { const k = ev && ev.name + ev.desc; if (k === aiRead) return; const first = aiRead === null; aiRead = k || ''; if (!aiSay) return; if (!ev) return speechSynthesis.cancel(); if (prefs.read && !first && !isDM()) speak(ev); }
const readBtn = () => aiSay && !ROOM.watch ? `<button class="btn-ic" data-do="readout" aria-pressed="${!!prefs.read}" title="${prefs.read ? 'หยุดอ่านออกเสียง' : 'อ่านออกเสียง'}" aria-label="${prefs.read ? 'หยุดอ่านออกเสียง' : 'อ่านออกเสียง'}">${ui(prefs.read ? 'volume-x' : 'volume-2')}</button>` : '';
DO.readout = () => { if (!prefs.read && !voiceOf(LANG)) return toast('เครื่องนี้ไม่มีเสียงอ่านภาษาที่เลือก ลองเปิดบนมือถือหรือเบราว์เซอร์อื่น', 'bad'); prefs.read = !prefs.read; store.set('dnd.read', prefs.read); prefs.read ? speak(ROOM.event) : speechSynthesis.cancel(); draw(true); };
