// เควส: DM สร้าง ติ๊กขั้นตอน และจบเพื่อแจกรางวัล ผู้เล่นเห็นเฉพาะที่เปิดให้เห็น
const Quest = (() => {
  const ST = { open: 'กำลังทำ', done: 'สำเร็จ', fail: 'ล้มเหลว' };
  const IDEAS = [
    ['ตามหาของที่หายไป', 'มีคนยอมจ่ายเพื่อให้ได้ของคืน แต่เขาไม่บอกว่ามันสำคัญแค่ไหน', ['ถามคนที่เห็นของครั้งสุดท้าย', 'ตามรอยไปให้เจอ', 'เอาของกลับมาคืน'], 80, 60],
    ['คุ้มกันคนไปให้ถึง', 'คนนี้ต้องไปถึงก่อนตะวันตก และมีใครบางคนไม่อยากให้ไป', ['พบคนที่ต้องคุ้มกัน', 'ผ่านทางอันตราย', 'ส่งให้ถึงที่'], 100, 80],
    ['ปราบตัวที่ก่อเรื่อง', 'ชาวบ้านนอนไม่หลับมาสามคืนแล้ว', ['หาว่ามันซ่อนอยู่ที่ไหน', 'จัดการมัน', 'เอาหลักฐานกลับมา'], 120, 100],
    ['สืบให้รู้ความจริง', 'ทุกคนเล่าไม่เหมือนกัน ต้องมีคนหนึ่งโกหก', ['คุยกับคนที่เกี่ยวข้อง', 'หาหลักฐาน', 'ชี้ตัวคนทำ'], 60, 100],
  ];
  const list = () => ROOM.quests || [], get = (id) => list().find(q => q.id === id), open = () => list().filter(q => q.st === 'open');
  const nameKey = (k) => ROOM.party.find(p => p.key === k)?.char.name || '';
  const draft = (q) => ({ id: q?.id || '', n: q?.n || '', desc: q?.desc || '', steps: (q?.steps || []).map(s => s.t).join('\n'), xp: q?.xp || '', to: q?.to || [], itemTo: q?.itemTo || '', hidden: !!q?.hidden, blind: !!q?.blind, gv: Kit.fromGift(q?.gift) });
  const won = (q) => [Kit.giftText(q.gift), q.xp && `${q.xp} XP`].filter(Boolean).join(', ');
  const left = (q) => `${q.steps.filter(s => s.done).length}/${q.steps.length}`;
  const by = (q) => !q.to.length ? 'ทุกคน' : q.to.map(nameKey).filter(Boolean).join(', ');

  function editor() {
    const d = UI.qd;
    return Kit.frame(`<b>${d.id ? 'แก้เควส' : 'สร้างเควส'}</b>`,
      `${d.id || d.n ? '' : field('เริ่มจากแบบ (หรือเขียนเองข้างล่าง)', `<div class="row gap8 wrap">${IDEAS.map((x, i) => Kit.pk(false, 'qidea:' + i, x[0])).join('')}</div>`)}${field('ชื่อเควส', inp('qd.n', { max: 80, ph: 'เช่น ตามหาระฆังวัด' }))}${field('เล่าให้ผู้เล่นรู้ว่า', area('qd.desc', { rows: 3, max: 1000, ph: 'ใครขอ ขออะไร ทำไมต้องรีบ (ไม่ใส่ก็ได้)' }))}
      ${field('ต้องทำอะไรบ้าง บรรทัดละข้อ', area('qd.steps', { rows: 4, max: 2000, ph: 'ถามหลวงพ่อ\nลงไปดูในบ่อ (ไม่ใส่ก็ได้)' }))}
      ${field('ใครได้เควสนี้', `<div class="row gap8 wrap">${Kit.pk(!d.to.length, 'qall', 'ทุกคน')}${ROOM.party.map(p => Kit.pk(d.to.includes(p.key), 'qto:' + p.key, `${face(p)}${h(p.char.name)}`)).join('')}</div>`)}`,
      `<h3>รางวัลเมื่อสำเร็จ</h3><div class="grid2">${field('เงินคนละ (G)', inp('qd.gv.gold', { cls: 'num', ph: '0', max: 7 }))}${field('XP คนละ', inp('qd.xp', { cls: 'num', ph: '0', max: 7 }))}</div>${Kit.itemPick('qd.gv')}
      ${d.gv.items.length && ROOM.party.length > 1 ? field('ของให้ใคร', pick1('qd.itemTo', [['', 'ได้คนละชุด']].concat(ROOM.party.map(p => [p.key, p.char.name])), { label: 'ของให้ใคร' })) : ''}
      ${tick('qd.blind', 'ไม่บอกรางวัลจนกว่าจะสำเร็จ')}${tick('qd.hidden', 'ซ่อนไว้ก่อน ยังไม่ให้ผู้เล่นเห็น')}`,
      `<button class="btn" data-do="qcancel">ยกเลิก</button><button class="btn btn-main btn-lg" data-do="qsave">${d.id ? 'บันทึก' : d.hidden ? 'เก็บไว้ก่อน' : 'ให้เควสเลย'}</button>`);
  }
  function panel() {
    if (UI.qd) return editor();
    const l = list(), q = get(UI.qsel) || open()[0] || l[0], b = (t, d, txt, cls = '', ask = '') => `<button class="btn ${cls}" data-act="${t}" data-p="${P({ id: q.id, ...d })}" ${ask ? `data-ask="${ask}"` : ''}>${txt}</button>`, order = { open: 0, done: 1, fail: 2 };
    const L = l.length ? `<div class="q-list" data-scroll="qlist">${l.slice().sort((a, b) => order[a.st] - order[b.st]).map(x => `<button class="q-it ${x.id === q.id ? 'on' : ''} ${x.st}" aria-pressed="${x.id === q.id}" data-set="qsel=${h(x.id)}"><b>${h(x.n)}</b><small>${[x.st === 'open' && x.hidden ? 'ซ่อนอยู่' : ST[x.st], x.steps.length && left(x), h(by(x))].filter(Boolean).join(' · ')}</small></button>`).join('')}</div>` : '<p class="hint">ยังไม่มีเควส กดสร้างใหม่ หรือเลือกจากแบบข้างขวา</p>';
    const R = !q ? `<div class="kit-ideas">${IDEAS.map((x, i) => `<button class="more-b" data-do="qidea:${i}"><span><b>${x[0]}</b><small>${x[1]}</small></span></button>`).join('')}</div>` : `<h3 class="q-h">${h(q.n)}</h3>${q.desc ? `<p class="q-d">${h(q.desc)}</p>` : ''}
      ${q.steps.length ? `<div class="q-steps">${q.steps.map(s => `<button class="q-step ${s.done ? 'on' : ''}" aria-pressed="${s.done}" data-act="QUEST_STEP" data-p="${P({ id: q.id, step: s.id })}"><i>${s.done ? ui('check') : ''}</i>${h(s.t)}</button>`).join('')}</div>` : ''}
      <p class="hint">${won(q) ? `รางวัล ${h(won(q))}${q.paid ? ' (แจกแล้ว)' : q.blind ? ' (ผู้เล่นยังไม่รู้)' : ''}` : 'ไม่มีรางวัล'}</p>
      <div class="row gap8 wrap">${q.st === 'open' ? `${b('QUEST_END', { st: 'done' }, `${ui('check')}${won(q) && !q.paid ? 'สำเร็จ แจกรางวัล' : 'สำเร็จ'}`, 'btn-main')}${b('QUEST_SHOW', { hidden: !q.hidden }, q.hidden ? 'เปิดให้ผู้เล่นเห็น' : 'ซ่อนจากผู้เล่น')}${b('QUEST_END', { st: 'fail' }, 'ล้มเหลว')}` : b('QUEST_END', { st: 'open' }, 'เปิดเควสอีกครั้ง')}<button class="btn" data-do="qedit:${h(q.id)}">${ui('pencil')}แก้</button>${b('QUEST_DEL', {}, ui('trash') + 'ลบ', '', `ลบเควส ${h(q.n)}?`)}</div>`;
    return Kit.frame('<b>เควส</b>', L, R, `<button class="btn btn-main btn-lg" data-do="qnew">${ui('plus')}สร้างเควสใหม่</button>`);
  }

  // ---------- ฝั่งผู้เล่น ----------
  const box = (q) => `<li class="q-box ${q.st}"><div class="q-top"><b>${h(q.n)}</b><span class="tag">${ST[q.st]}</span>${q.mine ? '<span class="tag">เฉพาะเรา</span>' : ''}</div>${q.desc ? `<p>${h(q.desc)}</p>` : ''}${q.steps.length ? `<ul class="q-steps">${q.steps.map(s => `<li class="q-step ${s.done ? 'on' : ''}"><i>${s.done ? ui('check') : ''}</i>${h(s.t)}</li>`).join('')}</ul>` : ''}${q.blind ? '<small>มีรางวัล แต่ยังไม่รู้ว่าอะไร</small>' : won(q) ? `<small>รางวัล ${h(won(q))}</small>` : ''}</li>`;
  const tab = () => { const l = list(), o = open(), e = l.filter(q => q.st !== 'open').reverse(); return `<ul class="q-log">${o.map(box).join('') || '<li class="empty">ยังไม่มีเควสที่กำลังทำ</li>'}</ul>${e.length ? `<h3>จบไปแล้ว ${e.length} เควส</h3><ul class="q-log">${e.map(box).join('')}</ul>` : ''}`; };

  Object.assign(DO, {
    quests() { if (UI.panel === 'quest') return DO.kitoff(); UI.panel = 'quest'; draw(true); },
    qnew() { UI.qd = draft(); draw(true); }, qedit(id) { UI.qd = draft(get(id)); draw(true); }, qcancel() { UI.qd = null; draw(true); },
    qidea(i) { const [n, desc, steps, gold, xp] = IDEAS[+i], t = (s) => TR(s); UI.qd = { ...draft(), n: t(n), desc: t(desc), steps: steps.map(t).join('\n'), xp, gv: { ...Kit.blank(), gold } }; draw(true); },
    qall() { UI.qd.to = []; draw(true); }, qto(k) { const l = UI.qd.to; UI.qd.to = l.includes(k) ? l.filter(x => x !== k) : l.concat(k); draw(true); },
    async qsave() {
      const d = UI.qd, old = get(d.id), g = Kit.giftOf(d.gv); if (!d.n.trim()) return toast('ตั้งชื่อเควสก่อน', 'bad');
      const steps = d.steps.split('\n').map(t => t.trim()).filter(Boolean).map(t => ({ id: old?.steps.find(s => s.t === t)?.id, t }));
      const r = await act('QUEST_SAVE', { ...(d.id ? { id: d.id } : {}), quest: { n: d.n, desc: d.desc, steps, xp: +d.xp || 0, to: d.to, itemTo: d.itemTo, hidden: d.hidden, blind: d.blind, gift: g.items.length || g.gold ? { items: g.items, gold: g.gold } : null } }, d.id ? 'บันทึกแล้ว' : d.hidden ? 'เก็บเควสไว้แล้ว' : 'ให้เควสแล้ว');
      if (r) { UI.qd = null; UI.qsel = r.id || d.id; draw(true); }
    },
    myquests() { UI.menu = false; UI.tab = 'quest'; UI.rail = true; draw(true); },
  });
  return { panel, tab, open };
})();
