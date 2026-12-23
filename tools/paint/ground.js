/* พื้น กำแพง และผิวของแมพ: คิดสีทีละพิกเซลจากผังช่อง ขอบพื้นธรรมชาติโค้งเอง ไม่เป็นขั้นบันได */
window.Ground = (() => {
  const S = 48, INK = [30, 23, 19];
  const hash = (x, y, n = 0) => { let v = (x * 374761393 + y * 668265263 + n * 1274126177) | 0; v = Math.imul(v ^ (v >>> 13), 1274126177); v = Math.imul(v ^ (v >>> 15), 2246822519); return ((v ^ (v >>> 16)) >>> 0) / 4294967296; };
  function vn(x, y, n) { const a = Math.floor(x), b = Math.floor(y); let u = x - a, v = y - b; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const p = hash(a, b, n), q = hash(a + 1, b, n), r = hash(a, b + 1, n), s = hash(a + 1, b + 1, n); return (p + (q - p) * u) + ((r + (s - r) * u) - (p + (q - p) * u)) * v; }
  function fbm(x, y, n, o = 3) { let a = .5, s = 0, t = 0; for (let i = 0; i < o; i++) { s += a * vn(x, y, n + i * 7); t += a; a *= .5; x *= 2.03; y *= 2.03; } return s / t; }
  // หินเรียงไม่เป็นระเบียบ: V[0] ระยะถึงรอยต่อ V[1] สีสุ่มประจำก้อน V[2],V[3] ตำแหน่งในก้อน
  const V = [0, 0, 0, 0];
  function vor(x, y, z, n, jit = .8) { x /= z; y /= z; const a = Math.floor(x), b = Math.floor(y); let f1 = 9, f2 = 9, id = 0, dx = 0, dy = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const X = a + i + .5 + (hash(a + i, b + j, n) - .5) * jit - x, Y = b + j + .5 + (hash(a + i, b + j, n + 1) - .5) * jit - y, d = Math.sqrt(X * X + Y * Y); if (d < f1) { f2 = f1; f1 = d; id = hash(a + i, b + j, n + 2); dx = X; dy = Y; } else if (d < f2) f2 = d; } V[0] = (f2 - f1) * z; V[1] = id; V[2] = dx; V[3] = dy; }
  let R = 0, G = 0, B = 0;
  const mix = (a, b, k, m = 1) => { R = (a[0] + (b[0] - a[0]) * k) * m; G = (a[1] + (b[1] - a[1]) * k) * m; B = (a[2] + (b[2] - a[2]) * k) * m; };
  const to = (c, k) => { R += (c[0] - R) * k; G += (c[1] - G) * k; B += (c[2] - B) * k; };
  const cl = (v) => v < 0 ? 0 : v > 1 ? 1 : v;
  // แผ่นพื้นสี่เหลี่ยม แต่ละแถวเหลื่อมกัน คืนระยะถึงรอยต่อกับเลขแผ่น
  const T = [0, 0, 0, 0]; function slabs(x, y, hh, len, n) { const wob = (vn(x / 30, y / 30, n + 9) - .5) * 5; x += wob; y += (vn(x / 34, y / 34, n + 11) - .5) * 5; const r = Math.floor(y / hh), off = hash(r, 7, n) * len * 3; let u = (x + off) / len, c = Math.floor(u), l = c + (hash(c, r, n + 3) - .5) * .5, k = c + 1 + (hash(c + 1, r, n + 3) - .5) * .5; if (u < l) { k = l; c--; l = c + (hash(c, r, n + 3) - .5) * .5; } else if (u > k) { l = k; c++; k = c + 1 + (hash(c + 1, r, n + 3) - .5) * .5; } const a = (u - l) * len, b = (k - u) * len, t = y - r * hh, d = hh - t; T[0] = Math.min(a, b, t, d); T[1] = hash(c, r, n + 5); T[2] = Math.min(a, t); T[3] = Math.min(b, d); }

  const planks = (c, n, hh = 15, len = 150) => (x, y) => { const r = Math.floor(y / hh), off = hash(r, 3, n) * len * 2, u = (x + off) / len, k = Math.floor(u), id = hash(k, r, n + 1), t = y - r * hh, e = (u - k) * len; const gr = vn(x / 46 + id * 40, y / 2.6, n + 4), kn = vn(x / 9, y / 3.4 + id * 9, n + 6); mix(c, [c[0] * 1.22, c[1] * 1.2, c[2] * 1.16], gr, .8 + id * .3 + (kn - .5) * .1); if (t < 1.6 || e < 1.8) to(INK, .62); else if (t < 3) to([255, 230, 190], .1); if (e > 4 && e < 7 && (Math.abs(t - 4.5) < 1.2 || Math.abs(t - hh + 3.5) < 1.2)) to(INK, .5); };
  const slab = (c, n, hh = 32, len = 44) => (x, y) => { slabs(x, y, hh, len, n); const a = fbm(x / 60, y / 60, n + 20), f = fbm(x / 7, y / 7, n + 24, 2); mix(c, [c[0] * .8, c[1] * .84, c[2] * .8], a, .84 + T[1] * .26 + (f - .5) * .2); if (T[0] < 1.7) to(INK, .66); else if (T[2] < 3.6) to([255, 250, 232], .16); else if (T[3] < 3.6) to([20, 14, 12], .16); };
  const MAT = {
    grass: (x, y) => { const a = fbm(x / 110, y / 110, 1), b = fbm(x / 17, y / 17, 5, 2), c = vn(x / 3.2, y / 5, 8); mix([86, 108, 44], [140, 146, 66], cl(a * 1.7 - .35), .84 + b * .26 + (c - .5) * .12); },
    dark: (x, y) => { const a = fbm(x / 110, y / 110, 1), b = fbm(x / 17, y / 17, 5, 2); mix([62, 82, 44], [98, 108, 58], cl(a * 1.7 - .35), .82 + b * .28 + (vn(x / 3.2, y / 5, 8) - .5) * .12); },
    swamp: (x, y) => { const a = fbm(x / 90, y / 90, 1), b = fbm(x / 15, y / 15, 5, 2); mix([74, 82, 44], [112, 98, 58], cl(a * 1.8 - .4), .8 + b * .3 + (vn(x / 3, y / 4, 8) - .5) * .12); },
    dirt: (x, y) => { const a = fbm(x / 80, y / 80, 31), b = fbm(x / 9, y / 9, 35, 2); mix([164, 128, 82], [196, 162, 110], a, .88 + b * .22); vor(x, y, 13, 39, 1); if (V[1] > .86 && V[0] > 3) to([120, 92, 62], .35); },
    sand: (x, y) => { const a = fbm(x / 120, y / 120, 41), w = Math.sin((y + fbm(x / 70, y / 70, 45) * 90) / 5.2); mix([204, 172, 116], [226, 198, 142], a, .93 + w * .035 + (vn(x / 2.4, y / 2.4, 47) - .5) * .09); },
    snow: (x, y) => { const a = fbm(x / 90, y / 90, 51), b = fbm(x / 22, y / 22, 55, 2); mix([190, 206, 220], [238, 240, 238], cl(a * 1.6 - .25), .93 + b * .1); },
    ice: (x, y) => { const a = fbm(x / 80, y / 80, 57); mix([134, 178, 196], [190, 218, 224], a, 1); vor(x + a * 40, y + a * 40, 70, 58, 1); if (V[0] < 1.6) to([238, 248, 250], .7); },
    ash: (x, y) => { const a = fbm(x / 70, y / 70, 61), b = fbm(x / 10, y / 10, 65, 2); mix([64, 56, 56], [98, 84, 78], a, .82 + b * .34); vor(x + b * 20, y, 58, 66, 1); if (V[0] < 1.8) to(INK, .5); },
    cave: (x, y) => { const a = fbm(x / 80, y / 80, 71), b = fbm(x / 11, y / 11, 75, 2); mix([116, 98, 76], [152, 130, 100], a, .82 + b * .32); vor(x + b * 26, y + a * 30, 66, 76, 1); if (V[0] < 1.5) to(INK, .34); else if (V[0] < 4) to([240, 220, 180], .07); },
    mud: (x, y) => { const a = fbm(x / 60, y / 60, 81), b = fbm(x / 12, y / 12, 85, 2); mix([86, 68, 46], [118, 94, 62], a, .84 + b * .28); },
    cobble: (x, y) => { const a = fbm(x / 130, y / 130, 91); vor(x + (vn(x / 8, y / 8, 97) - .5) * 4, y + (vn(x / 8, y / 8, 98) - .5) * 4, 23, 93, .86); const f = fbm(x / 6, y / 6, 95, 2), d = V[0], id = V[1], u = V[2] + V[3]; mix([142, 132, 114], [168, 154, 130], a, .8 + id * .3 + (f - .5) * .18 + u * .16); if (d < 1.8) { R = 74; G = 66; B = 54; } else if (d < 3.6) to([74, 66, 54], .38); },
    slab: slab([148, 142, 126], 101), dslab: slab([112, 112, 108], 111), sslab: slab([198, 172, 122], 121, 38, 60),
    marble: (x, y) => { const Z = S, a = Math.floor(x / Z), b = Math.floor(y / Z), u = x - a * Z, v = y - b * Z, d = Math.min(u, v, Z - u, Z - v), w = (a + b) & 1, q = fbm(x / 50 + a * 9, y / 50 + b * 5, 131); mix(w ? [214, 204, 180] : [176, 164, 144], w ? [196, 184, 160] : [156, 144, 126], q, .94 + hash(a, b, 133) * .1); const k = Math.abs(fbm(x / 38 + b * 7, y / 38 + a * 3, 137) - .5); if (k < .014) to([120, 108, 94], .4); if (d < 1.3) to(INK, .55); else if (d < 3) to([255, 252, 238], .2); },
    wood: planks([146, 100, 62], 141), dwood: planks([112, 76, 50], 151), lwood: planks([176, 130, 84], 161), deck: planks([158, 118, 76], 171, 18, 260),
    bridge: (x, y) => planks([140, 100, 62], 181, 16, 400)(y, x),
    carpet: (x, y) => { const q = vn(x / 2, y / 2, 191), a = fbm(x / 40, y / 40, 193); mix([128, 34, 38], [156, 48, 46], a, .92 + q * .14); if (((x + y) % 24 + 24) % 24 < 1.6 || ((x - y) % 24 + 24) % 24 < 1.6) to([196, 142, 66], .3); },
    blue: (x, y) => { const q = vn(x / 2, y / 2, 191), a = fbm(x / 40, y / 40, 193); mix([44, 62, 104], [58, 82, 126], a, .92 + q * .14); if (((x + y) % 24 + 24) % 24 < 1.6 || ((x - y) % 24 + 24) % 24 < 1.6) to([196, 172, 96], .3); },
    shallow: (x, y) => { const a = fbm(x / 70, y / 70, 201); mix([84, 138, 134], [118, 166, 152], a); vor(x + a * 50, y * 1.5 + a * 30, 34, 203, 1); if (V[0] < 1.8) to([214, 236, 224], .3); },
    water: (x, y) => { const a = fbm(x / 80, y / 80, 211); mix([38, 82, 100], [58, 112, 124], a); vor(x + a * 60, y * 1.6 + a * 40, 46, 213, 1); if (V[0] < 1.6) to([170, 212, 212], .24); },
    bog: (x, y) => { const a = fbm(x / 70, y / 70, 221); mix([52, 66, 44], [82, 92, 56], a); vor(x + a * 60, y * 1.6, 50, 223, 1); if (V[0] < 1.5) to([150, 164, 110], .22); },
    sewage: (x, y) => { const a = fbm(x / 60, y / 60, 225); mix([72, 92, 62], [96, 118, 74], a); vor(x * .7 + a * 50, y * 1.8, 40, 227, 1); if (V[0] < 1.6) to([176, 194, 130], .28); },
    void: (x, y) => { const a = fbm(x / 120, y / 120, 231), b = fbm(x / 40, y / 40, 235, 2); mix([14, 14, 24], [40, 40, 62], cl(a * 1.8 - .5), .8 + b * .4); if (hash(x | 0, y | 0, 239) > .9994) to([210, 214, 240], .8); },
    chasm: (x, y) => { const a = fbm(x / 70, y / 70, 231), b = fbm(x / 24, y / 60, 235, 2); mix([18, 14, 14], [58, 46, 38], cl(a * 1.7 - .5), .74 + b * .5); },
    pier: planks([140, 100, 62], 181, 16, 400),
    sky: (x, y) => { const a = fbm(x / 170, y / 110, 241); mix([78, 98, 122], [166, 178, 184], cl(a * 2 - .55)); },
    lava: (x, y) => { const a = fbm(x / 50, y / 50, 251), w = a * 40; vor(x + w, y + w, 40, 253, 1); const d = V[0]; mix([255, 206, 84], [236, 96, 28], cl(d / 7), 1); if (d > 6) { const k = cl((d - 6) / 7); to([78, 26, 20], k * .92); } },
  };
  const HARD = new Set(['slab', 'dslab', 'sslab', 'marble', 'wood', 'dwood', 'lwood', 'deck', 'bridge', 'pier', 'carpet', 'blue']), WET = new Set(['shallow', 'water', 'bog', 'sewage', 'lava', 'void', 'chasm', 'sky', 'ice']);
  // กำแพงหนา (ดันเจียน วัด ถ้ำ): ขอบก่อหินตามแนวพื้น ลึกเข้าไปเป็นหินทึบ
  const WALL = {
    stone: { rim: [138, 132, 118], core: [44, 41, 42], w: 21 }, marble: { rim: [198, 188, 164], core: [62, 56, 54], w: 21 }, sand: { rim: [206, 178, 128], core: [84, 66, 46], w: 21 }, timber: { rim: [96, 66, 44], core: [40, 34, 32], w: 15, beam: 1 },
    cave: { rim: [104, 88, 70], core: [36, 30, 28], w: 40, rock: 1 }, ash: { rim: [78, 64, 62], core: [26, 20, 22], w: 40, rock: 1 }, ice: { rim: [150, 188, 204], core: [48, 70, 92], w: 40, rock: 1 }, earth: { rim: [112, 86, 58], core: [44, 32, 24], w: 40, rock: 1 },
  };

  /* ผัง m = { w, h, rows, look } -> วาดลง canvas ขนาด w*S */
  function paint(m, g) {
    const W = m.w * S, H = m.h * S, im = g.createImageData(W, H), D = im.data, L = m.look, at = (x, y) => x < 0 || y < 0 || x >= m.w || y >= m.h ? '#' : m.rows[y][x];
    const thin = L.thin, wk = WALL[L.wall] || WALL.stone, mass = (x, y) => !thin && at(x, y) === '#' || (x < 0 || y < 0 || x >= m.w || y >= m.h) && !thin;
    const base = { '.': L.stone || 'slab', '_': L.wood || 'wood', ',': L.grass || 'grass', '=': L.path || 'dirt', '~': L.wet || 'shallow', W: L.deep || 'water', L: 'lava', '"': L.grass || 'grass', ':': L.rubble || L.stone || 'slab', T: L.grass || 'grass', '>': null };
    const mat = [], solid = (c) => '#+X/OoC*>'.includes(c);
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) { const c = at(x, y); mat.push(solid(c) ? null : base[c] || base['.']); }
    // ของที่ตั้งบนพื้น: เอาพื้นของเพื่อนบ้านที่ใกล้ที่สุด
    const own = m.floor || {}; const known = mat.slice(); for (const k in m.was || {}) { const [x, y] = k.split(',').map(Number); known[y * m.w + x] = base[m.was[k]]; } for (let r = 0; r < 4; r++) { const prev = known.slice(); for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) { const i = y * m.w + x; if (prev[i] || at(x, y) === '#') continue; const n = {}; for (const [a, b, k] of [[0, 1, 3], [0, -1, 3], [1, 0, 3], [-1, 0, 3], [1, 1, 1], [-1, 1, 1], [1, -1, 1], [-1, -1, 1]]) { const X = x + a, Y = y + b; if (X < 0 || Y < 0 || X >= m.w || Y >= m.h) continue; const q = prev[Y * m.w + X]; if (q && !WET.has(q)) n[q] = (n[q] || 0) + k; } const best = Object.entries(n).sort((a, b) => b[1] - a[1])[0]; if (best) known[i] = best[0]; } }
    for (const k in own) { const [x, y] = k.split(',').map(Number); if (!'#WL~'.includes(at(x, y)) && MAT[own[k]]) known[y * m.w + x] = own[k]; }
    const KN = (x, y) => x < 0 || y < 0 || x >= m.w || y >= m.h ? null : known[y * m.w + x];
    const rd = (px, py, x, y) => { const dx = Math.max(x * S - px, 0, px - (x + 1) * S), dy = Math.max(y * S - py, 0, py - (y + 1) * S); return Math.sqrt(dx * dx + dy * dy); };
    // พื้นใต้กำแพงบาง: ด้านไหนใกล้กว่าใช้ของด้านนั้น
    const under = (px, py, x, y) => { let b = 1e9, r = null; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const q = KN(x + i, y + j); if (!q || at(x + i, y + j) === '#') continue; const d = rd(px, py, x + i, y + j) + (i && j ? 3 : 0); if (d < b) { b = d; r = q; } } return r; };
    const names = Object.keys(MAT), wt = new Float32Array(names.length), ix = Object.fromEntries(names.map((n, i) => [n, i]));
    for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
      const x = px / S | 0, y = py / S | 0, i = (py * W + px) * 4, c = at(x, y); let k = 1, wall = false, dw = 99;
      if (!thin) {
        let near = 99, side = 0; const me = c === '#'; for (let j = -1; j < 2; j++) for (let q = -1; q < 2; q++) { if (!j && !q) continue; const mm = mass(x + q, y + j); if (mm === me) continue; if (me && (x + q < 0 || y + j < 0 || x + q >= m.w || y + j >= m.h)) continue; const d = rd(px, py, x + q, y + j); if (d < near) { near = d; side = !q ? 1 : !j ? 2 : 3; } }
        if (me) {
          let d = near; if (wk.rock) d += (fbm(px / 15, py / 15, 301, 2) - .42) * 26 - 3;
          if (d >= 0 || near > 90) {
            wall = true; const deep = near > 90;
            if (wk.rock) { vor(px + vn(px / 20, py / 20, 311) * 16, py, 40, 313, 1); const f = fbm(px / 9, py / 9, 317, 2), z = cl(d / wk.w), u = V[2] + V[3]; mix(wk.rim, wk.core, deep ? 1 : z * z * (3 - 2 * z), .82 + V[1] * .28 + (f - .5) * .24 + u * .24 * (1 - (deep ? .7 : z * .7))); if (V[0] < 1.8) to(INK, deep ? .3 : .55); if (d < 3) { R = INK[0]; G = INK[1]; B = INK[2]; } else if (d < 6) to([255, 236, 200], .22); }
            else if (d < wk.w) {
              const u = side === 1 ? px : side === 2 ? py : px + py, z = wk.beam ? 120 : 27, off = side === 1 ? hash(y, 1, 5) * 27 : hash(x, 2, 5) * 27, e = ((u + off) % z + z) % z, id = hash(Math.floor((u + off) / z), side === 1 ? y : x, side), f = fbm(px / (wk.beam && side === 1 ? 30 : 6), py / (wk.beam && side !== 1 ? 30 : 6), 321, 2);
              mix(wk.rim, [wk.rim[0] * .78, wk.rim[1] * .78, wk.rim[2] * .8], f, .86 + id * .26); if (d < 2.6 || (e < 1.8 && side !== 3)) { R = INK[0]; G = INK[1]; B = INK[2]; } else if (d < 5.4) to([255, 246, 222], .24); else if (d > wk.w - 4) to(INK, .4);
            } else { const f = fbm(px / 24, py / 24, 331), hh = ((px + py + f * 30) % 13 + 13) % 13; mix(wk.core, [wk.core[0] * 1.35, wk.core[1] * 1.35, wk.core[2] * 1.35], f, .84 + vn(px / 4, py / 4, 333) * .22); if (d < wk.w + 2.6) { R = INK[0]; G = INK[1]; B = INK[2]; } else if (hh < 1.4 && f > .42) to([120, 110, 104], .16); }
          }
        } else { if (wk.rock) near += (fbm(px / 15, py / 15, 301, 2) - .42) * 14; dw = Math.max(0, near); k *= 1 - (side === 1 && mass(x, y - 1) && py - y * S < S * .7 ? .5 * Math.exp(-dw / 13) : .3 * Math.exp(-dw / 9)); }
        if (!wall && me) { k *= .62; dw = 0; }
      }
      if (!wall) {
        let me = c === '#' ? under(px, py, x, y) : KN(x, y); if (!me) me = thin ? (L.grass || 'grass') : base['.'];
        const soft = (n) => !HARD.has(n) || L.smooth?.includes(n); if (soft(me)) {
          const u = px / S - .5, v = py / S - .5, a = Math.floor(u), b = Math.floor(v), fu = u - a, fv = v - b; let top = -9, sec = -9, w1 = 0, w2 = 0; wt.fill(0);
          for (let j = 0; j < 2; j++) for (let q = 0; q < 2; q++) { let n = at(a + q, b + j) === '#' ? null : KN(a + q, b + j); if (!n || !soft(n)) n = me; wt[ix[n]] += (q ? fu : 1 - fu) * (j ? fv : 1 - fv); }
          const wob = L.smooth ? 0 : (fbm(px / 26, py / 26, 401, 2) - .5) * .5 + (vn(px / 6, py / 6, 403) - .5) * .16;
          for (let q = 0; q < wt.length; q++) if (wt[q] > 0) { const z = wt[q] + (names[q] === me ? 0 : wob * .55); if (z > top) { sec = top; w2 = w1; top = z; w1 = q; } else if (z > sec) { sec = z; w2 = q; } }
          me = names[w1]; const e = sec > -9 ? top - sec : 9, ot = names[w2];
          MAT[me](px, py); if (HARD.has(me) && WET.has(ot)) { if (e < .05) { R = INK[0]; G = INK[1]; B = INK[2]; } else if (e < .3) mix([104, 72, 44], [128, 90, 56], vn(px / 9, py / 9, 7)); else if (e < .36) to(INK, .6); } else
          if (e < .5) {
            if (WET.has(me)) { if (me === 'void' || me === 'sky' || me === 'chasm') { if (e < .34) { const z = cl(1 - e / .34), q = vn(px / 5, py / 18, 411); mix([92, 80, 66], [54, 46, 42], q, .5 + z * .6); if (e < .05) { R = INK[0]; G = INK[1]; B = INK[2]; } } } else if (me === 'lava') { if (e < .1) to([40, 18, 14], .75); } else if (WET.has(ot)) { to([140, 190, 186], .22 * cl(1 - e / .3)); } else if (e < .07) to(INK, .5); else if (e < .17) to([226, 238, 222], .5); else if (e < .4) to([150, 196, 184], .25 * (1 - e / .4)); }
            else if (WET.has(ot)) { if (e < .09) { R = INK[0]; G = INK[1]; B = INK[2]; } else if (e < .3) { const z = 1 - (e - .09) / .21; if (ot === 'lava') { to([255, 120, 40], .4 * z); } else k *= 1 - .3 * z; } }
            else if (e < .07) k *= .7; else if (e < .2) k *= .88;
          }
        } else {
          MAT[me](px, py);
          if (me === 'carpet' || me === 'blue') { const u = px - x * S, v = py - y * S; let e = 99; if (KN(x - 1, y) !== me) e = Math.min(e, u); if (KN(x + 1, y) !== me) e = Math.min(e, S - 1 - u); if (KN(x, y - 1) !== me) e = Math.min(e, v); if (KN(x, y + 1) !== me) e = Math.min(e, S - 1 - v); if (e < 2) { R = INK[0]; G = INK[1]; B = INK[2]; } else if (e < 7) mix([206, 158, 76], [176, 126, 56], vn(px / 3, py / 3, 7)); else if (e < 9) to(INK, .6); }
          if (me !== 'carpet' && me !== 'blue') { const u = px - x * S, v = py - y * S; const wet = (a, b) => WET.has(KN(a, b)); let e = 99; if (wet(x - 1, y)) e = Math.min(e, u); if (wet(x + 1, y)) e = Math.min(e, S - 1 - u); if (wet(x, y - 1)) e = Math.min(e, v); if (wet(x, y + 1)) e = Math.min(e, S - 1 - v); if (e < 2.4) { R = INK[0]; G = INK[1]; B = INK[2]; } else if (e < 9) /slab|marble/.test(me) ? mix([150, 142, 124], [186, 176, 154], vn(px / 9, py / 9, 7)) : mix([104, 72, 44], [122, 86, 54], vn(px / 9, py / 9, 7)); else if (e < 11) to(INK, .55); }
        }
      }
      D[i] = R * k; D[i + 1] = G * k; D[i + 2] = B * k; D[i + 3] = 255;
    }
    g.putImageData(im, 0, 0); return { known: KN, at };
  }
  // ผิวสีน้ำทับทั้งภาพ ให้เป็นงานเดียวกันทั้งพื้นและของ
  function finish(g, W, H, tint) { const im = g.getImageData(0, 0, W, H), D = im.data; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, k = .9 + fbm(x / 150, y / 150, 501, 2) * .2 + (vn(x / 2.1, y / 2.1, 503) - .5) * .07, v = 1 - .1 * Math.pow(Math.max(Math.abs(x / W - .5), Math.abs(y / H - .5)) * 2, 6); for (let c = 0; c < 3; c++) { let p = D[i + c] * k * v; if (tint) p *= tint[c]; D[i + c] = p; } } g.putImageData(im, 0, 0); }
  return { S, INK: '#1e1713', hash, vn, fbm, paint, finish, WET, HARD };
})();
