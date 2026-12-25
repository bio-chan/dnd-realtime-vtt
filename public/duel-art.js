// ภาพพิกเซลของจอสู้แบบประจันหน้า: ย่อรูปจริงของตัวละครเป็นสไปรต์ ปั้นไอคอนให้เป็นตัว และวาดฉากหลังตามแมพที่กำลังเล่น
// ทุกภาพวาดสดในเครื่องจากรูปของเกมนี้เองหรือรูปที่ผู้เล่นใส่ ไม่มีไฟล์ภาพจากเกมอื่น
const PixelArt = (() => {
  const W = 420, H = 142, HOR = 50, INK = '#1d1a24';
  const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }, cx = (c) => c.getContext('2d', { willReadFrequently: true });
  const hex = (s) => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)), css = (c) => typeof c === 'string' ? c : `rgb(${c.map(v => Math.max(0, Math.min(255, Math.round(v))))})`;
  const mix = (a, b, k) => [0, 1, 2].map(i => a[i] + (b[i] - a[i]) * k), box = (g, x, y, w, h, c) => { g.fillStyle = css(c); g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  const load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('โหลดรูปไม่ได้')); i.src = src; });
  const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + .5) / 16), rnd = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const hash = (x, y) => { let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967295; };
  const noise = (x, y) => { const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v), a = hash(X, Y), b = hash(X + 1, Y), c = hash(X, Y + 1), d = hash(X + 1, Y + 1); return a + (b - a) * s + (c - a) * t + (a - b - c + d) * s * t; };
  const frac = (v) => v - Math.floor(v);
  const kept = new Map(), once = (key, make) => { if (!kept.has(key)) { if (kept.size > 60) kept.delete(kept.keys().next().value); kept.set(key, make().catch(e => { kept.delete(key); throw e; })); } return kept.get(key); };

  // ---------- ตัวละคร
  // เลือกสีที่มีมากสุดในแต่ละช่อง เส้นดำชนะเมื่อมีมากพอ หน้าตาจึงยังจำได้แม้ตัวเล็ก
  function pixels(a, w, h, k) {
    const s = cx(a).getImageData(0, 0, w * k, h * k).data, o = cv(w, h), g = cx(o), I = g.createImageData(w, h), d = I.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let n = 0, dk = 0; const m = new Map();
      for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { const p = ((y * k + j) * w * k + x * k + i) * 4; if (s[p + 3] < 128) continue; n++; const r = s[p], v = s[p + 1], b = s[p + 2]; if (r + v + b < 150) dk++; else { const q = (r >> 4) << 8 | (v >> 4) << 4 | b >> 4, e = m.get(q) || [0, 0, 0, 0]; e[0]++; e[1] += r; e[2] += v; e[3] += b; m.set(q, e); } }
      if (n < k * k * .42) continue; const p = (y * w + x) * 4; let c = [36, 30, 40];
      if (dk < n * .44 && m.size) { const e = [...m.values()].sort((A, B) => B[0] - A[0])[0]; c = [e[1] / e[0], e[2] / e[0], e[3] / e[0]]; }
      d[p] = c[0] & 0xf8 | 4; d[p + 1] = c[1] & 0xf8 | 4; d[p + 2] = c[2] & 0xf8 | 4; d[p + 3] = 255;
    }
    g.putImageData(I, 0, 0); return o;
  }
  function ring(c, col = INK) { const o = cv(c.width + 2, c.height + 2), g = cx(o); for (const [x, y] of [[0, 1], [2, 1], [1, 0], [1, 2]]) g.drawImage(c, x, y); g.globalCompositeOperation = 'source-in'; g.fillStyle = col; g.fillRect(0, 0, o.width, o.height); g.globalCompositeOperation = 'source-over'; g.drawImage(c, 1, 1); return o; }
  // รูปถ่ายหรือรูปที่มีพื้นหลัง: ใส่กรอบตั้งบนแท่นเหมือนตัวกระดาษแข็ง ละเอียดเป็นสองเท่าเพื่อให้เห็นหน้า
  function photo(im, h, flip) {
    const n = 2, th = h * n, w = Math.round(th * .74), fh = th - 7 * n, o = cv(w, th), g = cx(o), r = w - 6 * n, q = fh - 6 * n, iw = im.naturalWidth || 400, ih = im.naturalHeight || 500, z = Math.max(r / iw, q / ih);
    box(g, w * .22, th - 9 * n, w * .56, 9 * n, INK); box(g, w * .22 + n, th - 8 * n, w * .56 - 2 * n, 7 * n, '#a8763f'); box(g, w * .22 + n, th - 8 * n, w * .56 - 2 * n, 2 * n, '#d2a066');
    box(g, n, 0, w - 2 * n, fh, INK); box(g, 0, n, w, fh - 2 * n, INK); box(g, n, n, w - 2 * n, fh - 2 * n, '#f7f3e6');
    g.save(); g.beginPath(); g.rect(3 * n, 3 * n, r, q); g.clip(); if (flip) { g.translate(w, 0); g.scale(-1, 1); } g.drawImage(im, 3 * n + (r - iw * z) / 2, 3 * n + (q - ih * z) * .2, iw * z, ih * z); g.restore(); return o;
  }
  const sprite = (url, h, flip) => once(`${url}|${h}|${!!flip}`, async () => {
    const im = await load(url), iw = im.naturalWidth || 400, ih = im.naturalHeight || 500, s = 420 / Math.max(iw, ih), a = cv(Math.max(1, Math.round(iw * s)), Math.max(1, Math.round(ih * s))), g = cx(a);
    g.drawImage(im, 0, 0, a.width, a.height); const d = g.getImageData(0, 0, a.width, a.height).data; if (!Picture.hasAlpha(d)) return photo(im, h, flip);
    const b = Picture.bounds(d, a.width, a.height) || { x: 0, y: 0, w: a.width, h: a.height }, z = Math.min(h / b.h, h * 1.3 / b.w), w = Math.max(4, Math.round(b.w * z)), hh = Math.max(4, Math.round(b.h * z)), k = 6, p = cv(w * k, hh * k), q = cx(p), r = w * k / b.w;
    if (flip) { q.translate(w * k, 0); q.scale(-1, 1); } q.drawImage(im, -b.x * r, -b.y * r, a.width * r, a.height * r); return ring(pixels(p, w, hh, k));
  });
  // ไอคอนสีเดียวกลายเป็นตัวเต็ม ๆ: รอยบากข้างในลงสีเข้ม ตัวไล่แสงจากซ้ายบน ใช้กับศัตรูและตัวละครที่ไม่มีรูป
  const MAN = 'M50 4a17 17 0 0 1 17 17c0 7-4 11-4 14 3 4 27 6 30 16 2 8-8 11-20 11 0 12 14 30 16 40 0 5-4 6-8 6H60c-3 0-3-12-10-12s-7 12-10 12H19c-4 0-8-1-8-6 2-10 16-28 16-40-12 0-22-3-20-11 3-10 27-12 30-16 0-3-4-7-4-14A17 17 0 0 1 50 4z';
  const carve = (path, size, h, tone, flip) => once(`${path.length}|${path.slice(0, 60)}|${h}|${tone}|${!!flip}`, async () => {
    const P = new Path2D(path), a = cv(420, 420), g = cx(a), s = 420 / size; g.scale(s, s); g.fill(P); const b = Picture.bounds(g.getImageData(0, 0, 420, 420).data, 420, 420) || { x: 0, y: 0, w: 420, h: 420 };
    const z = Math.min(h / b.h, h * 1.25 / b.w), w = Math.round(b.w * z), hh = Math.round(b.h * z), k = 6, p = cv(w * k, hh * k), q = cx(p), r = w * k / b.w; if (flip) { q.translate(w * k, 0); q.scale(-1, 1); } q.translate(-b.x * r, -b.y * r); q.scale(r * s, r * s); q.fill(P);
    const src = q.getImageData(0, 0, w * k, hh * k).data, on = new Uint8Array(w * hh), pw = w + 2, ph = hh + 2, out = new Uint8Array(pw * ph), todo = [0]; out[0] = 1;
    for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) { let n = 0; for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) if (src[((y * k + j) * w * k + x * k + i) * 4 + 3] > 127) n++; on[y * w + x] = n >= k * k * .4 ? 1 : 0; }
    while (todo.length) { const c = todo.pop(), x = c % pw, y = (c - x) / pw; for (const [X, Y] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) { const n = Y * pw + X; if (X < 0 || Y < 0 || X >= pw || Y >= ph || out[n] || (X && Y && X <= w && Y <= hh && on[(Y - 1) * w + X - 1])) continue; out[n] = 1; todo.push(n); } }
    const T = [mix(hex(tone), [255, 255, 255], .34), hex(tone), mix(hex(tone), [20, 12, 40], .38)], o = cv(w, hh), og = cx(o);
    for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) { if (!on[y * w + x]) { if (!out[(y + 1) * pw + x + 1]) box(og, x, y, 1, 1, mix(hex(tone), [16, 10, 28], .72)); continue; } const lit = (1 - y / hh) * .72 + (1 - x / w) * .4 + (BAY[(y & 3) * 4 + (x & 3)] - .5) * .2; box(og, x, y, 1, 1, lit > .78 ? T[0] : lit > .4 ? T[1] : T[2]); }
    return ring(o);
  });
  const figure = (h, tone, flip) => carve(MAN, 108, h, tone, flip);

  // ---------- ฉากหลัง
  // ลดสีให้เหลือน้อย (median cut) แล้วไล่จุดแบบเครื่องเก่า
  function quant(c, n, dith) {
    const g = cx(c), I = g.getImageData(0, 0, c.width, c.height), d = I.data, px = []; for (let i = 0; i < d.length; i += 12) px.push([d[i], d[i + 1], d[i + 2]]); let bx = [px];
    while (bx.length < n) { let bi = -1, bv = 0, bc = 0; bx.forEach((b, i) => { if (b.length < 2) return; for (let q = 0; q < 3; q++) { let lo = 255, hi = 0; for (let t = 0; t < b.length; t += Math.max(1, b.length >> 9)) { const v = b[t][q]; if (v < lo) lo = v; if (v > hi) hi = v; } const sc = (hi - lo) * Math.sqrt(b.length); if (sc > bv) { bv = sc; bi = i; bc = q; } } }); if (bi < 0) break; const b = bx[bi].sort((A, B) => A[bc] - B[bc]), m = b.length >> 1; bx.splice(bi, 1, b.slice(0, m), b.slice(m)); }
    const pal = bx.map(b => [0, 1, 2].map(q => b.reduce((s, p) => s + p[q], 0) / b.length));
    for (let i = 0; i < d.length; i += 4) { const x = (i / 4) % c.width, y = (i / 4 / c.width) | 0, o = (BAY[(y & 3) * 4 + (x & 3)] - .5) * dith; let best = 0, bd = 1e9; for (let k = 0; k < pal.length; k++) { const p = pal[k], a = d[i] + o - p[0], b = d[i + 1] + o - p[1], e = d[i + 2] + o - p[2], t = a * a * .9 + b * b * 1.4 + e * e * .7; if (t < bd) { bd = t; best = k; } } d[i] = pal[best][0]; d[i + 1] = pal[best][1]; d[i + 2] = pal[best][2]; d[i + 3] = 255; }
    g.putImageData(I, 0, 0); return c;
  }
  const bands = (g, y, h, cols) => { const C = cols.map(hex); for (let j = 0; j < h; j++) for (let i = 0; i < W; i++) { const f = j / h * (C.length - 1), k = Math.min(C.length - 2, f | 0); box(g, i, y + j, 1, 1, C[k + ((f - k) > BAY[(j & 3) * 4 + (i & 3)] ? 1 : 0)]); } };
  const glow = (g, x, y, r, c, a) => { g.save(); g.globalCompositeOperation = 'lighter'; const s = g.createRadialGradient(x, y, 1, x, y, r); s.addColorStop(0, `rgba(${c},${a})`); s.addColorStop(1, `rgba(${c},0)`); g.fillStyle = s; g.fillRect(x - r, y - r, r * 2, r * 2); g.restore(); };
  function bush(g, X, Y, r, R, pal) {
    const b = []; for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + R() * .5; b.push([X + Math.cos(a) * r * .62, Y + Math.sin(a) * r * .5, r * (.46 + R() * .14)]); } b.push([X, Y, r * .72]);
    const f = (o, k, c) => { g.fillStyle = c; for (const [x, y, q] of b) { const z = q * k; for (let j = -Math.ceil(z); j <= z; j++) { const w = Math.sqrt(Math.max(0, z * z - j * j)); g.fillRect(Math.round(x - w + o[0]), Math.round(y + j + o[1]), Math.max(1, Math.round(w * 2)), 1); } } };
    f([0, 0], 1.14, pal[0]); f([0, 0], 1, pal[1]); f([-r * .08, -r * .16], .78, pal[2]); f([-r * .14, -r * .3], .46, pal[3]); g.fillStyle = pal[4]; for (let i = 0; i < r * 1.6; i++) { const a = R() * 6.283, q = R() * r * .7; g.fillRect(Math.round(X + Math.cos(a) * q - r * .15), Math.round(Y + Math.sin(a) * q * .7 - r * .3), 1 + (R() > .6), 1); }
  }
  const GREEN = ['#14241c', '#23492f', '#33683a', '#549146', '#86b85a'], FAR = ['#2b4a4a', '#356050', '#44785a', '#5f9468', '#86b07a'];
  const ridge = (g, base, amp, col, hi, st) => { const n = []; for (let x = 0; x < W + 4; x++) n.push(base - amp * (.5 + .5 * Math.sin(x / 295 * 7 + st)) - amp * .6 * Math.abs(Math.sin(x / 295 * 17 + st * 2)) - ((x * 7 + st * 13) % 5 > 3 ? 1 : 0)); for (let x = 0; x < W; x++) { box(g, x, n[x], 1, HOR + 6 - n[x], col); const up = n[x] < n[x + 3]; for (let j = 0; j < amp * .9; j++) if (up && BAY[(j & 3) * 4 + (x & 3)] > .35 + j / amp * .6) box(g, x, Math.round(n[x]) + j, 1, 1, hi); } };
  function clouds(g, col) { g.fillStyle = col; for (const [x, y, q] of [[.1, .3, 15], [.36, .5, 11], [.47, .2, 17], [.68, .42, 13], [.9, .26, 18]].map(([a, b, c]) => [a * W, b * HOR, c])) for (let i = 0; i < 7; i++) { const a = (i - 3) * q * .32, z = q * (.36 - .06 * Math.abs(i - 3)); for (let j = -Math.ceil(z * .8); j <= z * .45; j++) { const s = Math.sqrt(Math.max(0, z * z - j * j * 1.5)); g.fillRect(Math.round(x + a - s), Math.round(y + j), Math.round(s * 2), 1); } } }
  const flame = (g, x, y) => { box(g, x - 1, y + 2, 3, 9, '#3a2a22'); box(g, x - 3, y + 2, 7, 2, '#6a5240'); box(g, x - 2, y - 4, 5, 6, '#e8722c'); box(g, x - 1, y - 6, 3, 7, '#f6b13e'); box(g, x, y - 3, 1, 4, '#fff1b8'); glow(g, x, y - 2, 46, '255,150,60', .42); };
  const BACK = {
    forest(g, R, night) {
      bands(g, 0, HOR + 4, night ? ['#0e1636', '#1c2b5c', '#39508a', '#7189ad'] : ['#4f93c9', '#7db9dc', '#b3dbe2', '#e6efd2']); if (night) { for (let i = 0; i < 90; i++) box(g, R() * W, R() * HOR * .8, 1, 1, R() > .7 ? '#ffffff' : '#9fb4e0'); for (let j = -7; j <= 7; j++) { const s = Math.sqrt(49 - j * j); box(g, 206 - s, 12 + j, s * 2, 1, '#f6efc8'); } } else clouds(g, '#f3f6ea');
      const c = cv(W, HOR + 14), q = cx(c); ridge(q, HOR - 2, HOR * .34, '#6f97b0', '#a9c6cf', 1.2); ridge(q, HOR + 2, HOR * .16, '#55807f', '#7ba394', 4); for (let x = -6; x < W + 10; x += 9 + R() * 5) bush(q, x, HOR - 3 + R() * 2, 8 + R() * 4, R, FAR); return c;
    },
    volcano(g, R) {
      bands(g, 0, HOR + 4, ['#241022', '#5a1b26', '#a63a22', '#ee9440']); clouds(g, '#4a1c28'); const c = cv(W, HOR + 14), q = cx(c);
      for (const [x, s, t] of [[60, 34, 1], [168, 44, 1], [262, 30, 0], [360, 42, 1]]) { for (let j = 0; j < s; j++) { const w = 5 + j * 1.25; box(q, x - w, HOR + 6 - s + j, w * 2, 1, j % 7 < 1 ? '#4a2a34' : '#3a2230'); } if (t) { for (let j = 0; j < s; j++) box(q, x + Math.sin(j * .4) * 3 - 1, HOR + 6 - s + j, 2 + j / 16, 1, j % 5 ? '#f08a2e' : '#ffd06a'); glow(q, x, HOR + 6 - s, 20, '255,130,50', .6); } }
      for (let x = -4; x < W; x += 13 + R() * 12) for (let j = 0, s = 6 + R() * 8; j < s; j++) box(q, x - j * .7, HOR + 6 - s + j, j * 1.4 + 2, 1, '#2a1a26'); return c;
    },
    cave(g, R, night) {
      for (let y = 0; y < HOR + 6; y++) for (let x = 0; x < W; x++) { const n = noise(x * .07, y * .09) * .6 + noise(x * .22, y * .3) * .4 + (BAY[(y & 3) * 4 + (x & 3)] - .5) * .1; box(g, x, y, 1, 1, mix([26, 22, 32], [92, 78, 76], n * (.35 + y / HOR * .75))); }
      for (let x = 4; x < W; x += 9 + R() * 16) { const s = 8 + R() * 22; for (let j = 0; j < s; j++) { const w = (1 - j / s) * (4 + s * .12); box(g, x - w, j, w * 2, 1, j % 6 < 1 ? '#2b242c' : '#3d333a'); box(g, x - w, j, 1, 1, '#6b5a5c'); } }
      for (let x = 30; x < W; x += 62 + R() * 26) { for (const [a, s] of [[-4, 9], [0, 14], [5, 8]]) for (let j = 0; j < s; j++) { const w = Math.min(j, 3) * .7 + .6; box(g, x + a - w, HOR + 3 - s + j, w * 2, 1, j < 3 ? '#d8fff4' : j % 4 ? '#5fc7b8' : '#8fe6d6'); } glow(g, x, HOR - 5, 30, '80,220,200', night ? .4 : .3); }
    },
    dungeon(g, R) {
      for (let j = 0, y = 0; y < HOR + 4; y += 7, j++) for (let x = -(j % 2) * 9; x < W; x += 18) { const v = 58 + R() * 18 + y * .34; box(g, x, y, 18, 7, '#26222c'); box(g, x + 1, y + 1, 16, 5, [v, v * .97, v * 1.1]); box(g, x + 1, y + 1, 16, 1, [v * 1.24, v * 1.2, v * 1.32]); }
      for (let x = 34; x < W; x += 88) { box(g, x - 10, 0, 20, HOR + 4, '#241f2a'); for (let i = 0; i < 18; i++) box(g, x - 9 + i, 0, 1, HOR + 4, mix([146, 140, 148], [66, 60, 74], Math.abs(i - 5) / 12)); box(g, x - 12, HOR - 5, 24, 9, '#241f2a'); box(g, x - 11, HOR - 4, 22, 3, '#9a939c'); box(g, x - 11, HOR - 1, 22, 5, '#665f6e'); box(g, x - 12, 4, 24, 6, '#8b8490'); flame(g, x + 44, 24); }
    },
    tavern(g, R) {
      for (let x = 0; x < W; x += 13) { const v = R() * .5; box(g, x, 0, 13, HOR + 4, '#3c2416'); box(g, x + 1, 0, 12, HOR + 4, mix([122, 78, 44], [150, 100, 60], v)); for (let i = 0; i < 5; i++) box(g, x + 3 + R() * 8, R() * HOR, 1, 6 + R() * 9, mix([104, 64, 36], [122, 78, 44], v)); }
      box(g, 0, 3, W, 6, '#4a2c1a'); box(g, 0, 3, W, 1, '#8a5a34'); box(g, 0, HOR - 6, W, 10, '#5a3620'); box(g, 0, HOR - 6, W, 1, '#a06a3e');
      for (let x = 32; x < W; x += 104) { box(g, x - 17, 13, 34, 27, '#3a2114'); box(g, x - 15, 15, 30, 23, '#f3c76a'); box(g, x - 15, 15, 30, 8, '#ffe39a'); box(g, x - 1, 15, 2, 23, '#5a3620'); box(g, x - 15, 26, 30, 2, '#5a3620'); glow(g, x, 26, 40, '255,190,90', .22); const s = x + 52; box(g, s - 21, 30, 42, 3, '#3a2114'); box(g, s - 21, 30, 42, 1, '#a06a3e'); ['#4d8a5a', '#b8503c', '#d8a640', '#4f74a8', '#8a5aa0'].forEach((c, i) => { const b = s - 17 + i * 8, t = 9 + (i * 5) % 4; box(g, b, 30 - t, 5, t, '#2c1a14'); box(g, b + 1, 31 - t, 3, t - 1, c); box(g, b + 1, 31 - t, 1, t - 2, '#f3e6c4'); box(g, b + 1, 27 - t, 3, 3, '#2c1a14'); }); }
    },
    temple(g, R) {
      bands(g, 0, HOR + 4, ['#8f8470', '#b5a98f', '#cfc4a8']); for (let j = 0, y = 0; y < HOR + 4; y += 11, j++) { box(g, 0, y, W, 1, '#8b7f6a'); for (let x = (j % 2) * 15; x < W; x += 30) box(g, x, y, 1, 11, '#8b7f6a'); }
      for (let x = 20; x < W; x += 92) {
        for (let i = 0; i < 20; i++) box(g, x - 10 + i, 0, 1, HOR + 4, i % 5 === 4 ? '#9c8f74' : mix([250, 242, 220], [176, 162, 132], Math.abs(i - 6) / 13)); box(g, x - 13, 0, 26, 6, '#e8dcb8'); box(g, x - 13, 6, 26, 1, '#8a7a56'); box(g, x - 13, HOR - 4, 26, 8, '#d9ccaa'); box(g, x - 13, HOR - 4, 26, 1, '#fff6dc');
        const m = x + 46; box(g, m - 12, 2, 24, 34, '#7a1f2a'); box(g, m - 11, 2, 22, 33, '#a92f36'); box(g, m - 11, 2, 3, 33, '#c8484a'); box(g, m - 12, 2, 24, 2, '#d9a640'); for (let j = 0; j < 8; j++) box(g, m - 11 + j * 1.4, 35 + j, 22 - j * 2.8, 1, '#a92f36'); for (let j = -5; j <= 5; j++) box(g, m - (5 - Math.abs(j)), 17 + j, (5 - Math.abs(j)) * 2 + 1, 1, '#f0c65a'); box(g, m - 1, 15, 3, 5, '#a92f36');
      }
    },
  };
  const FLOOR = {
    grass(u, v) { const n = noise(u * .7, v * .7) * .65 + noise(u * 3, v * 3) * .35, p = Math.abs(u - Math.sin(v * .3) * 1.4); return p < 1.7 ? mix(mix([176, 142, 96], [206, 172, 122], n), [120, 160, 80], Math.max(0, p - 1.2) * 1.6) : mix([84, 134, 62], [136, 182, 90], n); },
    stone(u, v) { const r = Math.floor(v), o = u + (r & 1 ? .5 : 0), a = frac(o), b = frac(v), c = 104 + hash(Math.floor(o), r) * 34 + noise(u * 5, v * 5) * 16; return Math.min(a, 1 - a) < .045 || Math.min(b, 1 - b) < .06 ? [52, 47, 54] : [c * 1.02, c * .98, c * .96]; },
    rock(u, v) { return hash(Math.floor(u * 3), Math.floor(v * 3)) > .94 ? [150, 134, 118] : mix([66, 56, 58], [130, 114, 102], noise(u * 1.3, v * 1.3) * .6 + noise(u * 4, v * 4) * .4); },
    wood(u, v) { const p = Math.floor(u * 1.5), a = frac(u * 1.5); return a < .06 || frac(v * .3 + hash(p, 1)) < .035 ? [74, 44, 26] : mix([136, 90, 52], [188, 134, 84], hash(p, 7) * .55 + noise(u * 10, v * .8) * .45); },
    marble(u, v) { const a = frac(u), b = frac(v), n = noise(u * 3, v * 3) * 16; return Math.min(a, b) < .04 ? [140, 126, 98] : (Math.floor(u) + Math.floor(v)) & 1 ? [174 + n, 158 + n, 130 + n] : [216 + n, 206 + n, 184 + n]; },
    lava(u, v) { const c = Math.abs(noise(u * .9 + 9, v * .9) - .5); return c < .022 ? [255, 196, 84] : c < .05 ? [226, 92, 34] : mix([50, 38, 44], [100, 78, 76], noise(u * 2.4, v * 2.4)); },
  };
  const FLOOR_OF = { forest: 'grass', volcano: 'lava', cave: 'rock', dungeon: 'stone', tavern: 'wood', temple: 'marble' }, OUT = new Set(['forest', 'volcano']), flipAt = (v, n) => { const t = ((v % (2 * n)) + 2 * n) % (2 * n); return Math.min(n - 1, t < n ? t : 2 * n - t); };
  // o = { theme, dark, bg, cols, x, y } พื้นกลางแจ้งใช้ภาพแมพจริงตรงที่ยืนสู้ เอนลงเป็นมุมมองจากพื้น
  const scene = (o) => once(['ฉาก', o.theme, !!o.dark, o.bg || '', o.x, o.y].join('|'), async () => {
    const theme = BACK[o.theme] ? o.theme : 'dungeon', out = OUT.has(theme), c = cv(W, H), g = cx(c), R = rnd(7 + theme.length * 31), far = BACK[theme](g, R, o.dark), gh = H - HOR; let tex = FLOOR[FLOOR_OF[theme]], a = .042, b = 9.5;
    const im = out && o.bg ? await load(o.bg).catch(() => null) : null;
    if (im) { const s = Math.min(1, 1400 / im.naturalWidth), m = cv(Math.round(im.naturalWidth * s), Math.round(im.naturalHeight * s)), mg = cx(m); mg.drawImage(im, 0, 0, m.width, m.height); const M = mg.getImageData(0, 0, m.width, m.height).data, per = m.width / (o.cols || 28); b = 3.3; tex = (u, v) => { const p = ((flipAt((o.y + v) * per, m.height) | 0) * m.width + (flipAt((o.x + u) * per, m.width) | 0)) * 4; return [M[p] * 1.12, M[p + 1] * 1.12, M[p + 2] * 1.12]; }; }
    const I = g.createImageData(W, gh), d = I.data, sum = [0, 0, 0]; let n = 0;
    for (let y = 0; y < gh; y++) for (let x = 0; x < W; x++) {
      const q = [0, 0, 0]; for (let s = 0; s < 9; s++) { const t = (y + (s / 3 | 0) / 3) / gh, z = 1 / (.28 + .72 * t), e = tex((x + (s % 3) / 3 - W / 2) * z * a, (1.1 - z) * b); q[0] += e[0]; q[1] += e[1]; q[2] += e[2]; }
      const p = (y * W + x) * 4, f = (1 - y / gh) ** 2 * (out ? .22 : .5), col = mix([q[0] / 9, q[1] / 9, q[2] / 9], out ? [150, 176, 170] : [34, 28, 38], theme === 'volcano' ? f * .3 : f); d[p] = col[0]; d[p + 1] = col[1]; d[p + 2] = col[2]; d[p + 3] = 255; if (y > gh * .3 && Math.abs(x - W / 2) < 100) { sum[0] += col[0]; sum[1] += col[1]; sum[2] += col[2]; n++; }
    }
    g.putImageData(I, 0, HOR); if (far) g.drawImage(far, 0, 0); if (theme === 'forest') for (let x = -8; x < W + 14; x += 17 + R() * 16) bush(g, x, HOR + 3 + R() * 2, 9 + R() * 5, R, GREEN); if (!out) { box(g, 0, HOR, W, 1, '#1a161e'); box(g, 0, HOR + 1, W, 2, mix([0, 0, 0], [sum[0] / n, sum[1] / n, sum[2] / n], .45)); }
    const tone = sum.map(v => v / n); if (o.dark) { g.save(); g.globalCompositeOperation = 'multiply'; g.fillStyle = out ? '#6478b4' : '#9a90a8'; g.fillRect(0, theme === 'forest' ? HOR - 14 : 0, W, H); g.restore(); }
    return { c: quant(c, 60, 9), tone: o.dark ? tone.map((v, i) => v * [.55, .62, .82][i]) : tone };
  });
  // แท่นวงรีใต้เท้า สีเดียวกับพื้นของฉาก
  const disc = (tone, rx, ry) => {
    const th = Math.max(3, Math.round(ry * .36)), c = cv(rx * 2 + 1, ry * 2 + 1 + th), g = cx(c), s = (y) => Math.round(rx * Math.sqrt(Math.max(0, 1 - (y / (ry + .5)) ** 2))), light = mix(tone, [255, 255, 240], .42), top = mix(tone, [255, 250, 225], .22), side = tone.map(v => v * .58), ink = tone.map(v => v * .32);
    for (let y = -ry; y <= ry; y++) for (let t = th; t > 0; t--) box(g, rx - s(y), y + ry + t, s(y) * 2 + 1, 1, t === th ? ink : side);
    for (let y = -ry; y <= ry; y++) { const w = s(y), i = s(y * 1.28) * (Math.abs(y * 1.28) <= ry ? .8 : 0); box(g, rx - w, y + ry, w * 2 + 1, 1, light); if (w > 3) box(g, rx - w + 2, y + ry, w * 2 - 3, 1, y > -ry * .8 ? top : light); if (i) for (let x = -Math.round(i); x <= i; x++) if (hash(x, y) > .55) box(g, rx + x, y + ry, 1, 1, mix(top, tone, .55)); } return c;
  };
  return { W, H, sprite, carve, figure, scene, disc };
})();
