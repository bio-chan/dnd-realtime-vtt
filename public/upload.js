/* =====================================================================
   รูปของผู้ใช้: อัปรูปเป็นแมพ อัปรูปเป็นตัวละคร ลากมาวาง หรือกด Ctrl V
   หลักคิด: เดาค่าที่ดีที่สุดให้ก่อนเสมอ คนใช้กดยืนยันครั้งเดียวก็ได้ผล ค่อยปรับถ้าไม่ถูกใจ
   ===================================================================== */
const PIC_MAP = 4096, PIC_LOOK = 640;

// ---------- อ่าน ย่อ ส่ง
async function openBitmap(file) {
  const bm = file && await createImageBitmap(file).catch(() => null); if (!bm || !bm.width) { toast('อ่านรูปนี้ไม่ได้ ใช้ไฟล์ PNG, JPG หรือ WEBP', 'bad'); return null; } return bm;
}
const sheet = (w, hh) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(hh)); return c; };
function shrink(src, max) { const k = Math.min(1, max / Math.max(src.width, src.height)), c = sheet(src.width * k, src.height * k), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, c.width, c.height); return c; }
const pixels = (c) => c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height);
const blobOf = (c, type, q) => new Promise(r => c.toBlob(r, type, q));
// เข้ารหัสใหม่ทุกครั้ง จึงไม่มีพิกัด GPS หรือข้อมูลกล้องติดไปกับรูป
async function sendCanvas(c) {
  const clear = Picture.hasAlpha(pixels(c.width * c.height > 1.5e6 ? shrink(c, 900) : c).data); let b = await blobOf(c, 'image/webp', .9); if (b?.type !== 'image/webp') b = await blobOf(c, clear ? 'image/png' : 'image/jpeg', .9); if (!b) { toast('รูปนี้ใหญ่เกินไป', 'bad'); return null; }
  const r = await fetch('/upload', { method: 'POST', headers: { 'x-token': store.get('dnd.token') || '', 'Content-Type': 'application/octet-stream' }, body: b }).then(x => x.json()).catch(() => ({ error: 'ส่งรูปไม่สำเร็จ ลองใหม่อีกครั้ง' }));
  if (!r.id) { toast(r.error || 'ส่งรูปไม่สำเร็จ', 'bad'); return null; } return r.id;
}
async function uploadImage(file, max) { const bm = await openBitmap(file); return bm ? sendCanvas(shrink(bm, max)) : null; }
function pickFile(fn, accept = 'image/*') { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.onchange = () => { if (i.files[0]) fn(i.files[0]); }; i.click(); }
const busy = (b, on, text) => { if (!b) return; if (on) { b._t = b.innerHTML; b.disabled = true; b.textContent = text; } else { b.disabled = false; b.innerHTML = b._t; } };

