/* ประกอบทั้งภาพ: พื้น > ของแบนบนพื้น > กำแพงบาง > ของตั้ง > ต้นไม้ > แสง > ผิวสีน้ำ */
window.Scene = (() => {
  const { S, INK, hash, vn, fbm } = Ground, p = Props, TAU = Math.PI * 2;
  const HOUSE = { house: ['#2d2927', '#4b4542', '#a89c88'], stone: ['#6f695d', '#a39b88', '#c2b9a3'], log: ['#5c3c24', '#8c6038', '#b98852'], mud: ['#a07c50', '#c9a670', '#e0c594'], ruin: ['#77715f', '#a8a08a', '#c4bba2'], dark: ['#2b2730', '#47414e', '#6d6478'] };
  function walls(g, m, at) {
    const st = HOUSE[m.look.house || 'house'], is = (x, y) => '#+X/'.includes(at(x, y)) && x >= 0 && y >= 0 && x < m.w && y < m.h, list = [], a = S * .27, b = S * .73;
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (at(x, y) === '#') { const X = x * S, Y = y * S, r = [[a, a, b - a, b - a]]; if (is(x + 1, y)) r.push([a, a, S - a, b - a]); if (is(x - 1, y)) r.push([0, a, b, b - a]); if (is(x, y + 1)) r.push([a, a, b - a, S - a]); if (is(x, y - 1)) r.push([a, 0, b - a, b]); if (is(x + 1, y) && is(x, y + 1) && is(x + 1, y + 1)) r.push([a, a, S - a, S - a]); if (is(x - 1, y) && is(x, y + 1) && is(x - 1, y + 1)) r.push([0, a, b, S - a]); if (is(x + 1, y) && is(x, y - 1) && is(x + 1, y - 1)) r.push([a, 0, S - a, b]); if (is(x - 1, y) && is(x, y - 1) && is(x - 1, y - 1)) r.push([0, 0, b, b]); for (const [i, j, w, h] of r) list.push([X + i, Y + j, w, h]); }
    const all = (z) => { g.beginPath(); for (const [x, y, w, h] of list) g.rect(x - z, y - z, w + z * 2, h + z * 2); g.fill(); };
    g.save(); g.shadowColor = 'rgba(14,9,6,.6)'; g.shadowBlur = 11; g.shadowOffsetX = 4; g.shadowOffsetY = 7; g.fillStyle = INK; all(2.6); g.restore(); g.fillStyle = INK; all(2.6); g.fillStyle = st[1]; all(0); g.fillStyle = INK; all(-3.6); g.fillStyle = st[0]; all(-5);
    // ผิวกำแพง: ก้อนอิฐ ไม้ซุง หรือรอยแตก
    g.save(); g.beginPath(); for (const [x, y, w, h] of list) g.rect(x, y, w, h); g.clip(); const kind = m.look.house || 'house';
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (at(x, y) === '#') { const X = x * S, Y = y * S, hz = is(x - 1, y) || is(x + 1, y); p.use(g, 1 + x * 91 + y * 977); if (kind === 'log') { for (let i = 0; i < 3; i++) hz ? p.bar(X, Y + a + 3 + i * 7, S, 1.4, 'rgba(20,12,8,.6)') : p.bar(X + a + 3 + i * 7, Y, 1.4, S, 'rgba(20,12,8,.6)'); } else for (let i = 0; i < 2; i++) { const z = i * 24 + p.rn(8); g.globalAlpha = kind === 'house' || kind === 'dark' ? .5 : .75; hz ? p.bar(X + z, Y + a, 1.6, b - a, INK) : p.bar(X + a, Y + z, b - a, 1.6, INK); g.globalAlpha = 1; if (kind !== 'house' && kind !== 'dark') { g.globalAlpha = .22; p.bar(X + p.rn(S), Y + p.rn(S), 9, 6, st[2]); g.globalAlpha = 1; } } }
    g.restore();
    // หน้าต่าง: กำแพงตรงที่ข้างหนึ่งเป็นในบ้าน อีกข้างเป็นกลางแจ้ง
    const inn = (x, y) => '_'.includes(m.kn(x, y) === 'wood' || m.kn(x, y) === 'dwood' || m.kn(x, y) === 'lwood' || m.look.inside?.includes(m.kn(x, y)) ? '_' : '!');
    if (m.look.window !== false) for (let y = 1; y < m.h - 1; y++) for (let x = 1; x < m.w - 1; x++) { if (at(x, y) !== '#') continue; const hz = at(x - 1, y) === '#' && at(x + 1, y) === '#' && at(x, y - 1) !== '#' && at(x, y + 1) !== '#', vt = at(x, y - 1) === '#' && at(x, y + 1) === '#' && at(x - 1, y) !== '#' && at(x + 1, y) !== '#'; if (hz ? inn(x, y - 1) === inn(x, y + 1) : vt ? inn(x - 1, y) === inn(x + 1, y) : true) continue; if ((hz ? x : y) % 3 !== 1) continue; g.save(); g.translate(x * S + S / 2, y * S + S / 2); if (vt) g.rotate(Math.PI / 2); p.use(g, 5); p.shape(p.box(-13, -10.5, 26, 21, 1), '#c3bba6', { sh: 0, lw: 1.8 }); p.shape(p.box(-10, -5, 20, 10, 1), '#8fb4c0', { sh: 0, lw: 1.5 }); p.line([[0, -5], [0, 5]], INK, 1.6); p.line([[-7, 2], [-3, -3]], '#e9f4f4', 1.6); g.restore(); }
  }
  function litter(g, m, at) { // ของกระจุกกระจิกบนพื้น ให้ไม่โล่ง
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
      const c = at(x, y), k = m.kn(x, y), X = x * S, Y = y * S, n = hash(x, y, 601); if (c === '#') continue; p.use(g, 3 + x * 131 + y * 7919); const R = p.rn, q = (z) => z + R(S - z * 2);
      const green = { grass: '#7b8b3a', dark: '#5f7a3a', swamp: '#7a8040' }[k];
      if (green) { for (let i = 0; i < 3; i++) p.tuft(X + q(4), Y + q(6), green, 4, 8); if (n > .9) for (let i = 0; i < 4; i++) p.flower(X + q(8), Y + q(8), undefined, 2); if (n < .07) p.rock(X + q(12), Y + q(12), R(4, 8), R(3, 6)); }
      else if (k === 'dirt' || k === 'mud') { if (n < .3) for (let i = 0; i < 3; i++) p.rock(X + q(8), Y + q(8), R(1.6, 3.6), R(1.4, 3), k === 'mud' ? '#7a6a52' : '#a89676'); if (n > .93) p.tuft(X + q(8), Y + q(12), '#7b8b3a', 5, 9); }
      else if (k === 'sand') { if (n < .1) p.rock(X + q(8), Y + q(8), R(2, 5), R(2, 4), '#b0946a'); if (n > .97) p.tuft(X + q(8), Y + q(12), '#a59a56', 5, 10); }
      else if (k === 'snow') { if (n > .9) p.tuft(X + q(8), Y + q(12), '#9a9478', 4, 8); if (n < .1) p.rock(X + q(10), Y + q(10), R(3, 6), R(2, 5), '#9fa6aa'); }
      else if (k === 'cave' || k === 'ash') { if (n < .34) for (let i = 0; i < 3; i++) p.rock(X + q(8), Y + q(8), R(2, 5), R(2, 4), k === 'ash' ? '#6a5c5a' : '#97836a'); if (k === 'ash' && n > .94) { p.glow(X + S / 2, Y + S / 2, 26, '#ff7a2c', .4); p.line([[X + q(6), Y + 8], [X + q(10), Y + 24], [X + q(6), Y + 40]], '#ff9a3c', 2.2); } }
      else if (/slab|marble|cobble/.test(k)) { const old = m.look.old ?? .08; if (n < old) { let a = X + q(10), b = Y + 8; const l = [[a, b]]; for (let i = 0; i < 3; i++) { a += R(-9, 9); b += R(7, 13); l.push([a, b]); } p.line(l, 'rgba(30,22,18,.6)', 1.8); } if (n > 1 - old * .8 && m.look.moss !== false) { g.globalAlpha = .5; for (let i = 0; i < 9; i++) p.dot(X + q(10), Y + q(10), R(2, 5), p.col('#74883e', R(.8, 1.2))); g.globalAlpha = 1; p.tuft(X + q(10), Y + q(14), '#74883e', 4, 7); } }
      if (c === '"') for (let i = 0; i < 15; i++) p.tuft(X + q(2), Y + R(12, S + 4), k === 'snow' ? '#a7a288' : k === 'sand' ? '#a89c50' : k === 'swamp' ? '#87904a' : '#87993f', 5, R(13, 20));
      if (c === ':') { const o = m.look.rock || (k === 'cave' ? '#94806a' : k === 'ash' ? '#6e605e' : k === 'sand' || k === 'sslab' ? '#c0a070' : '#96907e'); const L = []; for (let i = 0; i < 4 + R(6); i++) L.push([X + R(-2, S + 2), Y + R(-2, S + 2), R(3, 8) * (n > .6 ? 1.6 : 1)]); L.sort((a, b) => a[1] - b[1]); for (const [a, b, r] of L) p.rock(a, b, r, r * .78, p.col(o, R(.86, 1.12)).match(/\d+/g).slice(0, 3).map(Number)); }
      if (c === '~' && n > .82 && !m.look.nolily && (k === 'shallow' || k === 'bog')) p.put(g, 'lily', x, y, 1, 1);
    }
  }
  function fire(g, m, x, y) { const X = x * S + S / 2, Y = y * S + S / 2, k = m.kn(x, y), out = !Ground.HARD.has(k) && !/cave|cobble/.test(k); p.use(g, 9 + x * 31 + y * 57); p.glow(X, Y, S * 2.6, '#ffb45a', .3); if (out) { for (let i = 0; i < 9; i++) { const t = i / 9 * TAU; p.rock(X + Math.cos(t) * 18, Y + Math.sin(t) * 17, 6.4, 5.4, '#8a8475'); } p.dot(X, Y, 13, '#2a1a13'); for (let i = 0; i < 3; i++) { g.save(); g.translate(X, Y); g.rotate(i * 1.05 + .3); p.wood(-13, -3, 26, 6, '#6b4527', { sh: 0, n: 1, lw: 1.4 }); g.restore(); } } else { p.shape(p.ell(X, Y, 17), '#4b4744', {}); p.shape(p.ell(X, Y, 13), '#231916', { sh: 0, lw: 1.6 }); for (let i = 0; i < 8; i++) p.dot(X + p.rn(-8, 8), Y + p.rn(-8, 8), 2.8, p.pick(['#e8702a', '#c2421c', '#f0a040'])); } p.flame(X, Y, 8); }

  // place = { w, h, rows, look, art: [[ชื่อ, x, y, w, h, หมุน, สี]] }
  function render(place, cv) {
    const m = { look: {}, ...place }; cv.width = m.w * S; cv.height = m.h * S; const g = cv.getContext('2d', { willReadFrequently: true }), L = m.look;
    const { known, at } = Ground.paint(m, g); m.kn = known; const art = m.art || [], flat = art.filter(a => !p.P[a[0]][1]), up = art.filter(a => p.P[a[0]][1]);
    const put = (a) => p.put(g, a[0], a[1], a[2], a[3] || 1, a[4] || 1, a[5], a[6]); const over = new Set(['web', 'chains', 'vines', 'banner', 'spirits', 'beamlight', 'ember']);
    litter(g, m, at); for (const a of flat) if (!over.has(a[0])) put(a);
    if (L.thin) walls(g, m, at);
    const cover = new Set(); for (const [, x, y, w = 1, h = 1] of up) for (let j = Math.ceil(y - .45); j + 1 <= y + h + .45; j++) for (let i = Math.ceil(x - .45); i + 1 <= x + w + .45; i++) cover.add(i + ',' + j); for (const a of flat) if (a[0] === 'stairs' || a[0] === 'ladder' || a[0] === 'cavemouth' || a[0] === 'trapdoor' || a[0] === 'hatch') for (let j = 0; j < (a[4] || 1); j++) for (let i = 0; i < (a[3] || 1); i++) cover.add((a[1] + i) + ',' + (a[2] + j));
    // ช่องที่ผังบอกว่ามีของแต่ไม่ได้ระบุชิ้น: เลือกให้ตามพื้น
    const auto = []; for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) { const c = at(x, y); if (cover.has(x + ',' + y)) continue; if (c === 'O') auto.push([L.pillar || 'pillar', x, y, 1, 1, 0, L.pillarColor]); if (c === '>') auto.push([L.exit || 'stairs', x, y, 1, 1]); if (c === 'o') { const k = known(x, y); auto.push([/cave|ash/.test(k) ? 'rock' : Ground.HARD.has(k) ? (hash(x, y, 5) > .5 ? 'crate' : 'barrel') : 'rock', x, y, 1, 1, 0, k === 'cave' ? '#94806a' : k === 'ash' ? '#6e605e' : undefined]); } }
    for (const a of [...up, ...auto].sort((a, b) => a[2] + (a[4] || 1) - b[2] - (b[4] || 1))) put(a);
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (at(x, y) === '*' && !cover.has(x + ',' + y)) fire(g, m, x, y);
    const trees = []; for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (at(x, y) === 'T' && !(m.trees || []).some(t => Math.hypot(t[1] - x - .5, t[2] - y - .5) < t[3] * .92)) { const n = hash(x, y, 5); trees.push([x * S + S / 2 + (n - .5) * 12, y * S + S / 2 + (hash(x, y, 6) - .5) * 12, S * (.72 + hash(x, y, 7) * .3), (L.tree || ['oak'])[Math.floor(hash(x, y, 8) * (L.tree || ['oak']).length)]]); }
    for (const t of (m.trees || [])) trees.push([t[1] * S, t[2] * S, t[3] * S, t[0]]); trees.sort((a, b) => a[1] - b[1]); for (const t of trees) p.tree(g, t[3], t[0], t[1], t[2]);
    for (const a of flat) if (over.has(a[0])) put(a); Ground.finish(g, cv.width, cv.height, L.tint); return cv;
  }
  return { render };
})();
