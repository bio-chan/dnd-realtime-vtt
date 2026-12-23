// คณิตของรูปที่ผู้ใช้อัป: หาเส้นตารางในรูปแมพ และตัดพื้นหลังเรียบออกจากรูปตัวละคร ไม่มี DOM จึงเทสต์ใน Node ได้
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Picture = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const MAX = 60;       // จำนวนช่องสูงสุดต่อด้านของแมพ

  // ---------------------------------------------------------------- หาเส้นตาราง
  // เส้นตารางคือเส้นบางที่ยาวตลอดรูปและห่างเท่ากัน รวมความเป็นเส้นของทุกคอลัมน์แล้วหาระยะซ้ำที่เด่นที่สุด
  function profile(g, w, h, vertical) {
    const n = vertical ? w : h, m = vertical ? h : w, out = new Float64Array(n), at = vertical ? (a, b) => g[b * w + a] : (a, b) => g[a * w + b];
    for (let a = 1; a < n - 1; a++) { let s = 0; for (let b = 0; b < m; b++) s += Math.min(40, Math.abs(2 * at(a, b) - at(a - 1, b) - at(a + 1, b))); out[a] = s / m; }
    const R = 6, flat = new Float64Array(n); let sq = 0;                 // ตัดความสว่างพื้นหลังออก เหลือเฉพาะยอดแหลม
    for (let a = 1; a < n - 1; a++) { let s = 0, c = 0; for (let k = Math.max(1, a - R); k <= Math.min(n - 2, a + R); k++) { s += out[k]; c++; } flat[a] = Math.max(0, out[a] - s / c); sq += flat[a] ** 2; }
    const sd = Math.sqrt(sq / n) || 1; for (let a = 0; a < n; a++) flat[a] = Math.min(4, flat[a] / sd); return flat;
  }
  function period(p, min, max) {
    const n = p.length, peak = (x) => { const i = Math.round(x); return Math.max(p[i - 1] || 0, p[i] || 0, p[i + 1] || 0); }; let mean = 0; for (let i = 0; i < n; i++) mean += peak(i); mean /= n;
    let best = { score: 0, size: 0, off: 0 };
    for (let s = min; s <= max; s += .25) for (let o = 0; o < s; o += 1) { let sum = 0, c = 0; for (let x = o; x < n; x += s) { sum += peak(x); c++; } if (c < 4) continue; const score = (sum / c - mean) * Math.sqrt(c); if (score > best.score) best = { score, size: s, off: o }; }
    if (!best.size) return best;
    for (const step of [.05, .01]) { const b = { ...best }; for (let s = b.size - step * 6; s <= b.size + step * 6; s += step) for (let o = b.off - 1.5; o <= b.off + 1.5; o += .25) { let sum = 0, c = 0; for (let x = o; x < n; x += s) { if (x < 0) continue; const i = Math.floor(x), f = x - i; sum += (p[i] || 0) * (1 - f) + (p[i + 1] || 0) * f + .5 * peak(x); c++; } const score = sum / Math.max(1, c); if (score > (best.fine || 0)) best = { ...best, fine: score, size: s, off: o }; } }
    best.off = ((best.off % best.size) + best.size) % best.size; return best;
  }
  // gray: ความสว่าง 0-255 ต่อพิกเซล -> { size, ox, oy } เป็นพิกเซล หรือ null ถ้าไม่เจอชัด ๆ
  function detectGrid(gray, w, h) {
    const min = Math.max(9, Math.max(w, h) / MAX), max = Math.min(w, h) / 4; if (max <= min) return null;
    const x = period(profile(gray, w, h, true), min, max), y = period(profile(gray, w, h, false), min, max); if (!x.size || !y.size) return null;
    const near = Math.abs(x.size - y.size) / Math.max(x.size, y.size); if (near > .03 || Math.min(x.score, y.score) < 5) return null;
    const size = (x.size * w + y.size * h) / (w + h); return { size, ox: x.off, oy: y.off, score: Math.min(x.score, y.score) };
  }
  // รูปที่ไม่มีเส้นตารางแต่มีกำแพงเป็นเส้นตรง: เลื่อนและย่อตารางให้กำแพงตกบนเส้นพอดี size = ขนาดช่องที่คนใช้กะไว้คร่าว ๆ
  function alignGrid(gray, w, h, size) {
    const k = 10 / size, W = Math.round(w * k), H = Math.round(h * k); if (W < 40 || H < 40 || k > 1) return null; const g = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0, c = 0; for (let b = Math.floor(y / k); b < (y + 1) / k && b < h; b++) for (let a = Math.floor(x / k); a < (x + 1) / k && a < w; a++) { s += gray[b * w + a]; c++; } g[y * W + x] = s / (c || 1); }
    const px = profile(g, W, H, true), py = profile(g, W, H, false), val = (p, x) => { const i = Math.floor(x), f = x - i; return (p[i] || 0) * (1 - f) + (p[i + 1] || 0) * f; };
    const comb = (p, s) => { let best = [-1, 0]; for (let o = 0; o < s; o += .25) { let v = 0, c = 0; for (let x = o; x < p.length - 1; x += s) { v += val(p, x); c++; } v /= Math.sqrt(c); if (v > best[0]) best = [v, o]; } return best; };
    let top = null, all = 0, n = 0; for (let s = 7.6; s <= 13; s += .02) { const a = comb(px, s), b = comb(py, s), v = a[0] + b[0]; all += v; n++; if (!top || v > top.v) top = { v, s, ox: a[1], oy: b[1] }; }
    // แมพส่วนใหญ่มีจำนวนช่องลงตัวและเริ่มที่มุมรูป ถ้าแบบลงตัวได้คะแนนใกล้กันให้เลือกแบบลงตัว
    const peak = (p, x) => Math.max(val(p, x - .6), val(p, x), val(p, x + .6)), line = (p, s) => { let v = 0, c = 0; for (let x = s - .5; x < p.length - 1; x += s) { v += peak(p, x); c++; } return v / Math.sqrt(c || 1); }; let fit = null; for (let n = Math.ceil(w / (size * 1.3)); n <= w / (size * .76); n++) { const s0 = w / n, m = h / s0; if (Math.abs(m - Math.round(m)) > .05) continue; const v = line(px, s0 * k) + line(py, s0 * k); if (!fit || v > fit.v) fit = { v, s0 }; }
    if (fit && fit.v > top.v * .8) return { size: fit.s0, ox: 0, oy: 0, score: fit.v / (all / n) };
    return { size: top.s / k, ox: (top.ox + .5) / k, oy: (top.oy + .5) / k, score: top.v / (all / n) };
  }
  // อ่านรูปแมพครั้งเดียวจบ: มีเส้นตารางก็ใช้เส้นนั้น ไม่มีก็จัดตามแนวกำแพง
  // แมพส่วนใหญ่มีช่องลงตัวพอดีทั้งใบ ถ้าใกล้มากก็ปัดให้ลงตัว เส้นจะได้ไม่เพี้ยนสะสมที่ขอบไกล
  function whole(g, w, h) { const n = w / g.size, m = h / g.size, r = Math.round(n), off = (v) => { const k = ((v % g.size) + g.size) % g.size; return Math.min(k, g.size - k) / g.size; }; return Math.abs(n - r) < Math.max(.26, n * .012) && Math.abs(h / (w / r) - Math.round(m)) < .1 && off(g.ox) < .16 && off(g.oy) < .16 ? { ...g, size: w / r, ox: 0, oy: 0 } : g; }
  function readGrid(d, w, h) {
    const g = new Float32Array(w * h); for (let i = 0; i < g.length; i++) g[i] = d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11;
    const hit = detectGrid(g, w, h); if (hit) return whole({ ...hit, how: 'auto' }, w, h);
    // ช่องครึ่งเดียวก็ตรงเส้นเหมือนกัน เลือกช่องใหญ่ไว้ก่อน
    const all = [18, 27, 41].map(n => alignGrid(g, w, h, Math.max(w, h) / n)).filter(Boolean).sort((a, b) => b.score - a.score); let best = all[0]; const twice = best && all.find(r => Math.abs(r.size / best.size - 2) < .06 && r.score > best.score * .82); if (twice) best = twice; return best && all[0].score > 1.48 ? whole({ ...best, how: 'walls' }, w, h) : null;
  }
  // ขนาดช่องและจุดเริ่มเป็นพิกเซลของรูป -> ขนาดแมพเป็นช่อง และตำแหน่งรูปบนแมพ
  function fitGrid(iw, ih, size, ox = 0, oy = 0) {
    size = Math.max(size, iw / MAX, ih / MAX); const side = (len, o) => { o = ((o % size) + size) % size; if (size - o < size * .02) o = 0; const start = o > size * .35 ? o - size : o; return { start, n: Math.max(4, Math.min(MAX, Math.ceil((len - start) / size - .15))) }; };
    const X = side(iw, ox), Y = side(ih, oy), r = (v) => Math.round(v * 1000) / 1000 + 0; return { w: X.n, h: Y.n, bgFit: { x: r(-X.start / size), y: r(-Y.start / size), w: r(iw / size), h: r(ih / size) } };
  }

  // ---------------------------------------------------------------- กำแพงแบบภาพวาด
  // แมพที่คนวาดหรือ AI เจน มักวาดกำแพงเป็นเส้นหนาสีดำความหนาเท่ากันทั้งรูป และไม่ตรงกับเส้นตาราง
  // หาเส้นหนาจากพิกเซลก่อน แล้วค่อยดูดเข้าหาเส้นตารางหรือช่องที่ใกล้ที่สุด ช่องว่างในแนวกำแพงดูจากสีว่าเป็นหน้าต่าง ประตู หรือทางเดิน
  function inkWalls(d, iw, ih, f) {
    const W = f.w, H = f.h, N = W * H, S = iw / f.bgFit.w, X0 = -f.bgFit.x * S, Y0 = -f.bgFit.y * S, med = (l) => l.sort((a, b) => a - b)[l.length >> 1] ?? 0, far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    const ink = new Uint8Array(iw * ih); for (let i = 0; i < ink.length; i++) { const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2], hi = Math.max(r, g, b); if (hi < 66 && hi - Math.min(r, g, b) < 24) ink[i] = 1; }
    // ความยาวของแนวสีดำที่ผ่านจุดนั้น ทั้งแนวนอนและแนวตั้ง
    const runs = (a, b, at) => { const o = new Uint16Array(ink.length); for (let j = 0; j < b; j++) for (let i = 0; i < a;) { if (!ink[at(i, j)]) { i++; continue; } let e = i; while (e < a && ink[at(e, j)]) e++; for (let k = i; k < e; k++) o[at(k, j)] = e - i; i = e; } return o; };
    const flat = (x, y) => y * iw + x, tall = (y, x) => y * iw + x, RH = runs(iw, ih, flat), RV = runs(ih, iw, tall), thick = [];
    for (let i = 0; i < ink.length; i++) if (ink[i] && Math.max(RH[i], RV[i]) >= S * 1.1) { const t = Math.min(RH[i], RV[i]); if (t >= S * .15 && t >= 4) thick.push(t); }
    if (thick.length < S * S * 3) return null; const t = med(thick); if (t > S * .85 || thick.filter(v => v < t * .6 || v > t * 1.6).length > thick.length * .35) return null;
    // เส้นกำแพงหนึ่งแนว: c = กลางเส้น a ถึง b = ช่วงยาว ปลายไหนชนกำแพงอีกแนว (มุม) จำไว้
    const strokes = (len, wide, at, across, along) => {
      const open = [], done = []; for (let j = 0; j < len; j++) { for (let i = 0; i < wide;) { const p = at(j, i); if (!ink[p] || along[p] < t * 1.8 || across[p] > t * 1.6 || across[p] < t * .5) { i++; continue; } let e = i; while (e < wide && ink[at(j, e)]) e++; const c = (i + e - 1) / 2, q = open.find(o => o.b >= j - 3 && Math.abs(o.c - c) < t * .35); if (q) { q.b = j; q.n++; q.c += (c - q.c) / Math.min(q.n, 30); } else open.push({ c, a: j, b: j, n: 1 }); i = e; } for (let k = open.length; k--;) if (open[k].b < j - 3) done.push(...open.splice(k, 1)); }
      const dark = (j, i) => j >= 0 && i >= 0 && j < len && i < wide && ink[at(Math.round(j), Math.round(i))]; const far2 = (j, i, k) => { while (dark(j + k, i)) j += k; return j; }; return done.concat(open).filter(o => o.b - o.a >= t * .7).map(o => ({ ...o, ja: dark(o.a - t * .5, o.c), jb: dark(o.b + t * .5, o.c), ea: far2(o.a, o.c, -1), eb: far2(o.b, o.c, 1) }));
    };
    const V = strokes(ih, iw, (y, x) => y * iw + x, RH, RV), Hz = strokes(iw, ih, (x, y) => y * iw + x, RV, RH);
    // ช่องว่างระหว่างกำแพงแนวเดียวกัน: หน้าต่างนับเป็นกำแพง ประตูไม้นับเป็นประตู นอกนั้นเป็นทางผ่าน
    const tone = (list, vert, c, a, b, off) => { const l = [[], [], []]; for (let i = 0; i < 9; i++) for (let k = 0; k < 5; k++) { const j = a + (b - a) * (.2 + .6 * i / 8), n = c + off + (k - 2) / 2 * t * .3, x = Math.round(vert ? n : j), y = Math.round(vert ? j : n); if (x >= 0 && y >= 0 && x < iw && y < ih) for (let q = 0; q < 3; q++) l[q].push(d[(y * iw + x) * 4 + q]); } return l.map(med); };
    const pane = (c, a, b, vert, s1, s2) => { let on = 0, n = 0; for (let j = a + 1; j < b; j++) { const x = Math.round(vert ? c : j), y = Math.round(vert ? j : c), i = y * iw + x, m = [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]; n++; if (ink[i] || Math.max(...m) < 80 || (Math.max(...m) - Math.min(...m) < 32 && m[0] - m[2] < 26 && Math.min(far(m, s1), far(m, s2)) > 15)) on++; } return n && on > n * .7; };
    const doors = [], link = (list, vert) => { list.sort((p, q) => p.a - q.a); const o = []; for (const p of list) { const q = o.filter(r => Math.abs(r.c - p.c) < t * .45 && r.b < p.a && p.ea - r.eb < S * 3.2 && r.eb < p.a).sort((x, y) => y.b - x.b)[0]; if (!q) { o.push(p); continue; }
      const a = q.eb, b = p.ea, m = tone(list, vert, (q.c + p.c) / 2, a, b, 0), s1 = tone(list, vert, (q.c + p.c) / 2, a, b, -t * .5 - S * .4), s2 = tone(list, vert, (q.c + p.c) / 2, a, b, t * .5 + S * .4), glass = pane((q.c + p.c) / 2, a, b, vert, s1, s2), wood = m[0] - m[2] > 26 && m[0] > m[1] && Math.min(far(m, s1), far(m, s2)) > 15 && b - a > t * .7;
      if (glass || b - a < t * .7) { q.b = p.b; q.jb = p.jb; q.eb = p.eb; } else { q.b = a; p.a = b; q.jb = p.ja = false; if (wood) doors.push({ vert, c: (q.c + p.c) / 2, a, b }); o.push(p); } } return o; };
    let A = link(V, true), B = link(Hz, false);
    const jog = (list, vert) => { const o = []; for (const p of list) for (const q of list) { const dc = Math.abs(p.c - q.c), m = (p.b + q.a) / 2; if (p === q || !p.jb || !q.ja || dc < t * .6 || dc > S * 3 || Math.abs(q.a - p.b) > t * 2.2) continue; const [u, v] = [Math.min(p.c, q.c), Math.max(p.c, q.c)]; let n = 0, k = 0; for (let i = u; i <= v; i++, k++) if (ink[vert ? Math.round(m) * iw + Math.round(i) : Math.round(i) * iw + Math.round(m)]) n++; if (n > k * .85) o.push({ c: m, a: u + t / 2, b: v - t / 2, ja: true, jb: true }); } return o; }, ja = jog(A, true), jb = jog(B, false); A = A.concat(jb); B = B.concat(ja);
    // เส้นที่ไม่ได้ต่อเป็นโครงบ้าน (เตา เปียโน เงาใต้โต๊ะ) ไม่ใช่กำแพง
    const all = [...A.map(q => ({ q, vert: true })), ...B.map(q => ({ q, vert: false }))], meet = (p, r) => { if (p.vert === r.vert) return false; const [v, h] = p.vert ? [p.q, r.q] : [r.q, p.q], e = t * 1.2; return v.c >= h.a - e && v.c <= h.b + e && h.c >= v.a - e && h.c <= v.b + e; }, same = (p, r) => p.vert === r.vert && doors.some(g => g.vert === p.vert && Math.abs(g.c - p.q.c) < t && Math.abs(g.c - r.q.c) < t && ((Math.abs(p.q.b - g.a) < 3 && Math.abs(r.q.a - g.b) < 3) || (Math.abs(r.q.b - g.a) < 3 && Math.abs(p.q.a - g.b) < 3))), left = new Set(all), keep = [];
    while (left.size) { const g = [left.values().next().value]; left.delete(g[0]); for (const p of g) for (const r of left) if (meet(p, r) || same(p, r)) { left.delete(r); g.push(r); } if (g.reduce((n, p) => n + p.q.b - p.q.a, 0) > S * 6 && g.length >= 3) keep.push(...g); }
    if (keep.length < 4 || keep.reduce((n, p) => n + p.q.b - p.q.a, 0) < S * 10) return null;
    // ดูดเข้าตาราง: ใกล้เส้นแบ่งช่องเป็นกำแพงบาง อยู่กลางช่องเป็นกำแพงเต็มช่อง
    const limit = Math.max(.2, Math.min(.4, .55 - t / S / 2)), snap = (v, o) => { const u = (v + .5 - o) / S, l = Math.round(u); return Math.abs(u - l) <= limit ? { l } : { k: Math.floor(u) }; }, cells = Array(N).fill('.'), bits = new Uint8Array(N);
    const paint = (vert, c, a, b, ja, jb, v) => { const O = vert ? X0 : Y0, P = vert ? Y0 : X0, w = snap(c, O), n = vert ? H : W, m = vert ? W : H, end = (e, j, tail) => { if (!j) return Math.round((e - P) / S); const q = snap(e + (tail ? t / 2 : -t / 2), P); return q.l ?? q.k + (tail ? 1 : 0); }; let from = end(a, ja, false), to = end(b, jb, true); if (to <= from) { if (v === 1) return; from = Math.floor(((a + b) / 2 - P) / S); to = from + 1; }
      for (let j = Math.max(0, from); j < Math.min(n, to); j++) { if (w.k !== undefined) { if (w.k < 0 || w.k >= m) continue; const i = vert ? j * W + w.k : w.k * W + j; if (v === 1 || cells[i] !== '#' || v === 2) cells[i] = v === 2 ? '+' : '#'; } else if (w.l > 0 && w.l < m) { const i = vert ? j * W + w.l - 1 : (w.l - 1) * W + j, sh = vert ? 0 : 2; bits[i] = (bits[i] & ~(3 << sh)) | v << sh; } } };
    for (const { q, vert } of keep) paint(vert, q.c, q.a, q.b, q.ja, q.jb, 1); const kept = doors.filter(g => keep.some(p => p.vert === g.vert && Math.abs(p.q.c - g.c) < t && (Math.abs(p.q.b - g.a) < 3 || Math.abs(p.q.a - g.b) < 3))); for (const g of kept) paint(g.vert, g.c, g.a, g.b, false, false, 2);
    const thin = [...bits].reduce((n, v) => n + ((v & 3) === 1) + (v >> 2 === 1), 0), solid = cells.filter(c => c === '#').length;
    const wall = (x, y, k) => k ? bits[y * W + x] >> 2 : bits[y * W + x] & 3, seen = new Uint8Array(N); let rooms = 0; for (let i = 0; i < N; i++) { if (seen[i] || cells[i] !== '.') continue; const q = [i]; seen[i] = 1; for (const c of q) { const x = c % W, y = c / W | 0; for (const [u, v, no] of [[x + 1, y, x + 1 >= W || wall(x, y, 0)], [x - 1, y, !x || wall(x - 1, y, 0)], [x, y + 1, y + 1 >= H || wall(x, y, 1)], [x, y - 1, !y || wall(x, y - 1, 1)]]) { const j = v * W + u; if (!no && !seen[j] && cells[j] === '.') { seen[j] = 1; q.push(j); } } } if (q.length > 3) rooms++; }
    return rooms < 2 ? null : { found: true, cells: cells.join(''), walls: thin || bits.some(v => v) ? [...bits].map(v => v.toString(16)).join('') : null, solid, thin, doors: kept.length, rooms, mode: 'ink' };
  }

  // ---------------------------------------------------------------- หากำแพงและประตูจากรูปแมพ
  // กำแพงมีสองแบบ: หนาเต็มช่อง (ดันเจี้ยน พื้นนอกห้องสีเข้ม) และเส้นบางบนรอยต่อช่อง (แปลนบ้าน) หาทั้งสองแบบแล้วเดาประตูจากช่องว่างและสีที่ต่างออกไป
  // d = RGBA, f = ผลของ fitGrid -> { found, cells, walls, solid, thin, doors, rooms }
  // รูปที่ไม่มีเส้นตาราง (คนวาดหรือ AI เจน) ลองแบบเส้นหนาก่อน รูปที่มีเส้นตารางใช้แบบดูตามช่องก่อนเพราะตรงกว่า
  function findWalls(d, iw, ih, f, o = {}) { const ink = o.loose && inkWalls(d, iw, ih, f); if (ink) return ink; const r = tileWalls(d, iw, ih, f, o); return r.found ? r : inkWalls(d, iw, ih, f) || r; }
  function tileWalls(d, iw, ih, f, o = {}) {
    const W = f.w, H = f.h, N = W * H, S = iw / f.bgFit.w, X0 = -f.bgFit.x * S + (o.dx || 0), Y0 = -f.bgFit.y * S + (o.dy || 0), none = { found: false, cells: '.'.repeat(N), walls: null, solid: 0, thin: 0, doors: 0, rooms: 1 };
    const at = (x, y) => { x = Math.round(x); y = Math.round(y); return x < 0 || y < 0 || x >= iw || y >= ih ? -1 : (y * iw + x) * 4; }, lum = (c) => c[0] * .3 + c[1] * .59 + c[2] * .11, far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), med = (l) => l.sort((a, b) => a - b)[l.length >> 1] ?? 0;
    const midc = (x0, y0, x1, y1, n = 7) => { const c = [[], [], []]; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const p = at(x0 + (x1 - x0) * (i + .5) / n, y0 + (y1 - y0) * (j + .5) / n); if (p >= 0) for (let k = 0; k < 3; k++) c[k].push(d[p + k]); } return c[0].length ? c.map(med) : null; };
    const avg = (x0, y0, x1, y1, n = 6) => { const c = [0, 0, 0]; let k = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const p = at(x0 + (x1 - x0) * (i + .5) / n, y0 + (y1 - y0) * (j + .5) / n); if (p >= 0) { c[0] += d[p]; c[1] += d[p + 1]; c[2] += d[p + 2]; k++; } } return k ? c.map(v => v / k) : null; };
    // 1) สีของแต่ละช่อง
    const col = [], L = new Float32Array(N), rough = new Float32Array(N), out = new Uint8Array(N);
    for (let i = 0; i < N; i++) {
      const X = X0 + (i % W) * S, Y = Y0 + (i / W | 0) * S, r = [], g = [], b = [], l = []; for (let j = 0; j < 9; j++) for (let k = 0; k < 9; k++) { const p = at(X + S * (.14 + .09 * k), Y + S * (.14 + .09 * j)); if (p >= 0) { r.push(d[p]); g.push(d[p + 1]); b.push(d[p + 2]); l.push(lum([d[p], d[p + 1], d[p + 2]])); } }
      if (r.length < 25) { out[i] = 1; col.push([0, 0, 0]); continue; } const m = l.reduce((a, v) => a + v, 0) / l.length; rough[i] = Math.sqrt(l.reduce((a, v) => a + (v - m) ** 2, 0) / l.length); col.push([med(r), med(g), med(b)]); L[i] = lum(col[i]);
    }
    // 2) ช่องที่เป็นกำแพงทึบ: กลุ่มสีเข้มที่แยกขาดจากพื้น หรือสีเรียบกลาง ๆ ที่ล้อมนอกห้อง
    const ring = []; for (let i = 0; i < N; i++) { const x = i % W, y = i / W | 0; if (!out[i] && (!x || !y || x === W - 1 || y === H - 1)) ring.push(i); }
    const leafy = (c) => (c[1] > c[0] + 8 && c[1] > c[2] + 8 && lum(c) > 26) || (c[2] > c[0] + 24 && lum(c) > 40), solid = new Uint8Array(N); let mode = '';
    const live = [...L.keys()].filter(i => !out[i]), sorted = live.map(i => L[i]).sort((a, b) => a - b); let best = { v: 0 }; { let s0 = 0; const n = sorted.length, sum = sorted.reduce((a, v) => a + v, 0), mean = sum / n, tot = sorted.reduce((a, v) => a + (v - mean) ** 2, 0) || 1; for (let k = 1; k < n; k++) { s0 += sorted[k - 1]; const a = s0 / k, b = (sum - s0) / (n - k), v = k * (n - k) / n * (b - a) ** 2 / tot; if (v > best.v) best = { v, lo: a, hi: b, cut: (sorted[k - 1] + sorted[k]) / 2, share: k / n }; } }
    const flood = (test, starts) => { const seen = new Uint8Array(N), q = starts.filter(test); for (const i of q) seen[i] = 1; while (q.length) { const i = q.pop(), x = i % W, y = i / W | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const u = x + a, v = y + b, k = v * W + u; if (u >= 0 && v >= 0 && u < W && v < H && !seen[k] && test(k)) { seen[k] = 1; q.push(k); } } } return seen; };
    if (!o.skip && best.v > .62 && best.hi - best.lo > 34 && best.lo < best.hi * .66 && best.share > .08 && best.share < .93) {
      const cut = Math.min(best.cut, (best.lo + best.hi) / 2 + 6), dark = (i) => !out[i] && L[i] < cut, on = flood(dark, ring); const own = live.filter(i => on[i]), n = own.length, base = [0, 1, 2].map(k => med(own.map(i => col[i][k]))), even = own.filter(i => far(col[i], base) < 30).length / (n || 1);
      const total = live.filter(dark).length; if (n > total * .5 && n > N * .06 && even > .8 && !leafy(base)) { mode = 'dark'; for (const i of live) solid[i] = on[i] || (dark(i) && far(col[i], base) < 30) ? 1 : 0; }
    }
    // กำแพงหนาที่ไม่ได้ติดขอบรูป (บ้านกลางสนาม): สีเข้มเรียบเสมอกัน เรียงเป็นแนวแคบ และกั้นพื้นที่ออกเป็นห้องจริง
    if (!mode && !o.skip) {
      const calm = live.filter(i => rough[i] < 20 && !leafy(col[i])).sort((a, b) => L[a] - L[b]), k0 = Math.max(12, Math.round(N * .03)), base = calm.length > 60 ? [0, 1, 2].map(k => med(calm.slice(0, k0).map(i => col[i][k]))) : null, isW = (i) => !out[i] && far(col[i], base) < 26;
      if (base && !leafy(base)) {
        const S2 = new Uint8Array(N); let n = 0, fat = 0; for (const i of live) if (isW(i)) { S2[i] = 1; n++; } const gaps = live.filter(i => !S2[i]).map(i => far(col[i], base)).sort((a, b) => a - b), reach = Math.min(60, Math.max(26, (gaps[gaps.length >> 2] || 60) * .62));
        // แสงในรูปไม่เท่ากัน กำแพงผืนเดียวกันจึงสีเพี้ยนไปทีละนิด ไล่ต่อจากช่องข้าง ๆ ตามแนวเดิม โดยไม่ยอมให้หนาเป็นก้อน
        const block = (i) => { const x = i % W, y = i / W | 0; return [[1, 1], [-1, 1], [1, -1], [-1, -1]].some(([a, b]) => { const u = x + a, v = y + b; return u >= 0 && v >= 0 && u < W && v < H && S2[y * W + u] && S2[v * W + x] && S2[v * W + u]; }); };
        for (let go = n >= 16, t = 0; go && t < 40; t++) { go = false; for (const i of live) { if (S2[i] || rough[i] > 26 || far(col[i], base) > reach || leafy(col[i])) continue; const x = i % W, y = i / W | 0, on = (a, b) => { const u = x + a, v = y + b; return u >= 0 && v >= 0 && u < W && v < H && S2[v * W + u]; }, like = (a, b, k) => far(col[i], col[(y + b) * W + x + a]) < k; const ok = [[1, 0], [0, 1]].some(([a, b]) => (on(a, b) && on(-a, -b) && (like(a, b, 30) || like(-a, -b, 30))) || [[a, b], [-a, -b]].some(([p, q]) => on(p, q) && on(2 * p, 2 * q) && on(3 * p, 3 * q) && like(p, q, 18))); if (!ok || block(i)) continue; S2[i] = 1; n++; go = true; } }
        for (let i = 0; i < N; i++) { const x = i % W, y = i / W | 0; if (S2[i] && [[1, 1], [-1, 1], [1, -1], [-1, -1]].some(([a, b]) => { const u = x + a, v = y + b; return u >= 0 && v >= 0 && u < W && v < H && S2[y * W + u] && S2[v * W + x] && S2[v * W + u]; })) fat++; }
        // ช่องว่างสั้น ๆ กลางแนวกำแพงที่สีต่างจากพื้นทั้งสองข้าง ก็คือกำแพงที่แสงตกพอดี
        const has = (x, y) => x >= 0 && y >= 0 && x < W && y < H && S2[y * W + x], run = (x, y, a, b) => { let k = 0; while (has(x + a * (k + 1), y + b * (k + 1))) k++; return k; };
        for (const i of live) { if (S2[i] || rough[i] > 26 || leafy(col[i]) || far(col[i], base) > reach * 1.7) continue; const x = i % W, y = i / W | 0; for (const [a, b] of [[1, 0], [0, 1]]) { let p = 1, q = 1; while (p < 4 && !has(x + a * p, y + b * p)) p++; while (q < 4 && !has(x - a * q, y - b * q)) q++; if (p > 3 || q > 3 || p + q > 4 || run(x + a * p, y + b * p, a, b) < 1 || run(x - a * q, y - b * q, -a, -b) < 1) continue; const s1 = (y + a) * W + x + b, s2 = (y - a) * W + x - b; if (y + a < H && x + b < W && y - a >= 0 && x - b >= 0 && !S2[s1] && !S2[s2] && far(col[i], col[s1]) > 16 && far(col[i], col[s2]) > 16) { S2[i] = 1; n++; break; } } }
        // กำแพงจริงเรียงเป็นเส้นยาว และไม่มีรูเล็ก ๆ พรุนอยู่ข้างใน
        let long = 0, pits = 0; for (let i = 0; i < N; i++) { const x = i % W, y = i / W | 0; if (S2[i]) { if (Math.max(run(x, y, 1, 0) + run(x, y, -1, 0), run(x, y, 0, 1) + run(x, y, 0, -1)) >= 3) long++; } else if ([[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => has(x + a, y + b)).length >= 3) pits++; }
        if (n >= 24 && n < N * .45 && fat < n * .15 && long > n * .85 && pits <= 3) {
          const gate = (i) => { const x = i % W, y = i / W | 0; return (x && x < W - 1 && S2[i - 1] && S2[i + 1]) || (y && y < H - 1 && S2[i - W] && S2[i + W]); }, seen = new Uint8Array(N); let parts = 0; for (let i = 0; i < N; i++) { if (seen[i] || S2[i] || gate(i)) continue; const q = [i]; seen[i] = 1; for (let k = 0; k < q.length; k++) { const x = q[k] % W, y = q[k] / W | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = x + a, v = y + b, j = v * W + u; if (u >= 0 && v >= 0 && u < W && v < H && !seen[j] && !S2[j] && !gate(j)) { seen[j] = 1; q.push(j); } } } if (q.length >= 4) parts++; }
          if (parts >= 2) { mode = 'dark'; solid.set(S2); }
        }
      }
    }
    if (!mode && !o.skip) {
      const c0 = [0, 1, 2].map(k => med(ring.map(i => col[i][k]))), flat = (i) => !out[i] && far(col[i], c0) < 24 && rough[i] < 7.5, share = ring.filter(flat).length / Math.max(1, ring.length);
      if (share > .7 && !leafy(c0) && c0[0] >= c0[2] - 14) { const on = flood(flat, ring), n = on.reduce((a, v) => a + v, 0); if (n > N * .06 && n < N * .9) { mode = 'flat'; solid.set(on); } }
    }
    for (let i = 0; i < N; i++) if (out[i] && mode) solid[i] = 1;
    if (mode === 'dark') { const seen = new Uint8Array(N); for (let i = 0; i < N; i++) { if (!solid[i] || seen[i]) continue; const comp = [i]; seen[i] = 1; for (let q = 0; q < comp.length; q++) { const x = comp[q] % W, y = comp[q] / W | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = x + a, v = y + b, k = v * W + u; if (u >= 0 && v >= 0 && u < W && v < H && solid[k] && !seen[k]) { seen[k] = 1; comp.push(k); } } } if (comp.length < 3 && !comp.some(k => { const x = k % W, y = k / W | 0; return !x || !y || x === W - 1 || y === H - 1; })) for (const k of comp) solid[k] = 0; } }
    // 3) เส้นบางบนรอยต่อ: ไล่ดูแถบรอบเส้นตารางว่ามีสีที่ไม่เหมือนพื้นทั้งสองฝั่งต่อเนื่องตลอดช่องไหม
    const B = o.loose ? .42 : .22, edges = [], ek = new Map(), T = 14, stepS = Math.max(1, S / 36);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (const s of ['r', 'b']) {
      const u = s === 'r' ? x + 1 : x, v = s === 'b' ? y + 1 : y; if (u >= W || v >= H) continue; const a = y * W + x, b = v * W + u; if (out[a] || out[b] || (mode === 'dark' && (solid[a] || solid[b]))) continue;
      const vert = s === 'r', cx = X0 + (vert ? x + 1 : x) * S, cy = Y0 + (vert ? y : y + 1) * S, q = (t, n) => vert ? at(cx + n * S, cy + t * S) : at(cx + t * S, cy + n * S), in0 = B + .05, in1 = Math.min(.5, B + .26);
      const A = vert ? midc(cx - in1 * S, cy + .1 * S, cx - in0 * S, cy + .9 * S) : midc(cx + .1 * S, cy - in1 * S, cx + .9 * S, cy - in0 * S), Z = vert ? midc(cx + in0 * S, cy + .1 * S, cx + in1 * S, cy + .9 * S) : midc(cx + .1 * S, cy + in0 * S, cx + .9 * S, cy + in1 * S); if (!A || !Z) continue;
      const off = (p) => Math.min(Math.hypot(d[p] - A[0], d[p + 1] - A[1], d[p + 2] - A[2]), Math.hypot(d[p] - Z[0], d[p + 1] - Z[1], d[p + 2] - Z[2]));
      const nz = []; for (let t = 0; t < 10; t++) for (const n of [-in1, -(in0 + in1) / 2, -in0, in0, (in0 + in1) / 2, in1]) { const p = q(.1 + .08 * t, n); if (p >= 0) nz.push(off(p)); } const noise = Math.min(26, med(nz) * 2 + 4);
      const sums = [], mid = [0, 0, 0], prof = new Map(), core = [], cw = Math.max(1, S * .045); let w0 = 0; for (let t = 0; t < T; t++) { let e = 0; const cc = [0, 0, 0]; let cn = 0; for (let n = -B * S; n <= B * S; n += stepS) { const p = q(.08 + .84 * (t + .5) / T, n / S); if (p < 0) continue; if (Math.abs(n) <= cw) { cn++; for (let k = 0; k < 3; k++) cc[k] += d[p + k]; } const v = off(p) - noise, pk = Math.round(n / stepS); prof.set(pk, (prof.get(pk) || 0) + Math.max(0, v)); if (v > 0) { e += v * stepS / S; w0 += v; for (let k = 0; k < 3; k++) mid[k] += d[p + k] * v; } } sums.push(e); if (cn) core.push(cc.map(v => v / cn)); }
      sums.sort((a, b) => a - b);
      // กำแพงต้องอยู่กลางเส้นพอดี ถ้าสีเข้มเบ้ไปข้างเดียวคือชั้นวางหรือตู้ที่ชิดเส้น
      let heart = 0, hn = 0, peak = 0; for (const [k, v] of prof) { if (v > peak) peak = v; if (Math.abs(k * stepS) <= cw) { heart += v; hn++; } } let cg = 0, cs = 0; for (const [k, v] of prof) if (v > peak * .35) { cg += k * stepS * v; cs += v; } const lean = !o.loose && heart / (hn || 1) < peak * .45 ? .2 : 1;
      const e = { x, y, s, a, b, e: sums[Math.floor(T * .28)] * lean, top: sums[Math.floor(T * .6)] * lean, c: mid.map(v => v / (w0 || 1)), core, A, Z, raw: sums[Math.floor(T * .28)], cg: cg / (cs || 1), v: 0 }; edges.push(e); ek.set(x + ',' + y + s, e);
    }
    // เส้นกำแพงเบ้จากเส้นตารางไปทางเดียวกันทั้งรูป = ตารางคลาดเล็กน้อย ขยับแล้วดูใหม่หนึ่งรอบ
    if (o.dx === undefined) { const top = edges.map(e => e.raw).sort((a, b) => b - a)[Math.floor(edges.length * .08)] || 0, mv = (s) => { const l = edges.filter(e => e.s === s && e.raw >= Math.max(4, top)).map(e => e.cg); return l.length > 5 ? med(l) : 0; }, dx = mv('r'), dy = mv('b'); if (Math.max(Math.abs(dx), Math.abs(dy)) > S * .025) return tileWalls(d, iw, ih, f, { ...o, dx, dy }); }
    const get = (x, y, s) => ek.get(x + ',' + y + s), isSolid = (x, y) => x >= 0 && y >= 0 && x < W && y < H && solid[y * W + x];
    let thin = 0, doors = 0; const E = edges.map(e => e.e).sort((a, b) => a - b), cells = [...solid].map(v => v ? '#' : '.');
    if (E.length > 20) {
      const mdn = E[E.length >> 1], qa = E[Math.floor(E.length * .7)], qb = E[Math.floor(E.length * .945)], th = Math.max(3, mdn * 1.7, Math.sqrt((qa + 1) * qb)) * (mode === 'dark' ? 1.6 : 1);
      // จุดปลายของเส้น: มุมตาราง (vx,vy)
      const ends = (e) => e.s === 'r' ? [[e.x + 1, e.y], [e.x + 1, e.y + 1]] : [[e.x, e.y + 1], [e.x + 1, e.y + 1]], round = ([vx, vy]) => [get(vx - 1, vy - 1, 'r'), get(vx - 1, vy, 'r'), get(vx - 1, vy - 1, 'b'), get(vx, vy - 1, 'b')].filter(Boolean), rock = ([vx, vy]) => isSolid(vx - 1, vy - 1) || isSolid(vx, vy - 1) || isSolid(vx - 1, vy) || isSolid(vx, vy);
      for (const e of edges) if (e.e > th) e.v = 1;
      // เส้นที่อ่อนกว่าเกณฑ์นิดหน่อยแต่ต่อระหว่างกำแพงสองข้างพอดี นับด้วย
      for (let k = 0; k < 5; k++) for (const e of edges) if (!e.v && e.e > th * .45 && e.e > mdn * 1.2 && ends(e).every(p => rock(p) || round(p).some(q => q !== e && q.v))) e.v = 1;
      // เส้นโดด ๆ ที่ไม่ต่อกับอะไรคือเฟอร์นิเจอร์ ไม่ใช่กำแพง
      const seen = new Set(); for (const e of edges) { if (!e.v || seen.has(e)) continue; const comp = [e]; seen.add(e); let touch = 0; for (let i = 0; i < comp.length; i++) for (const p of ends(comp[i])) { if (rock(p)) touch++; for (const q of round(p)) if (q.v && !seen.has(q)) { seen.add(q); comp.push(q); } } if (comp.length < (mode === 'dark' ? 6 : 4) && !(touch >= 2 && comp.length >= 1 && ends(e).every(rock)) && !(touch && comp.length >= 2)) for (const q of comp) q.v = 0; else for (const q of comp) q.n = comp.length; }
      // ปลายกำแพงสองข้างที่หันหน้าเข้าหากันห่างไม่เกิน 3 ช่อง และตรงกลางมีรอยจาง ๆ ตลอด = กำแพงเดียวกัน
      // รู้สีกำแพงแล้ว ดูซ้ำอีกรอบ: เส้นที่จางแต่สีตรงกับกำแพงและต่อจากกำแพงเดิมนับเพิ่ม เส้นที่สีไม่ใช่กำแพงและไม่เด่นตัดออก
      { const sure = edges.filter(e => e.v && e.e > th * 1.15), w1 = [0, 1, 2].map(k => med(sure.map(e => med(e.core.map(c => c[k]))))), R = Math.max(20, Math.min(34, med(sure.map(e => med(e.core.map(c => far(c, w1))))) * 2.4)), like = (e) => e.core.filter(c => far(c, w1) < R).length / (e.core.length || 1);
        if (sure.length >= 6 && !o.loose && mode !== 'dark') { for (const e of edges) if (e.v && e.e < th * 1.7 && like(e) < .2) e.v = 0; const seem = edges.filter(e => !e.v && like(e) > .78 && (() => { const c = [0, 1, 2].map(k => med(e.core.map(q => q[k]))); return Math.min(far(c, e.A), far(c, e.Z)) > 9; })()); if (seem.length < sure.length * .5) for (let k = 0; k < 12; k++) for (const e of seem) if (!e.v && ends(e).some(p => rock(p) || round(p).some(q => q !== e && q.v))) e.v = 1; } }
      const tied = (p, e) => rock(p) || round(p).some(q => q !== e && q.v), free = (e, p) => e.v && !tied(p, e), next = (e, k) => e.s === 'r' ? get(e.x, e.y + k, 'r') : get(e.x + k, e.y, 'b');
      for (const e of edges.filter(q => q.v)) { const p = ends(e)[1]; if (!free(e, p)) continue; const run = []; for (let k = 1; k <= 3; k++) { const q = next(e, k); if (!q || q.v) break; run.push(q); if (tied(ends(q)[1], q)) { if (run.every(r => r.e > th * .2 || r.top > th * .3)) for (const r of run) r.v = 1; break; } } }
      // ปลายลอยสั้น ๆ ที่งอกจากกำแพง (ตู้ ชั้นวาง) ตัดทิ้ง ยกเว้นปลายที่มีกำแพงอีกฝั่งรออยู่ในแนวเดียวกัน = ช่องทางเดิน
      const faces = (e, p) => { const dir = p === ends(e)[1] || String(p) === String(ends(e)[1]) ? 1 : -1; for (let k = 1; k <= 2; k++) { const q = next(e, k * dir); if (!q) return false; if (tied(ends(q)[dir > 0 ? 1 : 0], q)) return true; } return false; };
      for (let k = 0; k < 2; k++) for (const e of edges.filter(q => q.v)) { const loose = ends(e).filter(p => !tied(p, e)); if (loose.length && !loose.every(p => faces(e, p) && e.e > th)) e.v = 0; }
      const on = edges.filter(e => e.v), tone = (e) => e.tone ??= [0, 1, 2].map(k => med(e.core.map(c => c[k]))), wc = [0, 1, 2].map(k => med(on.map(e => tone(e)[k]))), spread = med(on.map(e => far(tone(e), wc))), near = (e) => e.core.filter(c => far(c, wc) < Math.max(24, spread * 2.2)).length / (e.core.length || 1);
      const line = (e) => e.s === 'r' ? [get(e.x, e.y - 1, 'r'), get(e.x, e.y + 1, 'r')] : [get(e.x - 1, e.y, 'b'), get(e.x + 1, e.y, 'b')], held = (p, e) => rock(p) || round(p).some(q => q !== e && q.v === 1);
      const odd = new Set(on.filter(e => far(tone(e), wc) > Math.max(32, spread * 2.8) && near(e) < .3 && tone(e)[2] < tone(e)[0] + 12)); for (const e of odd) { const [a, b] = line(e); if (ends(e).every(p => held(p, e)) && [a, b].some(q => q?.v && !odd.has(q)) && [a, b].filter(q => q && odd.has(q)).length < 2) e.v = 2; }
      // ช่องว่างในแนวกำแพง: มีสีประตูจาง ๆ = ประตู ไม่มีอะไรเลย = ทางผ่าน
      for (const e of edges) { if (e.v) continue; const [a, b] = line(e); if (a?.v === 1 && b?.v === 1 && e.top > th * .4) e.v = near(e) > .5 ? 1 : 2; }
    }
    if (mode === 'flat') { let all = 0, lined = 0; for (const e of edges) if (solid[e.a] !== solid[e.b]) { all++; if (e.v) lined++; } if (lined > all * .4 || edges.filter(e => e.v).length >= 20) { mode = ''; solid.fill(0); cells.fill('.'); } else for (const e of edges) if (solid[e.a] || solid[e.b]) e.v = 0; }
    // 4) ประตูในกำแพงหนา: ช่องแคบที่มีกำแพงประกบสองข้าง และมีสีไม่เหมือนพื้นรอบ ๆ
    if (mode === 'dark') for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x, h1 = isSolid(x - 1, y) && isSolid(x + 1, y), v1 = isSolid(x, y - 1) && isSolid(x, y + 1); if (h1 === v1) continue; const [p1, p2] = h1 ? [i - W, i + W] : [i - 1, i + 1]; if (solid[p1] || solid[p2] || cells[p1] === '+' || cells[p2] === '+') continue;
      const X = X0 + x * S, Y = Y0 + y * S, mid = h1 ? avg(X + S * .15, Y + S * .4, X + S * .85, Y + S * .6) : avg(X + S * .4, Y + S * .15, X + S * .6, Y + S * .85), f1 = col[p1], f2 = col[p2]; if (!mid) continue; const gap = Math.min(far(mid, f1), far(mid, f2)), hue = (c) => [c[0] - lum(c), c[2] - lum(c)], turn = Math.min(...[f1, f2].map(c => Math.hypot(hue(mid)[0] - hue(c)[0], hue(mid)[1] - hue(c)[1])));
      if (solid[i] ? far(col[i], wallTone()) > 34 : gap > 26 && turn > 12) cells[i] = '+';
    }
    function wallTone() { if (wallTone.c) return wallTone.c; const l = []; for (let i = 0; i < N; i++) if (solid[i]) l.push(col[i]); return wallTone.c = [0, 1, 2].map(k => med(l.map(c => c[k]))); }
    let walls = null; const bits = new Uint8Array(N); for (const e of edges) if (e.v) { bits[e.a] |= e.s === 'r' ? e.v : e.v << 2; if (e.v === 1) thin++; else doors++; } if (thin) walls = [...bits].map(v => v.toString(16)).join(''); doors += cells.filter(c => c === '+').length;
    const nSolid = solid.reduce((a, v) => a + v, 0), sure = thin >= 8 || (mode && nSolid > N * .06); if (!sure) return none;
    // พื้นห้องสีเข้มเหมือนนอกบ้านจะดูเป็นหินทึบไปหมด ถ้ามีเส้นกำแพงชัด ๆ วิ่งอยู่ข้างใน "หิน" แปลว่าที่จริงเป็นพื้น
    if (mode === 'dark' && nSolid > N * .3) { const r = tileWalls(d, iw, ih, f, { ...o, dx: o.dx || 0, dy: o.dy || 0, skip: true }); if (r.walls) { let inner = 0; for (let i = 0; i < N; i++) { const v = parseInt(r.walls[i], 16); if (!solid[i]) continue; if (v & 3 && solid[i + 1]) inner++; if (v >> 2 && solid[i + W]) inner++; } if (inner > Math.max(24, r.thin * .4)) return r; } }
    // 5) นับห้อง
    const cs = cells.join(''), seen = new Uint8Array(N); let rooms = 0; const wall = (x, y, s) => { const v = bits[y * W + x], k = s === 'r' ? v & 3 : v >> 2; return k === 1 || k === 2; };
    for (let i = 0; i < N; i++) { if (seen[i] || cs[i] !== '.') continue; const q = [i]; seen[i] = 1; for (let k = 0; k < q.length; k++) { const x = q[k] % W, y = q[k] / W | 0; for (const [u, v, w] of [[x + 1, y, x + 1 < W && !wall(x, y, 'r')], [x - 1, y, x > 0 && !wall(x - 1, y, 'r')], [x, y + 1, y + 1 < H && !wall(x, y, 'b')], [x, y - 1, y > 0 && !wall(x, y - 1, 'b')]]) { const j = v * W + u; if (w && !seen[j] && cs[j] === '.') { seen[j] = 1; q.push(j); } } } if (q.length > 2) rooms++; }
    // เส้นที่ไม่ได้กั้นอะไรออกจากกันเลยไม่ใช่กำแพง (ขอบป่า แม่น้ำ ถนน) บอกว่าไม่เจอดีกว่าเดามั่ว
    if (mode !== 'dark' && mode !== 'flat') {
      const v0 = (x, y, s) => x >= 0 && y >= 0 && x < W && y < H ? (s === 'r' ? bits[y * W + x] & 3 : bits[y * W + x] >> 2) : 0, shut = (x, y, s) => { if (v0(x, y, s)) return true; for (const [a, b] of [[1, 1], [1, 2], [2, 1]]) if (s === 'r' ? v0(x, y - a, s) && v0(x, y + b, s) : v0(x - a, y, s) && v0(x + b, y, s)) return true; return false; }, mark = new Uint8Array(N); let parts = 0;
      for (let i = 0; i < N; i++) { if (mark[i]) continue; const q = [i]; mark[i] = 1; for (let k = 0; k < q.length; k++) { const x = q[k] % W, y = q[k] / W | 0; for (const [u, v, w] of [[x + 1, y, x + 1 < W && !shut(x, y, 'r')], [x - 1, y, x > 0 && !shut(x - 1, y, 'r')], [x, y + 1, y + 1 < H && !shut(x, y, 'b')], [x, y - 1, y > 0 && !shut(x, y - 1, 'b')]]) { const j = v * W + u; if (w && !mark[j]) { mark[j] = 1; q.push(j); } } } if (q.length >= 5) parts++; } if (parts < 2) return none;
    }
    return { found: true, cells: cs, walls, solid: nSolid, thin, doors, rooms, mode };
  }

  // ---------------------------------------------------------------- ลบพื้นหลัง
  const hasAlpha = (d) => { let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] < 200) n++; return n > d.length / 4 * .02; };
  function edge(d, w, h) {      // สีหลักของขอบรูป และสัดส่วนขอบที่เป็นสีนั้น
    const px = []; for (let x = 0; x < w; x++) px.push(x, (h - 1) * w + x); for (let y = 1; y < h - 1; y++) px.push(y * w, y * w + w - 1);
    const bins = new Map(); for (const p of px) { const i = p * 4, k = (d[i] >> 4) << 8 | (d[i + 1] >> 4) << 4 | d[i + 2] >> 4, b = bins.get(k) || [0, 0, 0, 0]; b[0]++; b[1] += d[i]; b[2] += d[i + 1]; b[3] += d[i + 2]; bins.set(k, b); }
    const top = [...bins.values()].sort((a, b) => b[0] - a[0])[0], c = [top[1] / top[0], top[2] / top[0], top[3] / top[0]]; let near = 0, same = 0; for (const p of px) { const i = p * 4, g = Math.hypot(d[i] - c[0], d[i + 1] - c[1], d[i + 2] - c[2]); if (g < 48) near++; if (g < 22) same++; }
    return { c, px, plain: near / px.length, same: same / px.length };
  }
  const isPlain = (d, w, h) => { const e = edge(d, w, h); return e.plain > .8 && e.same > .66; };      // รูปวิวที่โทนสีใกล้กันทั้งภาพไม่นับว่าพื้นหลังเรียบ
  // ไล่ลบจากขอบเข้ามา จึงไม่กินสีเดียวกันที่อยู่กลางตัว แก้ d ตรง ๆ แล้วคืนกรอบของส่วนที่เหลือ
  function cutout(d, w, h, tol = 42) {
    const { c, px } = edge(d, w, h), gone = new Uint8Array(w * h), stack = [], dist = (i) => Math.hypot(d[i] - c[0], d[i + 1] - c[1], d[i + 2] - c[2]);
    const tryAt = (p) => { if (!gone[p] && (d[p * 4 + 3] < 20 || dist(p * 4) <= tol)) { gone[p] = 1; stack.push(p); } }; for (const p of px) tryAt(p);
    while (stack.length) { const p = stack.pop(), x = p % w; if (x) tryAt(p - 1); if (x < w - 1) tryAt(p + 1); if (p >= w) tryAt(p - w); if (p < w * (h - 1)) tryAt(p + w); }
    for (let p = 0; p < w * h; p++) {
      if (gone[p]) { d[p * 4 + 3] = 0; continue; }
      const x = p % w, touch = (x && gone[p - 1]) + (x < w - 1 && gone[p + 1]) + (p >= w && gone[p - w]) + (p < w * (h - 1) && gone[p + w]);      // ขอบนุ่ม ไม่เป็นรอยหยัก
      if (touch) d[p * 4 + 3] = Math.min(d[p * 4 + 3], Math.round(255 * Math.max(.25, Math.min(1, (dist(p * 4) - tol * .5) / (tol * 1.5)))));
    }
    return bounds(d, w, h);
  }
  function bounds(d, w, h) {
    let x0 = w, y0 = h, x1 = -1, y1 = -1; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }
  return { MAX, inkWalls, detectGrid, alignGrid, readGrid, fitGrid, findWalls, hasAlpha, isPlain, cutout, bounds };
});