// ---------- รูปเป็นแมพ
let WZ = null;
async function openMapWizard(src, o = {}) {        // src = ไฟล์ หรือชื่อรูปที่อัปแล้ว (จัดตารางใหม่)
  const old = typeof src === 'string', bm = old ? await fetch(img(src)).then(r => r.blob()).then(createImageBitmap).catch(() => null) : await openBitmap(src); if (!bm) return old && toast('เปิดรูปแมพไม่ได้', 'bad');
  const c = shrink(bm, PIC_MAP), W = c.width, H = c.height, small = shrink(c, 1000), d = pixels(small).data, hit = Picture.readGrid(d, small.width, small.height), k = W / small.width, M = ROOM.map;
  WZ = { c, W, H, px: { d, w: small.width, h: small.height }, tap: 'grid', fog: true, useWalls: true, walls: null, old: old ? src : null, scene: o.scene, name: o.name ?? (old ? M.name : String(src.name || '').replace(/\.\w+$/, '').slice(0, 50)), size: hit ? hit.size * k : W / Math.max(10, Math.min(60, Math.round(W >= H ? 26 : 18))), ox: hit ? hit.ox * k : 0, oy: hit ? hit.oy * k : 0, how: hit ? hit.how : 'none', lines: false };
  if (old && M.bgFit) Object.assign(WZ, { size: W / M.bgFit.w, ox: -M.bgFit.x * W / M.bgFit.w, oy: -M.bgFit.y * W / M.bgFit.w, how: 'hand', lines: M.lines, fog: M.fog, keep: true, found: { cells: M.cells, walls: M.walls || null, found: !!M.walls || M.cells.includes('#') } });
  openModal(`<h2>${old ? 'จัดตารางให้ตรงกับรูป' : 'ใช้รูปนี้เป็นแมพ'}</h2><div class="wz"><div class="wz-pic"><canvas id="wz-cv" aria-label="ตัวอย่างแมพ ลากคลุม 1 ช่องเพื่อจัดตาราง หรือแตะเส้นเพื่อแก้กำแพง"></canvas></div><div class="wz-side">
      <p class="wz-say" id="wz-say"></p>
      <label class="wz-size">ตัวละครใหญ่แค่ไหนเมื่อเทียบกับแมพ<input type="range" id="wz-n" min="0" max="100" step="1"><span class="row"><small>ตัวเล็ก แมพกว้าง</small><small>ตัวใหญ่ แมพแคบ</small></span></label>
      <p id="wz-info" class="hint"></p>
      <div class="wz-walls" id="wz-walls"></div>
      <label class="check"><input type="checkbox" id="wz-lines"> วาดเส้นตารางทับบนรูป</label>
      <details class="wz-fine"><summary>ตารางยังไม่ตรง ขยับทีละนิด</summary><div class="wz-nudge">${[['0,-1', 'chevron-up', 'ขึ้น'], ['-1,0', 'chevron-left', 'ซ้าย'], ['1,0', 'chevron-right', 'ขวา'], ['0,1', 'chevron-down', 'ลง']].map(([v, i, t]) => `<button class="btn-ic" data-nudge="${v}" aria-label="ขยับตารางไปทาง${t}">${ui(i)}</button>`).join('')}<button class="btn" data-grow="-1">ช่องเล็กลง</button><button class="btn" data-grow="1">ช่องใหญ่ขึ้น</button></div></details>
      ${old ? '' : `<label>ชื่อแมพ<input id="wz-name" maxlength="50" value="${h(WZ.name)}"></label>`}
      <div class="wz-go">${old ? '<button class="btn btn-main btn-lg" data-wz="fit">บันทึก</button>' : '<button class="btn btn-main btn-lg" data-wz="go">ใช้แมพนี้เลย</button><button class="btn" data-wz="keep">เก็บไว้ก่อน ผู้เล่นยังไม่เห็น</button>'}</div></div></div>`, null, 'wide');
  const cv = $('#wz-cv'), body = $('#modal-body'), wrap = cv.parentElement, z = Math.min((wrap.clientWidth || 520) / W, Math.max(240, innerHeight * .62) / H), dpr = devicePixelRatio || 1; cv.style.width = W * z + 'px'; cv.style.height = H * z + 'px'; cv.width = W * z * dpr; cv.height = H * z * dpr; WZ.z = z; WZ.dpr = dpr; WZ.view = shrink(c, Math.max(cv.width, cv.height));
  $('#wz-n').oninput = e => { const n = 60 - (60 - 8) * (+e.target.value / 100); WZ.size = Math.max(W, H * .999) / Math.round(n); WZ.ox = WZ.oy = 0; WZ.how = 'hand'; wzWalls(); wzDraw(true); };
  $('#wz-lines').onchange = e => { WZ.lines = e.target.checked; wzDraw(); }; if ($('#wz-name')) $('#wz-name').oninput = e => { WZ.name = e.target.value; };
  let a = null; const at = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / z, (e.clientY - r.top) / z]; };
  cv.onpointerdown = e => { if (WZ.tap === 'wall') return wzTap(at(e)); a = at(e); cv.setPointerCapture(e.pointerId); }; cv.onpointermove = e => { if (!a) return; const b = at(e), s = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])); WZ.box = s * z > 5 ? { x: b[0] < a[0] ? a[0] - s : a[0], y: b[1] < a[1] ? a[1] - s : a[1], s } : null; wzDraw(); };
  cv.onpointerup = cv.onpointercancel = () => { a = null; const b = WZ.box; WZ.box = null; if (b) { WZ.size = Math.max(b.s, Math.max(W, H) / 60); WZ.ox = b.x % WZ.size; WZ.oy = b.y % WZ.size; WZ.how = 'hand'; whole(); wzWalls(); } wzDraw(); };
  body.onclick = e => {
    const n = e.target.closest('[data-nudge]'), s = e.target.closest('[data-grow]'), go = e.target.closest('[data-wz]'), px = Math.max(1, 1 / z);
    if (n) { const [x, y] = n.dataset.nudge.split(',').map(Number); WZ.ox += x * px; WZ.oy += y * px; WZ.how = 'hand'; wzWalls(); wzDraw(); } if (s) { WZ.size = Math.max(Math.max(W, H) / 60, WZ.size * (1 + s.dataset.grow * .004)); WZ.how = 'hand'; wzWalls(); wzDraw(); } if (go) wzSave(go.dataset.wz, go);
    const wl = e.target.closest('[data-wall]')?.dataset.wall; if (wl) { if (wl === 'on' || wl === 'off') { WZ.useWalls = wl === 'on'; WZ.tap = 'grid'; if (WZ.useWalls && !WZ.found?.found) { WZ.keep = false; wzFind(); } } if (wl === 'again') { WZ.keep = false; wzFind(); } if (wl === 'tap') WZ.tap = WZ.tap === 'wall' ? 'grid' : 'wall'; wzDraw(); }
  }; $('#wz-walls').onchange = e => { if (e.target.id === 'wz-fog') WZ.fog = e.target.checked; }; wzDraw(); if (!WZ.keep) wzFind();
}
// ---- กำแพงในรูป: หาให้เอง แสดงทับบนรูป แตะเพื่อแก้ (ว่าง > กำแพง > ประตู)
let wzT = 0; function wzWalls() { if (WZ.keep) return; clearTimeout(wzT); wzT = setTimeout(wzFind, 180); }
function wzFind() { const w = WZ; if (!w) return; const k = w.px.w / w.W, f = Picture.fitGrid(w.W, w.H, w.size, w.ox, w.oy); w.found = Picture.findWalls(w.px.d, w.px.w, w.px.h, f, { loose: w.how === 'none' }); w.fitKey = f.w + 'x' + f.h; if (!w.found.found) w.tap = 'grid'; wzDraw(); }
function wzTap([X, Y]) {
  const w = WZ, f = w.fit, s = w.W / f.bgFit.w, gx = X / s + f.bgFit.x, gy = Y / s + f.bgFit.y, x = Math.floor(gx), y = Math.floor(gy), u = gx - x, v = gy - y, r = w.found, near = Math.min(u, 1 - u, v, 1 - v); if (x < 0 || y < 0 || x >= f.w || y >= f.h) return;
  if (near > .3) { const i = y * f.w + x, c = r.cells[i]; r.cells = r.cells.slice(0, i) + (c === '#' ? '+' : c === '+' ? '.' : '#') + r.cells.slice(i + 1); }
  else { const side = near === u || near === 1 - u ? 'r' : 'b', ex = near === u ? x - 1 : x, ey = near === v && side === 'b' ? y - 1 : y; if (ex < 0 || ey < 0 || (side === 'r' && ex >= f.w - 1) || (side === 'b' && ey >= f.h - 1)) return; const m = { w: f.w, h: f.h, walls: r.walls || '0'.repeat(f.w * f.h) }; r.walls = Grid.setEdge(m, ex, ey, side, [1, 2, 0, 0][Grid.edge(m, ex, ey, side)]); }
  r.found = r.hand = true; wzDraw();
}
// ประตูกว้างหลายช่องที่ติดกันนับเป็นบานเดียว
const wallCount = (r, w) => { let a = 0, b = 0; const at = (i, s) => parseInt(r.walls?.[i] || '0', 16) >> s & 3, door = (x, y) => x >= 0 && y >= 0 && '+X'.includes(r.cells[y * w + x]); for (let i = 0; i < r.cells.length; i++) { const x = i % w, y = i / w | 0; for (const [s, j] of [[0, y ? i - w : -1], [2, x ? i - 1 : -1]]) { const q = at(i, s); if (q === 1) a++; else if (q > 1 && !(j >= 0 && at(j, s) > 1)) b++; } if (door(x, y) && !door(x - 1, y) && !door(x, y - 1)) b++; } return [a, b, (r.cells.match(/#/g) || []).length]; };
function wzWallUi() {
  const w = WZ, r = w.found, el = $('#wz-walls'); if (!el) return; const [thin, doors] = r ? wallCount(r, w.fit.w) : [0, 0], on = w.useWalls && r?.found;
  el.innerHTML = !r ? '<p class="hint">กำลังหากำแพงในรูป</p>' : `<div class="field"><span>กำแพงในรูป</span><div class="seg"><button class="${on ? 'active' : ''}" data-wall="on">${r.found ? 'ใช้กำแพงที่เจอ' : 'หาอีกครั้ง'}</button><button class="${on ? '' : 'active'}" data-wall="off">ไม่มีกำแพง</button></div></div>${on ? `<p class="wz-found">${ui('check')}<span><b>เจอกำแพงให้แล้ว${doors ? ` กับประตู ${doors} บาน` : ''}</b> เดินทะลุไม่ได้ มองทะลุไม่ได้</span></p><label class="check"><input type="checkbox" id="wz-fog" ${w.fog ? 'checked' : ''}> ผู้เล่นเห็นแค่ที่ตัวละครมองเห็น</label><button class="btn ${w.tap === 'wall' ? 'active' : ''}" data-wall="tap">${ui('pencil')}${w.tap === 'wall' ? 'แตะเส้นในรูปเพื่อแก้ เสร็จแล้วกดตรงนี้' : 'แก้กำแพง'}</button>` : r.found ? '' : '<p class="hint">รูปนี้ไม่มีกำแพงชัด ๆ ผู้เล่นจะเห็นทั้งแมพ วาดกำแพงเพิ่มทีหลังได้</p>'}`;
}
// รูปแมพส่วนใหญ่มีช่องลงตัวพอดีทั้งใบ ถ้าใกล้มากก็ปัดให้ลงตัว เส้นจะได้ไม่เพี้ยนสะสมที่ขอบไกล
function whole() { const n = WZ.W / WZ.size, m = WZ.H / WZ.size, r = Math.round(n), off = (v) => Math.min(v, WZ.size - v) / WZ.size; if (Math.abs(n - r) < n * .012 && Math.abs(m - Math.round(m)) < .12 && off(((WZ.ox % WZ.size) + WZ.size) % WZ.size) < .08 && off(((WZ.oy % WZ.size) + WZ.size) % WZ.size) < .08) { WZ.size = WZ.W / r; WZ.ox = WZ.oy = 0; } }
function wzDraw(sliding) {
  const w = WZ, f = Picture.fitGrid(w.W, w.H, w.size, w.ox, w.oy), g = $('#wz-cv')?.getContext('2d'); if (!g) return; const cell = w.W / f.bgFit.w, k = w.z * w.dpr, X = -f.bgFit.x * cell, Y = -f.bgFit.y * cell;
  g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(w.view, 0, 0, g.canvas.width, g.canvas.height); g.setTransform(k, 0, 0, k, 0, 0);
  for (const [col, wd] of [['rgba(0,0,0,.45)', 2.6], ['rgba(255,255,255,.85)', 1]]) { g.strokeStyle = col; g.lineWidth = wd / w.z; g.beginPath(); for (let i = 0; i <= f.w; i++) { g.moveTo(X + i * cell, Y); g.lineTo(X + i * cell, Y + f.h * cell); } for (let i = 0; i <= f.h; i++) { g.moveTo(X, Y + i * cell); g.lineTo(X + f.w * cell, Y + i * cell); } g.stroke(); }
  if (w.useWalls && w.found?.found && w.found.cells.length === f.w * f.h) {
    const r = w.found, m = { w: f.w, h: f.h, walls: r.walls }, lw = Math.max(3 / w.z, cell * .11);
    for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
      const t = r.cells[y * f.w + x]; if (t === '#') { g.fillStyle = 'rgba(200,50,43,.42)'; g.fillRect(X + x * cell, Y + y * cell, cell, cell); } else if (t === '+') { g.fillStyle = 'rgba(240,181,30,.8)'; g.fillRect(X + (x + .18) * cell, Y + (y + .18) * cell, cell * .64, cell * .64); }
      for (const s of ['r', 'b']) { const v = Grid.edge(m, x, y, s); if (!v) continue; const a = s === 'r' ? [x + 1, y, x + 1, y + 1] : [x, y + 1, x + 1, y + 1]; for (const [col, wd] of [['rgba(255,255,255,.85)', lw * 1.7], [v === 1 ? '#c8322b' : '#f0b51e', lw]]) { g.strokeStyle = col; g.lineWidth = wd; g.lineCap = 'round'; g.beginPath(); g.moveTo(X + a[0] * cell, Y + a[1] * cell); g.lineTo(X + a[2] * cell, Y + a[3] * cell); g.stroke(); } }
    }
  }
  const me = ROOM.party[0], demo = { name: '', icon: '', glyph: null, tint: me ? tintOf(me.key) : TINTS[1], look: { style: 'stand', scale: 1 } }; BattleMap.paintAt(g, demo, X + (Math.floor(f.w / 2) + .5) * cell, Y + (Math.floor(f.h / 2) + .5) * cell, cell);
  if (w.box) { g.strokeStyle = '#f0b51e'; g.lineWidth = 3 / w.z; g.strokeRect(w.box.x, w.box.y, w.box.s, w.box.s); }
  $('#wz-say').innerHTML = w.tap === 'wall' ? '<span><b>แตะเส้นหรือช่องในรูป</b> ครั้งแรกเป็นกำแพง แตะซ้ำเป็นประตู แตะอีกทีลบออก</span>' : w.how === 'auto' || w.how === 'walls' ? `${ui('check')}<span><b>${w.how === 'auto' ? 'เจอเส้นตารางในรูป จัดให้ตรงแล้ว' : 'จัดตารางให้ตรงกับกำแพงในรูปแล้ว'}</b> กดใช้ได้เลย</span>` : w.how === 'none' ? '<span><b>รูปนี้ไม่มีเส้นตาราง</b> เลื่อนให้ตัวหมากดูพอดีกับแมพก็พอ</span>' : '<span><b>ลากคลุม 1 ช่องในรูป</b> แล้วตารางจะขยับมาทับให้เอง</span>';
  $('#wz-info').textContent = `${f.w} × ${f.h} ช่อง หรือ ${f.w * 5} × ${f.h * 5} ฟุต`; $('#wz-lines').checked = w.lines; if (!sliding) $('#wz-n').value = Math.round(100 * (60 - Math.max(w.W, w.H) / w.size) / 52); w.fit = f; wzWallUi();
}
async function wzSave(how, b) {
  const w = WZ, f = w.fit; if (!w.keep && w.found && w.found.cells.length !== f.w * f.h) wzFind(); const r0 = w.useWalls && w.found?.found && w.found.cells.length === f.w * f.h ? w.found : null, wl = r0 ? { cells: r0.cells, walls: r0.walls, fog: $('#wz-fog')?.checked ?? w.fog } : {}; if (how === 'go' && !leaveFight()) return; busy(b, true, 'กำลังส่งรูป'); const id = w.old || (w.sent ??= await sendCanvas(w.c)); if (!id) { w.sent = null; return busy(b, false); }
  const r = how === 'fit' ? await act('MAP_FIT', { ...(w.scene ? { scene: w.scene } : {}), ...f, lines: w.lines, ...(r0 ? { ...wl, walls: wl.walls || '' } : w.useWalls || w.found?.cells.length !== f.w * f.h ? {} : { walls: '', cells: w.found.cells.replace(/[#+X]/g, '.'), fog: false }) }, 'จัดแมพแล้ว') : await act('MAP_GEN', { theme: 'blank', base: 'forest', ...f, bg: id, lines: w.lines, ...wl, name: w.name.trim() || 'แมพของฉัน', stay: how === 'keep' }, how === 'keep' ? 'เก็บแมพไว้แล้ว หาได้ที่ปุ่มแมพ' : 'ปาร์ตี้มาถึงแมพใหม่แล้ว');
  if (!r) return busy(b, false); closeModal(); WZ = null; if (how !== 'fit' && UI.mode === 'studio') { UI.st.newMap = false; DO.openscene(r.id); } if (how === 'go') { if (UI.panel === 'maps') UI.panel = null; draw(true); setTimeout(() => BattleMap.fit(), 250); }
}

// ---------- รูปเป็นตัวละคร
// ตัวละครที่วาดไว้ให้ ไฟล์อยู่ที่ public/art
const ART = [...Jobs.LIST.map(j => [j.k, j.n]), ['mech', 'หุ่นรบ'], ['hermit', 'ฤๅษี'], ['likay', 'พระเอกลิเก'], ['monkeyking', 'ราชาวานร'], ['snakecharmer', 'หมองู'], ['pirate', 'โจรสลัด'], ['valkyrie', 'วัลคีรี'], ['gambler', 'นักพนัน'], ['moonhunter', 'นักล่าจันทร์'], ['hen', 'ไก่ชน'], ['duck-viking', 'เป็ดไวกิ้ง'], ['cat-witch', 'แม่มดแมว'], ['fox-archer', 'จิ้งจอกนักธนู'], ['bear-knight', 'หมีอัศวิน'], ['merchant', 'พ่อค้าเร่'], ['bandit', 'โจร'], ['goblin', 'ก็อบลิน'], ['orc', 'ออร์ค'], ['skeleton', 'โครงกระดูก'], ['slime', 'สไลม์'], ['wolf', 'หมาป่า'], ['ogre', 'โอเกอร์'], ['dragon', 'มังกร'],
  ['guard', 'ทหารยาม'], ['noble', 'ขุนนาง'], ['noble-lady', 'ขุนนางหญิง'], ['wizard', 'จอมเวท'], ['villager', 'ชาวบ้าน'], ['boy', 'เด็กชาย'], ['girl', 'เด็กหญิง'], ['fairy', 'ภูตจิ๋ว'], ['ghost', 'ผี'], ['shadow', 'เงา'], ['shadow-demon', 'ปีศาจเงา'], ['treant', 'ต้นไม้เดินได้'], ['golem', 'หุ่นหิน'], ['owlbear', 'หมีนกฮูก'], ['tiger', 'เสือ'],
  ['horse', 'ม้า'], ['elephant', 'ช้าง'], ['lion', 'สิงโต'], ['boar', 'หมูป่า'], ['crocodile', 'จระเข้'], ['eagle', 'นกอินทรี'], ['shark', 'ฉลาม'], ['octopus', 'หมึกยักษ์'], ['frog', 'กบ'], ['crab', 'ปู'], ['beetle', 'ด้วง'], ['scorpion', 'แมงป่อง'], ['dino', 'ไดโนเสาร์'], ['deer', 'กวาง'], ['ape', 'ลิงใหญ่'], ['serpent', 'งู'], ['bear', 'หมี'], ['spider', 'แมงมุม'], ['bat', 'ค้างคาว'], ['rat', 'หนู'], ['centaur', 'เซนทอร์'], ['angel', 'เทวดา'], ['devil', 'ปีศาจ'], ['fire-spirit', 'ภูตไฟ'], ['water-spirit', 'ภูตน้ำ'], ['air-spirit', 'ภูตลม'], ['earth-spirit', 'ภูตดิน'], ['unicorn', 'ยูนิคอร์น'], ['sphinx', 'สฟิงซ์'], ['worm', 'หนอนยักษ์'], ['mushroom', 'เห็ดเดินได้'], ['vampire', 'แวมไพร์'], ['mummy', 'มัมมี่'], ['lich', 'ลิช'], ['zombie', 'ซอมบี้'], ['giant', 'ยักษ์'], ['knight', 'อัศวิน'], ['hag', 'ยายแม่มด'], ['mermaid', 'เงือก'], ['dragon-ice', 'มังกรน้ำแข็ง'], ['dragon-blue', 'มังกรน้ำเงิน'], ['dragon-green', 'มังกรเขียว'], ['dragon-black', 'มังกรดำ'], ['dragon-gold', 'มังกรทอง'], ['krasue', 'กระสือ'], ['garuda', 'ครุฑ'], ['naga', 'พญานาค'], ['yaksha', 'ยักษ์ไทย'], ['kinnaree', 'กินรี'], ['preta', 'เปรต'], ['tani', 'นางตานี'], ['khwaithanu', 'ควายธนู']];
const artPick = (cur) => ART.map(([k, n]) => `<button type="button" class="${cur === 'art:' + k ? 'on' : ''}" data-art="art:${k}" title="${n}" aria-label="${n}"><img src="/art/${k}.svg" alt=""></button>`).join('');
const artLook = (id) => ({ img: id, style: 'stand', scale: 1, flip: id === 'art:wolf' });
async function prepLook(file) {
  const bm = await openBitmap(file); if (!bm) return null; const raw = shrink(bm, PIC_LOOK), d = pixels(raw), w = raw.width, hh = raw.height, crop = (src, b) => { if (!b) return src; const c = sheet(b.w, b.h); c.getContext('2d').drawImage(src, -b.x, -b.y); return c; };
  if (Picture.hasAlpha(d.data)) return { raw: crop(raw, Picture.bounds(d.data, w, hh)), clear: true, cutOk: false };
  const plain = Picture.isPlain(d.data, w, hh), c = sheet(w, hh), box = Picture.cutout(d.data, w, hh); c.getContext('2d').putImageData(d, 0, 0); const ok = box && box.w * box.h > w * hh * .04;
  return { raw, cut: ok ? crop(c, box) : null, clear: false, cutOk: !!(plain && ok) };
}
const autoStyle = (p) => p.clear || p.cutOk ? 'stand' : 'coin', lookOf = (x) => ({ img: null, style: 'coin', scale: 1, flip: false, ...(x?.look || {}) }), mayLook = (id) => !!id && !ROOM.watch && (isDM() || id === 'p:' + myKey());
// วางรูปบนตัวละคร = เปลี่ยนทันที ไม่มีคำถาม
async function quickLook(id, file) {
  if (!mayLook(id)) return toast('เปลี่ยนรูปได้เฉพาะตัวละครของคุณ', 'bad'); const p = await prepLook(file); if (!p) return; const pid = await sendCanvas(p.cutOk ? p.cut : p.raw); if (!pid) return;
  if (await act('LOOK', { id, look: { img: pid, style: autoStyle(p) } }, `เปลี่ยนรูปของ ${BattleMap.info(id)?.name || 'ตัวละคร'} แล้ว`)) { BattleMap.pick(id); draw(true); }
}
// ชื่อไฟล์ที่คนตั้งเองใช้เป็นชื่อได้เลย ส่วนชื่อที่กล้องหรือเว็บตั้งให้ปล่อยว่าง
const niceName = (f) => { const n = (f.name || '').replace(/\.\w+$/, '').replace(/[_-]+/g, ' ').trim().slice(0, 60); return /^(img|image|images|screenshot|screen shot|photo|pxl|dsc|dcim|download|unnamed|untitled|pasted|line album|received|fb img)\b/i.test(n) || !/[a-zก-๙]{2}/i.test(n) || /[0-9a-f]{8,}/i.test(n) ? '' : n; };
let LK = null;
const LK_ME = [['charClass', 'อาชีพที่อยากให้เรียก', 'เช่น นักดาบเงา'], ['race', 'เผ่า', 'เช่น ครึ่งเอลฟ์'], ['background', 'เรื่องราวของเรา', 'มาจากไหน อยากได้อะไร กลัวอะไร', 1], ['pros', 'ข้อดี', 'เช่น กล้าหาญ พูดเก่ง'], ['cons', 'ข้อเสีย', 'เช่น ใจร้อน กลัวความสูง']];
async function openLook(id, file, at) {      // id ว่าง = ตัวละครใหม่จากรูป
  if (id && !mayLook(id)) return; const i = id ? BattleMap.info(id) : null, x = byId(id), c = x?.char || x, foe = !id || id[0] === 'm'; LK = { id, at, look: lookOf(c), size: x?.size || 1, base: foe && id ? x.baseName || x.name : '', all: true, p: null, cut: false, url: null, name: '', info: i || { name: '', foe: true, tint: TINTS[1], glyph: 'person', icon: '' } };
  if (!LK.look.img && c?.portrait) LK.look.img = c.portrait; if (!LK.look.img && c?.img) LK.look.img = c.img; const own = id && id === 'p:' + myKey() && myChar(); if (own) { LK.name = own.name || ''; LK.me = Object.fromEntries(LK_ME.map(([k]) => [k, own[k] || ''])); } const me = LK; if (file && (!await lkFile(file, true) || LK !== me)) return; const same = foe && id ? ROOM.monsters.filter(m => (m.baseName || m.name) === LK.base).length : 0;
  openModal(`<h2>${LK.me ? 'ตัวละครของเรา' : id ? `รูปของ ${h(i.name)}` : 'ตัวละครใหม่จากรูป'}</h2><div class="lk"><div class="lk-pic"><canvas id="lk-cv" aria-label="ตัวอย่างตัวละครบนแมพ"></canvas></div><div class="lk-side" id="lk-side"></div></div>`, null, 'wide'); LK.same = same; lkSide(); lkLoop();
}
async function lkFile(file, first) { const l = LK, p = await prepLook(file); if (!p || LK !== l) return false; if (!l.id && !l.name) l.name = niceName(file); l.p = p; l.cut = p.cutOk; l.look.style = autoStyle(p); l.sent = null; await lkUrl(); if (!first) lkSide(); return true; }
async function lkUrl() { const l = LK; if (l.url) URL.revokeObjectURL(l.url); const b = await blobOf(l.cut ? l.p.cut : l.p.raw, 'image/png'); if (LK === l) l.url = l.look.img = URL.createObjectURL(b); }
function lkSide() {
  const l = LK, foe = !l.id || l.id[0] === 'm', k = l.look, has = !!k.img; const el = $('#lk-side'); if (!el) return;
  el.innerHTML = `${l.me ? `<label>ชื่อ<input id="lk-name" maxlength="60" value="${h(l.name)}" autocomplete="off"></label>` : ''}<button class="btn ${has ? '' : 'btn-main btn-lg'} w100" data-lk="file">${ui('image-up')}${l.me ? 'ใส่รูปของเราเอง' : has ? 'เลือกรูปอื่น' : 'เลือกรูป'}</button>${has ? '' : '<p class="hint">ลากรูปมาวาง หรือก็อปรูปแล้วกด Ctrl V ก็ได้</p>'}
    ${l.p ? '' : `${l.me ? `<details class="lk-more" ${l.arts ? 'open' : ''} ontoggle="LK.arts = this.open"><summary>เลือกจากรูปในเกม</summary>` : ''}<div class="art-pick" aria-label="ตัวละครที่มีให้">${artPick(k.img)}</div>${l.me ? '</details>' : ''}`}
    ${l.id ? '' : `<label>ชื่อ<input id="lk-name" maxlength="60" value="${h(l.name)}" placeholder="เช่น ยายขายยา"></label>`}
    <div class="field"><span>แสดงแบบไหน</span><div class="seg"><button class="${k.style === 'stand' ? 'active' : ''}" data-lk="stand">ตัวยืน</button><button class="${k.style === 'coin' ? 'active' : ''}" data-lk="coin">เหรียญกลม</button></div></div>
    <label>ขยายรูป<input type="range" id="lk-scale" min="0.6" max="2.2" step="0.05" value="${k.scale}"></label>
    ${foe ? `<div class="field"><span>กินพื้นที่</span><div class="seg">${[1, 2, 3, 4].map(n => `<button class="${l.size === n ? 'active' : ''}" data-size="${n}">${n}×${n}</button>`).join('')}</div></div>` : ''}
    <div class="row wrap gap12"><label class="check"><input type="checkbox" id="lk-flip" ${k.flip ? 'checked' : ''}> กลับซ้ายขวา</label>${l.p && !l.p.clear && l.p.cut ? `<label class="check"><input type="checkbox" id="lk-cut" ${l.cut ? 'checked' : ''}> ลบพื้นหลัง</label>` : ''}${foe && l.id && l.base ? `<label class="check"><input type="checkbox" id="lk-all" ${l.all ? 'checked' : ''}> ใช้กับ${h(l.base)}${l.same > 1 ? `ทั้ง ${l.same} ตัว` : ''} และจำไว้ในคลัง</label>` : ''}</div>
    ${l.me ? `<details class="lk-more" ${l.more ? 'open' : ''} ontoggle="LK.more = this.open"><summary>เรื่องราวและรายละเอียด</summary>${LK_ME.map(([k, t, ph, n]) => n ? `<label>${t}<textarea data-me="${k}" rows="3" maxlength="1500" placeholder="${ph}">${h(l.me[k])}</textarea></label>` : `<label>${t}<input data-me="${k}" maxlength="60" value="${h(l.me[k])}" placeholder="${ph}"></label>`).join('')}</details>` : ''}
    <div class="wz-go"><button class="btn btn-main btn-lg" data-lk="ok" ${has || l.id ? '' : 'disabled'}>${l.id ? 'บันทึก' : l.at ? 'วางบนแมพ' : 'เลือกจุดวางบนแมพ'}</button>${has && l.id ? '<button class="btn" data-lk="none">เอารูปออก</button>' : ''}</div>`;
  el.onclick = async e => { const s = e.target.closest('[data-size]'), b = e.target.closest('[data-lk]'), a = e.target.closest('[data-art]'); if (a) { l.look = { ...artLook(a.dataset.art), scale: l.look.scale }; if (!l.id && !l.name) l.name = a.title; return lkSide(); } if (s) { l.size = +s.dataset.size; return lkSide(); } if (!b) return; const v = b.dataset.lk; if (v === 'file') return pickFile(f => lkFile(f)); if (v === 'none') { k.img = null; l.p = null; return lkSide(); } if (v === 'ok') return lkSave(b); k.style = v; lkSide(); };
  el.oninput = e => { if (e.target.id === 'lk-scale') k.scale = +e.target.value; if (e.target.id === 'lk-name') l.name = e.target.value; if (e.target.dataset.me) l.me[e.target.dataset.me] = e.target.value; }; el.onchange = async e => { if (e.target.id === 'lk-flip') k.flip = e.target.checked; if (e.target.id === 'lk-all') l.all = e.target.checked; if (e.target.id === 'lk-cut') { l.cut = e.target.checked; await lkUrl(); } };
}
function lkLoop() { const cv = $('#lk-cv'); if (!cv || !LK) return; const t = performance.now() / 1000, l = LK; BattleMap.preview(cv, { ...l.info, look: { ...l.look }, portrait: l.look.img }, { tilt: l.look.style === 'stand' ? Math.sin(t * 2) * .03 : 0 }); requestAnimationFrame(lkLoop); }
async function lkSave(b) {
  const l = LK, k = l.look; if (!l.id && !l.name.trim()) l.name = 'ตัวละครใหม่'; busy(b, true, 'กำลังบันทึก'); if (k.img?.startsWith('blob:')) { const id = await sendCanvas(l.cut ? l.p.cut : l.p.raw); if (!id) return busy(b, false); k.img = id; }
  if (l.me) { if (!l.name.trim()) { toast('ตั้งชื่อก่อน', 'bad'); return busy(b, false); } const r = await call('saveCharacter', { ...l.me, name: l.name.trim(), portrait: k.img || null, look: k }, 'บันทึกตัวละครแล้ว'); if (!r) return busy(b, false); if (r.me) ME = r.me; closeModal(); return; }
  if (l.id) { if (!await act('LOOK', { id: l.id, look: k, size: l.size, all: l.all }, 'เปลี่ยนรูปแล้ว')) return busy(b, false); closeModal(); return; }
  const r = await call('catalog', { op: 'beastSave', item: { ...LIB.beast.make(), name: l.name.trim(), icon: 'person', look: k, size: l.size } }); if (!r) return busy(b, false); closeModal(); if (UI.mode === 'library') return draw(true);
  if (l.at) act('SUMMON', { ...SC(), beastId: r.id, count: 1, x: +(l.at.x - l.size / 2).toFixed(2), y: +(l.at.y - l.size / 2).toFixed(2) }); else { if (UI.mode === 'studio') { UI.st.tool = 'mon'; UI.st.beast = r.id; applyTool(); } else { UI.panel = 'place'; DO.place(r.id); } draw(true); }
}

// ---------- ปล่อยไฟล์ลงบนแมพ หรือวางจากคลิปบอร์ด
function useImage(file, spot) {
  if (!ROOM || ROOM.watch) return; if (LK && $('#lk-side')) return lkFile(file); if (spot?.id && mayLook(spot.id)) return quickLook(spot.id, file); if (!isDM()) return quickLook('p:' + myKey(), file);
  const url = URL.createObjectURL(file), st = UI.mode === 'studio'; openModal(`<h2>ใช้รูปนี้ทำอะไร</h2><div class="use"><img src="${url}" alt=""><div class="use-b"><button data-use="map">${ui('map')}<span><b>เป็นแมพใหม่</b><small>พาปาร์ตี้มาเล่นบนรูปนี้</small></span></button><button data-use="char">${ui('user')}<span><b>เป็นตัวละคร</b><small>มอนสเตอร์หรือ NPC วางตรงจุดที่ปล่อย</small></span></button>${st ? `<button data-use="bg">${ui('layers')}<span><b>เป็นพื้นหลังของแมพนี้</b><small>กำแพงและของที่วางไว้ยังอยู่</small></span></button>` : `<button data-use="show">${ui('megaphone')}<span><b>โชว์ให้ผู้เล่นดู</b><small>เช่น จดหมาย ของที่เจอ หน้าคนร้าย</small></span></button>`}</div></div>`);
  $('#modal-body').onclick = async e => { const b = e.target.closest('[data-use]'); if (!b) return; const v = b.dataset.use; URL.revokeObjectURL(url); closeModal(); if (v === 'map') openMapWizard(file); if (v === 'char') openLook(null, file, spot || centerSpot()); if (v === 'bg') setBackground(file); if (v === 'show') { const id = await uploadImage(file, 1400); if (id) { UI.say = { name: '', desc: '', img: id }; UI.panel = 'say'; draw(true); } } };
}
const centerSpot = () => { const c = BattleMap.cam; return { x: c.x, y: c.y }; };
async function setBackground(file) { const id = await uploadImage(file, PIC_MAP); if (id && await act('MAP_SET', { ...SC(), bg: id })) openMapWizard(id, { scene: SC().scene }); }
const hasFile = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
{ const w = $('#map-wrap'), hint = $('#drop-hint'); let depth = 0; const off = () => { depth = 0; hint.classList.add('hidden'); BattleMap.fileOver = null; };
  addEventListener('dragover', e => { if (hasFile(e)) e.preventDefault(); }); addEventListener('drop', e => { if (hasFile(e)) { e.preventDefault(); off(); } });
  w.addEventListener('dragenter', e => { if (hasFile(e) && ROOM && !ROOM.watch) { depth++; hint.classList.remove('hidden'); } }); w.addEventListener('dragleave', () => { if (--depth <= 0) off(); });
  w.addEventListener('dragover', e => { if (!hasFile(e) || !ROOM || ROOM.watch) return; const o = BattleMap.over(e), id = o?.id && mayLook(o.id) ? o.id : isDM() ? null : 'p:' + myKey(); BattleMap.fileOver = { id }; hint.textContent = id ? `ปล่อยเพื่อเปลี่ยนรูปของ ${BattleMap.info(id)?.name || 'ตัวละคร'}` : 'ปล่อยเพื่อใช้เป็นแมพหรือตัวละคร'; });
  w.addEventListener('drop', e => { const f = [...e.dataTransfer.files].find(x => x.type.startsWith('image/')), o = BattleMap.over(e); off(); e.preventDefault(); if (f) useImage(f, o); else if (e.dataTransfer.files.length) toast('ไฟล์นี้ไม่ใช่รูป', 'bad'); });
  $('#modal').addEventListener('drop', e => { const f = [...e.dataTransfer.files].find(x => x.type.startsWith('image/')); if (f && LK && $('#lk-side')) lkFile(f); });
  addEventListener('paste', e => { const f = [...(e.clipboardData?.files || [])].find(x => x.type.startsWith('image/')); if (!f || !ROOM || $('#scr-room').classList.contains('hidden')) return; e.preventDefault(); if (LK && $('#lk-side')) return lkFile(f); if ($('#modal').classList.contains('hidden')) useImage(f, BattleMap.selected ? { ...centerSpot(), id: BattleMap.selected } : null); });
}
document.addEventListener('modal-closed', () => { LK = WZ = null; });
Object.assign(DO, { newmappic() { pickFile(f => openMapWizard(f)); }, look(id) { openLook(id); }, lookpic(id) { pickFile(f => openLook(id, f)); }, newpic() { openLook(null); }, refit() { openMapWizard(ROOM.map.bg, { scene: SC().scene }); }, async findwalls() { await openMapWizard(ROOM.map.bg, { scene: SC().scene }); if (WZ) { WZ.keep = false; WZ.useWalls = WZ.fog = true; wzFind(); } } });
