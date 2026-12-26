// หาชื่อฟังก์ชันหรือตัวแปรที่ไฟล์หน้าเว็บเรียกใช้แต่ไม่มีใครประกาศ (หน้าจอจะพังเฉพาะตอนเดินมาถึงบรรทัดนั้น จึงเล่นผ่านหลายรอบโดยไม่เห็น)
const fs = require('fs'), path = require('path'), assert = require('assert');
const PUB = path.join(__dirname, '..', 'public');

// ตัดข้อความ คอมเมนต์ และ regex ทิ้ง เหลือชื่อกับเครื่องหมาย โดยยังอ่านโค้ดใน ${...}
function tokens(src) {
  const out = [], ID = /[A-Za-z_$][\w$]*/y, NUM = /\d[\w.]*/y; let i = 0;
  const str = q => { i++; while (i < src.length && src[i] !== q) i += src[i] === '\\' ? 2 : 1; i++; out.push('""'); };
  const tpl = () => { i++; while (i < src.length && src[i] !== '`') { if (src[i] === '\\') i += 2; else if (src[i] === '$' && src[i + 1] === '{') { i += 2; out.push('${'); code(true); out.push('}$'); } else i++; } i++; out.push('""'); };
  const regexOk = () => { const p = out[out.length - 1]; return !p || /^([(,=:[!&|?{};+\-*%<>~^]|=>|\$\{|return|typeof|case|of|in)$/.test(p); };
  function code(inner) {
    let deep = 0;
    while (i < src.length) {
      const c = src[i];
      if (inner && c === '}' && !deep) { i++; return; }
      if (/\s/.test(c)) i++;
      else if (src.startsWith('//', i)) { while (i < src.length && src[i] !== '\n') i++; }
      else if (src.startsWith('/*', i)) i = src.indexOf('*/', i) + 2;
      else if (c === '"' || c === "'") str(c);
      else if (c === '`') tpl();
      else if (c === '/' && regexOk()) { let set = false; i++; while (src[i] !== '/' || set) { if (src[i] === '\\') i++; else if (src[i] === '[') set = true; else if (src[i] === ']') set = false; i++; } i++; while (/[a-z]/.test(src[i] || '')) i++; out.push('""'); }
      else {
        ID.lastIndex = NUM.lastIndex = i; const m = ID.exec(src) || NUM.exec(src);
        if (m) { out.push(m[0]); i += m[0].length; }
        else if (/^(=>|\?\.|\.\.\.)/.test(src.slice(i, i + 3))) { const t = src.startsWith('...', i) ? '...' : src.slice(i, i + 2); out.push(t); i += t.length; }
        else { if (c === '{') deep++; if (c === '}') deep--; out.push(c); i++; }
      }
    }
  }
  code(false); return out;
}

const WORDS = new Set('if for while switch catch return typeof function async await new delete void in of do else case throw yield let const var class extends super this null true false undefined import export static get set default break continue try finally instanceof NaN Infinity arguments'.split(' '));
const BROWSER = new Set('window document localStorage sessionStorage location history navigator screen io alert confirm prompt fetch setTimeout clearTimeout setInterval clearInterval requestAnimationFrame cancelAnimationFrame requestIdleCallback matchMedia getComputedStyle Image Audio AudioContext Blob File FileReader FormData Event CustomEvent KeyboardEvent MouseEvent PointerEvent MutationObserver ResizeObserver IntersectionObserver MediaRecorder CSS Path2D OffscreenCanvas ImageData DOMParser HTMLElement Element Node innerWidth innerHeight devicePixelRatio createImageBitmap performance crypto addEventListener speechSynthesis SpeechSynthesisUtterance scrollTo caches self module require THREE AbortController CanvasRenderingContext2D getSelection URL URLSearchParams event'.split(' '));

// ชื่อที่ประกาศไว้ชั้นนอกสุดของไฟล์ ไฟล์อื่นเรียกใช้ได้
function shared(tk) {
  const names = new Set(); let deep = 0, decl = false;
  tk.forEach((t, k) => {
    if (deep === 0 && /^(const|let|var|class|function)$/.test(t)) decl = true;
    if (deep === 0 && t === ';') decl = false;
    if (/^[A-Za-z_$]/.test(t) && !WORDS.has(t) && ((deep === 0 && (decl || tk[k + 1] === '=')) || (deep === 1 && decl && /^[,}]$/.test(tk[k + 1])) || (tk[k - 1] === '.' && /^(window|globalThis|self|root)$/.test(tk[k - 2]) && tk[k + 1] === '='))) names.add(t);
    if (/^([({[]|\$\{)$/.test(t)) deep++; if (/^([)}\]]|\}\$)$/.test(t)) deep--;
  });
  return names;
}
function missing(files) {
  const all = files.map(f => ({ f: f.name, tk: tokens(f.src) })), known = new Set(all.flatMap(x => [...shared(x.tk)])), bad = [];
  for (const { f, tk } of all) {
    const used = new Set(), own = new Set();
    // name(...) { ในออบเจกต์คือการสร้างเมธอด ไม่ใช่การเรียก
    const method = k => { let d = 0, j = k + 1; if (tk[j] !== '(') return false; do { if (tk[j] === '(') d++; if (tk[j] === ')') d--; j++; } while (d && j < tk.length); return tk[j] === '{'; };
    tk.forEach((t, k) => {
      if (!/^[A-Za-z_$]/.test(t) || t === '${' || WORDS.has(t) || /^(\.|\?\.)$/.test(tk[k - 1])) return;
      if (/^([(.[]|\?\.)$/.test(tk[k + 1]) && tk[k - 1] !== 'function') { if (!method(k)) used.add(t); } else own.add(t);
    });
    for (const n of used) if (!own.has(n) && !known.has(n) && !BROWSER.has(n) && !(n in globalThis)) bad.push(`${f}: ${n}`);
  }
  return bad;
}

const html = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8');
const files = [...html.matchAll(/<script src="([\w-]+\.js)"/g)].map(m => m[1]).filter(f => f !== 'three.min.js').map(name => ({ name, src: fs.readFileSync(path.join(PUB, name), 'utf8') }));

assert.deepStrictEqual(missing([{ name: 'a.js', src: 'const TR = s => s; function go(x) { return `<b>${tr(x.n)}</b>`; }' }, { name: 'b.js', src: 'function z(m) { const tr = m.tr; return go(tr); }' }]), ['a.js: tr']);
console.log('  ✓ ตัวตรวจจับชื่อที่พิมพ์ผิดได้ แม้อยู่ในข้อความ และมีชื่อเดียวกันในไฟล์อื่น');
assert.ok(files.length > 25, 'อ่านรายชื่อไฟล์จาก index.html ไม่ครบ');
assert.deepStrictEqual(missing(files), []);
console.log(`  ✓ ไฟล์หน้าเว็บ ${files.length} ไฟล์ ไม่เรียกชื่อที่ไม่มีอยู่จริง`);
console.log('names: ผ่าน 2 ชุด');
