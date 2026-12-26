// DM จัดการผู้เล่นทีละคน: ค่าพลัง สกิล สถานะ ของ และผู้ช่วย กดแล้วเปลี่ยนทันที ย้อนได้ทุกอย่าง
const Manage = (() => {
  const TABS = [['sheet', 'แผ่นตัวละคร'], ['hp', 'เลือดและค่าพลัง'], ['skill', 'สกิล'], ['cond', 'สถานะ'], ['item', 'ของ'], ['pet', 'ผู้ช่วย']];
  const ITEM = () => ({ name: '', type: 'misc', n: '', desc: '', icon: 'swap-bag' }), TYPES = [['misc', 'ของทั่วไป'], ['weapon', 'อาวุธ'], ['armor', 'เกราะ'], ['shield', 'โล่'], ['consumable', 'กินหรือใช้']];
  const NUM = { weapon: ['ดาเมจ', 'เช่น 1d8'], armor: ['AC เพิ่ม', 'เช่น 2'], shield: ['AC เพิ่ม', 'เช่น 2'], consumable: ['ฟื้น HP', 'เช่น 2d4+2'] };
  const M = () => UI.mg ??= { key: '', tab: 'sheet', q: '', iq: '', pq: '', st: '', rounds: 0, card: null, it: null };
  const hero = () => ROOM.party.find(p => p.key === M().key) || ROOM.party[0];
  const go = (t, d, ok) => act(t, { key: hero().key, ...d }, ok);
  const step = (k, n) => `<button class="btn" data-do="mgadd:${k}/${n}">${n > 0 ? '+' : '−'}${Math.abs(n)}</button>`;
  // ค่าหนึ่งบรรทัด: ลด พิมพ์ตัวเลขตรง ๆ เพิ่ม
  const row = (k, name, v, max, down, up, end = '') => `<div class="mg-row"><b>${name}</b><span class="mg-num">${down.map(n => step(k, n)).join('')}<input class="num" type="number" id="mg-${k}" data-mg="${k}" value="${v}" aria-label="${name}">${max === '' ? '' : `<i>/ ${max}</i>`}${up.map(n => step(k, n)).join('')}</span>${end}</div>`;

  // แผ่นตัวละครแบบ D&D: ซ้ายคือคนนี้ทั้งแผ่น ขวาคือทั้งทีมเทียบกัน แล้วตามด้วยท่าและของของคนนี้
  function sheetTab(p) {
    const c = p.char, can = Spells.allOf(c, ROOM.spells).filter(s => !(c.off || []).includes(s.id) && ((s.lvl || 1) <= c.level || (c.early || []).includes(s.id))), bag = c.inventory || [];
    const line = (name, x, end) => `<tr>${name}<td>${x.hp}/${x.maxHp}</td><td>${x.ac}</td>${end}</tr>`, pals = ROOM.monsters.filter(m => !m.down && (m.owner || m.ally && ROOM.combat.active && ROOM.combat.order.some(o => o.type !== 'player' && o.id === m.id)));
    const team = ROOM.party.map(x => { const k = x.char; return line(`<th><button class="link" data-do="mgwho:${h(x.key)}">${h(k.name)}</button></th>`, k, `<td>${k.level}</td><td>${fmt(Rules.initBonus(k, k.level))}</td><td>${10 + Rules.skillBonus(k, 'perception', k.level).n}</td>`); }).join('');
    return [heroBoard(c, { full: true, key: p.key }), `<h3>ทั้งทีม</h3><table class="mg-team"><thead><tr><th>ชื่อ</th><th>HP</th><th>AC</th><th>เลเวล</th><th>เริ่มสู้</th><th>สังเกต</th></tr></thead><tbody>${team}${pals.map(m => line(`<th>${h(m.name)}</th>`, m, `<td></td><td>${fmt(m.initMod || 0)}</td><td></td>`)).join('')}</tbody></table>
      <h3>ท่าที่ใช้ได้ตอนนี้ ${can.length} ท่า</h3><ul class="rows">${can.map(s => `<li>${ic(s.icon)}<div><b>${h(s.n)}</b><small>${h(cardMeta(s))}${s.cost ? `, ${s.cost} SP` : ''}</small></div></li>`).join('')}</ul>
      <h3>ในกระเป๋า ${bag.length} อย่าง</h3><p>${bag.map(i => h(i.name) + (i.qty > 1 ? ` x${i.qty}` : '')).join(', ') || 'ยังไม่มีของ'}</p>`];
  }
  function hpTab(p) {
    const c = p.char, full = (k) => `<button class="btn" data-do="mgfull:${k}">เต็ม</button>`;
    return [`${row('hp', 'HP', c.hp, c.maxHp, [-5, -1], [1, 5], full('hp'))}${row('sp', 'SP', c.sp, c.maxSp, [-5, -1], [1, 5], full('sp'))}${row('thp', 'HP ชั่วคราว', c.thp || 0, '', [-5], [5])}
      <div class="row gap8 wrap">${c.hp > 0 ? `<button class="btn btn-bad" data-do="mgdown">ให้หมดสติ</button>` : `<button class="btn btn-main" data-do="mgfull:hp">ฟื้นขึ้นมาเต็ม</button><button class="btn" data-act="PLAYER" data-p="${P({ key: p.key, resetDeath: true })}">ล้างผลทอยรอดตาย</button>`}<button class="btn ${c.insp ? 'active' : ''}" data-act="PLAYER" data-p="${P({ key: p.key, insp: !c.insp })}">${ui('sparkles')}แรงบันดาลใจ</button></div>
      ${row('gold', 'เงิน G', c.gold, '', [-50, -10], [10, 50])}`,
    `${row('level', 'เลเวล', c.level, 20, [-1], [1])}${row('xp', 'XP', c.xp || 0, '', [-50], [50, 200])}
      <h3>ค่าพลัง</h3><div class="stat-edit">${[...G.STATS.map(s => [s, s, c.stats[s]]), ['maxHp', 'HP สูงสุด', c.maxHp], ['maxSp', 'SP สูงสุด', c.maxSp], ['ac', 'AC', c.ac]].map(([k, n, v]) => `<label>${n}<input type="number" id="mg-s-${k}" data-mgset="${k}" value="${v}"></label>`).join('')}</div>
      <button class="btn btn-quiet" data-act="KICK" data-ask="เชิญ ${h(c.name)} ออกจากห้อง?" data-p="${P({ key: p.key })}">เชิญออกจากห้อง</button>${p.guest ? `<button class="btn btn-quiet" data-do="backlink:${h(p.key)}">ลิงก์พากลับเข้าห้อง</button>` : ''}`];
  }

  // ---------- สกิล: เห็นครบทุกท่า รวมที่ยังไม่ถึงเลเวลและที่ปิดไว้ ----------
  const from = (c, s) => s.custom ? 'ท่าพิเศษของคนนี้' : (Spells.RACE[c.raceKey] || []).includes(s) ? 'จากเผ่า' : s.path ? 'จากสายที่เลือก' : s.book ? 'จากตำรา' : 'จากอาชีพ';
  const hit = (q, s) => seek(q, s.n, s.en, s.desc);
  function skillRow(p, s) {
    const c = p.char, off = (c.off || []).includes(s.id), early = (c.early || []).includes(s.id), wait = (s.lvl || 1) > c.level && !early, set = (mode, t, cls = '') => `<button class="btn ${cls}" data-act="SKILL_SET" data-p="${P({ key: p.key, id: s.id, mode })}">${t}</button>`;
    return `<li class="${off || wait ? 'dim' : ''}">${ic(s.icon)}<div><b>${h(s.n)}${off ? ' <span class="tag">ห้ามใช้อยู่</span>' : wait ? ` <span class="tag">เลเวล ${s.lvl}</span>` : early ? ' <span class="tag">ปลดล็อกให้แล้ว</span>' : ''}</b><small>${h(cardMeta(s))}${s.cost ? `, ${s.cost} SP` : ''}</small>${s.desc ? `<small>${h(s.desc)}</small>` : ''}</div>
      <span class="mg-do">${s.custom ? `<button class="btn" data-do="mgedit:${h(s.id)}">แก้</button>` : ''}${off ? set('on', 'ให้ใช้ได้', 'btn-main') : wait ? set('early', 'ให้ใช้ได้เลย', 'btn-main') : early ? set('on', 'ล็อกคืน') : set('off', 'ห้ามใช้')}${s.custom ? `<button class="btn-ic" data-act="CARD_DROP" data-ask="เอา ${h(s.n)} ออก?" data-p="${P({ key: p.key, id: s.id })}" aria-label="เอาออก">${ui('trash')}</button>` : ''}</span></li>`;
  }
  function mine(p) {
    const q = M().q.trim().toLowerCase(), l = Spells.allOf(p.char, ROOM.spells).filter(s => hit(q, s)), by = new Map(); for (const s of l) { const k = from(p.char, s); by.set(k, (by.get(k) || []).concat(s)); }
    return [...by].map(([k, v]) => `<h3>${k} ${v.length} ท่า</h3><ul class="rows">${v.sort((a, b) => (a.lvl || 1) - (b.lvl || 1)).map(s => skillRow(p, s)).join('')}</ul>`).join('') || '<p class="hint">ไม่มีท่าชื่อนี้ในตัว ลองดูในคลังทางขวา</p>';
  }
  function lib(p) {
    const q = M().q.trim().toLowerCase(), has = new Set(Spells.allOf(p.char, ROOM.spells).map(s => s.id)), l = ROOM.spells.filter(s => !has.has(s.id) && hit(q, s)).slice(0, 40);
    return `${l.map(s => `<button class="kit-tile" data-act="CARD_GIVE" data-p="${P({ key: p.key, spell: s.id })}" title="${h(s.desc || '')}">${ic(s.icon)}<b>${h(s.n)}<small>${h(cardMeta(s))}</small></b></button>`).join('') || '<p class="hint">ไม่มีในคลัง กดสร้างท่าใหม่ได้</p>'}`;
  }
  function form(p) {
    const s = M().card, k = 'mg.card';
    return [`<div class="card-row center" id="mg-card">${card(s, { tag: 'div', cls: 'hand-made' })}</div>${field('ชื่อท่า', inp(k + '.n', { max: 40, ph: 'เช่น หมัดมังกรเมา', live: 'mgcard' }))}${field('ท่านี้ทำอะไร', area(k + '.desc', { rows: 3, ph: 'เขียนเป็นคำพูดได้เลย', live: 'mgcard' }))}
      ${field('ภาพและสี', `<div class="row gap8">${pick1(k + '.fx', Object.entries(Spells.FX), { label: 'สีเอฟเฟกต์' })}<button type="button" class="btn" data-set="wishIcons=${!UI.wishIcons}">เลือกภาพ</button></div>`)}${UI.wishIcons ? `<div data-pick="${k}.icon">${iconPicker(s.icon)}</div>` : ''}`,
    `${field('แบบของท่า', seg(k + '.kind', [['attack', 'ทอยตี'], ['save', 'ให้เป้าทอยหลบ'], ['heal', 'ฟื้น HP'], ['free', 'เล่าเอง DM ตัดสิน']], 'wrap'))}
      ${s.kind === 'free' ? '' : `<div class="grid2">${field(s.kind === 'heal' ? 'ฟื้นเท่าไหร่' : 'ดาเมจ', inp(k + '.dmg', { ph: 'เช่น 2d6+3', max: 20, live: 'mgcard' }))}${field('ระยะ (ฟุต)', inp(k + '.range', { type: 'number', cls: 'num', live: 'mgcard' }))}</div>`}
      <div class="grid2">${field('ใช้ SP', inp(k + '.cost', { type: 'number', cls: 'num', live: 'mgcard' }))}${s.kind === 'save' ? field('ทอยหลบด้วย', pick1(k + '.save', G.STATS.map(x => [x, x]), { label: 'ทอยหลบด้วย' })) : ''}</div>
      ${s.kind === 'attack' || s.kind === 'save' ? `<div class="grid2">${field('ทำให้ติดสถานะ', pick1(k + '.status', [['', 'ไม่ติด']].concat(condList().map(c => [c, condName(c)])), { label: 'ทำให้ติดสถานะ' }))}${field('พื้นที่', pick1(k + '.shape', [['', 'เป้าเดียว']].concat(Object.entries(Spells.SHAPES)), { label: 'พื้นที่' }))}</div>` : ''}`,
    `<button class="btn" data-set="mg.card=null">ยกเลิก</button><button class="btn btn-main btn-lg" data-do="mgcardok">${s.id ? 'บันทึกท่า' : `ให้ ${h(p.char.name)}`}</button>`];
  }
  const skillTab = (p) => M().card ? form(p) : [`${inp('mg.q', { ph: 'ค้นหาท่า', live: 'mgskill', max: 40, label: 'ค้นหาท่า' })}<div id="mg-mine" class="mg-list">${mine(p)}</div>`, `<button class="btn btn-main" data-do="mgnew">${ui('plus')}สร้างท่าใหม่ให้</button><h3>ให้ท่าจากคลัง</h3><div class="kit-grid mg-lib" id="mg-lib">${lib(p)}</div>`];

  function condTab(p) {
    const c = p.char, t = c.timers || {}, r = +M().rounds || 0, on = c.statuses || [];
    return [`${field('ติดอยู่ตอนนี้', on.length ? `<ul class="rows">${on.map(s => `<li><div><b>${h(condName(s))}</b><small>${t[s] ? `เหลือ ${t[s]} รอบ` : 'จนกว่าจะเอาออก'}</small></div><button class="btn" data-act="PLAYER" data-p="${P({ key: p.key, removeStatus: s })}">เอาออก</button></li>`).join('')}</ul>` : '<p class="hint">ไม่มีสถานะ</p>')}
      ${on.length ? `<button class="btn" data-act="PLAYER" data-p="${P({ key: p.key, clearStatus: true })}">ล้างทุกสถานะ</button>` : ''}`,
    `${field('อยู่นานแค่ไหน', seg('mg.rounds', [[0, 'จนกว่าจะเอาออก'], [1, '1 รอบ'], [3, '3 รอบ'], [10, '10 รอบ']], 'wrap'))}
      ${field('ใส่สถานะ', `<div class="row gap8 wrap">${condList().map(s => `<button class="pick ${on.includes(s) ? 'on' : ''}" aria-pressed="${on.includes(s)}" data-act="PLAYER" data-p="${P(on.includes(s) ? { key: p.key, removeStatus: s } : { key: p.key, addStatus: s, ...(r ? { rounds: r } : {}) })}">${h(condName(s))}</button>`).join('')}</div>`)}
      ${field('หรือตั้งชื่อเอง', `<div class="row gap8">${inp('mg.st', { ph: 'เช่น โดนสาปให้พูดความจริง', max: 40, label: 'ชื่อสถานะ' })}<button class="btn" data-do="mgcond">ใส่</button></div>`)}`];
  }

  // ---------- ของ ----------
  const shop = () => { const q = M().iq.trim().toLowerCase(); return ROOM.shop.filter(i => seek(q, i.name)).slice(0, 40).map(i => `<button class="kit-tile" data-act="GIVE_ITEM" data-p="${P({ key: hero().key, shopId: i.id, qty: 1 })}">${ic(i.icon || 'swap-bag')}<b>${h(i.name)}<small>${h(itemMeta(i))}</small></b></button>`).join('') || '<p class="hint">ไม่มีในคลัง กดสร้างของใหม่ได้</p>'; };
  function itemTab(p) {
    const c = p.char, inv = c.inventory || [], on = Object.values(c.equipped || {}).flat(), it = M().it, wear = (i) => ['weapon', 'armor', 'shield', 'trinket'].includes(i.type);
    const bag = `<div class="mg-list"><h3>ในกระเป๋า ${inv.length} อย่าง</h3><ul class="rows">${inv.map(i => { const w = on.includes(i.uid); return `<li>${ic(i.icon || 'swap-bag')}<div><b>${h(i.name)}${i.qty > 1 ? ` x${i.qty}` : ''}${w ? ' <span class="tag">ใส่อยู่</span>' : ''}</b><small>${h(itemMeta(i))}</small></div><span class="mg-do">${wear(i) ? `<button class="btn" data-act="EQUIP" data-p="${P({ key: p.key, uid: i.uid })}">${w ? 'ถอด' : 'ใส่ให้'}</button>` : ''}<button class="btn" data-act="TAKE_ITEM" data-p="${P({ key: p.key, uid: i.uid, qty: 1 })}">−1</button>${i.qty > 1 ? `<button class="btn" data-act="TAKE_ITEM" data-p="${P({ key: p.key, uid: i.uid, qty: i.qty })}">เอาออกหมด</button>` : ''}</span></li>`; }).join('') || '<li class="empty">กระเป๋าว่าง</li>'}</ul></div>`;
    if (!it) return [bag, `<button class="btn btn-main" data-do="mgmake">${ui('plus')}เสกของใหม่ขึ้นมา</button>${inp('mg.iq', { ph: 'ค้นหาของในคลัง', live: 'mgshop', max: 60, label: 'ค้นหาของ' })}<div class="kit-grid mg-lib" id="mg-shop">${shop()}</div>`];
    return [bag, `${field('ชื่อของ', inp('mg.it.name', { ph: 'เช่น ดาบของปู่', max: 60 }))}${field('เป็นอะไร', seg('mg.it.type', TYPES, 'wrap'))}${NUM[it.type] ? field(NUM[it.type][0], inp('mg.it.n', { ph: NUM[it.type][1], max: 20, cls: 'num' })) : ''}${field('มีอะไรพิเศษ', area('mg.it.desc', { rows: 2, max: 300, ph: 'เช่น เรืองแสงเมื่อมีผีอยู่ใกล้' }))}
      ${field('ภาพ', `<button type="button" class="btn" data-set="wishIcons=${!UI.wishIcons}">${ic(it.icon)}เลือกภาพ</button>`)}${UI.wishIcons ? `<div data-pick="mg.it.icon">${iconPicker(it.icon)}</div>` : ''}`,
    `<button class="btn" data-set="mg.it=null">ยกเลิก</button><button class="btn btn-main btn-lg" data-do="mgitemok">${ui('gift')}ให้ ${h(c.name)}</button>`];
  }

  // ---------- ผู้ช่วยประจำตัว ----------
  const beasts = () => { const q = M().pq.trim().toLowerCase(); return (ROOM.bestiary || []).filter(b => seek(q, b.name, b.kind)).slice(0, 40).map(b => `<button class="kit-tile" data-act="SUMMON" data-p="${P({ beastId: b.id, owner: hero().key })}">${ic(b.icon)}<b>${h(b.name)}<small>HP ${b.hp} AC ${b.ac}</small></b></button>`).join('') || '<p class="hint">ไม่มีตัวชื่อนี้</p>'; };
  function petTab(p) {
    const l = ROOM.monsters.filter(m => m.owner === 'p:' + p.key && !m.down);
    return [`${field(`อยู่กับ ${h(p.char.name)}`, l.length ? `<ul class="rows">${l.map(m => `<li>${mface(m)}<div><b>${h(m.name)}</b>${bar('hp', m.hp, m.maxHp)}</div><button class="btn" data-act="MONSTER_REMOVE" data-p="${P({ id: m.id })}">ให้กลับไป</button></li>`).join('')}</ul>` : '<p class="hint">ยังไม่มี เลือกทางขวาแล้วจะมายืนข้างตัวทันที</p>')}
      <button class="btn" data-do="mgfoe">${ui('plus')}เสกศัตรูหรือ NPC ลงแมพแทน</button>`,
    `${inp('mg.pq', { ph: 'ค้นหาตัวที่จะให้เป็นผู้ช่วย', live: 'mgpet', max: 40, label: 'ค้นหาตัวที่จะให้เป็นผู้ช่วย' })}<div class="kit-grid mg-lib" id="mg-pet">${beasts()}</div>`];
  }

  function panel() {
    const s = M(), p = hero(); if (!p) return `<div class="panel kit"><header><b>จัดการผู้เล่น</b><button class="btn-ic" data-do="kitoff" aria-label="ปิด">${ui('x')}</button></header><p class="hint mg-none">ยังไม่มีผู้เล่นในห้อง ส่งรหัสห้องให้เพื่อนก่อน</p></div>`;
    s.key = p.key; const [l, r, f = ''] = ({ sheet: sheetTab, hp: hpTab, skill: skillTab, cond: condTab, item: itemTab, pet: petTab })[s.tab](p);
    return `<div class="panel kit mg"><header><div class="row gap8 wrap">${ROOM.party.map(x => Kit.pk(x.key === p.key, 'mgwho:' + x.key, `${face(x)}${h(x.char.name)}`)).join('')}</div>${seg('mg.tab', TABS)}<button class="btn-ic" data-do="kitoff" aria-label="ปิด">${ui('x')}</button></header><div class="cols"><section data-scroll="mgl-${s.tab}">${l}</section><section data-scroll="mgr-${s.tab}">${r}</section></div>${f ? `<footer>${f}</footer>` : ''}</div>`;
  }

  const put = (id, html) => { const el = $(id); if (el) el.innerHTML = html; };
  Object.assign(LIVE, { mgskill() { put('#mg-mine', mine(hero())); put('#mg-lib', lib(hero())); }, mgshop: () => put('#mg-shop', shop()), mgpet: () => put('#mg-pet', beasts()), mgcard: () => put('#mg-card', card(M().card, { tag: 'div', cls: 'hand-made' })) });
  const change = (k, d, c) => k === 'hp' ? go('PLAYER', { hpDelta: d }) : k === 'sp' ? go('PLAYER', { spDelta: d }) : k === 'thp' ? go('PLAYER', { thp: Math.max(0, (c.thp || 0) + d) }) : k === 'level' ? go('PLAYER', { level: c.level + d }) : k === 'gold' ? go('GIVE_GOLD', { amount: d }) : go('GIVE_XP', { amount: d });
  Object.assign(DO, {
    manage(key) { const s = M(); if (UI.panel === 'manage' && !key) return DO.kitoff(); const m = BattleMap.selected; s.key = key || (m?.startsWith('p:') ? m.slice(2) : s.key); UI.panel = 'manage'; if (tiny()) UI.rail = false; draw(true); },
    mgwho(k) { Object.assign(M(), { key: k, card: null, it: null }); draw(true); },
    mgadd(a) { const [k, n] = a.split('/'); change(k, +n, hero().char); },
    mgfull(k) { go('PLAYER', { [k]: 'full' }); }, mgdown() { go('PLAYER', { hp: 0 }); },
    mgnew() { M().card = { ...NEW_CARD(), kind: 'attack', dmg: '2d6' }; UI.wishIcons = false; draw(true); },
    mgedit(id) { const c = hero().char.cards?.find(x => x.id === id); if (!c) return; M().card = { ...NEW_CARD(), ...c }; UI.wishIcons = false; draw(true); },
    async mgcardok() {
      const { id, ...c } = M().card; if (!c.n.trim()) return toast('ตั้งชื่อท่าก่อน', 'bad'); if (c.kind === 'free') c.dmg = '';
      if (await go(id ? 'CARD_EDIT' : 'CARD_GIVE', { ...(id ? { id } : {}), card: c }, id ? 'บันทึกแล้ว' : 'ให้ท่าแล้ว')) { M().card = null; draw(true); }
    },
    mgcond() { const s = M(), t = s.st.trim(); if (!t) return toast('พิมพ์ชื่อสถานะก่อน', 'bad'); go('PLAYER', { addStatus: t, ...(+s.rounds ? { rounds: +s.rounds } : {}) }); s.st = ''; draw(true); },
    mgmake() { M().it = { ...ITEM(), name: M().iq.trim() }; UI.wishIcons = false; draw(true); },
    async mgitemok() {
      const { n, ...i } = M().it, v = String(n).trim(); if (!i.name.trim()) return toast('ตั้งชื่อของก่อน', 'bad');
      if (v && i.type === 'weapon') i.damage = v; if (v && (i.type === 'armor' || i.type === 'shield')) i.acBonus = parseInt(v, 10) || 0; if (v && i.type === 'consumable') i.heal = v;
      if (await go('GIVE_ITEM', { item: i, qty: 1 }, 'ให้ของแล้ว')) { M().it = null; draw(true); }
    },
    mgfoe() { UI.pk = 'foe'; UI.panel = 'place'; draw(true); },
  });
  $('#board').addEventListener('change', e => {
    const t = e.target, k = t.dataset.mg, v = Math.round(+t.value), p = ROOM && isDM() && (k || t.dataset.mgset) && hero(); if (!p || t.value === '' || !Number.isFinite(v)) return; const c = p.char;
    if (t.dataset.mgset) return void go('PLAYER', { set: { [t.dataset.mgset]: v } });
    if (k === 'gold') { if (v !== c.gold) go('GIVE_GOLD', { amount: v - c.gold }); } else if (k === 'xp') { if (v !== (c.xp || 0)) go('GIVE_XP', { amount: v - (c.xp || 0) }); } else go('PLAYER', { [k]: v });
  });
  return { panel };
})();
