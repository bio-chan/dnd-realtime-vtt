// Battle-map maths shared by the server (Node) and the browser. No DOM, no I/O.
// - pathfinding: Dijkstra with terrain costs        (after Red Blob Games, "Introduction to A*")
// - field of view: symmetric shadowcasting          (after Albert Ford, albertford.com/shadowcasting, CC0)
// - grid rules: 1 square = 5 ft, diagonals cost 1   (SRD 5.2.1, CC-BY-4.0)
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Grid = api;
})(typeof self !== 'undefined' ? self : this, function () {
  // move: เดินผ่านได้, sight: บังสายตา, cost: ค่าเดินต่อช่อง, low: กำบังครึ่งตัว, dmg: ดาเมจเมื่อเหยียบ, light: รัศมีแสง
  const TILES = {
    '.': { n: 'พื้นหิน', move: true, cost: 1 },
    '_': { n: 'พื้นไม้', move: true, cost: 1 },
    ',': { n: 'หญ้า', move: true, cost: 1 },
    '=': { n: 'ทางเดิน / สะพาน', move: true, cost: 1 },
    '"': { n: 'พงหญ้ารก (เดินช้า)', move: true, cost: 2 },
    ':': { n: 'เศษหิน (เดินช้า)', move: true, cost: 2 },
    '~': { n: 'น้ำตื้น (เดินช้า)', move: true, cost: 2 },
    'W': { n: 'น้ำลึก', move: false },
    'L': { n: 'ลาวา (2d6 ไฟ)', move: true, cost: 2, dmg: '2d6', light: 2 },
    '#': { n: 'กำแพง', move: false, sight: true },
    'T': { n: 'ต้นไม้', move: false, sight: true },
    'O': { n: 'เสาหิน', move: false, sight: true },
    'o': { n: 'ลัง / โต๊ะ (กำบัง)', move: false, low: true },
    '*': { n: 'คบไฟ / กองไฟ', move: false, low: true, light: 6 },
    '+': { n: 'ประตูปิด', move: false, sight: true, door: true },
    'X': { n: 'ประตูล็อก', move: false, sight: true, door: true },
    '/': { n: 'ประตูเปิด', move: true, cost: 1, door: true },
    'C': { n: 'หีบสมบัติ', move: false, low: true },
    'c': { n: 'หีบที่เปิดแล้ว', move: false, low: true },
    '>': { n: 'บันได / ทางออก', move: true, cost: 1 },
    '?': { n: 'ยังไม่ได้สำรวจ', move: false, sight: true },
  };
  const VOID = TILES['#'];
  const inside = (m, x, y) => x >= 0 && y >= 0 && x < m.w && y < m.h;
  const at = (m, x, y) => inside(m, x, y) ? m.cells[y * m.w + x] : '#';
  const tile = (m, x, y) => inside(m, x, y) ? (TILES[m.cells[y * m.w + x]] || TILES['.']) : VOID;
  const walkable = (m, x, y) => !!tile(m, x, y).move;
  const opaque = (m, x, y) => !!tile(m, x, y).sight;
  const key = (m, x, y) => y * m.w + x;

  // ---------------------------------------------------------------- กำแพงบาง: อยู่บนเส้นระหว่างช่อง
  // m.walls ยาว w*h ตัวละช่อง เป็นเลขฐาน 16 = ขอบขวา + ขอบล่าง*4 · ค่า 0 ไม่มี 1 กำแพง 2 ประตูปิด 3 ประตูเปิด
  const hex = (c) => c < 58 ? c - 48 : c - 87;
  function edge(m, x, y, side) { if (!m.walls || !inside(m, x, y)) return 0; const v = hex(m.walls.charCodeAt(y * m.w + x)); return side === 'r' ? v & 3 : v >> 2; }
  const shut = (v) => v === 1 || v === 2;
  // ขอบระหว่างสองช่องที่ติดกันแนวตั้งหรือแนวนอน
  const between = (m, x, y, dx, dy) => dx ? edge(m, dx > 0 ? x : x - 1, y, 'r') : edge(m, x, dy > 0 ? y : y - 1, 'b');
  function crosses(m, x, y, dx, dy) {        // เดินจากช่องหนึ่งไปช่องติดกัน (รวมทแยง) แล้วชนกำแพงบางไหม
    if (!m.walls) return false; if (!dx || !dy) return (dx || dy) ? shut(between(m, x, y, dx, dy)) : false;
    return shut(between(m, x, y, dx, 0)) || shut(between(m, x + dx, y, 0, dy)) || shut(between(m, x, y, 0, dy)) || shut(between(m, x, y + dy, dx, 0));
  }
  function step(m, x, y, nx, ny, size = 1) {  // ตัวขนาด size ก้าวจาก x,y ไป nx,ny ได้ไหม (ไม่ดูว่าช่องปลายทางว่างหรือเปล่า)
    if (!m.walls) return true; const dx = Math.sign(nx - x), dy = Math.sign(ny - y);
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) if (crosses(m, x + i, y + j, dx, dy)) return false; return true;
  }
  function setEdge(m, x, y, side, v) { const i = y * m.w + x, old = hex(m.walls.charCodeAt(i)); return m.walls.slice(0, i) + (side === 'r' ? (old & 12) | v : (old & 3) | (v << 2)).toString(16) + m.walls.slice(i + 1); }

  // ---------------------------------------------------------------- distance (in squares, between footprints)
  function dist(a, b) {
    const as = a.size || 1, bs = b.size || 1;
    const dx = Math.max(b.x - (a.x + as - 1), a.x - (b.x + bs - 1), 0);
    const dy = Math.max(b.y - (a.y + as - 1), a.y - (b.y + bs - 1), 0);
    return Math.max(dx, dy);
  }
  function footprint(t) {
    const out = []; const s = t.size || 1;
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) out.push([t.x + x, t.y + y]);
    return out;
  }

  // ---------------------------------------------------------------- pathfinding
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  function canStand(m, x, y, size, solid) {
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
      if (!walkable(m, x + i, y + j)) return false;
      if (solid && solid.has(key(m, x + i, y + j))) return false;
      if (m.walls && ((i && shut(between(m, x + i, y + j, -1, 0))) || (j && shut(between(m, x + i, y + j, 0, -1))))) return false;      // ตัวใหญ่ยืนคร่อมกำแพงบางไม่ได้
    }
    return true;
  }
  function stepCost(m, x, y, size) {
    let c = 1;
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) c = Math.max(c, tile(m, x + i, y + j).cost || 1);
    return c;
  }
  // solid = ช่องของศัตรู (ผ่านไม่ได้), soft = ช่องของเพื่อน (ผ่านได้แต่หยุดไม่ได้), avoid = เลี่ยงถ้าทำได้
  // -> { cost: Map(key -> squares), prev: Map(key -> key) }
  // o.fly = บินข้ามพื้นเดินยากได้, o.slow = Set ช่องที่คาถาทำให้เดินช้า
  function stepOf(m, x, y, size, o = {}) {
    if (o.fly) return 1; let c = stepCost(m, x, y, size); if (o.slow) for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) if (o.slow.has(key(m, x + i, y + j))) return c + 1; return c;
  }
  function reach(m, from, max, o = {}) {
    const size = from.size || 1, solid = o.solid, soft = o.soft;
    const cost = new Map(), prev = new Map(), stops = new Set();
    const start = key(m, from.x, from.y); cost.set(start, 0);
    const buckets = [[start]];                      // integer costs: a bucket queue is a priority queue
    for (let c = 0; c < buckets.length; c++) for (const k of buckets[c] || []) {
      if (cost.get(k) !== c) continue;
      const x = k % m.w, y = (k - x) / m.w;
      for (const [dx, dy] of DIRS) {
        const nx = x + dx, ny = y + dy;
        if (!canStand(m, nx, ny, size, solid)) continue;
        // เดินทแยงตัดมุมกำแพงไม่ได้
        if (dx && dy && (!canStand(m, x + dx, y, size) || !canStand(m, x, y + dy, size))) continue;
        if (!step(m, x, y, nx, ny, size)) continue;
        const hazard = o.avoid && !o.fly && hasHazard(m, nx, ny, size) ? o.avoid : 0;
        const nc = c + stepOf(m, nx, ny, size, o) + hazard;
        if (nc > max) continue;
        const nk = key(m, nx, ny);
        if (cost.has(nk) && cost.get(nk) <= nc) continue;
        cost.set(nk, nc); prev.set(nk, k); (buckets[nc] = buckets[nc] || []).push(nk);
      }
    }
    for (const k of cost.keys()) {
      const x = k % m.w, y = (k - x) / m.w; let free = k !== start;
      if (soft) for (let j = 0; j < size && free; j++) for (let i = 0; i < size; i++) if (soft.has(key(m, x + i, y + j))) free = false;
      if (free) stops.add(k);
    }
    return { cost, prev, stops };
  }
  function hasHazard(m, x, y, size) { for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) if (tile(m, x + i, y + j).dmg) return true; return false; }
  function pathTo(m, r, x, y) {
    let k = key(m, x, y); if (!r.cost.has(k)) return null;
    const out = [];
    while (k !== undefined) { const px = k % m.w; out.push([px, (k - px) / m.w]); k = r.prev.get(k); }
    return out.reverse();
  }

  // ---------------------------------------------------------------- field of view
  // Floor-to-floor visibility is symmetric: if A sees B, B sees A.
  // แมพที่มีกำแพงบางใช้ตารางละเอียดสองเท่า: ช่องอยู่ที่เลขคี่ ขอบอยู่ที่เลขคู่ แล้วใช้วิธีเดียวกัน
  function fineView(m) {
    const solid = (x, y) => inside(m, x, y) ? opaque(m, x, y) : true, e = (x, y, s) => shut(edge(m, x, y, s));
    const dark = (fx, fy) => {
      const cx = fx >> 1, cy = fy >> 1, ox = fx & 1, oy = fy & 1; if (ox && oy) return solid(cx, cy);
      if (oy) return e(cx - 1, cy, 'r') || (solid(cx - 1, cy) && solid(cx, cy)); if (ox) return e(cx, cy - 1, 'b') || (solid(cx, cy - 1) && solid(cx, cy));
      return e(cx - 1, cy - 1, 'r') || e(cx - 1, cy, 'r') || e(cx - 1, cy - 1, 'b') || e(cx, cy - 1, 'b') || (solid(cx - 1, cy - 1) && solid(cx, cy)) || (solid(cx, cy - 1) && solid(cx - 1, cy));
    };
    return { w: m.w * 2 + 1, h: m.h * 2 + 1, dark };
  }
  function fov(m, ox, oy, radius, mark) {
    if (m.walls) return cast(fineView(m), ox * 2 + 1, oy * 2 + 1, radius * 2, (x, y) => { if (x & 1 && y & 1) mark(x >> 1, y >> 1); }, 1);
    return cast({ w: m.w, h: m.h, dark: (x, y) => opaque(m, x, y) }, ox, oy, radius, mark, .5);
  }
  function cast(g, ox, oy, radius, mark, pad) {
    mark(ox, oy);
    const r2 = (radius + pad) * (radius + pad);
    const T = [(d, c) => [ox + c, oy - d], (d, c) => [ox + c, oy + d], (d, c) => [ox + d, oy + c], (d, c) => [ox - d, oy + c]];
    for (const tf of T) {
      const stack = [[1, -1, 1]];
      while (stack.length) {
        let [depth, s0, s1] = stack.pop();
        if (depth > radius) continue;
        let prevWall = null;
        const min = Math.floor(depth * s0 + 0.5), max = Math.ceil(depth * s1 - 0.5);
        for (let col = min; col <= max; col++) {
          const [x, y] = tf(depth, col), wall = x < 0 || y < 0 || x >= g.w || y >= g.h || g.dark(x, y);
          const symmetric = col >= depth * s0 - 1e-9 && col <= depth * s1 + 1e-9;
          if ((wall || symmetric) && x >= 0 && y >= 0 && x < g.w && y < g.h && depth * depth + col * col <= r2) mark(x, y);
          const slope = (2 * col - 1) / (2 * depth);
          if (prevWall === true && !wall) s0 = slope;
          if (prevWall === false && wall) stack.push([depth + 1, s0, slope]);
          prevWall = wall;
        }
        if (prevWall === false) stack.push([depth + 1, s0, s1]);
      }
    }
  }

  // ---------------------------------------------------------------- cover (SRD: half +2, three-quarters +5, total = no target)
  function ray(m, x0, y0, x1, y1, skip) {      // -> 0 clear, 1 low obstacle, 2 blocked
    const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 8); let low = 0, px = Math.floor(x0), py = Math.floor(y0);
    for (let i = 1; i < n; i++) {
      const cx = Math.floor(x0 + (x1 - x0) * i / n), cy = Math.floor(y0 + (y1 - y0) * i / n);
      if (m.walls && (cx !== px || cy !== py)) { if (crosses(m, px, py, Math.sign(cx - px), Math.sign(cy - py))) return 2; px = cx; py = cy; }
      if (skip(cx, cy)) continue;
      const t = tile(m, cx, cy); if (t.sight) return 2; if (t.low) low = 1;
    }
    return low;
  }
  // ตัวที่ยืนติดกันแต่มีกำแพงบางกั้นทุกทาง ตีกันไม่ได้
  function sealed(m, a, b) { if (!m.walls || dist(a, b) !== 1) return false; for (const [x, y] of footprint(a)) for (const [u, v] of footprint(b)) if (Math.abs(u - x) <= 1 && Math.abs(v - y) <= 1 && !crosses(m, x, y, u - x, v - y)) return false; return true; }
  function cover(m, a, b, bodies) {
    const inBox = (t, x, y) => x >= t.x && y >= t.y && x < t.x + (t.size || 1) && y < t.y + (t.size || 1);
    const skip = (x, y) => inBox(a, x, y) || inBox(b, x, y);
    let best = 4, low = false;
    const bs = b.size || 1, e = 0.12;
    const corners = [[b.x + e, b.y + e], [b.x + bs - e, b.y + e], [b.x + e, b.y + bs - e], [b.x + bs - e, b.y + bs - e]];
    for (const [fx, fy] of footprint(a)) {
      let blocked = 0, l = 0;
      for (const [cx, cy] of corners) { const r = ray(m, fx + .5, fy + .5, cx, cy, skip); if (r === 2) blocked++; else l += r; }
      if (blocked < best) { best = blocked; low = l >= 2; } else if (blocked === best && l < 2) low = false;
    }
    if (best === 4) return { ac: Infinity, n: 'กำบังมิด', total: true };
    if (best === 3) return { ac: 5, n: 'กำบัง 3/4' };
    if (best >= 1 || low) return { ac: 2, n: 'กำบังครึ่งตัว' };
    if (bodies && bodies.size) {
      const ax = a.x + (a.size || 1) / 2, ay = a.y + (a.size || 1) / 2, bx = b.x + bs / 2, by = b.y + bs / 2;
      const n = Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay)) * 8);
      for (let i = 1; i < n; i++) {
        const cx = Math.floor(ax + (bx - ax) * i / n), cy = Math.floor(ay + (by - ay) * i / n);
        if (!skip(cx, cy) && bodies.has(key(m, cx, cy))) return { ac: 2, n: 'มีคนบัง (ครึ่งตัว)' };
      }
    }
    return { ac: 0, n: '' };
  }

  // ---------------------------------------------------------------- areas of effect -> [[x, y], ...]
  // o = { shape: 'circle'|'cone'|'line'|'self', size: squares }, from = caster, aim = {x, y}
  function area(m, o, from, aim) {
    const S = Math.max(1, o.size | 0), out = [], seen = new Set();
    const fs = from.size || 1, cx = from.x + (fs - 1) / 2, cy = from.y + (fs - 1) / 2;
    const src = o.shape === 'circle' ? aim : { x: Math.floor(cx), y: Math.floor(cy) };
    const mine = (x, y) => x >= from.x && y >= from.y && x < from.x + fs && y < from.y + fs;
    const lit = new Set(); fov(m, src.x, src.y, S + 2, (x, y) => lit.add(key(m, x, y)));
    const add = (x, y) => { const k = key(m, x, y); if (inside(m, x, y) && !seen.has(k) && lit.has(k) && !opaque(m, x, y)) { seen.add(k); out.push([x, y]); } };
    if (o.shape === 'line') {
      const dx = aim.x - cx, dy = aim.y - cy, L = Math.max(Math.abs(dx), Math.abs(dy)); if (!L) return out;
      for (let i = 1, qx = src.x, qy = src.y; i <= S; i++) {
        const x = Math.round(cx + dx / L * i), y = Math.round(cy + dy / L * i);
        if (opaque(m, x, y) || crosses(m, qx, qy, Math.sign(x - qx), Math.sign(y - qy))) break; qx = x; qy = y; seen.add(key(m, x, y)); if (!mine(x, y) && inside(m, x, y)) out.push([x, y]);
      }
      return out;
    }
    const ang = Math.atan2(aim.y - cy, aim.x - cx);
    for (let y = src.y - S - 1; y <= src.y + S + 1; y++) for (let x = src.x - S - 1; x <= src.x + S + 1; x++) {
      if (o.shape === 'cone') {
        const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy); if (mine(x, y) || d > S + .5) continue;
        let da = Math.abs(Math.atan2(dy, dx) - ang); if (da > Math.PI) da = 2 * Math.PI - da;
        if (da <= 0.4636 + 0.09) add(x, y);           // cone is as wide as it is long: half-angle atan(1/2)
      } else if (o.shape === 'self') {
        if (!mine(x, y) && dist(from, { x, y }) <= S) add(x, y);
      } else {
        const dx = x - src.x, dy = y - src.y; if (dx * dx + dy * dy <= (S + .35) * (S + .35)) add(x, y);
      }
    }
    return out;
  }

  // ---------------------------------------------------------------- random maps
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const THEMES = {
    dungeon: { n: 'ดันเจี้ยนใต้ดิน', d: 'ห้องหิน ทางเดินแคบ ประตู และหีบสมบัติ', light: 'dark' },
    cave: { n: 'ถ้ำธรรมชาติ', d: 'โพรงคดเคี้ยว แอ่งน้ำ และเศษหิน', light: 'dark' },
    forest: { n: 'ป่าลึก', d: 'ต้นไม้หนาทึบ ลำธาร และสะพาน', light: 'bright' },
    tavern: { n: 'โรงเตี๊ยม', d: 'อาคารไม้ โต๊ะให้หลบ และห้องพัก', light: 'bright' },
    temple: { n: 'วิหารร้าง', d: 'โถงเสาสูง แท่นบูชา และคูน้ำ', light: 'bright' },
    volcano: { n: 'ถ้ำลาวา', d: 'พื้นหินดำกับธารลาวาที่เหยียบแล้วเจ็บ', light: 'dark' },
  };
  function generate(theme, w, h, seed) {
    if (!THEMES[theme]) theme = 'dungeon';
    const R = rng(seed), ri = (a, b) => a + Math.floor(R() * (b - a + 1)), pick = (a) => a[Math.floor(R() * a.length)];
    const g = Array.from({ length: h }, () => Array(w).fill('#'));
    const get = (x, y) => (x < 0 || y < 0 || x >= w || y >= h) ? '#' : g[y][x];
    const set = (x, y, c) => { if (x > 0 && y > 0 && x < w - 1 && y < h - 1) g[y][x] = c; };
    const mv = (x, y) => TILES[get(x, y)].move;
    const around = (x, y, c) => { let n = 0; for (const [dx, dy] of DIRS) if (get(x + dx, y + dy) === c) n++; return n; };
    let rooms = [], floor = '.';

    if (theme === 'dungeon') {
      const want = Math.max(4, Math.round(w * h / 95));
      for (let t = 0; t < 400 && rooms.length < want; t++) {
        const rw = ri(4, 8), rh = ri(4, 7), x = ri(1, w - rw - 2), y = ri(1, h - rh - 2);
        if (rooms.some(r => x < r.x + r.w + 2 && x + rw + 2 > r.x && y < r.y + r.h + 2 && y + rh + 2 > r.y)) continue;
        rooms.push({ x, y, w: rw, h: rh });
        for (let j = 0; j < rh; j++) for (let i = 0; i < rw; i++) set(x + i, y + j, '.');
      }
      rooms.sort((a, b) => a.x + a.y - b.x - b.y);
      const mid = (r) => [r.x + (r.w >> 1), r.y + (r.h >> 1)];
      const inRoom = (x, y) => rooms.some(r => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
      const dig = (a, b) => {
        let [x, y] = mid(a); const [tx, ty] = mid(b); let horiz = R() < .5; const cells = [[x, y]];
        for (let leg = 0; leg < 2; leg++, horiz = !horiz) while (horiz ? x !== tx : y !== ty) { if (horiz) x += Math.sign(tx - x); else y += Math.sign(ty - y); cells.push([x, y]); }
        for (const [cx, cy] of cells) if (get(cx, cy) === '#') set(cx, cy, '=');
      };
      for (let i = 1; i < rooms.length; i++) dig(rooms[i - 1], rooms[i]);
      for (let i = 0; i < rooms.length / 3; i++) dig(pick(rooms), pick(rooms));
      // ประตู: ช่องทางเดินที่ติดห้องและมีกำแพงขนาบสองข้าง
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
        if (g[y][x] !== '=' || inRoom(x, y)) continue;
        const v = get(x - 1, y) === '#' && get(x + 1, y) === '#' && (get(x, y - 1) === '.' || get(x, y + 1) === '.') && mv(x, y - 1) && mv(x, y + 1);
        const hz = get(x, y - 1) === '#' && get(x, y + 1) === '#' && (get(x - 1, y) === '.' || get(x + 1, y) === '.') && mv(x - 1, y) && mv(x + 1, y);
        if ((v || hz) && R() < .6) g[y][x] = '+';
      }
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (g[y][x] === '=') g[y][x] = '.';
      rooms.forEach((r) => {
        if (r.w >= 6 && r.h >= 5 && R() < .55) for (const [px, py] of [[1, 1], [r.w - 2, 1], [1, r.h - 2], [r.w - 2, r.h - 2]]) set(r.x + px, r.y + py, 'O');
        else for (let i = ri(0, 3); i > 0; i--) set(r.x + ri(0, r.w - 1), r.y + ri(0, r.h - 1), pick(['o', ':', ':']));
        if (R() < .7) set(r.x + (R() < .5 ? 0 : r.w - 1), r.y, '*');
      });
    } else if (theme === 'cave' || theme === 'volcano') {
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) g[y][x] = R() < .43 ? '#' : '.';
      for (let p = 0; p < 5; p++) {
        const n = g.map(r => r.slice());
        for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const c = around(x, y, '#'); n[y][x] = c >= 5 || (p < 2 && c === 0) ? '#' : '.'; }
        for (let y = 0; y < h; y++) g[y] = n[y];
      }
      const liquid = theme === 'volcano' ? 'L' : '~';
      for (let i = 0; i < w * h / 220; i++) {
        let x = ri(3, w - 4), y = ri(3, h - 4);
        for (let s = 0; s < 26; s++) { if (get(x, y) === '.') set(x, y, liquid); const [dx, dy] = pick(DIRS.slice(0, 4)); x += dx; y += dy; }
      }
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if (g[y][x] === '.') { const r = R(); if (r < .035) g[y][x] = ':'; else if (r < .045) g[y][x] = 'o'; else if (r < .055 && around(x, y, '#') >= 2) g[y][x] = '*'; }
    } else if (theme === 'forest') {
      floor = ',';
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const edge = Math.min(x, y, w - 1 - x, h - 1 - y); g[y][x] = R() < (edge < 1 ? 1 : edge < 2 ? .6 : .13) ? 'T' : ','; }
      const p = g.map(r => r.slice());
      for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) if (p[y][x] === ',') { const r = R(); if (r < .09) g[y][x] = '"'; else if (r < .1) g[y][x] = 'o'; }
      let sx = ri(w >> 2, w - (w >> 2)); const bridge = ri(h >> 2, h - (h >> 2));
      for (let y = 0; y < h; y++) { sx = Math.max(3, Math.min(w - 5, sx + ri(-1, 1))); for (let i = 0; i < 3; i++) set(sx + i, y, Math.abs(y - bridge) <= 0 ? '=' : i === 1 ? 'W' : '~'); if (y === bridge) { set(sx - 1, y, '='); set(sx + 3, y, '='); } }
      let py = bridge; for (let x = sx; x > 0; x--) { if (R() < .25) py += ri(-1, 1); py = Math.max(2, Math.min(h - 3, py)); if (!'W~'.includes(get(x, py))) set(x, py, '='); }
      py = bridge; for (let x = sx; x < w; x++) { if (R() < .25) py += ri(-1, 1); py = Math.max(2, Math.min(h - 3, py)); if (!'W~'.includes(get(x, py))) set(x, py, '='); }
      const fx = ri(4, w - 5), fy = ri(4, h - 5); for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (!'W~='.includes(get(fx + i, fy + j))) set(fx + i, fy + j, ','); if (!'W~='.includes(get(fx, fy))) set(fx, fy, '*');
    } else if (theme === 'tavern') {
      floor = ',';
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) g[y][x] = R() < (Math.min(x, y, w - 1 - x, h - 1 - y) < 1 ? 1 : .05) ? 'T' : ',';
      const x0 = 4, y0 = 3, x1 = w - 5, y1 = h - 7;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) g[y][x] = (x === x0 || x === x1 || y === y0 || y === y1) ? '#' : '_';
      const split = x0 + Math.round((x1 - x0) * .66), n = Math.max(2, Math.floor((y1 - y0) / 5));
      for (let y = y0; y <= y1; y++) g[y][split] = '#';
      for (let i = 0; i < n; i++) { const a = y0 + Math.round((y1 - y0) * i / n), b = y0 + Math.round((y1 - y0) * (i + 1) / n); if (i) for (let x = split; x <= x1; x++) g[a][x] = '#'; g[(a + b) >> 1][split] = '+'; g[a + 1][x1 - 1] = i % 2 ? 'C' : 'o'; g[a + 1][x1 - 2] = 'o'; }
      const door = (x0 + split) >> 1; g[y1][door] = '+'; for (let y = y1 + 1; y < h - 1; y++) g[y][door] = '=';
      for (let x = x0 + 2; x < split - 2; x++) if (x !== split - 4) g[y0 + 3][x] = 'o';           // เคาน์เตอร์
      for (let y = y0 + 6; y < y1 - 1; y += 3) for (let x = x0 + 3; x < split - 2; x += 4) { g[y][x] = 'o'; if (R() < .6) g[y][x + 1] = 'o'; }
      g[y0 + 1][x0 + 1] = '*'; g[y1 - 1][x0 + 1] = '*'; g[y1 - 1][split - 1] = '*';
    } else {
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) g[y][x] = '.';
      for (let y = 4; y < h - 4; y += 4) for (const x of [Math.round(w * .28), Math.round(w * .42), Math.round(w * .58), Math.round(w * .72)]) g[y][x] = R() < .85 ? 'O' : ':';
      for (let y = 3; y < h - 3; y++) for (const x of [3, w - 4]) if (Math.abs(y - (h >> 1)) > 1) { g[y][x] = 'W'; set(x + (x < 9 ? 1 : -1), y, '~'); }
      const c = w >> 1; for (let x = c - 2; x <= c + 2; x++) g[2][x] = 'o'; g[2][c - 4] = '*'; g[2][c + 4] = '*'; g[1][c] = 'C'; g[h - 4][c - 4] = '*'; g[h - 4][c + 4] = '*';
      g[2][c] = '.';
      for (let i = 0; i < w * h / 40; i++) { const x = ri(5, w - 6), y = ri(4, h - 5); if (g[y][x] === '.' && x !== c) g[y][x] = pick([':', ':', ',', '"']); }
    }

    // เชื่อมทุกพื้นที่ให้เดินถึงกัน: เก็บบริเวณใหญ่สุดไว้ แล้วขุดทางจากบริเวณอื่นที่ใหญ่พอมาหา
    const pass = (x, y) => { const c = get(x, y); return TILES[c].move || TILES[c].door; };
    const regions = () => {
      const id = Array.from({ length: h }, () => Array(w).fill(-1)), list = [];
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (id[y][x] < 0 && pass(x, y)) {
        const cells = [[x, y]]; id[y][x] = list.length;
        for (let i = 0; i < cells.length; i++) for (const [dx, dy] of DIRS.slice(0, 4)) { const nx = cells[i][0] + dx, ny = cells[i][1] + dy; if (pass(nx, ny) && id[ny][nx] < 0) { id[ny][nx] = list.length; cells.push([nx, ny]); } }
        list.push(cells);
      }
      return list.sort((a, b) => b.length - a.length);
    };
    for (let guard = 0; guard < 40; guard++) {
      const rs = regions(); if (rs.length < 2) break;
      const [big, r] = [rs[0], rs[rs.length - 1]];
      if (r.length < 6 && theme !== 'dungeon') { for (const [x, y] of r) set(x, y, theme === 'forest' || theme === 'tavern' ? 'T' : '#'); if (r.some(([x, y]) => x < 1 || y < 1 || x >= w - 1 || y >= h - 1)) break; continue; }
      let best = null; for (const a of r) for (let i = 0; i < big.length; i += 3) { const b = big[i], d = Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]); if (!best || d < best.d) best = { a, b, d }; }
      let [x, y] = best.a; const [tx, ty] = best.b;
      while (x !== tx || y !== ty) { if (x !== tx) x += Math.sign(tx - x); else y += Math.sign(ty - y); if (!pass(x, y)) set(x, y, get(x, y) === 'W' ? '=' : floor); }
    }

    // จุดเกิด: ช่องเดินได้ที่มีที่ว่างรอบตัว ใกล้มุม/ทางเข้า
    const open = []; const main = regions()[0] || [];
    const m = { w, h, cells: '' };
    for (const [x, y] of main) if ('._,='.includes(g[y][x]) && x > 0 && y > 0 && x < w - 1 && y < h - 1) open.push([x, y]);
    const roomy = open.filter(([x, y]) => DIRS.filter(([dx, dy]) => mv(x + dx, y + dy)).length >= 7);
    const target = theme === 'tavern' || theme === 'temple' ? [w >> 1, h - 3] : [2, h >> 1];
    const pool = roomy.length ? roomy : open;
    const spawn = pool.reduce((b, c) => { const d = Math.hypot(c[0] - target[0], c[1] - target[1]); return !b || d < b.d ? { c, d } : b; }, null)?.c || [1, 1];
    m.cells = g.map(r => r.join('')).join('');
    const far = reach(m, { x: spawn[0], y: spawn[1] }, 9999, {});
    // ระยะเดินจริงโดยถือว่าประตูเปิดได้
    const opened = { w, h, cells: m.cells.replace(/[+X]/g, '/') };
    const d2 = reach(opened, { x: spawn[0], y: spawn[1] }, 9999, {});
    const spots = pool.map(c => ({ x: c[0], y: c[1], d: d2.cost.get(c[1] * w + c[0]) ?? 0 })).filter(s => s.d > 0).sort((a, b) => a.d - b.d);
    if (spots.length && theme !== 'tavern') { const e = spots[spots.length - 1]; g[e.y][e.x] = '>'; }
    // หีบ: ชิดกำแพงและไม่ขวางทาง
    const chests = theme === 'temple' || theme === 'tavern' ? 0 : Math.max(1, Math.round(w * h / 450));
    const nook = open.filter(([x, y]) => (d2.cost.get(y * w + x) || 0) > 8 && mv(x + 1, y) !== mv(x - 1, y) && mv(x, y + 1) !== mv(x, y - 1) && DIRS.filter(([dx, dy]) => mv(x + dx, y + dy)).length >= 3 && !DIRS.some(([dx, dy]) => TILES[get(x + dx, y + dy)].door));
    for (let i = 0; i < chests && nook.length; i++) { const [x, y] = nook.splice(Math.floor(R() * nook.length), 1)[0]; g[y][x] = 'C'; }
    m.cells = g.map(r => r.join('')).join('');
    return { theme, w, h, seed, cells: m.cells, spawn: { x: spawn[0], y: spawn[1] }, light: THEMES[theme].light, spots, reachableNow: far.cost.size };
  }

  return { edge, setEdge, between, shut, step, sealed, TILES, THEMES, DIRS, inside, at, tile, walkable, opaque, dist, footprint, canStand, stepOf, reach, pathTo, fov, cover, area, generate, rng };
});
