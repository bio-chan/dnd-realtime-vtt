// เครื่องมือของ DM: แจกของ ใส่ผลเอง และผูกเรื่องไว้กับจุดบนแมพ
const Kit = (() => {
  const blank = () => ({ q: '', items: [], gold: '', hp: '', sp: '' }), num = (v) => v === 'full' ? 'full' : +v || 0;
  const giftOf = (s) => ({ items: s.items, gold: num(s.gold), hp: num(s.hp), sp: num(s.sp) });
  const fromGift = (g) => ({ ...blank(), ...(g ? { items: g.items.map(i => ({ ...i })), gold: g.gold || '', hp: g.hp || '', sp: g.sp || '' } : {}) });
  const fillText = (v, u) => v === 'full' ? `${u} เต็ม` : `${v > 0 ? '+' : ''}${v} ${u}`;
  const giftText = (g) => !g ? '' : [...g.items.map(i => i.qty > 1 ? `${i.name} x${i.qty}` : i.name), g.gold && `${g.gold} G`, g.hp && fillText(g.hp, 'HP'), g.sp && fillText(g.sp, 'SP')].filter(Boolean).join(', ');
  const evText = (e) => [e.say && `“${e.say}”`, e.gift && `ได้ ${giftText(e.gift)}`, e.eff && effText(e.eff), e.foes && 'ศัตรูที่ซ่อนอยู่โผล่'].filter(Boolean).join(' แล้ว ') || 'รอให้คุณตัดสิน';
  const pk = (on, go, html) => `<button class="pick ${on ? 'on' : ''}" aria-pressed="${!!on}" data-do="${go}">${html}</button>`;
  const frame = (head, left, right, foot) => `<div class="panel kit"><header>${head}<button class="btn-ic" data-do="kitoff" aria-label="ปิด">${ui('x')}</button></header><div class="cols"><section>${left}</section><section>${right}</section></div><footer>${foot}</footer></div>`;

  // เลือกของจากคลัง หรือพิมพ์ชื่อใหม่ได้เลย แตะซ้ำคือเพิ่มจำนวน
  const grid = (p) => {
    const s = uiGet(p), q = s.q.trim().toLowerCase(), hit = ROOM.shop.filter(i => seek(q, i.name)).slice(0, 30);
    return `${q && !ROOM.shop.some(i => i.name.toLowerCase() === q || TR(i.name).toLowerCase() === q) ? `<button class="kit-tile new" data-do="kitnew:${p}">${ui('plus')}<b>สร้าง “${h(s.q.trim())}”</b></button>` : ''}${hit.map(i => `<button class="kit-tile" data-do="kitadd:${p}/${h(i.id)}">${ic(i.icon || 'swap-bag')}<b>${h(i.name)}</b></button>`).join('')}`;
  };
  const got = (p) => { const s = uiGet(p); return s.items.length ? `<div class="kit-got">${s.items.map((i, n) => `<span class="kit-it">${ic(i.icon || 'swap-bag')}<b>${h(i.name)}</b><button class="btn-ic" data-do="kitq:${p}/${n}/-1" aria-label="ลด">−</button><i>${i.qty}</i><button class="btn-ic" data-do="kitq:${p}/${n}/1" aria-label="เพิ่ม">+</button></span>`).join('')}</div>` : ''; };
  const itemPick = (p) => `${got(p)}${inp(p + '.q', { ph: 'ค้นหาของ หรือพิมพ์ชื่อของใหม่', live: 'kit', max: 60, label: 'ค้นหาของ' })}<div class="kit-grid" id="kit-grid" data-p="${p}" data-scroll="kit">${grid(p)}</div>`;
  LIVE.kit = () => { const el = $('#kit-grid'); if (el) el.innerHTML = grid(el.dataset.p); };
  const fill = (p, t) => field(t, `<div class="row gap8 wrap">${seg(p, [['', 'ไม่'], ['full', 'เต็ม']])}${inp(p, { cls: 'num', ph: 'กี่แต้ม', label: t, max: 5 })}</div>`);
  const extras = (p) => `${field('เงิน', inp(p + '.gold', { cls: 'num', ph: 'กี่ G', label: 'จำนวนเงิน', max: 7 }))}<div class="grid2">${fill(p + '.hp', 'เติม HP')}${fill(p + '.sp', 'เติม SP')}</div>`;
  const empty = (g) => !g.items.length && !num(g.gold) && !num(g.hp) && !num(g.sp);

  // ---------- แจกของ ----------
  const keysOf = () => (UI.gv.keys || ROOM.party.map(p => p.key)).filter(k => ROOM.party.some(p => p.key === k));
  function givePanel() {
    const s = UI.gv ??= { ...blank(), keys: null, text: '', bag: '' }, ks = keysOf(), all = ks.length === ROOM.party.length, one = ks.length === 1 && byId('p:' + ks[0]), inv = one ? one.char.inventory || [] : [], b = inv.find(i => i.uid === s.bag);
    return frame('<b>แจกของ</b>', itemPick('gv'),
      `${field('ให้ใคร', `<div class="row gap8 wrap">${ROOM.party.length > 1 ? pk(all, 'kitall', 'ทุกคน') : ''}${ROOM.party.map(p => pk(!all && ks.includes(p.key), 'kitwho:' + p.key, `${face(p)}${h(p.char.name)}`)).join('')}</div>`)}${extras('gv')}${field('บอกทุกคนว่า', inp('gv.text', { ph: 'เช่น เจอในโพรงไม้ (ไม่ใส่ก็ได้)', max: 200, label: 'ข้อความ' }))}
      ${inv.length ? field(`กระเป๋าของ ${h(one.char.name)}`, `<div class="row gap8 wrap">${inv.map(i => pk(s.bag === i.uid, 'kitbag:' + i.uid, `${ic(i.icon || 'swap-bag')}${h(i.name)}${i.qty > 1 ? ` x${i.qty}` : ''}`)).join('')}</div>${b ? `<div class="kit-mv"><b>ย้าย ${h(b.name)} ให้</b>${ROOM.party.filter(p => p.key !== one.key).map(p => `<button class="btn" data-do="kitmv:${h(p.key)}">${face(p)}${h(p.char.name)}</button>`).join('')}<button class="btn btn-quiet" data-do="kittake">เอาออก</button></div>` : ''}`) : ''}`,
      `<button class="btn" data-do="kitdrop">${ui('hand')}วางไว้บนแมพแทน</button><button class="btn btn-main btn-lg" data-do="kitgive">${ui('gift')}แจกเลย</button>`);
  }

  // ---------- ใส่ผลเองหลังผู้เล่นทำอะไรสักอย่าง ----------
  function outPanel(a) {
    if (UI.out?.id !== a.id) UI.out = { id: a.id, say: '', tell: false, who: 'old', tg: null, x: null, y: null, tab: 'eff', eff: { ...EFF0(), fx: 'fire', ...(a.stage === 'ask' && suggest1(a)?.eff || {}) }, gv: blank() };
    const o = UI.out, spot = o.tg ? nameOf(o.tg) : o.x != null ? 'จุดที่ชี้ไว้' : 'เลือกบนแมพ';
    return frame(`<p><b>ให้เกิดอะไรขึ้น</b> ${h(a.name)}: <q class="pen">${h(a.text)}</q></p>`,
      `${field('เล่าว่า', area('out.say', { rows: 3, max: 600, ph: 'พิมพ์ให้ขึ้นจอทุกคน หรือเว้นไว้แล้วพูดเอง' }))}${tick('out.tell', 'ฉันเล่าเองด้วยการพูด')}
      ${field('ใครโดน', `<div class="row gap8 wrap">${a.targetName ? pk(o.who === 'old', 'outwho:old', h(a.targetName)) : ''}${pk(o.who === 'self' || o.who === 'old' && !a.targetName, 'outwho:self', `${face(byId('p:' + a.key))}${h(a.name)}`)}${pk(o.who === 'pick', 'outwho:pick', ui('target') + h(spot))}</div>`)}`,
      `${seg('out.tab', [['eff', 'ดาเมจหรือสถานะ'], ['gift', 'ได้ของ']], 'big')}${o.tab === 'gift' ? itemPick('out.gv') + extras('out.gv') : effForm('out.eff', { move: true, sp: true })}`,
      `${a.stage === 'ask' ? `<button class="btn" data-do="askas:${h(a.id)}:no">ทำไม่ได้</button><button class="btn" data-do="askas:${h(a.id)}:roll">${ui('dices')}ให้ทอยก่อน</button>` : ''}<button class="btn btn-main btn-lg" data-do="outgo">${ui('sparkles')}ให้เกิดขึ้นเลย</button>`);
  }

  // ---------- จุดบนแมพที่แตะแล้วเกิดเรื่อง ----------
  const E = (o) => ({ ...EFF0(), ...o });
  const IDEAS = [
    ['locked-chest', 'หีบเก่า', 'ได้เงิน 50 G', { say: 'ในหีบมีเงินซ่อนอยู่', gift: { items: [], gold: 50 } }],
    ['potion-ball', 'น้ำยาเรืองแสง', 'HP เต็ม', { say: 'ดื่มแล้วแผลค่อย ๆ หาย', gift: { items: [], hp: 'full' }, gone: true }],
    ['scroll-unfurled', 'กระดาษยับ', 'เล่าเบาะแส', { say: 'บนกระดาษเขียนว่า อย่าไว้ใจคนที่ยิ้มก่อน' }],
    ['small-fire', 'กับดักไฟ', 'เหยียบแล้วโดน 2d6', { say: 'พื้นยุบลง ไฟพุ่งขึ้นมา', on: 'step', eff: { dmg: '2d6', fx: 'fire' } }, true],
    ['sword-spin', 'ศัตรูซุ่ม', 'ตัวที่ซ่อนไว้โผล่มา', { say: 'มีเสียงกิ่งไม้หัก แล้วเงาก็พุ่งออกมา', on: 'step', foes: true }, true],
    ['sparkles', 'รอยขีดบนพื้น', 'รอคุณตัดสิน', { ask: true }, true],
  ];
  const state = (p) => [p.hide ? 'ซ่อนอยู่' : 'ผู้เล่นเห็น', p.ev ? p.ev.used ? 'เกิดไปแล้ว' : p.ev.on === 'step' ? 'เหยียบแล้วเกิด' : 'แตะแล้วเกิด' : p.note ? 'มีโน้ต' : 'ยังไม่ผูกเรื่อง'].join(LANG === 'en' ? ', ' : ' ');
  const spots = () => (ROOM.map.props || []).filter(p => p.ev || p.hide || p.note);
  function spotList() {
    const l = spots(), busy = UI.spPut;
    return `<div class="panel kit"><header><b>จุดซ่อนบนแมพ</b><span class="hint">${busy ? `คลิกบนแมพตรงที่จะวาง ${h(busy)}` : 'แตะแล้วเกิดเรื่อง ไม่แตะก็ไม่มีอะไรเกิด'}</span><button class="btn-ic" data-do="kitoff" aria-label="ปิด">${ui('x')}</button></header><div class="cols"><section>${field('วางจุดใหม่', `<div class="kit-ideas">${IDEAS.map(([i, t, s], n) => `<button class="more-b ${busy === t ? 'on' : ''}" data-do="spotput:${n}">${ic(i)}<span><b>${t}</b><small>${s}</small></span></button>`).join('')}</div>`)}<button class="btn" data-do="spotnew">${ui('plus')}คิดเองตั้งแต่ต้น</button></section>
      <section>${field(l.length ? `ที่วางไว้แล้ว ${l.length} จุด` : 'ที่วางไว้แล้ว', l.length ? `<div class="kit-spots">${l.map(p => `<button class="kit-spot ${p.ev?.used ? 'used' : ''}" data-do="spot:${h(p.id)}">${p.ic ? ic(p.ic) : ui('sparkles')}<span><b>${h(p.tx || 'จุดไม่มีชื่อ')}</b><small>${state(p)}</small></span></button>`).join('')}</div>` : '<p class="hint">ยังไม่มีจุดบนแมพนี้</p>')}</section></div></div>`;
  }
  const edit = (p, e = p?.ev) => ({ id: p?.id || null, tx: p?.tx || '', ic: p?.ic || 'locked-chest', hide: p ? !!p.hide : true, note: p?.note || '', say: e?.say || '', on: e?.on || 'touch', dc: e?.dc || '', ask: !!e?.ask, foes: !!e?.foes, gone: !!e?.gone, used: !!e?.used, eff: E(e?.eff || {}), gv: fromGift(e?.gift), tab: e?.eff ? 'eff' : 'gift' });
  function spotPanel() {
    const s = UI.sp ??= edit(null);
    return frame(`<b>${s.id ? h(s.tx || 'จุดไม่มีชื่อ') : 'จุดใหม่'}</b><button class="btn btn-quiet" data-do="spots">ดูทุกจุด</button>`,
      `<div class="grid2">${field('ชื่อ', inp('sp.tx', { ph: 'เช่น หีบเก่า', max: 60, label: 'ชื่อจุด' }))}${field('ผู้เล่นเห็นไหม', seg('sp.hide', [[false, 'เห็น'], [true, 'ซ่อนไว้']]))}</div>
      ${field('แล้วเล่าว่า', area('sp.say', { rows: 2, max: 600, ph: 'เช่น ฝาหีบเปิดออก ข้างในมีแสงสีทอง' }))}${field('เกิดเมื่อ', seg('sp.on', [['touch', 'แตะหรือสำรวจ'], ['step', 'เดินเหยียบ']]))}
      ${tick('sp.ask', 'ถามฉันก่อนทุกครั้ง')}${tick('sp.foes', 'ศัตรูที่ซ่อนอยู่โผล่ออกมา')}${tick('sp.gone', 'เกิดแล้วของชิ้นนี้หายไป')}${s.hide && !ROOM.casual ? dcPick('sp.dc') : ''}
      ${field('หน้าตา', `<div class="kit-ics">${THINGS.map(([i, t]) => `<button class="kit-ic ${s.ic === i ? 'on' : ''}" data-set="sp.ic=${i}" aria-label="${t}" title="${t}">${ic(i)}</button>`).join('')}</div>`)}`,
      `${seg('sp.tab', [['gift', 'ได้ของ'], ['eff', 'โดนดาเมจหรือสถานะ']], 'big')}${s.tab === 'gift' ? itemPick('sp.gv') + extras('sp.gv') : effForm('sp.eff')}`,
      s.id ? `<button class="btn btn-quiet" data-do="spotdel">${ui('trash')}ลบ</button><button class="btn" data-do="spotgo">${s.used ? 'ตั้งใหม่ให้เกิดได้อีก' : 'ให้เกิดเลย'}</button><button class="btn btn-main btn-lg" data-do="spotsave">บันทึก</button>` : `<button class="btn btn-main btn-lg" data-do="spotsave">${ui('target')}เลือกที่วางบนแมพ</button>`);
  }
  const evOf = (s) => { const e = cleanE(s.eff), has = e.dmg || e.heal || e.status || e.push || +e.sp; return { say: s.say.trim(), gift: empty(s.gv) ? null : giftOf(s.gv), eff: has ? e : null, on: s.on, dc: +s.dc || 0, ask: !!s.ask, foes: !!s.foes, gone: !!s.gone, used: !!s.used }; };
  const open = (k) => { UI.panel = k; draw(true); }, put = (name, go) => { UI.spPut = name; BattleMap.setMode({ k: 'pick', async go(_, x, y) { UI.spPut = ''; BattleMap.setMode(null); await go(x, y); } }); draw(true); };

  const cut = (a) => a.split('/');
  Object.assign(DO, {
    kitoff() { UI.spPut = ''; if (BattleMap.mode) BattleMap.setMode(null); open(null); },
    kitadd(a) { const [p, id] = cut(a), s = uiGet(p), old = s.items.find(i => i.shopId === id), it = ROOM.shop.find(i => i.id === id); if (old) old.qty++; else if (it) s.items.push({ shopId: id, name: it.name, icon: it.icon, qty: 1 }); draw(true); },
    kitnew(p) { const s = uiGet(p), n = s.q.trim(); if (n) s.items.push({ name: n, icon: 'swap-bag', type: 'misc', qty: 1 }); s.q = ''; draw(true); },
    kitq(a) { const [p, n, d] = cut(a), s = uiGet(p), it = s.items[+n]; if (it && (it.qty += +d) < 1) s.items.splice(+n, 1); draw(true); },
    kitall() { UI.gv.keys = null; UI.gv.bag = ''; draw(true); },
    kitwho(k) { const l = UI.gv.keys; UI.gv.bag = ''; UI.gv.keys = !l ? [k] : l.includes(k) ? l.length > 1 ? l.filter(x => x !== k) : null : [...l, k]; draw(true); },
    kitbag(u) { UI.gv.bag = UI.gv.bag === u ? '' : u; draw(true); },
    async kitmv(to) { if (await act('MOVE_ITEM', { from: keysOf()[0], to, uid: UI.gv.bag, qty: 1 }, 'ย้ายของแล้ว')) { UI.gv.bag = ''; draw(true); } },
    async kittake() { if (await act('TAKE_ITEM', { key: keysOf()[0], uid: UI.gv.bag, qty: 1 }, 'เอาออกแล้ว')) { UI.gv.bag = ''; draw(true); } },
    async kitgive() { const s = UI.gv, ks = keysOf(); if (empty(s)) return toast('เลือกของ เงิน หรือเติม HP ก่อน', 'bad'); if (await act('HAND', { keys: ks, ...giftOf(s), text: s.text.trim() }, `แจกให้ ${ks.length === ROOM.party.length ? 'ทุกคน' : ks.map(k => nameOf('p:' + k)).join(', ')} แล้ว`)) { UI.gv = { ...blank(), keys: s.keys, text: '', bag: '' }; draw(true); } },
    kitdrop() { const s = UI.gv; UI.sp = { ...edit(null), tx: s.items[0]?.name || (num(s.gold) ? 'ถุงเงิน' : ''), ic: num(s.gold) && !s.items.length ? 'two-coins' : 'locked-chest', hide: false, gone: true, say: s.text, gv: { ...blank(), items: s.items, gold: s.gold, hp: s.hp, sp: s.sp } }; UI.gv = null; open('spot'); },

    outp(id) { open('out:' + id); },
    outwho(w) { const o = UI.out; o.who = w; if (w !== 'pick') return draw(true); toast('คลิกตัวละครหรือพื้นบนแมพ'); BattleMap.setMode({ k: 'pick', size: +o.eff.size || 0, go(id, x, y) { Object.assign(o, id ? { tg: id, x: null, y: null } : { tg: null, x, y }); BattleMap.setMode(null); draw(true); } }); draw(true); },
    async outgo() {
      const o = UI.out, a = ROOM.asks.find(x => x.id === o.id); if (!a) return open(null); const ev = evOf({ ...o, on: 'touch' });
      if (!ev.say && !o.tell && !ev.gift && !ev.eff) return toast('เล่า ใส่ผล หรือให้ของอย่างน้อยหนึ่งอย่าง', 'bad');
      const at = o.who === 'pick' ? o.tg ? { target: o.tg } : o.x != null ? { x: o.x, y: o.y } : null : o.who === 'self' || !a.targetName ? { target: 'p:' + a.key } : {}; if (!at) return toast('เลือกบนแมพก่อนว่าใครโดน', 'bad');
      if (await act('OUTCOME', { id: o.id, say: ev.say, tell: o.tell, eff: ev.eff, gift: ev.gift, ...at })) { UI.out = null; open(null); }
    },
    plan(id) { act('RULE', { id, verdict: 'yes', plan: true }).then(r => { if (r) open(null); }); },

    spots() { open('spots'); }, give() { if (UI.panel === 'give') return DO.kitoff(); const m = BattleMap.selected; UI.gv ??= { ...blank(), keys: m?.startsWith('p:') ? [m.slice(2)] : null, text: '', bag: '' }; open('give'); },
    spot(id) { const p = (ROOM.map.props || []).find(q => q.id === id); if (!p) return; UI.sp = edit(p); BattleMap.touch = null; BattleMap.center?.(p.x, p.y); if (UI.mode !== 'play') DO.mode?.('play'); open('spot'); },
    spotnew() { UI.sp = edit(null); open('spot'); },
    spotput(n) { const [i, tx, , ev, hide] = IDEAS[+n]; if (UI.spPut === tx) return DO.kitoff(); put(tx, async (x, y) => { const e = { ...ev, eff: ev.eff ? E(ev.eff) : null }; if (await act('MAP_PROP', { ...SC(), x, y, s: 1, c: 0, ic: i, tx, hide: !!hide, ev: e }, `วาง ${tx} แล้ว`)) open('spots'); }); },
    async spotsave() {
      const s = UI.sp, d = { ...SC(), tx: s.tx.trim(), ic: s.ic, hide: !!s.hide, note: s.note, ev: evOf(s) };
      if (s.id) { if (await act('MAP_PROP', { id: s.id, ...d }, 'บันทึกจุดแล้ว')) open('spots'); return; }
      put(d.tx || 'จุดใหม่', async (x, y) => { if (await act('MAP_PROP', { ...d, x, y, s: 1, c: 0 }, 'วางจุดแล้ว')) { UI.sp = null; open('spots'); } });
    },
    async spotgo(id) { const i = id || UI.sp?.id, used = (ROOM.map.props || []).find(p => p.id === i)?.ev?.used; if (await act('SPOT', { id: i }, used ? 'ตั้งใหม่แล้ว' : 'เกิดขึ้นแล้ว')) { BattleMap.touch = null; if (UI.panel === 'spot') UI.panel = 'spots'; draw(true); } },
    async spotdel() { if (await act('MAP_PROP_DEL', { ...SC(), id: UI.sp.id }, 'ลบจุดแล้ว')) { UI.sp = null; open('spots'); } },
    async search() { const r = await act('SEARCH'); if (r) { const l = r.found || []; toast(l.length ? `เจอ ${l.join(', ')}` : 'ไม่เจออะไรแถวนี้', l.length ? 'good' : ''); } },
  });
  const has = (e) => !!(e.say || e.gift || e.eff || e.foes);
  return { givePanel, outPanel, spotPanel, spotList, evText, giftText, has, pk, frame, itemPick, giftOf, fromGift, blank };
})();
