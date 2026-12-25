/* =====================================================================
   Battle map — canvas renderer, camera, input and visual effects.
   The server decides everything; this file only draws and sends requests.
   Uses globals from app.js: ROOM, ME, myKey, act, h, img, toast, prefs, audio, tintOf, ICONS, iconName
   ===================================================================== */
window.BattleMap = (() => {
  const TS = 56, wrap = document.getElementById('map-wrap'), cv = document.getElementById('map-canvas'), cx = cv.getContext('2d');
  const REDUCED = { get matches() { return calmNow(); } };
  const cam = { x: 5, y: 5, z: 44, tx: null, ty: null }; let W = 0, H = 0, DPR = 1;
  let M = null, mapId = null, mode = null, hover = null, selected = null, sig = '', reachInfo = null, shake = 0;
  const disp = new Map(), parts = [], draws = [], anims = new Set(), q = []; let running = false;
  const stat = document.createElement('canvas'), fogC = document.createElement('canvas'), dark = document.createElement('canvas'); let fogA = null, fogT = null, bgImg = null, bgId = null;
  const imgs = new Map(), hooks = { mode() { }, select() { }, frame() { } };
  const now = () => performance.now(), sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const hash = (x, y, n = 0) => { let v = (x * 374761393 + y * 668265263 + n * 2147483647) | 0; v = Math.imul(v ^ (v >>> 13), 1274126177); return ((v ^ (v >>> 16)) >>> 0) / 4294967296; };
  const rgb = (c, k = 1, a = 1) => `rgba(${c.map(v => Math.max(0, Math.min(255, v * k | 0))).join(',')},${a})`;
  const PAL = {
    dungeon: { floor: [84, 88, 80], top: [37, 43, 40], face: [104, 108, 96] }, cave: { floor: [97, 84, 66], top: [40, 33, 28], face: [112, 94, 72], rough: 1 },
    forest: { floor: [96, 92, 74], top: [48, 52, 40], face: [110, 108, 90] }, tavern: { floor: [92, 88, 78], top: [58, 40, 28], face: [158, 126, 92] },
    temple: { floor: [150, 144, 124], top: [84, 82, 72], face: [188, 180, 154] }, volcano: { floor: [66, 57, 59], top: [28, 22, 24], face: [84, 68, 68], rough: 1 },
  };
  const FX = {
    fire: ['#fff0b0', '#ffb04a', '#ff6a2a', '#c8321c'], ice: ['#ffffff', '#c4f0ff', '#7cc8f2'], lightning: ['#ffffff', '#d5e6ff', '#8fb4ff'], holy: ['#fffbe0', '#ffe48a', '#e8b84a'], necro: ['#c9a8e8', '#7c4fa8', '#3b2358'],
    arcane: ['#ffe6ff', '#d69aff', '#8f5cf0'], poison: ['#e6ff9a', '#a6d64a', '#5f8f2a'], nature: ['#d8f7a8', '#8cc276', '#4f8a3c'], thunder: ['#ffffff', '#bcd6e8', '#7fa0bd'], heal: ['#eaffd8', '#a8f08c', '#5fc46a'],
    slash: ['#ffffff', '#f3dcc4', '#d9432f'], arrow: ['#ffffff', '#e7d3a8', '#c75a45'], bullet: ['#fff2c0', '#ffc860', '#9a8f80'], trap: ['#ffffff', '#d8d0c0', '#c75a45'],
  };
  const STATUS_ICON = [[/Poisoned/, 'poison-gas'], [/Prone/, 'coma'], [/Blinded/, 'eyeball'], [/Restrained|Grappled/, 'spider-web'], [/Frightened/, 'screaming'], [/Charmed/, 'charm'], [/Stunned|Paralyzed|Petrified/, 'rainbow-star'], [/Invisible/, 'hidden'], [/Burning/, 'small-fire'], [/Blessed/, 'sunbeams'], [/Shielded/, 'round-shield'], [/Slowed/, 'snowflake-1'], [/Rattled/, 'lyre'], [/หมดสติ/, 'sleepy']];
  const FONT = 'Anuphan, "Noto Sans Thai", sans-serif', PROP_C = ['#2b2621', '#f6f3e8', '#7d4f2b', '#8b9086', '#c8322b', '#f0b51e', '#2f7d45', '#1f63b5'], paths = new Map();
  const path = (n) => { let p = paths.get(n); if (!p) paths.set(n, p = new Path2D(ICONS[n] || '')); return p; };
  const glyph = (g, n, x, y, s, color) => { g.save(); g.translate(x - s / 2, y - s / 2); g.scale(s / 512, s / 512); g.fillStyle = color; g.fill(path(n)); g.restore(); };
  let edit = false;                       // ห้องสร้างแมพ: คลิกเพื่อเลือก/ลากเพื่อย้ายของ ไม่มีการเดินตามกติกา
  const inScene = () => (ROOM.isDM && M.live === false ? { scene: M.id } : {});

  // ---------------------------------------------------------------- lookups
  const info = (id) => {
    if (id[0] === 'p') { const p = ROOM.party.find(x => 'p:' + x.key === id); return p && { name: p.char.name, hp: p.char.hp, maxHp: p.char.maxHp, ac: p.char.ac, statuses: p.char.statuses, portrait: p.char.portrait, look: p.char.look, icon: (/^[เแโใไ]/.test(p.char.name) ? p.char.name.slice(0, 2) : p.char.name.charAt(0)).toUpperCase(), foe: false, down: p.char.hp <= 0, me: p.key === myKey(), tint: tintOf(p.key) }; }
    const m = ROOM.monsters.find(x => 'm:' + x.id === id); return m && { name: m.name, hp: m.hp, maxHp: m.maxHp, cond: m.cond, ac: m.ac, statuses: m.statuses, portrait: m.img, look: m.look, glyph: iconName(m.icon), icon: m.name.charAt(0), foe: true, ally: m.ally, down: m.down };
  };
  const curId = () => { const c = ROOM.combat, o = c.active && c.order[c.turn]; return o ? (o.type === 'player' ? 'p:' : 'm:') + o.id : null; };
  const PX = (t) => t.x + (t.ox || 0), PY = (t) => t.y + (t.oy || 0), casual = () => !!ROOM.casual;
  // ตัวที่อยู่ใต้เมาส์ คิดจากที่วาดจริง ตัวยืนคลิกโดนทั้งตัว ไม่ใช่แค่ฐาน
  function tokenAt(x, y, skip) {
    let best = null, top = -1e9;
    for (const [id, t] of Object.entries(M.tokens)) {
      if (id === skip) continue; const i = info(id); if (!i) continue; const d = disp.get(id), X = (d ? d.x : PX(t)) + t.size / 2, Y = (d ? d.y : PY(t)) + t.size / 2, b = i.look?.style === 'stand' && !i.down ? standBox(i, t.size) : null;
      if (!(Math.hypot(x - X, y - Y) <= t.size * .5 || (b && Math.abs(x - X) <= b.w / 2 && y <= Y + t.size * .24 && y >= Y + t.size * .24 - b.h))) continue;
      const rank = (i.down ? -1e6 : 0) + Y; if (rank > top) { top = rank; best = id; }
    } return best;
  }
  const mine = () => 'p:' + myKey();
  const propAt = (x, y) => (M.props || []).findLast(p => x >= Math.floor(p.x) && y >= Math.floor(p.y) && x < p.x + p.s && y < p.y + p.s);
  const asking = () => !ROOM.isDM && ROOM.askUse !== false;      // ผู้เล่นต้องขอ DM ก่อนเปิดประตูและหีบ
  let things = [], touch = null;      // touch = สิ่งที่กำลังเลือกอยู่ { prop } | { x, y } | { x, y, side }
  const same = (a, b) => !!a && !!b && (a.prop || b.prop ? a.prop === b.prop : a.x === b.x && a.y === b.y && (a.side || '') === (b.side || ''));
  const DOOR = { '+': ['ประตู', 'door'], '/': ['ประตูที่เปิดอยู่', 'open'], X: ['ประตูที่ล็อกอยู่', 'locked'], C: ['หีบ', 'chest'] };
  function findThings() {
    const out = [], seen = (x, y) => M.cells[y * M.w + x] !== '?';
    for (const p of M.props || []) if (p.can || ROOM.isDM && (p.ev || p.hide)) out.push({ u: { prop: p.id }, k: 'prop', n: p.tx || 'ของตรงนี้', ic: p.ic, cx: p.x + p.s / 2, cy: p.y + p.s / 2, bx: p.x + p.s - .1, by: p.y + .1, r: p.s / 2 });
    for (let i = 0; i < M.cells.length; i++) { const d = DOOR[M.cells[i]], x = i % M.w, y = i / M.w | 0; if (d) out.push({ u: { x, y }, k: d[1], n: d[0], cx: x + .5, cy: y + .5, bx: x + .88, by: y + .12, r: .5 }); if (M.walls) for (const side of ['r', 'b']) { const v = Grid.edge(M, x, y, side); if (v < 2 || !seen(x, y)) continue; const X = x + (side === 'r' ? 1 : .5), Y = y + (side === 'r' ? .5 : 1); out.push({ u: { x, y, side }, k: v === 3 ? 'open' : 'door', n: v === 3 ? 'ประตูที่เปิดอยู่' : 'ประตู', cx: X, cy: Y, bx: X, by: Y, r: .4 }); } }
    things = out; if (touch && !out.some(t => same(t.u, touch)) && !(ROOM.isDM && (M.props || []).some(p => p.id === touch.prop))) touch = null;
  }
  const HAND = new Path2D('M18 11V6a2 2 0 0 0-4 0M14 10V4a2 2 0 0 0-4 0v2M10 10.5V6a2 2 0 0 0-4 0v8M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15');
  // เครื่องหมายมือ: บอกผู้เล่นว่าอะไรกดได้ ขนาดคงที่ไม่ว่าจะซูมแค่ไหน
  function drawThings() {
    if (edit || mode) return; const hot = hover && !drag?.go && !hover.id ? thingAt(hover) : null;
    for (const t of things) {
      const on = same(t.u, touch), h1 = hot && same(t.u, hot.u); if (ROOM.isDM && !on && !h1) continue; const R = Math.max(.15, Math.min(.3, 10 / cam.z)) * (h1 || on ? 1.18 : 1);
      if (on || h1) { cx.strokeStyle = '#ffe48a'; cx.lineWidth = Math.max(.05, 2.5 / cam.z); cx.beginPath(); cx.arc(t.cx, t.cy, t.r + .12, 0, 7); cx.stroke(); } if (ROOM.isDM) continue;
      cx.fillStyle = '#f6f7f3'; cx.strokeStyle = '#1b221e'; cx.lineWidth = 1.5 / cam.z; cx.beginPath(); cx.arc(t.bx, t.by, R, 0, 7); cx.fill(); cx.stroke();
      cx.save(); cx.translate(t.bx - R * .62, t.by - R * .62); cx.scale(R * 1.24 / 24, R * 1.24 / 24); cx.lineWidth = 2.6; cx.lineCap = cx.lineJoin = 'round'; cx.stroke(HAND); cx.restore();
    }
  }
  // อะไรอยู่ใต้เมาส์หรือนิ้ว: ประตูบางก่อน แล้วของ แล้วช่องประตูกับหีบ
  function thingAt(c) {
    const find = (u) => things.find(t => same(t.u, u)), dr = doorNear(c); if (dr) return find({ x: dr.x, y: dr.y, side: dr.side }) || null;
    const badge = !ROOM.isDM && things.find(t => Math.hypot(c.fx - t.bx, c.fy - t.by) <= Math.max(.2, 14 / cam.z)); if (badge) return badge;
    const p = (M.props || []).findLast(q => (q.can || ROOM.isDM) && c.fx >= q.x && c.fy >= q.y && c.fx < q.x + q.s && c.fy < q.y + q.s); if (p) return find({ prop: p.id }) || { u: { prop: p.id } }; return find({ x: c.x, y: c.y }) || null;
  }
  // ตัวที่เราสั่งได้ตอนนี้
  function actor() {
    if (edit || M.live === false) return null; const c = curId(); if (ROOM.action && ROOM.action.stage !== 'done') return null;
    const id = ROOM.isDM ? (c && !casual() ? (c[0] === 'm' ? c : null) : selected || (c?.[0] === 'm' ? c : null)) : (!c || casual() || c === mine() ? mine() : null);
    return id && M.tokens[id] && !info(id)?.down ? id : null;
  }
  // นอกการต่อสู้ในโหมดจริงจัง ผู้เล่นเดินได้ทีละช่วง
  const trekOf = (id) => !casual() && !ROOM.combat.active && !ROOM.isDM && id === mine() ? ROOM.trek?.[id.slice(2)] : undefined;
  function moveLeft(id) { const k = trekOf(id); if (k !== undefined) return k; if (casual() || !ROOM.combat.active || curId() !== id) return 60; const r = ROOM.combat.res || { moved: 0, dash: 0 }; return Math.max(0, M.tokens[id].speed * (1 + r.dash) - r.moved); }
  // พื้นที่คาถาที่ทำให้ตัวนี้เดินช้า
  function slowFor(id) { const w = id[0] === 'p' || info(id)?.ally ? 'p' : 'm'; let s = null; for (const z of M.zones || []) if (z.slow && !z.aid && z.by !== id && (!z.foes || z.side !== w)) for (const [x, y] of z.cells) (s = s || new Set()).add(y * M.w + x); return s; }
  function calcReach() {
    const id = canWalk() ? actor() : null; reachInfo = null; if (!id) return; const t = M.tokens[id], solid = new Set(), soft = new Set();
    for (const [o, k] of Object.entries(M.tokens)) if (o !== id && !info(o)?.down) for (const [x, y] of Grid.footprint(k)) (o[0] === id[0] ? soft : solid).add(y * M.w + x);
    reachInfo = { id, r: Grid.reach(M, { x: t.x, y: t.y, size: t.size }, moveLeft(id), casual() ? {} : { solid, soft, fly: t.fly, slow: slowFor(id) }), tint: !casual() && (ROOM.combat.active || trekOf(id) !== undefined), free: casual() };
  }

  // ---------------------------------------------------------------- static terrain layer
  function buildStatic() {
    stat.width = M.w * TS; stat.height = M.h * TS; const g = stat.getContext('2d'), P = PAL[M.theme] || PAL.dungeon, bg = !!M.bg; g.clearRect(0, 0, stat.width, stat.height);
    const at = (x, y) => Grid.at(M, x, y), wallish = (x, y) => '#?'.includes(at(x, y)) || (at(x, y) === undefined);
    const each = (fn) => { for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) { const t = at(x, y); if (t !== '?') fn(x, y, t, x * TS, y * TS); } };
    const outdoor = M.theme === 'forest' || M.theme === 'tavern';
    const near = (x, y, set) => [[0, 1], [0, -1], [1, 0], [-1, 0]].some(([a, b]) => set.includes(at(x + a, y + b)));
    const under = (x, y, t) => {        // พื้นที่อยู่ใต้วัตถุ
      if ('.,_=":~WL>'.includes(t)) return t === '"' ? ',' : t === ':' ? (outdoor ? ',' : '.') : t === '>' ? (M.theme === 'forest' ? ',' : '.') : t;
      for (const s of ['_', ',', '.', '=']) if (near(x, y, s)) return s; return outdoor ? ',' : '.';
    };
    // ภาพแมพที่มากับเกมวาดทุกอย่างไว้แล้ว เกมวาดทับเฉพาะประตู หีบ และช่องที่ DM แก้ (M.fresh)
    const set = bg && M.fresh ? new Set(M.fresh.map(i => i < 0 ? -1 - i : i)) : null, on = set && new Set(M.fresh.filter(i => i < 0).map(i => -1 - i)), own = (x, y) => !bg || !!set?.has(y * M.w + x), tint = bg && ROOM.isDM && (!set || edit);
    each((x, y, t, X, Y) => {
      if (!own(x, y) || on?.has(y * M.w + x)) return;
      if (t === '#') { g.fillStyle = rgb(P.top); g.fillRect(X, Y, TS, TS); return; }
      const f = under(x, y, t), n = hash(x, y);
      if (f === ',') {
        const c = [74, 104, 54]; g.fillStyle = rgb(c, .9 + n * .16); g.fillRect(X, Y, TS + 1, TS + 1);
        for (let i = 0; i < 9; i++) { const a = hash(x, y, i + 1), b = hash(x, y, i + 20); g.fillStyle = rgb([104, 138, 66], .8 + a * .5, .35); g.fillRect(X + a * TS, Y + b * TS, 2, 4 + a * 4); }
        if (n > .93) { g.fillStyle = n > .965 ? '#e8d9a0' : '#d79ac0'; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(X + 14 + hash(x, y, i + 40) * 28, Y + 14 + hash(x, y, i + 50) * 28, 2.2, 0, 7); g.fill(); } }
      } else if (f === '_') {
        const c = [128, 88, 54]; g.fillStyle = rgb(c); g.fillRect(X, Y, TS, TS);
        for (let i = 0; i < 4; i++) { const k = hash(x >> 1, y * 4 + i, 3), yy = Y + i * TS / 4; g.fillStyle = rgb(c, .84 + k * .28); g.fillRect(X, yy, TS, TS / 4); g.fillStyle = 'rgba(30,14,4,.45)'; g.fillRect(X, yy, TS, 1.5); if ((x + i) % 3 === 0) g.fillRect(X, yy, 1.5, TS / 4); g.fillStyle = 'rgba(40,20,8,.16)'; g.fillRect(X + k * 20, yy + 5, 26, 1); }
      } else if (f === '=') {
        const c = near(x, y, '~W') ? [128, 94, 60] : [134, 112, 76]; g.fillStyle = rgb(c, .94 + n * .1); g.fillRect(X, Y, TS + 1, TS + 1);
        if (near(x, y, '~W')) for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(40,22,8,.4)'; g.fillRect(X + i * TS / 5, Y, 2, TS); }
        else for (let i = 0; i < 6; i++) { g.fillStyle = `rgba(70,52,30,${.15 + hash(x, y, i) * .2})`; g.beginPath(); g.ellipse(X + hash(x, y, i + 9) * TS, Y + hash(x, y, i + 19) * TS, 4, 2.5, 0, 0, 7); g.fill(); }
      } else if ('~WL'.includes(f)) {
        const c = f === 'L' ? [196, 66, 22] : f === 'W' ? [28, 66, 86] : [58, 112, 122]; g.fillStyle = rgb(c); g.fillRect(X, Y, TS + 1, TS + 1);
        for (const [dx, dy, rx, ry, rw, rh] of [[0, -1, 0, 0, TS, 6], [0, 1, 0, TS - 6, TS, 6], [-1, 0, 0, 0, 6, TS], [1, 0, TS - 6, 0, 6, TS]]) { const o = at(x + dx, y + dy); if (!'~WL'.includes(o)) { g.fillStyle = f === 'L' ? 'rgba(40,10,6,.65)' : 'rgba(200,222,196,.22)'; g.fillRect(X + rx, Y + ry, rw, rh); } else if (o !== f && f === 'W') { g.fillStyle = 'rgba(80,140,150,.3)'; g.fillRect(X + rx, Y + ry, rw, rh); } }
      } else {
        const c = P.floor; g.fillStyle = rgb(c, .74); g.fillRect(X, Y, TS, TS);
        if (P.rough) { g.fillStyle = rgb(c, .92 + n * .14); g.fillRect(X, Y, TS + 1, TS + 1); for (let i = 0; i < 7; i++) { const a = hash(x, y, i), b = hash(x, y, i + 30); g.fillStyle = a > .5 ? 'rgba(255,240,210,.055)' : 'rgba(0,0,0,.13)'; g.beginPath(); g.ellipse(X + a * TS, Y + b * TS, 5 + b * 9, 3 + a * 6, a * 3, 0, 7); g.fill(); } }
        else {
          const split = n > .62; for (const [sx, sy, sw, sh, k] of split ? [[0, 0, 28, 28, 1], [28, 0, 28, 28, 2], [0, 28, 28, 28, 3], [28, 28, 28, 28, 4]] : [[0, 0, 56, 56, 1]]) { const m = .9 + hash(x, y, k) * .2; g.fillStyle = rgb(c, m); g.fillRect(X + sx + 1, Y + sy + 1, sw - 2, sh - 2); g.fillStyle = 'rgba(255,255,240,.09)'; g.fillRect(X + sx + 1, Y + sy + 1, sw - 2, 2); g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(X + sx + 1, Y + sy + sh - 3, sw - 2, 2); }
          if (n < .12) { g.strokeStyle = 'rgba(0,0,0,.32)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(X + 8, Y + 12 + n * 100); g.lineTo(X + 24, Y + 26); g.lineTo(X + 30, Y + 44); g.stroke(); }
          if (n > .3 && n < .38 && M.theme !== 'tavern') { g.fillStyle = 'rgba(96,130,66,.32)'; g.beginPath(); g.ellipse(X + 14, Y + 42, 13, 8, 0, 0, 7); g.fill(); }
        }
      }
    });
    // เงากำแพง + ผนังด้านหน้า ให้ดูมีความสูง
    each((x, y, t, X, Y) => {
      if (t === '#') {
        if (!own(x, y)) { if (tint) { g.fillStyle = 'rgba(199,90,69,.28)'; g.fillRect(X, Y, TS, TS); } return; }
        g.fillStyle = rgb(P.top, 1.25); for (let i = 0; i < 3; i++) g.fillRect(X + hash(x, y, i) * 46, Y + hash(x, y, i + 5) * 30, 7, 3);
        const s = at(x, y + 1), open = !'#?'.includes(s);
        const edge = (a, b, rx, ry, rw, rh) => { if (!'#?'.includes(at(x + a, y + b))) { g.fillStyle = rgb(P.top, 1.75); g.fillRect(X + rx, Y + ry, rw, rh); } };
        if (open && y < M.h - 1) {
          const fh = 26, fy = Y + TS - fh; g.fillStyle = rgb(P.face, .8); g.fillRect(X, fy, TS, fh);
          if (P.rough) for (let i = 0; i < 5; i++) { g.fillStyle = rgb(P.face, .7 + hash(x, y, i) * .5); g.beginPath(); g.moveTo(X + i * 11, Y + TS); g.lineTo(X + i * 11 + 4 + hash(x, y, i + 3) * 6, fy + 2); g.lineTo(X + i * 11 + 14, Y + TS); g.fill(); }
          else for (let r = 0; r < 3; r++) for (let b = -1; b < 3; b++) { const bx = X + b * 24 + (r % 2 ? 12 : 0) + (x % 2 ? 8 : 0), l = Math.max(X, bx), rr = Math.min(X + TS, bx + 23); if (rr <= l) continue; g.fillStyle = rgb(P.face, .82 + hash(x * 3 + b, y * 3 + r) * .3); g.fillRect(l, fy + r * 9, rr - l, 8); }
          g.fillStyle = rgb(P.top, 1.9); g.fillRect(X, fy - 3, TS, 3);
          const sh = g.createLinearGradient(0, Y + TS, 0, Y + TS + 24); sh.addColorStop(0, 'rgba(0,0,0,.5)'); sh.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = sh; g.fillRect(X, Y + TS, TS, 24);
        }
        edge(0, -1, 0, 0, TS, 3); edge(-1, 0, 0, 0, 3, open ? 30 : TS); edge(1, 0, TS - 3, 0, 3, open ? 30 : TS);
      } else if (!bg && wallish(x - 1, y) && at(x - 1, y) === '#') { const sh = g.createLinearGradient(X, 0, X + 14, 0); sh.addColorStop(0, 'rgba(0,0,0,.34)'); sh.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = sh; g.fillRect(X, Y, 14, TS); }
    });
    const shadow = (X, Y, rx, ry, dy = 0) => { g.fillStyle = 'rgba(0,0,0,.36)'; g.beginPath(); g.ellipse(X + TS / 2 + 3, Y + TS / 2 + dy + 4, rx, ry, 0, 0, 7); g.fill(); };
    each((x, y, t, X, Y) => {
      if (set && !own(x, y) && !'+X/Cc'.includes(t)) { if (tint && 'oO'.includes(t)) { g.fillStyle = 'rgba(199,90,69,.2)'; g.fillRect(X, Y, TS, TS); } return; }
      const n = hash(x, y, 77), mx = X + TS / 2, my = Y + TS / 2;
      if (t === '"') for (let i = 0; i < 12; i++) { const a = X + 5 + hash(x, y, i) * 46, b = Y + 20 + hash(x, y, i + 9) * 32; g.strokeStyle = rgb([126, 160, 74], .7 + hash(x, y, i + 3) * .6); g.lineWidth = 2; g.beginPath(); g.moveTo(a, b); g.quadraticCurveTo(a + 1, b - 9, a + (hash(x, y, i + 5) - .5) * 12, b - 15); g.stroke(); }
      if (t === ':') for (let i = 0; i < 7; i++) { const a = X + 8 + hash(x, y, i) * 40, b = Y + 10 + hash(x, y, i + 9) * 38, r = 3 + hash(x, y, i + 4) * 5; g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(a + 1.5, b + 2.5, r, r * .8, 0, 0, 7); g.fill(); g.fillStyle = rgb(P.face, .8 + hash(x, y, i + 6) * .4); g.beginPath(); g.ellipse(a, b, r, r * .78, i, 0, 7); g.fill(); }
      if (t === 'O') { shadow(X, Y, 23, 21); g.fillStyle = rgb(P.face, .62); g.beginPath(); g.arc(mx, my, 22, 0, 7); g.fill(); g.fillStyle = rgb(P.face, 1.02); g.beginPath(); g.arc(mx - 1, my - 2, 18, 0, 7); g.fill(); g.strokeStyle = rgb(P.face, 1.3); g.lineWidth = 2; g.beginPath(); g.arc(mx - 1, my - 2, 12, 0, 7); g.stroke(); }
      if (t === 'o') {
        shadow(X, Y, 23, 18, 4);
        if (outdoor && M.theme === 'forest') { g.fillStyle = '#767c70'; g.beginPath(); g.ellipse(mx, my + 2, 22, 17, n, 0, 7); g.fill(); g.fillStyle = '#959c8c'; g.beginPath(); g.ellipse(mx - 4, my - 3, 14, 9, n, 0, 7); g.fill(); }
        else if (M.theme === 'cave' || M.theme === 'volcano') { g.fillStyle = rgb(P.face, .8); g.beginPath(); g.ellipse(mx, my + 2, 22, 17, n, 0, 7); g.fill(); g.fillStyle = rgb(P.face, 1.12); g.beginPath(); g.ellipse(mx - 4, my - 3, 14, 9, n, 0, 7); g.fill(); }
        else if (n < .35) { g.fillStyle = '#6a4527'; g.beginPath(); g.arc(mx, my, 19, 0, 7); g.fill(); g.strokeStyle = '#a7a294'; g.lineWidth = 3; g.stroke(); g.fillStyle = '#8b5f38'; g.beginPath(); g.arc(mx, my, 13, 0, 7); g.fill(); g.fillStyle = '#4b2f19'; g.beginPath(); g.arc(mx + 3, my + 2, 2.5, 0, 7); g.fill(); }
        else { g.fillStyle = '#5c3b20'; g.fillRect(X + 7, Y + 8, 42, 42); g.fillStyle = '#93663c'; g.fillRect(X + 9, Y + 9, 38, 36); g.strokeStyle = '#5c3b20'; g.lineWidth = 2; for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(X + 9, Y + 9 + i * 9); g.lineTo(X + 47, Y + 9 + i * 9); g.stroke(); } g.fillStyle = '#7a5330'; g.fillRect(X + 9, Y + 9, 5, 36); g.fillRect(X + 42, Y + 9, 5, 36); }
      }
      if (t === '*') { shadow(X, Y, 18, 14, 6); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; g.fillStyle = i % 2 ? '#6d6a60' : '#85826f'; g.beginPath(); g.ellipse(mx + Math.cos(a) * 16, my + 4 + Math.sin(a) * 13, 6, 5, 0, 0, 7); g.fill(); } g.fillStyle = '#2a1710'; g.beginPath(); g.ellipse(mx, my + 4, 12, 9, 0, 0, 7); g.fill(); }
      if ('+X/'.includes(t)) {
        const vert = '#+X/'.includes(at(x, y - 1)) && '#+X/?'.includes(at(x, y + 1)) || (at(x, y + 1) === '#' && !'#'.includes(at(x - 1, y)));
        if (t === '/') { g.fillStyle = '#5b3a20'; if (vert) { g.fillRect(X + 20, Y, 16, 7); g.fillRect(X + 26, Y + 3, 30, 7); } else { g.fillRect(X, Y + 20, 7, 16); g.fillRect(X + 3, Y + 26, 7, 30); } }
        else { const [a, b, w2, h2] = vert ? [X + 17, Y, 22, TS] : [X, Y + 17, TS, 22]; g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(a + 3, b + 4, w2, h2); g.fillStyle = '#7a4d2a'; g.fillRect(a, b, w2, h2); g.fillStyle = '#99683d'; if (vert) for (let i = 0; i < 3; i++) g.fillRect(a + 1 + i * 7, b + 2, 5, h2 - 4); else for (let i = 0; i < 3; i++) g.fillRect(a + 2, b + 1 + i * 7, w2 - 4, 5); g.fillStyle = '#35332e'; if (vert) { g.fillRect(a, b + 9, w2, 4); g.fillRect(a, b + 43, w2, 4); } else { g.fillRect(a + 9, b, 4, h2); g.fillRect(a + 43, b, 4, h2); } g.fillStyle = t === 'X' ? '#e8b84a' : '#c9c2ac'; g.beginPath(); g.arc(mx, my, t === 'X' ? 6 : 3.5, 0, 7); g.fill(); if (t === 'X') { g.fillStyle = '#231a07'; g.fillRect(mx - 1, my - 1, 2, 5); } }
      }
      if (t === 'C' || t === 'c') { shadow(X, Y, 20, 14, 8); g.fillStyle = '#5a3517'; g.fillRect(X + 10, Y + 16, 36, 27); g.fillStyle = t === 'C' ? '#96602c' : '#2a1709'; g.fillRect(X + 12, Y + 18, 32, t === 'C' ? 23 : 13); if (t === 'c') { g.fillStyle = '#7a4d22'; g.fillRect(X + 12, Y + 32, 32, 9); g.fillRect(X + 10, Y + 8, 36, 8); } g.fillStyle = '#d9b45a'; for (const a of [15, 37]) g.fillRect(X + a, Y + (t === 'C' ? 16 : 32), 4, t === 'C' ? 27 : 11); g.fillRect(X + 10, Y + 27, 36, 3); g.fillStyle = '#fff0b0'; g.fillRect(mx - 3, Y + 25, 6, 8); }
      if (t === '>') for (let i = 0; i < 5; i++) { g.fillStyle = rgb(M.theme === 'forest' ? [150, 140, 112] : P.face, 1.1 - i * .2); g.fillRect(X + 6 + i * 2, Y + 6 + i * 9, 44 - i * 4, 8); g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(X + 6 + i * 2, Y + 13 + i * 9, 44 - i * 4, 2); }
    });
    each((x, y, t, X, Y) => { // ต้นไม้วาดทีหลังสุดเพราะพุ่มล้นช่อง
      if (t !== 'T' || !own(x, y)) return; const n = hash(x, y, 5), mx = X + TS / 2 + (n - .5) * 8, my = Y + TS / 2 + (hash(x, y, 6) - .5) * 8, R = 27 + n * 8;
      g.fillStyle = 'rgba(8,20,8,.4)'; g.beginPath(); g.ellipse(mx + 6, my + 9, R, R * .9, 0, 0, 7); g.fill();
      for (const [k, c, o] of [[1, .62, 0], [.8, .85, -3], [.5, 1.12, -7]]) { g.fillStyle = rgb(n > .75 ? [82, 112, 44] : [52, 98, 52], c); g.beginPath(); for (let i = 0; i <= 9; i++) { const a = i / 9 * Math.PI * 2 + n * 6, r = R * k * (.86 + hash(x + i % 9, y, k * 10) * .24); g[i ? 'lineTo' : 'moveTo'](mx + o + Math.cos(a) * r, my + o + Math.sin(a) * r); } g.closePath(); g.lineJoin = 'round'; g.lineWidth = 8 * k; g.strokeStyle = g.fillStyle; g.stroke(); g.fill(); }
    });
    buildEdges(g, P, bg, tint);
  }

  // กำแพงบางและประตูบนเส้นระหว่างช่อง แมพที่เป็นรูปมีเส้นอยู่แล้ว ผู้เล่นจึงเห็นแค่ประตู ส่วน DM เห็นเส้นแดงว่าเกมรู้จักกำแพงตรงไหน
  function buildEdges(g, P, bg, tint) {
    if (!M.walls) return; const list = []; for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) for (const s of ['r', 'b']) { const v = Grid.edge(M, x, y, s); if (v) list.push([v, s === 'r', (s === 'r' ? x + 1 : x) * TS, (s === 'b' ? y + 1 : y) * TS]); }
    const t = 10; g.lineCap = 'butt';
    if (!bg) for (const [v, up, X, Y] of list) if (v === 1) { g.fillStyle = 'rgba(0,0,0,.35)'; up ? g.fillRect(X - t / 2 + 5, Y, t, TS + 4) : g.fillRect(X - t / 2, Y + 3, TS + t, t); }
    for (const [v, up, X, Y] of list) if (v === 1) { if (bg) { if (!tint) continue; g.fillStyle = 'rgba(208,58,46,.62)'; up ? g.fillRect(X - 2, Y - 2, 4, TS + 4) : g.fillRect(X - 2, Y - 2, TS + 4, 4); } else { g.fillStyle = rgb(P.top, 1.5); up ? g.fillRect(X - t / 2, Y - t / 2, t, TS + t) : g.fillRect(X - t / 2, Y - t / 2, TS + t, t); g.fillStyle = rgb(P.face, 1.05); up ? g.fillRect(X - t / 2 + 2, Y - t / 2 + 2, t - 5, TS + t - 4) : g.fillRect(X - t / 2 + 2, Y - t / 2 + 2, TS + t - 4, t - 5); } }
    for (const [v, up, X, Y] of list) if (v > 1) {
      g.save(); g.translate(X, Y); if (up) g.rotate(Math.PI / 2); if (v === 3) { g.translate(5, 0); g.rotate(up ? 1.35 : -1.35); g.translate(-5, 0); }      // วาดแนวนอนยาว 1 ช่อง บานเปิดหมุนรอบบานพับ
      g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(5, -3, TS - 8, 11); g.fillStyle = '#6b4122'; g.fillRect(4, -6, TS - 8, 12); g.fillStyle = '#a5713f'; g.fillRect(6, -4, TS - 12, 8); g.fillStyle = '#35332e'; g.fillRect(9, -6, 4, 12); g.fillRect(TS - 15, -6, 4, 12); g.fillStyle = '#ecd9a0'; g.beginPath(); g.arc(TS / 2, 0, 3, 0, 7); g.fill(); g.restore();
    }
  }
  // ประตูบาง: หาเส้นที่ใกล้นิ้วหรือเมาส์ที่สุด
  function edgeNear(wx, wy, max = .5) { const x = Math.floor(wx), y = Math.floor(wy), u = wx - x, v = wy - y; let best = null; for (const [d, X, Y, side] of [[u, x - 1, y, 'r'], [1 - u, x, y, 'r'], [v, x, y - 1, 'b'], [1 - v, x, y, 'b']]) if (d <= max && Grid.inside(M, X, Y) && (side === 'r' ? X < M.w - 1 : Y < M.h - 1) && (!best || d < best.d)) best = { x: X, y: Y, side, d }; return best; }
  function doorNear(c) { if (!M.walls || !c) return null; let best = null; const x = Math.floor(c.fx), y = Math.floor(c.fy), u = c.fx - x, v = c.fy - y; for (const [d, X, Y, side] of [[u, x - 1, y, 'r'], [1 - u, x, y, 'r'], [v, x, y - 1, 'b'], [1 - v, x, y, 'b']]) { const k = Grid.edge(M, X, Y, side); if (k > 1 && d <= .34 && (!best || d < best.d)) best = { x: X, y: Y, side, d, open: k === 3 }; } return best; }
  // เส้นที่จะวาด: ลากจากมุมช่องไปอีกมุม ได้เส้นตรงหรือกรอบ แตะเฉย ๆ ได้เส้นเดียวที่ใกล้สุด
  function edgeList(a, b, shape) {
    const A = { x: Math.round(a.x), y: Math.round(a.y) }, B = { x: Math.round(b.x), y: Math.round(b.y) }, out = [], hor = (y, x0, x1) => { for (let x = Math.min(x0, x1); x < Math.max(x0, x1); x++) if (y > 0 && y < M.h) out.push({ x, y: y - 1, side: 'b' }); }, ver = (x, y0, y1) => { for (let y = Math.min(y0, y1); y < Math.max(y0, y1); y++) if (x > 0 && x < M.w) out.push({ x: x - 1, y, side: 'r' }); };
    if (A.x === B.x && A.y === B.y) { const e = Math.hypot(a.x - b.x, a.y - b.y) < .6 && edgeNear(b.x, b.y); return e ? [{ x: e.x, y: e.y, side: e.side }] : []; }
    if (shape === 'room') { hor(A.y, A.x, B.x); hor(B.y, A.x, B.x); ver(A.x, A.y, B.y); ver(B.x, A.y, B.y); } else if (Math.abs(B.x - A.x) >= Math.abs(B.y - A.y)) hor(A.y, A.x, B.x); else ver(A.x, A.y, B.y);
    return out.filter(e => Grid.inside(M, e.x, e.y));
  }
  const edgeLine = (e) => e.side === 'r' ? [e.x + 1, e.y, e.x + 1, e.y + 1] : [e.x, e.y + 1, e.x + 1, e.y + 1];

  // ---------------------------------------------------------------- fog
  function buildFog(reset) {
    const n = M.w * M.h; if (reset || !fogA || fogA.length !== n) { fogA = new Float32Array(n).fill(ROOM.isDM ? .5 : 1); fogC.width = M.w * 2; fogC.height = M.h * 2; }
    fogT = new Float32Array(n);
    for (let i = 0; i < n; i++) { const seen = ROOM.isDM ? M.explored[i] === '1' || !M.fog : M.cells[i] !== '?'; fogT[i] = M.vis[i] === '1' ? 0 : ROOM.isDM ? (seen ? .16 : .42) : seen ? .52 : 1; }
  }
  function drawFog(dt) {
    const g = fogC.getContext('2d'); let ch = false; const k = REDUCED.matches ? 1 : Math.min(1, dt / 160);
    for (let i = 0; i < fogA.length; i++) { const d = fogT[i] - fogA[i]; if (Math.abs(d) > .004) { fogA[i] += d * k; ch = true; } }
    if (ch || !drawFog.done) { const im = g.createImageData(fogC.width, fogC.height); for (let y = 0; y < fogC.height; y++) for (let x = 0; x < fogC.width; x++) { const o = (y * fogC.width + x) * 4; im.data[o] = 9; im.data[o + 1] = 15; im.data[o + 2] = 12; im.data[o + 3] = fogA[(y >> 1) * M.w + (x >> 1)] * 255; } g.putImageData(im, 0, 0); drawFog.done = true; }
    cx.imageSmoothingEnabled = true; cx.drawImage(fogC, 0, 0, M.w, M.h);
  }

  // ---------------------------------------------------------------- particles & shapes (หน่วยเป็นช่อง)
  const pick = (a) => a[Math.random() * a.length | 0];
  function spray(x, y, n, col, o = {}) {
    if (REDUCED.matches) n = Math.ceil(n / 4);
    for (let i = 0; i < n && parts.length < 900; i++) { const a = o.dir !== undefined ? o.dir + (Math.random() - .5) * (o.arc ?? .8) : Math.random() * 6.283, s = (o.speed ?? 2.5) * (.3 + Math.random() * .9); parts.push({ x: x + (Math.random() - .5) * (o.spread ?? .2), y: y + (Math.random() - .5) * (o.spread ?? .2), vx: Math.cos(a) * s, vy: Math.sin(a) * s + (o.rise ?? 0), g: o.g ?? 0, drag: o.drag ?? 2.4, t: 0, life: (o.life ?? .6) * (.6 + Math.random() * .7), r: (o.r ?? .07) * (.5 + Math.random()), c: pick(col), glow: o.glow !== false, star: o.star }); }
  }
  const shape = (dur, fn, after = false) => draws.push({ t0: now(), dur, fn, after });
  function floatText(x, y, text, color, big) { const jx = (Math.random() - .5) * .3; shape(1400, (p) => { const s = (big ? .62 : .42) * (p < .12 ? .5 + p / .12 * .7 : p < .2 ? 1.2 - (p - .12) * 2.5 : 1); cx.globalAlpha = p > .7 ? (1 - p) / .3 : 1; cx.font = `700 ${s}px ${FONT}`; cx.textAlign = 'center'; cx.lineWidth = .1; cx.lineJoin = 'round'; cx.strokeStyle = 'rgba(8,12,9,.9)'; cx.strokeText(text, x + jx, y - .45 - p * .9); cx.fillStyle = color; cx.fillText(text, x + jx, y - .45 - p * .9); }, true); }
  const ring = (x, y, r, color, dur = 450, w = .1) => shape(dur, (p) => { cx.globalAlpha = 1 - p; cx.strokeStyle = color; cx.lineWidth = w * (1 - p) + .02; cx.beginPath(); cx.arc(x, y, r * (1 - (1 - p) ** 3), 0, 7); cx.stroke(); });
  function flash(x, y, r, c, dur = 260) { shape(dur, (p) => { cx.globalCompositeOperation = 'lighter'; cx.globalAlpha = (1 - p) * .8; const g = cx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, c); g.addColorStop(1, 'rgba(0,0,0,0)'); cx.fillStyle = g; cx.fillRect(x - r, y - r, r * 2, r * 2); }); }
  function bolt(a, b, col) { for (let k = 0; k < 3; k++) { const pts = [[a.x, a.y]], n = Math.max(3, Math.hypot(b.x - a.x, b.y - a.y) * 2 | 0); for (let i = 1; i < n; i++) pts.push([a.x + (b.x - a.x) * i / n + (Math.random() - .5) * .55, a.y + (b.y - a.y) * i / n + (Math.random() - .5) * .55]); pts.push([b.x, b.y]); shape(320 + k * 60, (p) => { cx.globalCompositeOperation = 'lighter'; cx.globalAlpha = (1 - p) * (k ? .5 : 1); cx.strokeStyle = col[k ? 2 : 0]; cx.lineWidth = k ? .16 : .06; cx.beginPath(); pts.forEach(([x, y], i) => cx[i ? 'lineTo' : 'moveTo'](x, y)); cx.stroke(); }); } }
  const bump = (n) => { if (!REDUCED.matches) shake = Math.max(shake, n); };
  function impact(style, p, crit) {
    const c = FX[style] || FX.slash; flash(p.x, p.y, crit ? 1.6 : 1, c[1]);
    if (style === 'ice') spray(p.x, p.y, 22, c, { star: true, speed: 3.4, r: .1 }); else if (style === 'heal' || style === 'holy') { spray(p.x, p.y, 26, c, { speed: 1.2, rise: -1.6, life: 1, star: true, spread: .7 }); ring(p.x, p.y, .9, c[1]); } else if (style === 'necro') spray(p.x, p.y, 26, c, { speed: 1.6, rise: -.6, life: 1, r: .14, glow: false }); else spray(p.x, p.y, crit ? 40 : 18, c, { speed: crit ? 5 : 3.4 });
    if (style === 'thunder') { ring(p.x, p.y, 1.4, c[1], 500, .16); ring(p.x, p.y, .9, c[0], 400); }
  }

  // ---------------------------------------------------------------- sounds
  let noiseBuf = null;
  function sfx(kind) {
    if (!prefs.sound) return; const c = audio(); if (!c || c.state !== 'running') return; const t = c.currentTime;
    const tone = (f0, f1, d, type = 'sine', v = .18, at = 0) => { const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t + at); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + at + d); g.gain.setValueAtTime(v, t + at); g.gain.exponentialRampToValueAtTime(.001, t + at + d); o.connect(g); g.connect(c.destination); o.start(t + at); o.stop(t + at + d + .02); };
    const noise = (f0, f1, d, v = .25, type = 'bandpass') => { if (!noiseBuf) { noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate); const b = noiseBuf.getChannelData(0); for (let i = 0; i < b.length; i++) b[i] = Math.random() * 2 - 1; } const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = noiseBuf; f.type = type; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d); s.connect(f); f.connect(g); g.connect(c.destination); s.start(t); s.stop(t + d); };
    ({ step: () => noise(500, 180, .06, .09), miss: () => noise(2400, 700, .18, .16), hit: () => { noise(1800, 200, .16, .4); tone(150, 50, .18, 'triangle', .3); }, crit: () => { noise(2600, 120, .4, .5); tone(110, 32, .45, 'sawtooth', .3); }, shoot: () => noise(3000, 900, .14, .22),
      fire: () => noise(900, 90, .7, .5, 'lowpass'), zap: () => { noise(5000, 900, .3, .3); tone(900, 90, .28, 'sawtooth', .12); }, ice: () => [1400, 1900, 2500].forEach((f, i) => tone(f, f * .8, .25, 'triangle', .08, i * .05)), magic: () => [440, 660, 990].forEach((f, i) => tone(f, f * 1.4, .28, 'sine', .1, i * .06)),
      heal: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, .35, 'sine', .09, i * .08)), door: () => { noise(400, 120, .25, .25); tone(120, 70, .2, 'square', .05); }, chest: () => [784, 988, 1319, 1568].forEach((f, i) => tone(f, f, .22, 'triangle', .1, i * .07)), turn: () => [392, 587].forEach((f, i) => tone(f, f, .3, 'triangle', .14, i * .12)),
      win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, f, .5, 'triangle', .13, i * .13)), ping: () => tone(880, 1200, .22, 'sine', .14), drums: () => [0, .16, .32].forEach(a => tone(110, 40, .22, 'triangle', .4, a)) })[kind]?.();
  }
  const castSound = (s) => ({ fire: 'fire', lightning: 'zap', thunder: 'crit', ice: 'ice', heal: 'heal', holy: 'heal', slash: 'hit', arrow: 'shoot', bullet: 'hit' })[s] || 'magic';

  // ---------------------------------------------------------------- playing server effects in order
  let dropped = null; const turnTo = (d, dx) => { if (Math.abs(dx) > .04) d.face = dx < 0 ? -1 : 1; }, gap = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  const D = (id) => disp.get(id), ctr = (id) => { const t = M.tokens[id], d = D(id); return d ? { x: d.x + (t?.size || 1) / 2, y: d.y + (t?.size || 1) / 2 } : null; };
  function anim(dur, fn) { return new Promise(res => { const a = { t0: now(), dur, fn, res }; anims.add(a); setTimeout(() => { if (anims.delete(a)) { fn(1); res(); } }, dur + 30); }); }
  const P2 = (p) => ({ x: p.x + .5, y: p.y + .5 });
  async function projectile(style, a, b) {
    const d = Math.hypot(b.x - a.x, b.y - a.y), dur = REDUCED.matches ? 60 : Math.min(520, 120 + d * 42), c = FX[style] || FX.arcane; sfx(style === 'arrow' || style === 'bullet' ? 'shoot' : 'magic');
    if (style === 'lightning') { bolt(a, b, c); sfx('zap'); return sleep(120); }
    shape(dur, (p) => { const x = a.x + (b.x - a.x) * p, y = a.y + (b.y - a.y) * p, an = Math.atan2(b.y - a.y, b.x - a.x);
      if (style === 'arrow') { cx.save(); cx.translate(x, y); cx.rotate(an); cx.strokeStyle = '#d9c08a'; cx.lineWidth = .05; cx.beginPath(); cx.moveTo(-.45, 0); cx.lineTo(.2, 0); cx.stroke(); cx.fillStyle = '#e8ece8'; cx.beginPath(); cx.moveTo(.34, 0); cx.lineTo(.16, -.08); cx.lineTo(.16, .08); cx.fill(); cx.fillStyle = '#c75a45'; cx.fillRect(-.48, -.06, .14, .12); cx.restore(); return; }
      if (style === 'bullet') { cx.globalCompositeOperation = 'lighter'; cx.strokeStyle = c[1]; cx.lineWidth = .05; cx.beginPath(); cx.moveTo(x - Math.cos(an) * .7, y - Math.sin(an) * .7); cx.lineTo(x, y); cx.stroke(); return; }
      cx.globalCompositeOperation = 'lighter'; const g = cx.createRadialGradient(x, y, 0, x, y, .5); g.addColorStop(0, c[0]); g.addColorStop(.35, c[1]); g.addColorStop(1, 'rgba(0,0,0,0)'); cx.fillStyle = g; cx.fillRect(x - .5, y - .5, 1, 1); spray(x, y, 2, c, { speed: .7, life: .4, r: .08 }); });
    await sleep(dur);
  }
  async function play(f) {
    if (['hit', 'aoe', 'burst'].includes(f.k)) askCalm();
    if (f.dice && prefs.anim) await sleep(1050);
    switch (f.k) {
      case 'move': {
        const d = D(f.id); if (!d) return; const n = f.path.length - 1, end = f.path[n]; if (n < 1) { [d.x, d.y] = f.path[0]; return; } if (drag?.go && drag.ids[f.id]) return;
        if (dropped?.[f.id] && now() - dropped.t < 2500) { delete dropped[f.id]; return land(d, end[0], end[1], 130); }      // ลากมาวางเองแล้ว ไม่ต้องเดินซ้ำ
        const at = [0]; for (let i = 1; i <= n; i++) at.push(at[i - 1] + gap(f.path[i - 1], f.path[i])); const L = at[n] || 1, dur = REDUCED.matches ? 60 : f.push ? 90 + L * 50 : f.leap ? 420 : Math.max(140, Math.min(1900, L * 125)); let i = 0, step = 0; follow(end, f.id);
        await anim(dur, (p) => {
          const k = p * L; while (i < n - 1 && at[i + 1] <= k) i++; const [ax, ay] = f.path[i], [bx, by] = f.path[i + 1], t = Math.min(1, (k - at[i]) / ((at[i + 1] - at[i]) || 1)); d.x = ax + (bx - ax) * t; d.y = ay + (by - ay) * t; turnTo(d, bx - ax);
          d.hop = f.push ? 0 : f.leap ? Math.sin(p * Math.PI) * .9 : Math.abs(Math.sin(k * Math.PI)) * .13; d.tilt = f.push || f.leap ? 0 : Math.sin(k * Math.PI) * .1;
          if ((k | 0) !== step) { step = k | 0; if (step % 2) sfx('step'); if (!f.push) spray(d.x + .5, d.y + .85, 2, ['#8b8a72'], { speed: .5, life: .35, r: .06, glow: false }); }
        }); d.hop = d.tilt = 0; return;
      }
      case 'hit': {
        const a = P2(f.from), b = P2(f.to), dist = Math.hypot(b.x - a.x, b.y - a.y), melee = f.style === 'slash' || (dist < 2.3 && ['holy', 'necro'].includes(f.style)), d = D(f.by), v = D(f.id); follow([f.to.x, f.to.y], f.id);
        if (melee && d) { const ux = (b.x - a.x) / (dist || 1), uy = (b.y - a.y) / (dist || 1); await anim(110, p => { d.ox = ux * .42 * p; d.oy = uy * .42 * p; }); anim(190, p => { d.ox = ux * .42 * (1 - p); d.oy = uy * .42 * (1 - p); });
          const an = Math.atan2(uy, ux), c = FX[f.style] || FX.slash; shape(230, (p) => { cx.globalCompositeOperation = 'lighter'; cx.translate(b.x, b.y); cx.rotate(an - 1.2); for (let k = 0; k < 3; k++) { cx.globalAlpha = (1 - p) * (1 - k * .3); cx.strokeStyle = c[k]; cx.lineWidth = .1 + k * .06; cx.beginPath(); cx.arc(-.35, 0, .72, -1.3 + p * 1.6, -.3 + p * 2.2); cx.stroke(); } }); }
        else await projectile(f.style, a, b);
        if (!f.ok) { sfx('miss'); floatText(b.x, b.y, 'พลาด', '#c4cfbd'); if (v) anim(260, p => { v.ox = Math.sin(p * Math.PI) * .25; }); return sleep(320); }
        sfx(f.crit ? 'crit' : melee ? 'hit' : castSound(f.style)); impact(f.style, b, f.crit); bump(f.crit ? .22 : .07); if (v) { v.flash = 1; anim(240, p => { v.ox = Math.sin(p * 18) * .07 * (1 - p); v.flash = 1 - p; }); }
        if (f.dmg) floatText(b.x, b.y, (f.crit ? 'คริติคอล ' : '') + '−' + f.dmg, f.crit ? '#ffd76a' : '#ff9a80', f.crit); if (f.label) floatText(b.x, b.y - .5, f.label, '#e7d9b0');
        if (f.down) death(f.id, b); return sleep(f.crit ? 620 : 380);
      }
      case 'aoe': {
        const a = P2(f.from), o = P2(f.aim), c = FX[f.style] || FX.arcane; follow([f.aim.x, f.aim.y]); if (f.shape === 'circle' && f.style !== 'heal') await projectile(f.style, a, o);
        const R = Math.max(1, ...f.cells.map(([x, y]) => Math.hypot(x + .5 - o.x, y + .5 - o.y))), an = f.hits[0] ? Math.atan2(f.hits[0].y - f.from.y, f.hits[0].x - f.from.x) : 0; sfx(castSound(f.style));
        if (f.style === 'lightning' && f.cells.length) { const e = f.cells[f.cells.length - 1]; for (let i = 0; i < 3; i++) setTimeout(() => bolt(a, { x: e[0] + .5, y: e[1] + .5 }, c), i * 90); }
        else if (f.shape !== 'cone') { flash(o.x, o.y, R * 1.6, c[1], 480); flash(o.x, o.y, R * 1.1, c[2] || c[1], 760); ring(o.x, o.y, R + .4, c[0], 520, .22); }
        shape(700, (p) => { cx.globalCompositeOperation = 'lighter'; for (const [x, y] of f.cells) { const dd = Math.hypot(x + .5 - a.x, y + .5 - a.y) / (f.shape === 'circle' ? 99 : R * 2.2), k = Math.max(0, Math.min(1, (p - dd * .5) * 2)); cx.globalAlpha = k ? (1 - k) * .26 : 0; cx.fillStyle = c[Math.min(c.length - 1, 1 + (hash(x, y) * 2 | 0))]; cx.fillRect(x, y, 1, 1); } });
        for (const [x, y] of f.cells) { const dd = f.shape === 'circle' ? 0 : Math.hypot(x + .5 - a.x, y + .5 - a.y) * 26; setTimeout(() => spray(x + .5, y + .5, Math.max(2, Math.min(9, 300 / f.cells.length)), c, { spread: .9, speed: f.style === 'heal' ? .5 : 1.8, rise: f.style === 'fire' ? -1.5 : f.style === 'heal' ? -1 : -.3, life: .8, r: .12, star: f.style === 'ice' || f.style === 'heal', dir: f.shape === 'cone' ? an : undefined, arc: 1.2 }), dd); }
        if (f.style === 'fire') { bump(Math.min(.4, .08 * R)); for (let i = 0; i < 12; i++) setTimeout(() => spray(o.x, o.y, 4, ['#4a413a', '#2e2a27'], { spread: R * 1.4, speed: .4, rise: -.7, life: 1.5, r: .22, glow: false }), 150 + i * 30); } else if (f.style !== 'heal') bump(.12);
        await sleep(200); for (const t of f.hits) { const v = D(t.id), p = P2(t); if (v) { v.flash = 1; anim(300, k => { v.flash = 1 - k; v.ox = Math.sin(k * 18) * .08 * (1 - k); }); } if (t.dmg) floatText(p.x, p.y, '−' + t.dmg, '#ff9a80'); if (t.saved) floatText(p.x, p.y - (t.dmg ? .5 : 0), 'ป้องกันได้', '#e7d9b0'); if (t.down) death(t.id, p); } return sleep(520);
      }
      case 'burst': { const p = P2(f); impact(f.style, p); sfx(f.style === 'fire' ? 'fire' : 'hit'); bump(.08); const v = D(f.id); if (v) { v.flash = 1; anim(240, k => { v.flash = 1 - k; }); } if (f.style === 'trap') shape(420, (k) => { cx.globalAlpha = 1 - k; cx.fillStyle = '#d6dad2'; for (let i = 0; i < 5; i++) { const x = p.x - .36 + i * .18, hh = .55 * Math.min(1, k * 5); cx.beginPath(); cx.moveTo(x - .06, p.y + .35); cx.lineTo(x, p.y + .35 - hh); cx.lineTo(x + .06, p.y + .35); cx.fill(); } }); if (f.dmg) floatText(p.x, p.y, '−' + f.dmg, '#ff9a80'); return sleep(300); }
      case 'heal': { const p = P2(f); impact('heal', p); sfx('heal'); shape(800, (k) => { cx.globalCompositeOperation = 'lighter'; cx.globalAlpha = Math.sin(k * Math.PI) * .45; const g = cx.createLinearGradient(0, p.y - 1.6, 0, p.y + .5); g.addColorStop(0, 'rgba(168,240,140,0)'); g.addColorStop(1, '#a8f08c'); cx.fillStyle = g; cx.fillRect(p.x - .42, p.y - 1.6, .84, 2.1); }); if (f.amount > 0) floatText(p.x, p.y, '+' + f.amount, '#b6f29c'); return sleep(260); }
      case 'buff': { const p = P2(f); sfx('magic'); ring(p.x, p.y, .95, '#ffe48a', 700, .14); spray(p.x, p.y + .3, 20, FX.holy, { rise: -1.5, speed: .5, life: 1, star: true, spread: .8 }); floatText(p.x, p.y, f.text, '#ffe48a'); return sleep(200); }
      case 'teleport': { const d = D(f.id), a = P2(f.from), b = P2(f.to); sfx('magic'); const swirl = (p) => { for (let i = 0; i < 26; i++) { const an = i / 26 * 6.283; spray(p.x + Math.cos(an) * .5, p.y + Math.sin(an) * .5, 1, FX.arcane, { dir: an + 1.6, arc: .1, speed: 2, life: .7 }); } flash(p.x, p.y, 1.3, '#c78cff'); }; swirl(a); if (d) await anim(170, p => { d.scale = 1 - p; }); if (d) { d.x = f.x; d.y = f.y; } swirl(b); if (d) await anim(210, p => { d.scale = p; }); return; }
      case 'glide': { const d = D(f.id); if (!d || (drag?.go && drag.ids[f.id])) return; if (dropped?.[f.id]) delete dropped[f.id]; else { turnTo(d, f.x - d.x); follow([f.x, f.y], f.id); } land(d, f.x, f.y, Math.min(420, 120 + gap([d.x, d.y], [f.x, f.y]) * 40)); return; }      // DM ย้ายหลายตัวพร้อมกันได้ จึงไม่รอทีละตัว
      case 'drop': { const d = D(f.id); if (!d) return; d.x = f.x; d.y = f.y; sfx('step'); await anim(190, p => { d.hop = (1 - p) * .4; }); d.hop = 0; const p = ctr(f.id); if (p) spray(p.x, p.y + .35, 8, ['#9a957c'], { speed: 1.3, life: .35, r: .07, glow: false }); return; }
      case 'spotted': for (const id of f.ids) { const p = ctr(id); if (p) { floatText(p.x, p.y, '!', '#ff7d5c', true); ring(p.x, p.y, 1.1, '#ff7d5c', 700); } } sfx('drums'); banner('พบศัตรู!', 'bad'); return sleep(450);
      case 'ping': { const p = P2(f), c = f.tone === 'bad' ? '#ff7d5c' : f.tone === 'gold' ? '#ffd76a' : '#a8f08c'; sfx('ping'); for (let i = 0; i < 3; i++) setTimeout(() => ring(p.x, p.y, 1.3, c, 800, .12), i * 260); if (f.who) floatText(p.x, p.y, f.who, c); return; }
      case 'door': sfx(f.stuck ? 'miss' : 'door'); spray(f.x + .5, f.y + .5, 10, ['#8f7a5c', '#6a573e'], { glow: false, speed: 1.4, life: .5 }); if (f.stuck) floatText(f.x + .5, f.y + .5, 'ล็อก!', '#e7d9b0'); return;
      case 'chest': sfx('chest'); flash(f.x + .5, f.y + .5, 1.5, '#ffe48a', 700); spray(f.x + .5, f.y + .4, 34, ['#ffe48a', '#ffd040', '#fff6cc'], { rise: -3, g: 6, speed: 2.4, life: 1, star: true }); floatText(f.x + .5, f.y + .5, f.text, '#ffd76a', true); return sleep(300);
      case 'level': { const p = P2(f); sfx('win'); shape(1500, (k) => { cx.globalCompositeOperation = 'lighter'; cx.globalAlpha = Math.sin(k * Math.PI) * .6; const g = cx.createLinearGradient(0, p.y - 4, 0, p.y + .5); g.addColorStop(0, 'rgba(255,215,106,0)'); g.addColorStop(1, '#ffd76a'); cx.fillStyle = g; cx.fillRect(p.x - .5, p.y - 4, 1, 4.5); }); spray(p.x, p.y, 50, FX.holy, { rise: -2.4, life: 1.5, star: true, spread: .9 }); floatText(p.x, p.y, 'เลเวลอัป!', '#ffd76a', true); return sleep(500); }
      case 'combat': sfx('drums'); banner('เริ่มการต่อสู้!', 'bad'); return sleep(900);
      case 'victory': sfx('win'); setTimeout(() => banner('ชัยชนะ!', 'gold'), 1100); for (let i = 0; i < 40; i++) setTimeout(() => { const v = view(); spray(v.x0 + Math.random() * (v.x1 - v.x0), v.y0 + .5, 2, ['#ffd76a', '#8cc276', '#ff9a80', '#8fc0dd'], { glow: false, g: 1.6, speed: 1.4, life: 2.4, r: .1, star: true }); }, i * 30); return;
      case 'scene': banner(f.name, 'gold'); return;
      case 'turn': { const me = f.id === mine(); if (me && !ROOM.isDM) faceOff(f.id); else if (M.tokens[f.id]) follow([M.tokens[f.id].x, M.tokens[f.id].y]); if (me) sfx('turn'); banner(me ? 'ตาของคุณ!' : f.name === '???' ? 'มีบางอย่างขยับในความมืด' : `ตาของ${f.name}`, me ? 'good' : f.id[0] === 'm' ? 'bad' : 'pal', !me); return sleep(me ? 500 : 250); }
    }
  }
  function land(d, x, y, dur) { const x0 = d.x, y0 = d.y, h0 = d.hop || 0, to = d.to = { x, y }; return anim(REDUCED.matches ? 20 : dur, p => { if (d.to !== to) return; if (p >= 1) d.to = null; const e = 1 - (1 - p) ** 3; d.x = x0 + (x - x0) * e; d.y = y0 + (y - y0) * e; d.hop = h0 * (1 - e); d.tilt = 0; if (p >= 1) sfx('step'); }); }
  function death(id, p) { const d = D(id); if (d) { d.down = true; d.fall = 0; anim(480, k => { d.fall = k; }); } spray(p.x, p.y, 26, id[0] === 'm' ? ['#7a2f24', '#c75a45', '#3a1a14'] : ['#8a93a0', '#5b626d'], { glow: false, speed: 2.2, life: .9, r: .13 }); }
  async function pump() {
    if (running) return; running = true;
    while (q.length) { if (q.length > 60 || document.hidden) { q.length = 0; break; } try { const f = q.shift(); await Promise.all([play(f), hooks.show?.(f)]); } catch (e) { console.error(e); } }
    running = false; settle(); hooks.idle?.();
  }
  function settle() {     // จบคิวแล้ว: ทุกตัวอยู่ตรงกับสถานะจริงจากเซิร์ฟเวอร์
    if (!M || running) return; const live = new Set();
    for (const [id, t] of Object.entries(M.tokens)) { live.add(id); const d = D(id), i = info(id); if (!i || (drag?.go && drag.ids[id])) continue; if (!d) { const n = { x: PX(t), y: PY(t), ox: 0, oy: 0, hop: 0, flash: 0, scale: 0, hp: i.hp, down: i.down, fall: i.down ? 1 : 0 }; disp.set(id, n); anim(260, p => { n.scale = p * (1.7 - .7 * p); }); continue; }
      const tx = PX(t), ty = PY(t); if (Math.abs(d.x - tx) + Math.abs(d.y - ty) > .01 && !(d.to && d.to.x === tx && d.to.y === ty)) land(d, tx, ty, 200); d.scale = 1; d.hpT = i.hp; if (d.down !== i.down) { d.down = i.down; d.fall = i.down ? 1 : 0; } }
    for (const id of disp.keys()) if (!live.has(id)) disp.delete(id);
  }

  let bannerT = 0;
  function banner(text, tone, small) { const b = document.getElementById('map-banner'); b.textContent = text; b.className = `map-banner ${tone} ${small ? 'small' : ''}`; void b.offsetWidth; b.classList.add('go'); clearTimeout(bannerT); bannerT = setTimeout(() => b.classList.remove('go'), 1700); }

  // ---------------------------------------------------------------- camera
  const view = () => ({ x0: cam.x - W / 2 / cam.z, y0: cam.y - H / 2 / cam.z, x1: cam.x + W / 2 / cam.z, y1: cam.y + H / 2 / cam.z });
  const lim = (v, size, len) => { const m = Math.min(size / 2, len / cam.z / 2 - 2.5); return Math.max(m, Math.min(size - m, v)); };     // ไม่ปล่อยให้เห็นที่ว่างนอกแมพเกินจำเป็น
  const clampCam = () => { if (!M) return; cam.x = lim(cam.x, M.w, W); cam.y = lim(cam.y, M.h, H); };
  // กล้องเลื่อนตามเฉพาะตอนสู้ หรือเมื่อเป็นตัวของเราเอง คนที่กำลังดูที่อื่นอยู่จะได้ไม่โดนดึงจอ
  function follow([x, y], id) { if (drag || (!ROOM.combat.active && id !== mine())) return; const v = view(), m = 2.5; if (x < v.x0 + m || y < v.y0 + m || x > v.x1 - m || y > v.y1 - m) { cam.tx = x + .5; cam.ty = y + .5; } }
  function center(id) { fitted = false; const t = M?.tokens[id] || M?.tokens[mine()] || M?.tokens[curId()] || M?.tokens[Object.keys(M?.tokens || {}).find(k => k[0] === 'p')]; if (t) { cam.tx = PX(t) + t.size / 2; cam.ty = PY(t) + t.size / 2; } else if (M) { cam.tx = M.w / 2; cam.ty = M.h / 2; } }
  function zoom(k, px = W / 2, py = H / 2) { const z = Math.max(8, Math.min(110, cam.z * k)), wx = cam.x + (px - W / 2) / cam.z, wy = cam.y + (py - H / 2) / cam.z; cam.z = z; cam.x = wx - (px - W / 2) / z; cam.y = wy - (py - H / 2) / z; cam.tx = null; fitted = false; clampCam(); }
  const toWorld = (px, py) => ({ x: cam.x + (px - W / 2) / cam.z, y: cam.y + (py - H / 2) / cam.z }), toCell = (px, py) => { const w = toWorld(px, py); return { x: Math.floor(w.x), y: Math.floor(w.y) }; };
  // ถึงตาเรา: ให้เห็นทั้งเราและศัตรู หลุดขอบก็ถอยกล้อง ตัวเล็กจนแตะยากก็ซูมเข้า
  function faceOff(id) {
    const all = Object.entries(M.tokens).filter(([k, t]) => t && (k === id || k[0] === 'm')).map(([, t]) => t), cx = cam.tx ?? cam.x, cy = cam.ty ?? cam.y, hw = W / 2 / cam.z, hh = H / 2 / cam.z, out = (t) => t.x < cx - hw + 1 || t.y < cy - hh + 1 || t.x > cx + hw - 2 || t.y > cy + hh - 2; if (drag || !M.tokens[id] || (cam.z >= 40 && !all.some(out))) return;
    const xs = all.map(t => t.x), ys = all.map(t => t.y), x0 = Math.min(...xs), x1 = Math.max(...xs) + 1, y0 = Math.min(...ys), y1 = Math.max(...ys) + 1, z = Math.min(W / (x1 - x0 + 3), H / (y1 - y0 + 3)); if (z < 26) return follow([M.tokens[id].x, M.tokens[id].y]);
    fitted = false; cam.z = Math.min(Math.max(cam.z, 50), z); cam.tx = (x0 + x1) / 2; cam.ty = (y0 + y1) / 2;
  }
  function fit() { fitted = true; cam.z = Math.max(8, Math.min(60, Math.min(W / (M.w + 1.2), H / (M.h + 1.2)))); cam.tx = M.w / 2; cam.ty = M.h / 2; }

  // ---------------------------------------------------------------- frame
  const image = (id) => { let i = imgs.get(id); if (!i) { i = new Image(); i.src = id.startsWith('blob:') ? id : img(id); imgs.set(id, i); } return i.complete && i.naturalWidth ? i : null; };
  // แมพที่เป็นภาพเวกเตอร์ วาดเป็นภาพนิ่งครั้งเดียว ไม่ต้องคำนวณใหม่ทุกเฟรม
  const flats = new Map(); function flat(id) { const i = image(id); if (!i || !id.startsWith('art:') || id.includes('.')) return i; let c = flats.get(id); if (!c) { c = document.createElement('canvas'); c.width = i.naturalWidth * 1.6; c.height = i.naturalHeight * 1.6; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); flats.set(id, c); } return c; }
  let lastT = 0;
  function frame(t) {
    requestAnimationFrame(frame); if (!M || !W || !wrap.offsetParent) return; hooks.frame(); const dt = Math.min(60, t - lastT); lastT = t;
    for (const a of [...anims]) { const p = Math.min(1, Math.max(0, (now() - a.t0) / a.dur)); a.fn(p); if (p >= 1) { anims.delete(a); a.res(); } }
    if (cam.tx !== null) { cam.tx = lim(cam.tx, M.w, W); cam.ty = lim(cam.ty, M.h, H); const k = REDUCED.matches ? 1 : 1 - Math.exp(-dt / 130); cam.x += (cam.tx - cam.x) * k; cam.y += (cam.ty - cam.y) * k; if (Math.abs(cam.tx - cam.x) + Math.abs(cam.ty - cam.y) < .02) cam.tx = null; }
    shake *= Math.exp(-dt / 110); const sx = shake > .004 ? (Math.random() - .5) * shake : 0, sy = shake > .004 ? (Math.random() - .5) * shake : 0;
    cx.setTransform(1, 0, 0, 1, 0, 0); cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over'; cx.clearRect(0, 0, cv.width, cv.height);
    const s = cam.z * DPR; cx.setTransform(s, 0, 0, s, (W / 2 - (cam.x + sx) * cam.z) * DPR, (H / 2 - (cam.y + sy) * cam.z) * DPR); const v = view();
    cx.fillStyle = 'rgba(0,0,0,.28)'; cx.fillRect(-.12, -.02, M.w + .34, M.h + .28); cx.fillStyle = '#e8ebe4'; cx.fillRect(-.16, -.16, M.w + .32, M.h + .32); cx.fillStyle = '#1a211d'; cx.fillRect(0, 0, M.w, M.h);      // กระดานวางบนโต๊ะ มีขอบกระดาษ
    if (M.bg) { if (bgId !== M.bg) { bgId = M.bg; } bgImg = flat(M.bg); if (bgImg) { const f = M.bgFit || { x: 0, y: 0, w: M.w, h: M.h }; cx.save(); cx.beginPath(); cx.rect(0, 0, M.w, M.h); cx.clip(); cx.imageSmoothingQuality = 'high'; cx.drawImage(bgImg, f.x, f.y, f.w, f.h); cx.restore(); } }
    cx.drawImage(stat, 0, 0, M.w, M.h); const X0 = Math.max(0, v.x0 | 0), Y0 = Math.max(0, v.y0 | 0), X1 = Math.min(M.w, v.x1 + 1 | 0), Y1 = Math.min(M.h, v.y1 + 1 | 0);
    const T = t / 1000, lights = [];
    for (let y = Y0; y < Y1; y++) for (let x = X0; x < X1; x++) {
      const c = M.cells[y * M.w + x]; if (c === '*' && M.vis[y * M.w + x] === '1') { lights.push([x + .5, y + .5, 6, 1]); if (Math.random() < dt / 55) parts.push({ x: x + .5 + (Math.random() - .5) * .25, y: y + .5, vx: 0, vy: -.9, g: 0, drag: 0, t: 0, life: .55 + Math.random() * .3, r: .13, c: pick(FX.fire), glow: true }); }
      if (c === '~' || c === 'W') { cx.strokeStyle = c === 'W' ? 'rgba(150,205,215,.16)' : 'rgba(210,240,235,.24)'; cx.lineWidth = .035; for (let k = 0; k < 2; k++) { const a = hash(x, y, k), w = Math.sin(T * 1.1 + a * 9 + x) * .12, yy = y + .25 + k * .45 + a * .12; cx.beginPath(); cx.moveTo(x + .12 + w, yy); cx.quadraticCurveTo(x + .36 + w, yy - .09, x + .62 + w, yy); cx.stroke(); } }
      if (c === 'L') { const a = hash(x, y), g = .5 + .5 * Math.sin(T * 1.6 + a * 8 + x + y); cx.fillStyle = `rgba(255,${150 + g * 60 | 0},50,${.12 + g * .26})`; cx.beginPath(); cx.ellipse(x + .3 + a * .4, y + .5 + Math.sin(T * .7 + a * 5) * .2, .34, .2, a * 3, 0, 7); cx.fill(); if (M.vis[y * M.w + x] === '1') { if ((x + y) % 2 === 0) lights.push([x + .5, y + .5, 2.2, .35]); if (Math.random() < dt / 9000) spray(x + .5, y + .5, 5, FX.fire, { rise: -2, g: 3, life: .9 }); } }
    }
    // grid
    if (M.lines && cam.z > 14) { cx.strokeStyle = M.bg ? 'rgba(8,14,10,.34)' : 'rgba(8,14,10,.2)'; cx.lineWidth = 1 / cam.z; cx.beginPath(); for (let x = X0; x <= X1; x++) { cx.moveTo(x, Y0); cx.lineTo(x, Y1); } for (let y = Y0; y <= Y1; y++) { cx.moveTo(X0, y); cx.lineTo(X1, y); } cx.stroke(); }
    drawZones(T, dt); drawProps(); drawOverlays(T);
    for (const k of M.traps) { cx.globalAlpha = .9; cx.strokeStyle = '#ff7d5c'; cx.lineWidth = .06; cx.strokeRect(k.x + .16, k.y + .16, .68, .68); cx.fillStyle = 'rgba(199,60,40,.35)'; cx.fillRect(k.x + .16, k.y + .16, .68, .68); glyph(cx, 'wolf-trap', k.x + .5, k.y + .5, .5, '#ffe0d6'); cx.globalAlpha = 1; }
    if (ROOM.isDM && M.spawn) { cx.strokeStyle = 'rgba(140,194,118,.8)'; cx.setLineDash([.12, .1]); cx.lineWidth = .05; cx.beginPath(); cx.arc(M.spawn.x + .5, M.spawn.y + .5, .4, 0, 7); cx.stroke(); cx.setLineDash([]); }
    liveDrag(); const ids = [...disp.keys()].filter(id => M.tokens[id] || running).sort((a, b) => (D(b).down - D(a).down) || (held(a) - held(b)) || D(a).y - D(b).y); for (const id of ids) drawToken(id, T);
    stepParts(dt); drawShapes(false); lighting(lights, T, v); if (M.fog || !ROOM.isDM) drawFog(dt); drawShapes(true); drawThings(); drawSky(T, v); drawTop(T); ambience(dt, v);
  }
  // พื้นที่คาถาที่ค้างอยู่: สีตามธาตุ หมอกเป็นปุย กำแพงเป็นก้อน ชื่ออยู่กลางวง
  const ZC = { fire: '255,122,40', ice: '120,200,255', lightning: '255,226,90', holy: '255,226,140', necro: '150,90,200', arcane: '190,130,255', poison: '130,200,60', nature: '110,180,70', slash: '225,225,215', arrow: '225,205,160', heal: '110,220,130', thunder: '150,170,255' };
  function drawZones(T, dt) {
    for (const z of M.zones || []) {
      if (!z.cells.length) continue; const c = ZC[z.fx] || ZC.arcane, set = new Set(z.cells.map(([x, y]) => y * M.w + x));
      if (z.solid) for (const [x, y] of z.cells) { cx.fillStyle = 'rgba(20,24,22,.85)'; cx.fillRect(x, y, 1, 1); cx.fillStyle = `rgba(${c},.75)`; cx.fillRect(x + .06, y + .06, .88, .8); cx.fillStyle = 'rgba(255,255,255,.22)'; cx.fillRect(x + .06, y + .06, .88, .16); }
      else { fillCells(z.cells, `rgba(${c},${(z.fog ? .16 : .24) + Math.sin(T * 2 + z.cells[0][0]) * .035})`); if (z.slow) { cx.strokeStyle = `rgba(${c},.55)`; cx.lineWidth = .05; cx.beginPath(); for (const [x, y] of z.cells) { const a = hash(x, y, 5) * .4; cx.moveTo(x + .2, y + .75 - a); cx.lineTo(x + .4, y + .5 - a * .4); cx.lineTo(x + .55, y + .78 - a); } cx.stroke(); } }
      if (z.fog) for (const [x, y] of z.cells) { const a = hash(x, y, 9), r = .62 + .1 * Math.sin(T * .8 + a * 9); cx.fillStyle = `rgba(214,222,220,${.3 + a * .1})`; cx.beginPath(); cx.arc(x + .5 + Math.sin(T * .3 + a * 7) * .16, y + .5, r, 0, 7); cx.fill(); }
      if (!z.fog && !z.solid && FX[z.fx] && Math.random() < dt / 160) { const [x, y] = z.cells[Math.random() * z.cells.length | 0]; spray(x + .5, y + .6, 2, FX[z.fx], { rise: -1.4, g: .4, life: .8 }); }
      outline(set, `rgba(${c},.85)`);
    }
  }
  function zoneNames() { for (const z of M.zones || []) { if (!z.cells.length || cam.z < 15) continue; const xs = z.cells.map(c => c[0]), ys = z.cells.map(c => c[1]), x = (Math.min(...xs) + Math.max(...xs) + 1) / 2, y = Math.min(...ys); label(x, y - .08, z.left ? `${z.n} อีก ${z.left} รอบ` : z.n); } }
  function drawProps() {
    for (const p of M.props || []) {
      const cxx = p.x + p.s / 2, cy = p.y + p.s / 2; cx.globalAlpha = p.hide ? .45 : 1;
      const pim = p.im && image(p.im); if (pim) { const k = Math.min(p.s / pim.naturalWidth, p.s / pim.naturalHeight), w = pim.naturalWidth * k, hh = pim.naturalHeight * k; cx.drawImage(pim, cxx - w / 2, cy - hh / 2, w, hh); }
      if (p.ic && ICONS[p.ic]) { const dark = p.c === 1; cx.save(); cx.translate(cxx - p.s * .46, cy - p.s * .46); cx.scale(p.s * .92 / 512, p.s * .92 / 512); cx.lineJoin = 'round'; cx.lineWidth = 34 / p.s; cx.strokeStyle = dark ? 'rgba(20,24,20,.75)' : 'rgba(244,243,232,.8)'; cx.stroke(path(p.ic)); cx.fillStyle = PROP_C[p.c] || PROP_C[0]; cx.fill(path(p.ic)); cx.restore(); }
      if (p.tx) { const pic = p.ic || p.im, fs = pic ? .28 : .24 + p.s * .1; cx.font = `600 ${fs}px ${FONT}`; cx.textAlign = 'center'; const w = cx.measureText(p.tx).width + fs * .9, y = pic ? p.y + p.s + .02 : cy - fs * .75; cx.fillStyle = 'rgba(246,247,243,.92)'; cx.fillRect(cxx - w / 2, y, w, fs * 1.5); cx.fillStyle = pic ? '#1b221e' : p.c && p.c !== 1 && p.c !== 5 ? PROP_C[p.c] : '#1b221e'; cx.fillText(p.tx, cxx, y + fs * 1.08); }
      if (p.ev) { const bx = p.x + p.s - .1, by = p.y + .1; cx.globalAlpha = 1; cx.fillStyle = p.ev.used ? '#8a928c' : '#f0b51e'; cx.strokeStyle = '#1b221e'; cx.lineWidth = .03; cx.beginPath(); cx.arc(bx, by, .19, 0, 7); cx.fill(); cx.stroke(); glyph(cx, p.ev.on === 'step' ? 'footprints' : 'sparkles', bx, by, .25, '#1b221e'); } else if (p.note) { cx.fillStyle = '#f0b51e'; cx.beginPath(); cx.arc(p.x + p.s - .1, p.y + .1, .1, 0, 7); cx.fill(); }
      if (edit && propSel === p.id) { cx.strokeStyle = '#f0b51e'; cx.lineWidth = .06; cx.strokeRect(p.x, p.y, p.s, p.s); } cx.globalAlpha = 1;
    }
  }
  function drawShapes(after) { for (let i = draws.length - 1; i >= 0; i--) { const d = draws[i]; if (d.after !== after) continue; const p = (now() - d.t0) / d.dur; if (p >= 1) { draws.splice(i, 1); continue; } cx.save(); d.fn(Math.max(0, p)); cx.restore(); } }
  function stepParts(dt) {
    const k = dt / 1000; cx.save();
    for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.t += k; if (p.t >= p.life) { parts.splice(i, 1); continue; } p.vx *= 1 - p.drag * k; p.vy = p.vy * (1 - p.drag * k) + p.g * k; p.x += p.vx * k; p.y += p.vy * k; const f = 1 - p.t / p.life, r = p.r * (p.glow ? f : .6 + (1 - f) * .8); cx.globalCompositeOperation = p.glow ? 'lighter' : 'source-over'; cx.globalAlpha = f * (p.glow ? .9 : .6); cx.fillStyle = p.c; if (p.star) { cx.beginPath(); cx.moveTo(p.x, p.y - r * 1.6); cx.lineTo(p.x + r * .5, p.y); cx.lineTo(p.x, p.y + r * 1.6); cx.lineTo(p.x - r * .5, p.y); cx.fill(); } else { cx.beginPath(); cx.arc(p.x, p.y, r, 0, 7); cx.fill(); } }
    cx.restore();
  }
  // อากาศ: ฝน หิมะ ลม หมอก วาดทับแมพเฉพาะส่วนที่เห็นบนจอ ไม่ใช้อนุภาคที่ต้องจำ เครื่องช้าก็ลื่น
  function drawSky(T, v) {
    const s = M.sky; if (!s) return; const x0 = Math.max(0, v.x0), y0 = Math.max(0, v.y0), x1 = Math.min(M.w, v.x1), y1 = Math.min(M.h, v.y1), w = x1 - x0, hh = y1 - y0; if (w <= 0 || hh <= 0) return; const t = REDUCED.matches ? 0 : T, n = Math.min(220, w * hh * (s === 'rain' ? 1.1 : .7) | 0);
    cx.save(); cx.beginPath(); cx.rect(x0, y0, w, hh); cx.clip();
    if (s === 'rain') { cx.fillStyle = 'rgba(30,50,75,.2)'; cx.fillRect(x0, y0, w, hh); cx.strokeStyle = 'rgba(205,225,240,.5)'; cx.lineWidth = .03; cx.beginPath(); for (let i = 0; i < n; i++) { const y = y0 + (hash(i, 3, 1) * hh + t * 14) % hh, x = x0 + (hash(i, 7, 2) * w + w - (t * 2.4) % w) % w; cx.moveTo(x, y); cx.lineTo(x - .09, y + .5); } cx.stroke(); }
    else if (s === 'snow') { cx.fillStyle = 'rgba(225,238,246,.22)'; cx.fillRect(x0, y0, w, hh); cx.fillStyle = 'rgba(255,255,255,.9)'; cx.beginPath(); for (let i = 0; i < n; i++) { const y = y0 + (hash(i, 3, 1) * hh + t * (.7 + hash(i, 1, 4) * .6)) % hh, x = x0 + (hash(i, 7, 2) * w + Math.sin(t + i) * .4 + w) % w, r = .04 + hash(i, 5, 5) * .04; cx.moveTo(x + r, y); cx.arc(x, y, r, 0, 7); } cx.fill(); }
    else if (s === 'wind') { cx.strokeStyle = 'rgba(240,244,236,.4)'; cx.lineWidth = .035; cx.beginPath(); for (let i = 0; i < n / 5; i++) { const x = x0 + (hash(i, 7, 2) * w + t * (6 + hash(i, 1, 4) * 5)) % w, y = y0 + hash(i, 3, 1) * hh, l = .8 + hash(i, 5, 5) * 1.4; cx.moveTo(x, y); cx.quadraticCurveTo(x + l / 2, y - .16, x + l, y); } cx.stroke(); }
    else { cx.fillStyle = 'rgba(214,222,222,.26)'; cx.fillRect(x0, y0, w, hh); for (let i = 0; i < 14; i++) { const x = x0 + (hash(i, 7, 2) * (w + 8) + t * .35) % (w + 8) - 4, y = y0 + hash(i, 3, 1) * hh, g = cx.createRadialGradient(x, y, 0, x, y, 4); g.addColorStop(0, 'rgba(226,232,232,.34)'); g.addColorStop(1, 'rgba(226,232,232,0)'); cx.fillStyle = g; cx.fillRect(x - 4, y - 4, 8, 8); } }
    cx.restore();
  }
  function ambience(dt, v) {
    if (REDUCED.matches || parts.length > 260 || Math.random() > dt / 260) return; const x = v.x0 + Math.random() * (v.x1 - v.x0), y = v.y0 + Math.random() * (v.y1 - v.y0), i = (y | 0) * M.w + (x | 0); if (!Grid.inside(M, x | 0, y | 0) || M.vis[i] !== '1') return;
    if (M.theme === 'forest') parts.push({ x, y, vx: (Math.random() - .5) * .5, vy: -.15, g: 0, drag: 0, t: 0, life: 3, r: .055, c: '#e6f59a', glow: true }); else if (M.theme === 'volcano') parts.push({ x, y, vx: .1, vy: -.6, g: 0, drag: 0, t: 0, life: 2.4, r: .05, c: '#ff9a4a', glow: true }); else parts.push({ x, y, vx: .12, vy: .06, g: 0, drag: 0, t: 0, life: 3.4, r: .03, c: '#d9cfae', glow: true });
  }
  function lighting(lights, T, v) {
    const night = M.light === 'dark'; if (night) {
      const w = Math.ceil(W / 3), hh = Math.ceil(H / 3); if (dark.width !== w || dark.height !== hh) { dark.width = w; dark.height = hh; } const g = dark.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, w, hh); g.fillStyle = ROOM.isDM ? 'rgba(5,9,20,.42)' : 'rgba(5,9,20,.66)'; g.fillRect(0, 0, w, hh);
      g.globalCompositeOperation = 'destination-out'; const s = cam.z / 3, hole = (x, y, r, a) => { const X = (x - v.x0) * s, Y = (y - v.y0) * s, R = r * s, q2 = g.createRadialGradient(X, Y, R * .15, X, Y, R); q2.addColorStop(0, `rgba(0,0,0,${a})`); q2.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q2; g.fillRect(X - R, Y - R, R * 2, R * 2); };
      for (const [x, y, r, a] of lights) hole(x, y, r * (1 + Math.sin(T * 7 + x * 3) * .025), a); for (const id of disp.keys()) if (id[0] === 'p') { const p = ctr(id); if (p) hole(p.x, p.y, 7.5, .92); }
      cx.save(); cx.imageSmoothingEnabled = true; cx.drawImage(dark, v.x0, v.y0, w * 3 / cam.z, hh * 3 / cam.z); cx.restore();
    }
    cx.save(); cx.globalCompositeOperation = 'lighter'; for (const [x, y, r, a] of lights) { const f = 1 + Math.sin(T * 9 + x * 5 + y) * .05 + Math.sin(T * 23 + y) * .03, R = r * .62 * f, g = cx.createRadialGradient(x, y, 0, x, y, R); g.addColorStop(0, `rgba(255,170,80,${(night ? .3 : .16) * a})`); g.addColorStop(1, 'rgba(255,120,40,0)'); cx.fillStyle = g; cx.fillRect(x - R, y - R, R * 2, R * 2); } cx.restore();
  }

  // รูปตัวละครเตรียมไว้ครั้งเดียว: รูปโปร่งใสได้ขอบขาวแบบโมเดลกระดาษ รูปทึบกลายเป็นการ์ดตั้ง
  const sprites = new Map();
  function sprite(id) {
    let s = sprites.get(id); if (s) return s; const im = image(id); if (!im) return null; const k = Math.min(id.startsWith('art:') ? 2 : 1, 480 / Math.max(im.naturalWidth, im.naturalHeight)), w = Math.max(1, im.naturalWidth * k | 0), hh = Math.max(1, im.naturalHeight * k | 0), c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
    c.width = w; c.height = hh; g.drawImage(im, 0, 0, w, hh); let data = null; try { data = g.getImageData(0, 0, w, hh).data; } catch { } const alpha = !!data && Picture.hasAlpha(data), b = alpha ? Picture.bounds(data, w, hh) || { x: 0, y: 0, w, h: hh } : { x: 0, y: 0, w, h: hh }, o = document.createElement('canvas'), q = o.getContext('2d');
    if (alpha) {
      const e = Math.max(3, Math.round(Math.max(b.w, b.h) * .022)), sil = document.createElement('canvas'), u = sil.getContext('2d'); sil.width = w; sil.height = hh; u.drawImage(c, 0, 0); u.globalCompositeOperation = 'source-in'; u.fillStyle = '#fbfaf3'; u.fillRect(0, 0, w, hh);
      o.width = b.w + e * 2; o.height = b.h + e * 2; for (let a = 0; a < 20; a++) q.drawImage(sil, b.x, b.y, b.w, b.h, e + Math.cos(a * .314) * e, e + Math.sin(a * .314) * e, b.w, b.h); q.drawImage(c, b.x, b.y, b.w, b.h, e, e, b.w, b.h);
    } else { const e = Math.round(Math.max(w, hh) * .04), r = e * 1.6; o.width = w + e * 2; o.height = hh + e * 2; q.fillStyle = '#fbfaf3'; q.beginPath(); q.roundRect(0, 0, o.width, o.height, r); q.fill(); q.beginPath(); q.roundRect(e, e, w, hh, r * .6); q.clip(); q.drawImage(c, e, e, w, hh); }
    s = { c: o, alpha, ratio: o.width / o.height }; sprites.set(id, s); return s;
  }
  // ตัวหมากไม้สำหรับคนที่ยังไม่มีรูป วาดในกรอบ 100 x 130 ฐานอยู่ล่างสุด (ต้นฉบับ team/03-art/meeple.svg)
  const MEEPLE = new Path2D('M50 4c13 0 22 9 22 21 0 6-2 11-6 15 16 4 30 11 30 19 0 7-8 10-22 9 3 16 12 32 18 45 3 7 0 13-7 13H60c-3 0-5-2-6-5l-4-12-4 12c-1 3-3 5-6 5H15c-7 0-10-6-7-13 6-13 15-29 18-45C12 69 4 66 4 59c0-8 14-15 30-19-4-4-6-9-6-15C28 13 37 4 50 4Z');
  const picOf = (i) => i.look?.img || i.portrait;
  function standBox(i, size) { const s = picOf(i) && sprite(picOf(i)), r = s ? s.ratio : 100 / 130; let hh = size * 1.42 * (i.look?.scale || 1), w = hh * r; const max = size * 1.7 * (i.look?.scale || 1); if (w > max) { w = max; hh = w / r; } return { w, h: hh, s }; }
  // o = { r, tint, foe, face, tilt, flash, down } วาดโดยให้จุดกึ่งกลางช่องอยู่ที่ 0,0
  function paintStand(g, i, size, o = {}) {
    const b = standBox(i, size), r = size * .42, by = size * .2; g.save(); g.translate(0, by);
    g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(size * .03, size * .07, r * .98, r * .5, 0, 0, 7); g.fill(); g.fillStyle = i.foe ? '#100e0d' : 'rgba(0,0,0,.45)'; g.beginPath(); g.ellipse(0, size * .045, r * .9, r * .42, 0, 0, 7); g.fill();
    g.fillStyle = i.foe ? '#3a3431' : i.tint[1]; g.beginPath(); g.ellipse(0, 0, r * .9, r * .42, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = .03 * size; g.beginPath(); g.ellipse(0, 0, r * .84, r * .37, 0, 0, 7); g.stroke();
    g.rotate(o.tilt || 0); const dir = (o.face || 1) * (i.look?.flip ? -1 : 1), x = -b.w / 2, y = -b.h + size * .05;
    if (b.s) { g.save(); if (b.s.alpha && dir < 0) g.scale(-1, 1); else if (!b.s.alpha && i.look?.flip) g.scale(-1, 1); if (o.down) g.filter = 'grayscale(1) brightness(.6)'; g.imageSmoothingQuality = 'high'; g.drawImage(b.s.c, x, y, b.w, b.h); if (o.flash > 0) { g.globalAlpha *= o.flash * .8; g.filter = 'brightness(6)'; g.drawImage(b.s.c, x, y, b.w, b.h); } g.restore(); }
    else { g.save(); g.translate(x, y); g.scale(b.w / 100, b.h / 130); g.fillStyle = o.flash > .3 ? '#fff6e6' : i.foe ? '#26211f' : i.tint[1]; g.strokeStyle = '#fbfaf3'; g.lineWidth = 5; g.lineJoin = 'round'; g.stroke(MEEPLE); g.fill(MEEPLE); g.restore(); if (i.glyph) glyph(g, i.glyph, 0, y + b.h * .52, b.w * .42, '#f2eee1'); else { g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = i.foe ? '#f2eee1' : i.tint[2]; g.font = `700 ${b.w * .3}px ${FONT}`; g.fillText(i.icon, 0, y + b.h * .53); } }
    g.restore();
  }
  function paintCoin(g, i, size, o = {}) {
    const r = size * .42; g.fillStyle = i.foe ? '#1d1a19' : i.tint[1]; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.strokeStyle = i.foe ? 'rgba(236,232,220,.85)' : 'rgba(255,255,255,.9)'; g.lineWidth = i.me ? .07 : .035; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke();
    g.save(); g.beginPath(); g.arc(0, 0, r * .84, 0, 7); g.clip(); const pid = picOf(i), im = pid && image(pid);
    if (im) { if (i.look?.flip) g.scale(-1, 1); const w = im.naturalWidth, hh = im.naturalHeight, k = Math.min(w, hh) / Math.max(1, i.look?.scale || 1); g.imageSmoothingQuality = 'high'; g.drawImage(im, (w - k) / 2, Math.max(0, (hh - k) / 4), k, k, -r, -r, r * 2, r * 2); if (i.look?.flip) g.scale(-1, 1); } else if (i.glyph) glyph(g, i.glyph, 0, 0, r * 1.32, '#f2eee1'); else { g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = i.foe ? '#f2eee1' : i.tint[2]; g.font = `700 ${r * 1.05}px ${FONT}`; g.fillText(i.icon, 0, r * .08); }
    if (o.down) { g.fillStyle = 'rgba(12,14,13,.55)'; g.fillRect(-r, -r, r * 2, r * 2); } if (o.flash > 0) { g.fillStyle = `rgba(255,240,225,${o.flash * .75})`; g.fillRect(-r, -r, r * 2, r * 2); } g.restore();
  }
  const MARKS = [[/Burning/, 'fire', 'rgba(255,110,40,.3)'], [/Slowed|Frozen/, 'ice', 'rgba(130,210,255,.34)'], [/Poisoned/, 'poison', 'rgba(130,200,60,.28)'], [/Petrified/, '', 'rgba(130,130,130,.55)']];
  function statusFx(i, x, y, r, stand) {
    for (const [re, k, c] of MARKS) {
      if (!i.statuses.some(s => re.test(s))) continue; if (!stand) { cx.fillStyle = c; cx.beginPath(); cx.arc(0, 0, r, 0, 7); cx.fill(); }
      if (k && !REDUCED.matches && Math.random() < (k === 'fire' ? .5 : .12)) spray(x + (Math.random() - .5) * r * 1.3, y + (k === 'ice' ? -r * .3 : r * .5), 1, FX[k], { speed: .3, rise: k === 'ice' ? .4 : k === 'fire' ? -1.6 : -.8, life: k === 'fire' ? .6 : .9, r: k === 'fire' ? .13 : .07, star: k === 'ice' });
    }
  }
  function drawToken(id, T) {
    const d = D(id), i = info(id), t = M.tokens[id]; if (!i) return; const stand = i.look?.style === 'stand', size = t?.size || 1, r = size * .42, x = d.x + size / 2 + (d.ox || 0), y0 = d.y + size / 2 + (d.oy || 0), y = y0 - (d.hop || 0), cur = curId() === id && !d.down;
    cx.save(); cx.globalAlpha = t?.hidden ? .45 : 1; if (!stand) { cx.fillStyle = 'rgba(0,0,0,.42)'; cx.beginPath(); cx.ellipse(x + .03, y0 + r * .55, r * 1.02, r * .62, 0, 0, 7); cx.fill(); }
    if (cur) { cx.save(); cx.translate(x, y0); cx.rotate(T * .8); cx.strokeStyle = '#f7f3e2'; cx.lineWidth = .07; cx.setLineDash([r * .55, r * .35]); cx.beginPath(); cx.arc(0, 0, r + .11 + Math.sin(T * 4) * .02, 0, 7); cx.stroke(); cx.restore(); }
    cx.translate(x, y); const sc = d.scale ?? 1; cx.scale(sc, sc); if (d.fall) { cx.rotate(d.fall * .5); cx.globalAlpha *= 1 - d.fall * .42; cx.scale(1 - d.fall * .14, 1 - d.fall * .14); }
    (stand ? paintStand : paintCoin)(cx, i, size, { face: d.face, tilt: d.tilt, flash: d.flash, down: d.down }); if (!d.down && i.statuses?.length) statusFx(i, x, y, r, stand);
    if (d.down) { cx.strokeStyle = '#d9644c'; cx.lineWidth = .08 * size; cx.beginPath(); cx.moveTo(-r * .4, -r * .4); cx.lineTo(r * .4, r * .4); cx.moveTo(r * .4, -r * .4); cx.lineTo(-r * .4, r * .4); cx.stroke(); }
    cx.restore();
  }
  // HP, ชื่อ, สถานะ วาดเหนือหมอกและแสงเพื่อให้อ่านออกเสมอ
  function drawTop(T) { zoneNames();
    const reach = !mode && hooks.easy?.() || 0, arm = mode ? targets() : reach ? foesNear(reach) : null; cx.save(); cx.textBaseline = 'alphabetic';
    for (const id of disp.keys()) {
      const d = D(id), i = info(id), t = M.tokens[id]; if (!i || !t || d.scale < .5) continue; const r = t.size * .42, x = d.x + t.size / 2 + (d.ox || 0), y = d.y + t.size / 2 - (d.hop || 0); cx.globalAlpha = t.hidden ? .5 : 1;
      if (!d.down) { if (typeof i.hp === 'number') { const goal = d.hpT ?? i.hp; d.hp = d.hp == null ? goal : d.hp + (goal - d.hp) * .14; const w = r * 1.7, hh = .1, k = Math.max(0, d.hp / i.maxHp); cx.fillStyle = 'rgba(8,14,10,.88)'; cx.fillRect(x - w / 2 - .03, y + r - .02, w + .06, hh + .06); cx.fillStyle = i.ally ? '#7db4dc' : i.foe ? '#d9644c' : k > .5 ? '#86c96c' : k > .25 ? '#e0b34c' : '#d9644c'; cx.fillRect(x - w / 2, y + r + .01, w * Math.min(1, k), hh); }
        const st = STATUS_ICON.filter(([re]) => i.statuses.some(s => re.test(s))).slice(0, 4); if (ROOM.combat.dodge?.[id]) st.unshift([0, 'dodging']); st.forEach(([, e], k) => { const X = x + r * .85, Y = y - r * .7 + k * .34; cx.fillStyle = '#f5f6f3'; cx.beginPath(); cx.arc(X, Y, .17, 0, 7); cx.fill(); glyph(cx, e, X, Y, .25, '#1b221e'); }); }
      if (selected === id || multi.has(id)) { cx.strokeStyle = multi.has(id) ? '#f0b51e' : '#f4f0dc'; cx.lineWidth = multi.has(id) ? .08 : .05; cx.beginPath(); cx.arc(x, y, r + .06, 0, 7); cx.stroke(); }
      if (arm?.has(id)) { const c = mode?.friendly ? '#a8f08c' : '#ff7d5c', R = r + .1 + Math.sin(T * 5) * .03; cx.strokeStyle = c; cx.lineWidth = .07; for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; cx.beginPath(); cx.arc(x, y, R, a - .32, a + .32); cx.stroke(); } }
      const hot = hover && hover.id === id; if (hot || id === selected || cam.z >= 50) { const fs = Math.min(.3, 13 / cam.z); cx.font = `600 ${fs}px ${FONT}`; cx.textAlign = 'center'; const w = cx.measureText(i.name).width + fs * .8, yy = y + r + (d.down ? .02 : .13); cx.fillStyle = i.foe ? 'rgba(29,26,25,.92)' : 'rgba(246,247,243,.94)'; cx.fillRect(x - w / 2, yy, w, fs * 1.45); cx.fillStyle = i.foe ? '#f2eee1' : '#1b221e'; cx.fillText(i.name, x, yy + fs * 1.06); }
    }
    cx.restore();
  }

  // ---------------------------------------------------------------- overlays: ระยะเดิน เป้าหมาย พื้นที่คาถา ไม้บรรทัด
  const fillCells = (list, c) => { cx.fillStyle = c; for (const [x, y] of list) cx.fillRect(x + .03, y + .03, .94, .94); };
  function outline(set, c) { cx.strokeStyle = c; cx.lineWidth = .06; cx.beginPath(); for (const k of set) { const x = k % M.w, y = (k - x) / M.w; if (!set.has(k - M.w)) { cx.moveTo(x, y); cx.lineTo(x + 1, y); } if (!set.has(k + M.w)) { cx.moveTo(x, y + 1); cx.lineTo(x + 1, y + 1); } if (x === 0 || !set.has(k - 1)) { cx.moveTo(x, y); cx.lineTo(x, y + 1); } if (x === M.w - 1 || !set.has(k + 1)) { cx.moveTo(x + 1, y); cx.lineTo(x + 1, y + 1); } } cx.stroke(); }
  function label(x, y, text, bad) { const fs = Math.max(.24, 14 / cam.z); cx.font = `600 ${fs}px ${FONT}`; cx.textAlign = 'center'; const w = cx.measureText(text).width + fs; cx.fillStyle = bad ? '#8f2115' : '#1b221e'; cx.fillRect(x - w / 2, y - fs * 1.1, w, fs * 1.6); cx.fillStyle = '#ffffff'; cx.fillText(text, x, y); }
  function aimArea() { const self = mode?.spell?.shape === 'self'; if (!mode?.spell?.shape || (!hover && !self)) return null; const f = M.tokens[mode.from]; return f && Grid.area(M, { shape: mode.spell.shape, size: Math.max(1, Math.round(mode.spell.size / 5)) }, f, self ? f : hover); }
  // ตาเราและยังไม่ได้หยิบการ์ด: วงศัตรูที่แตะแล้วตีได้เลย
  const foesNear = (range) => { const f = M.tokens[mine()], s = new Set(); if (f) for (const [id, t] of Object.entries(M.tokens)) if (id[0] === 'm' && info(id)?.foe && !info(id).ally && !info(id).down && (casual() || Grid.dist(f, t) * 5 <= range)) s.add(id); return s; };
  const inRange = (id) => { if (casual()) return true; const f = M.tokens[mode.from]; return f && Grid.dist(f, M.tokens[id]) * 5 <= mode.range * (mode.k === 'attack' && mode.range > 10 ? 3 : 1); };
  function targets() {
    if (!mode || !['attack', 'spell'].includes(mode.k) || ['teleport', 'summon'].includes(mode.spell?.kind)) return null; const s = new Set(), side = mode.from[0];
    if (mode.spell?.shape) { const a = aimArea(); if (a) { const k = new Set(a.map(([x, y]) => y * M.w + x)); for (const [id, t] of Object.entries(M.tokens)) if (!info(id)?.down && (!mode.friendly || id[0] === side) && !(mode.spell.shape === 'self' && !mode.friendly && id[0] === side) && Grid.footprint(t).some(([x, y]) => k.has(y * M.w + x))) s.add(id); } return s; }
    for (const id of Object.keys(M.tokens)) { const i = info(id); if (!i || (i.down && (i.foe || !mode.friendly)) || (id[0] === side) !== !!mode.friendly) continue; if (inRange(id)) s.add(id); } return s;
  }
  function drawOverlays(T) {
    cx.save(); const hv = hover;
    if (mode && ['attack', 'spell'].includes(mode.k) && M.tokens[mode.from]) {
      const f = M.tokens[mode.from], col = mode.friendly ? '168,240,140' : '255,125,92';
      if (!casual() && mode.range > 0 && mode.range <= 90) { const R = mode.range / 5, set = new Set(); for (let y = f.y - R; y < f.y + f.size + R; y++) for (let x = f.x - R; x < f.x + f.size + R; x++) if (Grid.inside(M, x, y) && !Grid.opaque(M, x, y)) set.add(y * M.w + x); fillCells([...set].map(k => [k % M.w, k / M.w | 0]), `rgba(${col},.09)`); outline(set, `rgba(${col},.5)`); }
      const a = aimArea(); if (a) { fillCells(a, `rgba(${col},${.32 + Math.sin(T * 5) * .06})`); outline(new Set(a.map(([x, y]) => y * M.w + x)), `rgba(${col},.95)`); }
      if (hv && !mode.spell?.shape) { const far = Grid.dist(f, hv.id ? M.tokens[hv.id] : hv) * 5; cx.setLineDash([.18, .12]); cx.strokeStyle = `rgba(${col},.8)`; cx.lineWidth = .05; cx.beginPath(); cx.moveTo(f.x + f.size / 2, f.y + f.size / 2); cx.lineTo(hv.x + .5, hv.y + .5); cx.stroke(); cx.setLineDash([]); if (!casual()) hv.note = `${far} ฟุต${far > mode.range ? (mode.k === 'attack' && mode.range > 10 && far <= mode.range * 3 ? ' ไกลเกินระยะปกติ (เสียเปรียบ)' : ' ไกลเกินไป') : ''}`; if (['teleport', 'summon'].includes(mode.spell?.kind)) fillCells([[hv.x, hv.y]], (casual() || far <= mode.range) && Grid.walkable(M, hv.x, hv.y) ? 'rgba(200,140,255,.5)' : 'rgba(199,60,40,.4)'); }
    } else if (reachInfo && !running && !reachInfo.free && !(drag?.go && ROOM.isDM) && (!mode || mode.k === 'move')) {
      const { id, r, tint } = reachInfo, t = M.tokens[id]; if (t && tint) { const s = new Set([...r.stops, t.y * M.w + t.x]); fillCells([...r.stops].map(k => [k % M.w, k / M.w | 0]), 'rgba(140,210,120,.17)'); outline(s, 'rgba(168,240,140,.62)'); }
      if (t && hv && !hv.id && r.stops.has(hv.y * M.w + hv.x)) {
        const p = Grid.pathTo(M, r, hv.x, hv.y), o = t.size / 2; let risk = false; const R = ROOM.combat;
        if (tint && R.active && !R.res?.disengage) for (const [f, k] of Object.entries(M.tokens)) if (f[0] !== id[0] && !info(f)?.down && !R.reacted?.[f]) for (let i = 1; i < p.length; i++) if (Grid.dist({ x: p[i - 1][0], y: p[i - 1][1], size: t.size }, k) <= 1 && Grid.dist({ x: p[i][0], y: p[i][1], size: t.size }, k) > 1) risk = true;
        cx.strokeStyle = risk ? '#ff9a7a' : '#eaf7d6'; cx.lineWidth = .09; cx.lineCap = 'round'; cx.lineJoin = 'round'; cx.setLineDash([.02, .22]); cx.lineDashOffset = -T * .8; cx.beginPath(); p.forEach(([x, y], i) => cx[i ? 'lineTo' : 'moveTo'](x + o, y + o)); cx.stroke(); cx.setLineDash([]); cx.strokeStyle = risk ? '#ff9a7a' : '#eaf7d6'; cx.lineWidth = .06; cx.strokeRect(hv.x + .08, hv.y + .08, t.size - .16, t.size - .16); hv.note = `${r.cost.get(hv.y * M.w + hv.x) * 5} ฟุต${risk ? ' เดินออกแบบนี้จะโดนตีฉวยโอกาส' : ''}`; hv.bad = risk;
      }
    }
    if (mode?.k === 'ruler' && mode.a && hv) { const a = mode.a, d = Math.max(Math.abs(a.x - hv.x), Math.abs(a.y - hv.y)); cx.strokeStyle = '#ffe48a'; cx.lineWidth = .08; cx.beginPath(); cx.moveTo(a.x + .5, a.y + .5); cx.lineTo(hv.x + .5, hv.y + .5); cx.stroke(); for (const p of [a, hv]) { cx.beginPath(); cx.arc(p.x + .5, p.y + .5, .14, 0, 7); cx.fillStyle = '#ffe48a'; cx.fill(); } hv.note = `${d * 5} ฟุต (${d} ช่อง)`; }
    if (hv && mode && ['paint', 'fog'].includes(mode.k) && !stroke) fillCells(mode.shape === 'fill' ? [[hv.x, hv.y]] : brush(hv), 'rgba(240,181,30,.42)');
    if (stroke) { const sp = strokeCells(hv); fillCells(sp, 'rgba(240,181,30,.42)'); if (stroke.a && hv && mode.shape !== 'line') hv.note = `${Math.abs(hv.x - stroke.a.x) + 1} × ${Math.abs(hv.y - stroke.a.y) + 1} ช่อง`; }
    if (hv && ['trap', 'spawn', 'gather', 'ping', 'mon', 'text'].includes(mode?.k)) fillCells([[hv.x, hv.y]], 'rgba(240,181,30,.45)');
    if (hv && mode?.k === 'prop' && ICONS[mode.ic]) { const o = (mode.s - 1) >> 1; cx.globalAlpha = .7; glyph(cx, mode.ic, hv.x - o + mode.s / 2, hv.y - o + mode.s / 2, mode.s * .92, PROP_C[mode.c]); cx.globalAlpha = 1; }
    if (hv && mode?.k === 'pick') { const t = hv.id && M.tokens[hv.id]; if (t) { cx.strokeStyle = '#f0b51e'; cx.lineWidth = .08; cx.beginPath(); cx.arc(PX(t) + t.size / 2, PY(t) + t.size / 2, t.size * .5, 0, 7); cx.stroke(); } else fillCells([[hv.x, hv.y]], 'rgba(240,181,30,.45)'); hv.note = hv.id ? info(hv.id)?.name : 'ตรงนี้'; if (mode.size) { const a = Grid.area(M, { shape: 'circle', size: Math.max(1, Math.round(mode.size / 5)) }, { ...hv, size: 1 }, hv); fillCells(a, 'rgba(240,181,30,.28)'); } }
    for (const k of marks()) { const t = k.id && M.tokens[k.id], x = t ? PX(t) + t.size / 2 : k.x + .5, y = t ? PY(t) + t.size / 2 : k.y + .5, r = (t ? t.size * .5 : .42) + Math.sin(T * 4) * .03; if (!t && k.x == null) continue; cx.strokeStyle = k.color; cx.lineWidth = .08; cx.setLineDash([.2, .12]); cx.beginPath(); cx.arc(x, y, r, 0, 7); cx.stroke(); cx.setLineDash([]); if (k.from && M.tokens[k.from]) { const f = M.tokens[k.from]; cx.lineWidth = .05; cx.setLineDash([.14, .14]); cx.beginPath(); cx.moveTo(PX(f) + f.size / 2, PY(f) + f.size / 2); cx.lineTo(x, y); cx.stroke(); cx.setLineDash([]); } }
    if (drag?.go) for (const id of Object.keys(drag.ids)) {      // จุดเดิม ช่องที่จะลง และระยะที่ลากมา
      const t = M.tokens[id], d = D(id); if (!t || !d) continue; const o = t.size / 2; cx.globalAlpha = .5; cx.strokeStyle = '#ffffff'; cx.lineWidth = .05; cx.setLineDash([.14, .1]); cx.beginPath(); cx.arc(PX(t) + o, PY(t) + o, t.size * .4, 0, 7); cx.moveTo(PX(t) + o, PY(t) + o); cx.lineTo(d.x + o, d.y + o); cx.stroke(); cx.setLineDash([]); cx.globalAlpha = 1;
      if (!drag.free) { cx.strokeStyle = '#ffe48a'; cx.lineWidth = .07; cx.strokeRect(Math.round(d.x) + .05, Math.round(d.y) + .05, t.size - .1, t.size - .1); }
      if (id === drag.id && hv && !hv.note) hv.note = `${Math.round(Math.max(Math.abs(d.x - PX(t)), Math.abs(d.y - PY(t))) * 5)} ฟุต`;
    }
    if (box) { cx.fillStyle = 'rgba(240,181,30,.16)'; cx.strokeStyle = '#f0b51e'; cx.lineWidth = 2 / cam.z; const x = Math.min(box.a.x, box.b.x), y = Math.min(box.a.y, box.b.y), w = Math.abs(box.a.x - box.b.x), hh = Math.abs(box.a.y - box.b.y); cx.fillRect(x, y, w, hh); cx.strokeRect(x, y, w, hh); }
    if (fileOver) { if (fileOver.id && M.tokens[fileOver.id]) { const t = M.tokens[fileOver.id]; cx.strokeStyle = '#f0b51e'; cx.lineWidth = .1; cx.beginPath(); cx.arc(PX(t) + t.size / 2, PY(t) + t.size / 2, t.size * .52, 0, 7); cx.stroke(); } }
    if (drag?.prop && drag.moved && hv) { const p = M.props.find(q => q.id === drag.prop); if (p) { cx.strokeStyle = '#f0b51e'; cx.lineWidth = .07; cx.strokeRect(hv.x - drag.ox, hv.y - drag.oy, p.s, p.s); } }
    { const dr = hv && !hv.note && !hv.id && !mode && !edit && doorNear(hv); if (dr) { hv.note = asking() ? 'กดเพื่อเลือกว่าจะทำอะไร' : dr.open ? 'กดเพื่อปิดประตู' : 'กดเพื่อเปิดประตู'; const [a, b, c, d] = edgeLine(dr); cx.strokeStyle = '#ffe48a'; cx.lineWidth = .07; cx.strokeRect(Math.min(a, c) - .14, Math.min(b, d) - .14, Math.abs(a - c) + .28, Math.abs(b - d) + .28); } }
    if (mode?.k === 'edge' && hv) { const l = stroke?.edge ? edgeList(stroke.edge, { x: hv.fx, y: hv.fy }, mode.shape) : edgeList({ x: hv.fx, y: hv.fy }, { x: hv.fx, y: hv.fy }); cx.lineCap = 'round'; cx.strokeStyle = mode.v === 1 ? '#f0b51e' : mode.v ? '#e08a3a' : '#ffffff'; cx.lineWidth = .13; cx.beginPath(); for (const e of l) { const [a, b, c, d] = edgeLine(e); cx.moveTo(a, b); cx.lineTo(c, d); } cx.stroke(); hv.note = { 1: 'กำแพง', 2: 'ประตู', 0: 'ลบเส้น' }[mode.v]; }
    if (hv && !hv.note && !hv.id && !mode && !edit && !ROOM.isDM) { const t = thingAt(hv); if (t?.u.prop) hv.note = 'กดเพื่อเลือกว่าจะทำอะไร'; }
    if (hv && !hv.note && !hv.id && !mode && !edit) { const c = Grid.at(M, hv.x, hv.y); if ('+X/C'.includes(c)) { hv.note = asking() ? 'กดเพื่อเลือกว่าจะทำอะไร' : { '+': 'คลิกเพื่อเปิดประตู', X: 'ประตูล็อก คลิกเพื่อลองพัง (13+)', '/': 'คลิกเพื่อปิดประตู', C: 'คลิกเพื่อเปิดหีบ' }[c]; cx.strokeStyle = '#ffe48a'; cx.lineWidth = .06; cx.strokeRect(hv.x + .05, hv.y + .05, .9, .9); } else if ('":~L'.includes(c)) hv.note = Grid.TILES[c].n; }
    cx.restore(); if (hv?.note) { const { x, y, note, bad } = hv; shapeTop(() => label(x + .5, y - .22, note, bad)); } if (hv) { hv.note = ''; hv.bad = false; }
  }
  const shapeTop = (fn) => draws.push({ t0: now(), dur: 12, fn, after: true });

  // ---------------------------------------------------------------- input
  let propSel = null; const marks = () => hooks.marks?.() || [];
  let drag = null, stroke = null, box = null, fileOver = null, picking = false; const ptrs = new Map(), multi = new Set(); let pinch = 0;
  const many = (e) => ROOM.isDM && !mode && !edit && (e.shiftKey || picking);      // กด Shift หรือเปิดปุ่มเลือกหลายตัว
  const held = (id) => drag?.go && drag.ids[id] ? 1 : 0;
  // ตัวที่ถูกลากตามเมาส์จริง ๆ ไม่ใช่เงา จะได้เห็นว่าวางแล้วเป็นยังไง
  function liveDrag() { if (!drag?.go) return; for (const [id, o] of Object.entries(drag.ids)) { const d = D(id), t = M.tokens[id]; if (!d || !t) continue; const x = Math.max(0, Math.min(M.w - t.size, drag.w.x + o.x)), y = Math.max(0, Math.min(M.h - t.size, drag.w.y + o.y)); turnTo(d, x - d.x); d.tilt = Math.max(-.16, Math.min(.16, (d.tilt || 0) * .8 + (x - d.x) * .25)); d.x = x; d.y = y; d.hop = .16; } }
  const canDrag = (id) => ROOM.isDM || (id === mine() && actor() === id && !ROOM.lockMove);
  const pos = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const brush = (c) => { const n = mode.size || 1, o = (n - 1) >> 1, out = []; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (Grid.inside(M, c.x - o + x, c.y - o + y)) out.push([c.x - o + x, c.y - o + y]); return out; };
  const lineOf = (a, b) => { const n = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) || 1, out = []; for (let i = 0; i <= n; i++) out.push({ x: Math.round(a.x + (b.x - a.x) * i / n), y: Math.round(a.y + (b.y - a.y) * i / n) }); return out; };
  const rectOf = (a, b) => { const out = []; for (let y = Math.min(a.y, b.y); y <= Math.max(a.y, b.y); y++) for (let x = Math.min(a.x, b.x); x <= Math.max(a.x, b.x); x++) out.push([x, y]); return out; };
  const uniq = (list) => [...new Map(list.map(c => [c[1] * M.w + c[0], c])).values()];
  // เซลล์ที่จะโดนวาดตอนปล่อยเมาส์ ตามรูปทรงของเครื่องมือ
  function strokeCells(b) { if (!stroke.a || !b) return stroke.cells; return mode.shape === 'line' ? uniq(lineOf(stroke.a, b).flatMap(brush)) : rectOf(stroke.a, b); }
  function flood(c) { const t = Grid.at(M, c.x, c.y), seen = new Set([c.y * M.w + c.x]), q2 = [[c.x, c.y]], out = []; while (q2.length) { const [x, y] = q2.pop(); out.push([x, y]); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + a, Y = y + b, k = Y * M.w + X; if (Grid.inside(M, X, Y) && !seen.has(k) && Grid.at(M, X, Y) === t) { seen.add(k); q2.push([X, Y]); } } } return out; }
  function commit(cells, a, b) {
    if (mode.k === 'fog') return act('MAP_FOG', { ...inScene(), cells, on: mode.on });
    if (mode.shape === 'room' && a && b) { const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y), edge = ([x, y]) => x === x0 || x === x1 || y === y0 || y === y1; return act('MAP_PAINT', { ...inScene(), list: [{ t: '#', cells: cells.filter(edge) }, { t: '#+X'.includes(mode.t) ? '.' : mode.t, cells: cells.filter(c => !edge(c)) }] }); }
    return act('MAP_PAINT', { ...inScene(), cells, t: mode.t });
  }
  const addStroke = (c) => { const last = stroke.last || c; stroke.last = { x: c.x, y: c.y }; for (const [x, y] of lineOf(last, c).flatMap(brush)) { const k = y * M.w + x; if (!stroke.seen.has(k)) { stroke.seen.add(k); stroke.cells.push([x, y]); } } };
  const setHover = (px, py) => { const c = toCell(px, py); if (!Grid.inside(M, c.x, c.y)) { hover = null; return; } if (!hover || hover.x !== c.x || hover.y !== c.y) hover = { ...c }; const w = toWorld(px, py); hover.fx = w.x; hover.fy = w.y; hover.id = tokenAt(w.x, w.y, drag?.go ? drag.id : null); };
  let hold = 0; const letGo = () => { clearTimeout(hold); hold = 0; };      // นิ้วกดค้าง = คลิกขวา: ชี้จุดให้ทุกคนดู
  cv.addEventListener('pointerdown', e => {
    if (!M) return; letGo(); audio(); try { cv.setPointerCapture(e.pointerId); } catch { } const [px, py] = pos(e); ptrs.set(e.pointerId, [px, py]); if (document.activeElement?.blur) document.activeElement.blur();
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); drop(false); drag = stroke = box = null; return; }
    setHover(px, py); if (e.button === 2) return; if (e.pointerType === 'touch' && !mode && !edit && hover) { const at = { x: hover.x, y: hover.y }; hold = setTimeout(() => { if (!drag || drag.moved || ptrs.size !== 1) return; drag = null; navigator.vibrate?.(18); act('PING', at); }, 520); }
    if (mode && ['paint', 'fog'].includes(mode.k) && e.button === 0 && hover) { if (mode.shape === 'fill') return commit(flood(hover)); stroke = { cells: [], seen: new Set(), a: ['line', 'rect', 'room'].includes(mode.shape) ? { x: hover.x, y: hover.y } : null }; if (!stroke.a) addStroke(hover); return; }
    if (mode?.k === 'edge' && hover && e.button === 0) { stroke = { edge: { x: hover.fx, y: hover.fy }, cells: [], seen: new Set(), a: 1 }; return; }
    if (mode?.k === 'ruler' && hover && e.button === 0) { mode.a = { x: hover.x, y: hover.y }; drag = { ruler: true }; return; }
    const id = hover?.id, can = !mode && id && e.button === 0 && canDrag(id); if (many(e) && !id && e.button === 0) { const w = toWorld(px, py); box = { a: w, b: w }; return; } drag = { px, py, cx: cam.x, cy: cam.y, moved: false, id: can ? id : null }; const pr = (edit || (ROOM.isDM && touch?.prop)) && !mode && !id && hover && e.button === 0 && propAt(hover.x, hover.y); if (pr && (edit || pr.id === touch.prop)) Object.assign(drag, { prop: pr.id, ox: hover.x - pr.x, oy: hover.y - pr.y });
  });
  cv.addEventListener('pointermove', e => {
    if (!M) return; const [px, py] = pos(e); if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, [px, py]);
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(d / pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pinch = d; return; }
    setHover(px, py); if (box) { box.b = toWorld(px, py); return; } if (stroke) { if (hover && !stroke.a) addStroke(hover); return; }
    if (drag && !drag.ruler) { if (Math.hypot(px - drag.px, py - drag.py) > (e.pointerType === 'touch' ? 10 : 6)) { drag.moved = true; letGo(); } if (drag.id && M.tokens[drag.id]) { drag.w = toWorld(px, py); drag.free = ROOM.isDM ? casual() !== e.altKey : casual(); if (drag.moved && !drag.go) lift(); } if (drag.moved && !drag.id && !drag.prop) { cam.tx = null; fitted = false; cam.x = drag.cx - (px - drag.px) / cam.z; cam.y = drag.cy - (py - drag.py) / cam.z; clampCam(); } }
    cv.style.cursor = mode ? 'crosshair' : edit && hover && propAt(hover.x, hover.y) ? 'move' : drag?.moved ? 'grabbing' : hover?.id || (hover && ('+X/C'.includes(Grid.at(M, hover.x, hover.y)) || doorNear(hover))) ? 'pointer' : 'default';
  });
  const release = (e) => { letGo(); ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = 0; };
  function lift() { drag.go = true; const w = { x: cam.x + (drag.px - W / 2) / cam.z, y: cam.y + (drag.py - H / 2) / cam.z }; drag.ids = {}; for (const id of multi.has(drag.id) ? multi : [drag.id]) { const t = M.tokens[id]; if (t) drag.ids[id] = { x: PX(t) - w.x, y: PY(t) - w.y }; } }
  function drop(send) {      // ปล่อยตัวละคร: ส่งตำแหน่งจริง ถ้าไม่ผ่านให้ตัวละครกลับที่เดิม
    const d = drag; if (!d?.go) return; const list = Object.keys(d.ids).filter(id => M.tokens[id] && D(id)).map(id => ({ id, x: +D(id).x.toFixed(2), y: +D(id).y.toFixed(2) })); drag = null; for (const q of list) { const v = D(q.id); v.hop = v.tilt = 0; } if (!send || !list.length) return settle();
    dropped = { t: now() }; for (const q of list) dropped[q.id] = 1; const free = d.free, one = list[0], back = (r) => { if (!r) { dropped = null; settle(); } };
    if (ROOM.isDM) (list.length > 1 ? act('PLACE_MANY', { ...inScene(), list, free }) : act('PLACE', { ...inScene(), ...one, free })).then(back); else act('MOVE', free ? { x: one.x, y: one.y } : { x: Math.round(one.x), y: Math.round(one.y) }).then(back);
  }
  cv.addEventListener('pointercancel', e => { release(e); drop(false); drag = stroke = box = null; });
  cv.addEventListener('pointerleave', () => { if (!drag && !stroke && !box) hover = null; });
  cv.addEventListener('pointerup', async e => {
    const two = ptrs.size > 1; release(e); if (!M || two) return; if (box) { const { a, b } = box; box = null; if (!many(e)) multi.clear(); for (const [id, t] of Object.entries(M.tokens)) { const x = PX(t) + t.size / 2, y = PY(t) + t.size / 2; if (x > Math.min(a.x, b.x) && x < Math.max(a.x, b.x) && y > Math.min(a.y, b.y) && y < Math.max(a.y, b.y)) multi.add(id); } hooks.multi?.(multi.size); return; } if (drag?.go) return drop(true); const d = drag, s = stroke; drag = stroke = null;
    if (e.button === 2) { if (mode) hooks.cancel ? hooks.cancel() : setMode(null); else if (hover && !edit) act('PING', { x: hover.x, y: hover.y }); return; }
    if (s?.edge) { const l = hover && mode ? edgeList(s.edge, { x: hover.fx, y: hover.fy }, mode.shape) : []; if (l.length) act('MAP_EDGE', { ...inScene(), list: l.map(q => ({ ...q, v: mode.v })) }); return; }
    if (s) { stroke = s; const cells = hover || !s.a ? strokeCells(hover) : []; stroke = null; if (cells.length && mode) commit(cells, s.a, hover); return; }
    if (d?.ruler) return; if (!d || !hover) return;
    if (d.moved) { if (d.prop) act('MAP_PROP', { ...inScene(), id: d.prop, x: hover.x - d.ox, y: hover.y - d.oy }); return; }
    if (many(e) && hover.id) { multi.has(hover.id) ? multi.delete(hover.id) : multi.add(hover.id); return hooks.multi?.(multi.size); } if (multi.size) { multi.clear(); hooks.multi?.(0); }
    click(hover);
  });
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('wheel', e => { if (!M) return; e.preventDefault(); const [px, py] = pos(e); zoom(Math.exp(-e.deltaY * .0014), px, py); }, { passive: false });
  const walkTo = (x, y) => { const id = actor(), o = M.tokens[id]?.size / 2 || .5; return act('MOVE', casual() && hover ? { id: id || undefined, x: +(hover.fx - o).toFixed(2), y: +(hover.fy - o).toFixed(2) } : { id: id || undefined, x, y }); };
  // DM ลากตัวละครเอง คลิกที่ว่างจึงเป็นการเลิกเลือก ไม่ใช่สั่งเดิน ยกเว้นตาของมอนสเตอร์ตัวนั้น
  const canWalk = () => !ROOM.isDM || (ROOM.combat.active && curId() === actor());
  function click(c) {
    const { x, y, id } = c;
    if (mode) switch (mode.k) {
      case 'ping': act('PING', { x, y }); return setMode(null); case 'trap': return act('MAP_TRAP', { ...inScene(), x, y, dmg: mode.dmg, dc: mode.dc }); case 'spawn': return act('MAP_SPAWN', { ...inScene(), x, y }); case 'pick': return mode.go(id, x, y); case 'mon': return casual() ? mode.go(+(c.fx - .5).toFixed(2), +(c.fy - .5).toFixed(2)) : mode.go(x, y); case 'text': return mode.go(x, y);
      case 'prop': { if (mode.cell) return act('MAP_PAINT', { ...inScene(), cells: [[x, y]], t: mode.cell }); const o = (mode.s - 1) >> 1; return act('MAP_PROP', { ...inScene(), x: x - o, y: y - o, s: mode.s, ic: mode.ic, c: mode.c, ...(mode.more?.() || {}) }); } case 'gather': act('MAP_GATHER', { x, y }); return setMode(null);
      case 'attack': case 'spell': return aimAt(id, x, y); default: return;
    }
    if (edit) { const p = !id && propAt(x, y); selected = id || null; propSel = p?.id || null; return hooks.edit?.(selected, propSel); }
    if (id) { const a = actor(); if (a && a !== id && ROOM.combat.active && curId() === a && a[0] !== id[0] && !info(id).down && !(info(id).ally && !ROOM.isDM)) return hooks.quickAttack?.(id); touch = null; selected = selected === id ? null : id; calcReach(); hooks.select(selected); return; }
    const th = thingAt(c); if (th && (th.u.prop || asking())) { touch = same(th.u, touch) ? null : th.u; selected = null; return hooks.touch?.(touch); } if (touch) { touch = null; hooks.touch?.(null); if (ROOM.isDM) return; }
    const dr = doorNear(c); if (dr) return useDoor(dr); const t = Grid.at(M, x, y); if ('+X/C'.includes(t)) return useTile(x, y); const a = canWalk() ? actor() : null; if (a && (casual() ? !Grid.opaque(M, x, y) : reachInfo?.r.stops.has(y * M.w + x))) return walkTo(x, y);
    if (selected) { selected = null; calcReach(); hooks.select(null); } else if (a && (ROOM.combat.active || trekOf(a) !== undefined) && Grid.walkable(M, x, y)) toast(trekOf(a) === 0 ? 'เดินครบช่วงนี้แล้ว รอ DM ให้เดินต่อ' : `ไกลเกินไป เดินได้อีก ${moveLeft(a) * 5} ฟุต`, 'bad');
  }
  async function useDoor(e) {      // เดินไปฝั่งที่ใกล้กว่าให้เองแล้วค่อยเปิด
    const q = { x: e.x, y: e.y, side: e.side }; if (ROOM.isDM) return act('INTERACT', q); const t = M.tokens[mine()]; if (!t) return; const ends = [[e.x, e.y], e.side === 'r' ? [e.x + 1, e.y] : [e.x, e.y + 1]];
    if (Math.min(...ends.map(([x, y]) => Grid.dist(t, { x, y }))) > 1) { const go = ends.map(([x, y]) => ({ x, y, c: reachInfo?.r.stops.has(y * M.w + x) ? reachInfo.r.cost.get(y * M.w + x) : 1e9 })).sort((a, b) => a.c - b.c)[0]; if (go.c > 1e8) return toast('เดินไปไม่ถึง', 'bad'); if (!await act('MOVE', { x: go.x, y: go.y }) || ROOM.combat.warn) return; } act('INTERACT', q);
  }
  async function useTile(x, y) {      // เดินไปยืนข้าง ๆ ให้เองแล้วค่อยใช้
    if (ROOM.isDM) return act('INTERACT', { x, y }); const t = M.tokens[mine()]; if (!t) return; if (Grid.dist(t, { x, y }) > 1) { let best = null; if (reachInfo) for (const [dx, dy] of Grid.DIRS) { const k = (y + dy) * M.w + x + dx; if (reachInfo.r.stops.has(k) && (!best || reachInfo.r.cost.get(k) < best.c)) best = { c: reachInfo.r.cost.get(k), x: x + dx, y: y + dy }; } if (!best) return toast('เดินไปไม่ถึง', 'bad'); if (!await act('MOVE', best) || ROOM.combat.warn) return; } act('INTERACT', { x, y });
  }
  async function aimAt(id, x, y) {
    const m = mode; if (m.k === 'attack') { if (!id || (id[0] === m.from[0])) return toast(`${TAP()}ศัตรูที่จะโจมตี`, 'bad'); if (await m.go(id)) setMode(null); return; }
    const sp = m.spell; if (!sp.shape && !['teleport', 'summon'].includes(sp.kind) && !id) return toast(`${TAP()}${m.friendly ? 'เพื่อน' : 'ศัตรู'}ที่จะใช้ท่านี้`, 'bad'); if (await act('CAST', { spell: sp.id, target: id || undefined, x, y, up: m.up || undefined })) setMode(null);
  }
  addEventListener('keydown', e => { if (hooks.covered?.()) return;
    if (!M || !wrap.offsetParent || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || !document.getElementById('modal').classList.contains('hidden') || !document.getElementById('shop-page').classList.contains('hidden') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') { if (multi.size || picking) { multi.clear(); picking = false; hooks.multi?.(0); } else if (mode) hooks.cancel ? hooks.cancel() : setMode(null); else if (touch) { touch = null; hooks.touch?.(null); } else if (selected) { selected = null; calcReach(); hooks.select(null); } return; } if (e.code === 'KeyC') return center(); if (edit) return;
    const v = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], KeyQ: [-1, -1], KeyE: [1, -1], KeyZ: [-1, 1], KeyX: [1, 1] }[e.code]; if (!v || !M.tokens[actor()]) return; e.preventDefault(); if (steps.length < (e.repeat ? 1 : 6)) steps.push(v); walkKeys();
  });
  // กดรัวได้ ทุกก้าวเข้าคิวแล้วเดินต่อกันไป ถ้าชนอะไรก็หยุดทั้งคิว
  const steps = []; let walking = false;
  async function walkKeys() { if (walking) return; walking = true; while (steps.length) { if (running || drag?.go) { await sleep(16); continue; } const v = steps.shift(), a = actor(), t = M?.tokens[a], k = casual() ? .5 : 1; if (!t || !await act('MOVE', { id: a, x: (casual() ? PX(t) : t.x) + v[0] * k, y: (casual() ? PY(t) : t.y) + v[1] * k }) || ROOM.combat.warn) steps.length = 0; } walking = false; }
  function setMode(m) { mode = m; if (m) picking = false; if (m?.spell) m.friendly = ['heal', 'buff'].includes(m.spell.kind) || !!m.spell.aid; hooks.mode(mode); }

  // ---------------------------------------------------------------- lifecycle
  let fitted = false;
  // กระดานข้างล่างสูงขึ้นหรือเตี้ยลง: ภาพบนแมพไม่กระโดด และถ้าตัวเราโดนบังค่อยเลื่อนตาม
  function resize() { const r = wrap.getBoundingClientRect(), dh = H ? r.height - H : 0; W = r.width; H = r.height; if (dh && !fitted) { cam.y += dh / 2 / cam.z; if (cam.tx !== null) cam.ty += dh / 2 / cam.z; } DPR = Math.min(2, devicePixelRatio || 1); cv.width = Math.max(1, W * DPR); cv.height = Math.max(1, H * DPR); if (M && fitted) { fit(); cam.x = cam.tx; cam.y = cam.ty; } else { clampCam(); const me = M && !edit && !ROOM.isDM && M.tokens[mine()]; if (me && cam.tx == null) { const v = view(); if (PX(me) < v.x0 || PX(me) + 1 > v.x1 || PY(me) < v.y0 || PY(me) + 1.2 > v.y1) center(); } } }
  new ResizeObserver(resize).observe(wrap);
  function update() {
    const fresh = ROOM.code + ROOM.map.id !== mapId; M = ROOM.map; if (!W) resize();
    if (fresh) { mapId = ROOM.code + M.id; disp.clear(); parts.length = draws.length = 0; q.length = 0; sig = ''; selected = null; mode = null; multi.clear(); hooks.mode(null); drawFog.done = false; if (Object.keys(M.tokens).length) { const whole = Math.min(W / (M.w + 1.2), H / (M.h + 1.2)); cam.z = Math.max(26, Math.min(48, W / 17)); edit || whole >= (ROOM.isDM ? 19 : 26) ? fit() : center(); if (!ROOM.isDM && ROOM.combat.active && curId() === mine()) faceOff(mine());      // แมพที่เห็นทั้งแผ่นแล้วยังชัดก็โชว์ทั้งแผ่นเลย
      if (cam.tx !== null) { cam.x = cam.tx; cam.y = cam.ty; cam.tx = null; clampCam(); } } else fit(); }
    const s = M.id + M.cells + (M.walls || '') + M.theme + M.bg + ROOM.isDM + (M.fresh ? edit : ''); if (s !== sig) { sig = s; buildStatic(); } buildFog(fresh);
    if (selected && !M.tokens[selected]) { selected = null; hooks.select(null); } if (mode?.from && (!M.tokens[mode.from] || (ROOM.combat.active && curId() !== mode.from))) setMode(null);
    for (const id of Object.keys(M.tokens)) if (!D(id) && (ROOM.fx || []).some(f => f.k === 'move' && f.id === id)) { const p = ROOM.fx.find(f => f.k === 'move' && f.id === id).path[0]; disp.set(id, { x: p[0], y: p[1], ox: 0, oy: 0, hop: 0, flash: 0, scale: 1, fall: 0, down: false }); }
    if (fresh) touch = null; findThings(); calcReach(); if (ROOM.fx?.length) { q.push(...ROOM.fx); ROOM.fx = []; pump(); } else settle();
  }
  function reset() { edit = false; propSel = touch = null; things = []; M = null; mapId = null; q.length = 0; selected = null; mode = null; }
  requestAnimationFrame(frame);
  // วาดตัวอย่างตัวละครในหน้าต่างเลือกรูป
  function paintAt(g, i, x, y, cell) { g.save(); g.translate(x, y); g.scale(cell, cell); paintStand(g, i, 1); g.restore(); }
  function preview(c, i, o = {}) { const g = c.getContext('2d'), k = devicePixelRatio || 1, w = c.clientWidth * k, hh = c.clientHeight * k; if (!w) return; c.width = w; c.height = hh; const z = Math.min(w, hh) / (i.look?.style === 'stand' ? 2.25 * Math.max(1, (i.look.scale || 1) * .85) : 1.25); g.setTransform(z, 0, 0, z, w / 2, hh * (i.look?.style === 'stand' ? .77 : .5)); (i.look?.style === 'stand' ? paintStand : paintCoin)(g, i, 1, o); }
  const over = (e) => { const r = cv.getBoundingClientRect(), w = toWorld(e.clientX - r.left, e.clientY - r.top); return M && Grid.inside(M, w.x | 0, w.y | 0) ? { ...w, id: tokenAt(w.x, w.y) } : null; };
  return { preview, paintAt, info, banner, get picture() { return stat; }, get dragging() { return !!drag?.go; }, clearMulti() { multi.clear(); picking = false; hooks.multi?.(0); }, get picking() { return picking; }, set picking(v) { picking = v; if (v) { mode = null; selected = null; hooks.select(null); } else multi.clear(); hooks.multi?.(multi.size); }, over, ready: (id) => !!sprite(id), set fileOver(v) { fileOver = v; }, get multi() { return [...multi]; }, PROP_C, get edit() { return edit; }, set edit(v) { edit = v; selected = propSel = touch = null; mode = null; if (M) calcReach(); }, get prop() { return propSel; }, set prop(v) { propSel = v; }, pick(id) { selected = id; if (id) touch = null; calcReach(); }, update, reset, setMode, zoom, center, fit, hooks, busy: () => running, stepTo: (id, ft) => { const R = reachInfo, t = M?.tokens[mine()], k = M?.tokens[id]; if (!t || !k) return null; if (Grid.dist(t, k) * 5 <= ft) return { x: t.x, y: t.y, here: true }; if (!R || R.id !== mine() || R.free) return null; let best = null; for (const c of R.r.stops) { const x = c % M.w, y = (c - x) / M.w, cost = R.r.cost.get(c); if (Grid.dist({ ...t, x, y }, k) * 5 <= ft && (!best || cost < best.cost)) best = { x, y, cost }; } return best; }, targetToken: (id) => aimAt(id), castHere() { const f = M?.tokens[mode?.from]; return f && aimAt(null, f.x, f.y); }, get inAim() { return targets()?.size || 0; }, get mode() { return mode; }, get selected() { return selected; }, get touch() { return touch; }, set touch(u) { touch = u; if (u) selected = null; }, thing: () => { const t = touch && things.find(q => same(q.u, touch)); return t || (touch?.prop ? { u: touch, k: 'prop' } : null); }, near(max = 4) { const t = M?.tokens[mine()]; return t ? things.map(q => ({ ...q, d: Math.hypot(q.cx - PX(t) - .5, q.cy - PY(t) - .5) })).filter(q => q.d <= 7).sort((a, b) => a.d - b.d).slice(0, max) : []; },
    touchPos() { const t = things.find(q => same(q.u, touch)) || (() => { const p = (M?.props || []).find(q => q.id === touch?.prop); return p && { cx: p.x + p.s / 2, cy: p.y + p.s / 2, r: p.s / 2 }; })(); return t ? { x: W / 2 + (t.cx - cam.x) * cam.z, y: H / 2 + (t.cy - cam.y) * cam.z, r: t.r * cam.z, w: W, h: H } : null; },
    canGo(u) { const p = u?.prop ? M.props.find(q => q.id === u.prop) : u; return !!p && canWalk() && !!actor() && !ROOM.lockMove && (casual() ? !Grid.opaque(M, Math.floor(p.x), Math.floor(p.y)) : !!reachInfo?.r.stops.has(Math.floor(p.y) * M.w + Math.floor(p.x))); }, goTo(u) { const p = u?.prop ? M.props.find(q => q.id === u.prop) : u; if (p) act('MOVE', { id: actor() || undefined, x: Math.floor(p.x), y: Math.floor(p.y) }); }, get cam() { return { x: Math.round(cam.x), y: Math.round(cam.y), z: cam.z }; }, tokenPos(id) { const t = M?.tokens[id], d = D(id); return t && d ? { x: W / 2 + (d.x + t.size / 2 - cam.x) * cam.z, y: H / 2 + (d.y + t.size / 2 - cam.y) * cam.z, r: t.size * cam.z / 2, w: W, h: H } : null; }, screenOf(x, y) { return [W / 2 + (x + .5 - cam.x) * cam.z, H / 2 + (y + .5 - cam.y) * cam.z]; }, moveLeft: () => { const a = actor(); return a ? moveLeft(a) : 0; }, targets };
})();
