// สองภาษา: ตัวเกมเขียนเป็นไทย ถ้าเลือก English จะแปลตอนแสดงผล (คำแปลมาจาก lang-en.js ซึ่งโหลดเฉพาะตอนใช้)
let LANG = 'th'; try { LANG = localStorage.getItem('dnd.lang') === 'en' ? 'en' : 'th'; } catch { }
if (LANG === 'en') { document.write('<script src="lang-en.js"><\/script>'); document.documentElement.lang = 'en'; }
function setLang(l) { try { localStorage.setItem('dnd.lang', l); } catch { } location.reload(); }
document.addEventListener('click', e => { const b = e.target.closest('[data-lang]'); if (b && b.dataset.lang !== LANG) setLang(b.dataset.lang); });
function markLang() { for (const b of document.querySelectorAll('[data-lang]')) { const on = b.dataset.lang === LANG; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); } }
document.addEventListener('DOMContentLoaded', markLang);

const TR = (() => {
  if (LANG !== 'en') { const same = s => s; same.raw = () => { }; same.miss = new Map(); return same; }
  const TH = /[\u0E00-\u0E7F]/, THG = /[\u0E00-\u0E7F]+/g, memo = new Map(), RAW = new Set(), miss = new Map();
  let EX = null, PAT = [], KEY = new Map(), ODD = [];
  const rx = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+');
  function start() {
    EX = window.EN || {}; const long = (a, b) => b.length > a.length ? b : a;
    // หน้าจอตัดไอคอนหรือเครื่องหมายหน้าข้อความออกก่อนแสดง จึงต้องรู้จักแบบที่ไม่มีของนำหน้าด้วย
    const bare = s => s.replace(/^(?:\p{Extended_Pictographic}|[\uFE0F\u200D\s,·•—|▶])+/u, ''), more = [];
    for (const k of Object.keys(EX)) { const b = bare(k); if (b !== k && b.length > 1 && TH.test(b) && !(b in EX)) EX[b] = bare(EX[k]); }
    for (const [s, e] of window.EN_P || []) { const b = bare(s); if (b !== s && TH.test(b)) more.push([b, bare(e)]); }
    for (const [k, v] of Object.entries({ 'ไกล': 'range', 'ระยะ': 'range', 'ในวง': 'in a circle of', 'รัศมี': 'radius' })) EX[k] ??= v;
    more.push(['{0}: ทอย {1} ได้ {2} {3} · {4}', '{0} rolls {1}, gets {2} ({3}) · {4}'], ['{0} กับพวกอีก {1} ขวางทางอยู่!', '{0} and {1} more block the way!']);
    PAT = [...(window.EN_P || []), ...more].map(([src, en]) => {
      const at = [], parts = src.split(/(\{\d+\})/); const re = new RegExp('^' + parts.map(x => { const m = /^\{(\d+)\}$/.exec(x); if (!m) return rx(x); at.push(+m[1]); return '([\\s\\S]*?)'; }).join('') + '$');
      const lit = parts.filter(x => !/^\{\d+\}$/.test(x)); return { re, at, en, tail: /\{\d+\}$/.test(src), key: lit.reduce(long, '').trim(), n: lit.join('').replace(/\s/g, '').length };
    }).sort((a, b) => b.n - a.n);
    for (const k of Object.keys(EX)) { if (!TH.test(k[0]) || k.length < 2) { if (k.length > 24) ODD.push(k); continue; } const b = k.slice(0, 2); KEY.has(b) ? KEY.get(b).push(k) : KEY.set(b, [k]); }
    for (const l of KEY.values()) l.sort((a, b) => b.length - a.length);
  }
  // เหลือไทยกี่ตัว ไม่นับชื่อที่คนตั้งเอง
  const left = s => { if (!TH.test(s)) return 0; for (const r of RAW) if (s.includes(r)) s = s.split(r).join(''); return (s.match(THG) || []).join('').length; };
  // ต่อคำที่รู้จักจนครบทั้งข้อความ ถ้ามีคำที่ไม่รู้จักแม้คำเดียวถือว่าไม่ได้
  function cover(s) {
    const n = s.length, dead = new Set(), raws = [...RAW].filter(r => s.includes(r)); if (n > 60) return null;
    const go = i => {
      if (i >= n) return ''; if (dead.has(i)) return null;
      if (!TH.test(s[i])) { let j = i; while (j < n && !TH.test(s[j])) j++; const r = go(j); if (r === null) dead.add(i); return r === null ? null : s.slice(i, j) + r; }
      const ks = KEY.get(s.slice(i, i + 2)) || [], mine = raws.filter(r => s.startsWith(r, i));
      for (const k of mine.length ? [...mine, ...ks].sort((a, b) => b.length - a.length) : ks) if (s.startsWith(k, i) && !/[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/.test(s[i + k.length] || '')) { const r = go(i + k.length); if (r !== null) { const v = r && /^[\w\u0E00-\u0E7F]/.test(r) ? (EX[k] ?? k).replace(/ it$/, '') : EX[k] ?? k; return v + (r && /^[\w\u0E00-\u0E7F]/.test(r) ? ' ' : '') + r; } }
      dead.add(i); return null;
    };
    return go(0);
  }
  // ข้อความยาวที่ถูกตัดท้ายมาจากเซิร์ฟเวอร์: หาตัวเต็มแล้วตัดคำแปลให้สั้นพอกัน
  const cutOf = t => { const p = t.replace(/\s*…$/, ''); if (p.length < 24) return null; const k = (TH.test(p[0]) ? KEY.get(p.slice(0, 2)) || [] : ODD).find(x => x.startsWith(p)); return k ? EX[k].slice(0, p.length + 10).replace(/\s+\S*$/, '').replace(/[,.;:]$/, '') + '…' : null; };
  const SEP = [/(\n+)/, /(\s+[·•—|]\s+)/, /(:\s+|,\s+|\s*[()]\s*|\s+\/\s+)/, /(\s{1,}(?=[\u0E00-\u0E7F"“])|(?<=[\u0E00-\u0E7F"”])\s+)/];
  function tr(s, d) {
    if (!TH.test(s)) return s; const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s), t = m[2].replace(/[ \t\u00a0]+/g, ' '), hit = memo.get(t);
    if (hit !== undefined) return m[1] + hit + m[3];
    let best = t, rest = left(t), fine = ''; const keep = v => { const l = left(v); if (l < rest) { best = v; rest = l; } return !rest; };
    const work = () => {
      if (RAW.has(t)) { rest = 0; return; } const e = EX[t] ?? EX[t.replace(/\s+/g, ' ')]; if (e !== undefined) { best = e; rest = 0; return; } const s = d ? null : cutOf(t); if (s) { best = s; rest = 0; return; }
      if (d < 6 && t.includes('\n') && keep(t.split('\n').map(x => tr(x, d + 1)).join('\n'))) return;
      if (d < 5) { let tries = 0; for (const p of PAT) { if (!t.includes(p.key)) continue; const g = p.re.exec(t); if (!g || (p.tail && p.n < 14 && /[\u0E00-\u0E7F\d], .*[\u0E00-\u0E7F]/.test(g[g.length - 1]))) continue; const v = p.at.map((_, i) => tr(g[i + 1], d + 1)); const out = p.en.replace(/\{(\d+)\}/g, (x, k) => v[p.at.indexOf(+k)] ?? '').replace(/ {2,}/g, ' ').trim(), full = keep(out); if (p.n > 5 && best === out && v.every(x => !TH.test(x) || /^\S{2,30}$/.test(x))) fine = out; if (full || ++tries > 10) return; } }
      const c = cover(t); if (c !== null && keep(c)) return;
      if (d < 7) for (const r of SEP) { const a = t.split(r); if (a.length > 1 && keep(a.map((x, i) => i % 2 ? x : tr(x, d + 1)).join(''))) return; }
    };
    const all = rest; work();
    // (fine = รู้จักทั้งประโยค เหลือแค่ชื่อที่คนตั้งเอง) ประโยคที่คนพิมพ์เองมักรู้จักแค่บางคำ แปลครึ่ง ๆ กลาง ๆ อ่านยากกว่าไม่แปล
    if (rest > all * .4 && best !== fine) { best = t; rest = all; }
    if (memo.size > 6000) memo.clear(); best = best.replace(/\b([A-Z][A-Za-z' -]+?) \(\1\)/g, '$1').replace(/Around you (\d+) ?ft/g, '$1 ft around you').replace(/Circle (\d+) ?ft/g, 'in a $1 ft circle').replace(/(\d)ft\b/g, '$1 ft').replace(/(^|[^\d.,])1 (player|monster|item|piece|round|turn|hour|day|spell|point|enem|time|space|card|spot|skill|use)(?:s|ies)\b/g, (x, a, w) => a + '1 ' + (w === 'enem' ? 'enemy' : w)); memo.set(t, best); if (rest && !d) miss.set(t, best); return m[1] + best + m[3];
  }
  const T = s => { if (typeof s !== 'string' || !TH.test(s)) return s; if (!EX) start(); return tr(s, 0); };
  // ชื่อที่คนตั้งเอง (ผู้เล่น ห้อง มอนสเตอร์ที่สร้างเอง) คงไว้ตามที่พิมพ์ ยกเว้นตรงกับคำในเกมพอดี
  T.raw = list => { if (!EX) start(); let add = false; for (const x of list) { const v = String(x || '').trim(); if (v.length > 1 && TH.test(v) && !RAW.has(v) && !(v in EX) && !(v.replace(/\s+[\dA-Z]+$/, '') in EX)) { RAW.add(v); add = true; } } if (add) memo.clear(); };
  T.miss = miss;

  // คำเดียวกันแต่ความหมายต่างกันตามที่ที่มันอยู่
  const CTX = [['[data-set="tab=log"]', { 'บันทึก': 'Log' }], ['.fe.sys', { 'เปิด': 'turned on', 'ปิด': 'turned off' }], ['.facts', { 'ช่างสังเกต': 'Perception' }], ['.fe.try', { 'อยาก': 'wants to:' }], ['[data-set$="=คน"]', { 'คน': 'People' }]];
  const sense = (el, v) => { const t = v.trim(); for (const [sel, words] of CTX) if (words[t] && el.closest(sel)) return v.replace(t, words[t]); return null; };

  // แปลทุกอย่างที่ขึ้นจอ ยกเว้นข้อความที่คนพิมพ์เอง (data-raw)
  const SKIP = '[data-raw],textarea,script,style,[contenteditable]', ATTR = ['placeholder', 'title', 'aria-label', 'alt', 'label'];
  const text = n => { const v = n.nodeValue; if (!TH.test(v)) return; const p = n.parentElement; if (!p || p.closest(SKIP)) return; if (p.dataset.en) { n.nodeValue = p.dataset.en; return; } if (p.tagName === 'OPTION' && !p.hasAttribute('value')) p.setAttribute('value', p.textContent.trim()); const o = sense(p, v) ?? T(v); if (o !== v) n.nodeValue = o; };
  const attrs = e => { for (const a of ATTR) { const v = e.getAttribute(a); if (v && TH.test(v) && !(a !== 'placeholder' && e.closest('[data-raw]'))) { const o = T(v); if (o !== v) e.setAttribute(a, o); } } };
  const walk = r => { if (r.nodeType === 3) return text(r); if (r.nodeType !== 1 && r.nodeType !== 9) return; if (r.nodeType === 1) attrs(r); const w = document.createTreeWalker(r, 5); while (w.nextNode()) w.currentNode.nodeType === 3 ? text(w.currentNode) : attrs(w.currentNode); };
  new MutationObserver(l => { for (const m of l) { if (m.type === 'childList') m.addedNodes.forEach(walk); else if (m.type === 'characterData') text(m.target); else attrs(m.target); } }).observe(document, { childList: true, characterData: true, attributes: true, attributeFilter: ATTR, subtree: true });
  document.addEventListener('DOMContentLoaded', () => { document.title = T(document.title); walk(document.body); });
  const C = CanvasRenderingContext2D.prototype; for (const f of ['fillText', 'strokeText', 'measureText']) { const o = C[f]; C[f] = function (s, ...a) { return o.call(this, T(String(s)), ...a); }; }
  for (const f of ['alert', 'confirm', 'prompt']) { const o = window[f]; window[f] = (s, ...a) => o.call(window, T(String(s ?? '')), ...a); }
  return T;
})();

// ค้นหาด้วยคำไทยหรือคำอังกฤษก็เจอ
const seek = (q, ...list) => { const k = String(q || '').trim().toLowerCase(); return !k || list.some(t => { t = String(t || ''); return t.toLowerCase().includes(k) || (LANG === 'en' && TR(t).toLowerCase().includes(k)); }); };
// คำที่ปุ่มพิมพ์ลงช่องให้ผู้เล่น ต้องเป็นภาษาเดียวกับที่เขาใช้
const typed = v => LANG === 'en' ? TR(v).trim().replace(/ it$/, '') + ' ' : v;
