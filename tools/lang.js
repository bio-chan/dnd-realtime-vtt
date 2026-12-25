// เก็บข้อความไทยทั้งเกมมาแปล แล้วทำไฟล์ภาษาอังกฤษให้หน้าเว็บ
//   node tools/lang.js scan            เก็บข้อความจากโค้ดใหม่ (คำแปลเดิมไม่หาย)
//   node tools/lang.js next 200 [ui]   ข้อความถัดไปที่ยังไม่แปล (เลข|ข้อความ)
//   node tools/lang.js add ไฟล์         รับคำแปล (เลข|English) แล้ว build ให้
//   node tools/lang.js stats           แปลไปแล้วกี่ส่วน
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), DIR = path.join(__dirname, 'lang'), F = n => path.join(DIR, n);
const GROUPS = {
  ui: ['index.html', 'app.js', 'room.js', 'duel.js', 'board.js', 'dmkit.js', 'tale.js', 'talk.js', 'manage.js', 'quest.js', 'map.js', 'grid.js', 'guess.js', 'upload.js', 'ai.js', 'studio.js', 'picture.js', 'duel-fx.js', 'duel-art.js', 'dice3d.js', 'dice-math.js', 'icons.js', 'paths.js'].map(f => 'public/' + f),
  server: ['freeplay.js', 'battle.js', 'server.js', 'house.js', 'history.js', 'images.js', 'stories.js', 'ai-dm.js', 'talk.js', 'quests.js'],
  data: ['data.js', 'rules.js', 'jobs.js', 'jobs-more.js', 'heroes.js', 'spells.js', 'spells-more.js', 'races-more.js'].map(f => 'public/' + f).concat(fs.readdirSync(path.join(ROOT, 'content')).filter(f => f.endsWith('.js')).map(f => 'content/' + f), fs.readdirSync(path.join(ROOT, 'content', 'stories')).map(f => 'content/stories/' + f)),
};
const TH = /[\u0E00-\u0E7F]/, CUT = '\u0001', ICON = /^\s*(ui|ic|glyph|avatar|face|mface|foeArt|heroBoard|card|svg|img)\(/;

// ai-dm.js มีทั้งคำสั่งที่ส่งให้เอไอ กับข้อความที่ขึ้นจอผู้เล่น เก็บเฉพาะอย่างหลัง
const shown = src => src.split(/\r?\n/).filter(l => /sys\(|choose\(|tellAs\(|step\(|return '|reason:|\bb: ['`]|\? \['|A\.err|text: '|'refusal'/.test(l) && !/ความจริงของเรื่อง|แมพที่มี/.test(l)).join('\n').replace(/memo\(room, `[^`]*`\)|free\.last = [`'][^`']*[`']/g, '').replace(/ask\(room, [^)]*\)/g, '');

function strings(src) {
  const out = [], n = src.length; let i = 0;
  const esc = () => { const c = src[i + 1]; i += 2; if (c === 'n') return '\n'; if (c === 't') return ' '; if (c === 'u') { if (src[i] === '{') { const e = src.indexOf('}', i), v = String.fromCodePoint(parseInt(src.slice(i + 1, e), 16)); i = e + 1; return v; } const v = String.fromCharCode(parseInt(src.slice(i, i + 4), 16)); i += 4; return v; } if (c === '\r' || c === '\n') return ''; return c; };
  const quote = q => { let s = ''; i++; while (i < n && src[i] !== q) s += src[i] === '\\' ? esc() : src[i++]; i++; out.push(s); };
  const regex = () => { let cls = false; i++; while (i < n && (cls || src[i] !== '/') && src[i] !== '\n') { if (src[i] === '\\') i++; else if (src[i] === '[') cls = true; else if (src[i] === ']') cls = false; i++; } i++; };
  const tmpl = () => { let s = '', k = 0; i++; while (i < n && src[i] !== '`') { if (src[i] === '\\') { s += esc(); continue; } if (src[i] === '$' && src[i + 1] === '{') { i += 2; const a = i; code(true); const ex = src.slice(a, i); i++; s += ICON.test(ex) ? CUT : `{${k++}}`; continue; } s += src[i++]; } i++; out.push(s); };
  function code(inner) {
    let depth = 0, prev = '', word = '';
    while (i < n) {
      const c = src[i];
      if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') i++; continue; }
      if (c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i + 2); i = e < 0 ? n : e + 2; continue; }
      if (c === '"' || c === "'") { quote(c); prev = '"'; word = ''; continue; }
      if (c === '`') { tmpl(); prev = '"'; word = ''; continue; }
      if (c === '/' && (!prev || /[=(,:;!&|?{}[>+\-*%~^<]/.test(prev) || /^(return|typeof|case|in|of|do|else)$/.test(word))) { regex(); prev = '"'; word = ''; continue; }
      if (c === '{') depth++; if (c === '}') { if (!depth && inner) return; depth--; }
      if (/\s/.test(c)) { i++; continue; }
      if (/[\w$]/.test(c)) word = /[\w$]/.test(src[i - 1] || '') ? word + c : c; else word = '';
      prev = c; i++;
    }
  }
  code(false); return out;
}
const ent = s => s.replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
function pieces(s) {
  const got = []; s.replace(/(?:placeholder|title|aria-label|alt|label|data-ask)="([^"]*)"/g, (m, v) => { got.push(v); return m; });
  got.push(...s.replace(/<[^<>]*>/g, CUT).split(CUT));
  return got.map(x => { let k = 0; const map = {}; return ent(x).replace(/\s+/g, ' ').trim().replace(/\{(\d+)\}/g, (m, d) => `{${map[d] ??= k++}}`); }).filter(x => TH.test(x) && !/\bdata-\w+=/.test(x) && !/=\s*"?$/.test(x) && !(x.endsWith('"') && x.split('"').length % 2 === 0));
}
const read = (f, d) => { try { return JSON.parse(fs.readFileSync(F(f), 'utf8')); } catch { return d; } };
const save = (f, o) => fs.writeFileSync(F(f), JSON.stringify(o, null, 0).replace(/(","|\],\[|",\{|\},\{)/g, m => m[0] + ',\n' + m.slice(2)));
function scan() {
  const seen = new Map();
  for (const [g, files] of Object.entries(GROUPS)) for (const f of files) {
    const p = path.join(ROOT, f); if (!fs.existsSync(p)) continue; const src = fs.readFileSync(p, 'utf8');
    const list = f === 'ai-dm.js' ? strings(shown(src)) : f.endsWith('.html') ? [src.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)[\s\S]*?<\/\1>/g, '')] : strings(src);
    for (const s of list) if (TH.test(s)) for (const x of pieces(s)) if (!seen.has(x)) seen.set(x, g);
  }
  save('th.json', [...seen].map(([k, g]) => [k, g])); return seen.size;
}
const chars = s => (s.match(/[\u0E00-\u0E7F]/g) || []).length;
// ชื่อที่ข้อมูลเกมมีคำอังกฤษกำกับไว้แล้ว
const auto = () => { try { return require('./lang/names.js')(ROOT); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; return {}; } };
function stats() {
  const th = read('th.json', []), en = { ...auto(), ...read('en.json', {}) }, r = {};
  for (const [k, g] of th) { const o = r[g] ??= { n: 0, done: 0, c: 0, cd: 0 }; o.n++; o.c += chars(k); if (en[k]) { o.done++; o.cd += chars(k); } }
  return Object.entries(r).map(([g, o]) => `${g}: ${o.done}/${o.n} ข้อความ (${Math.round(o.cd / o.c * 100)}% ของตัวอักษร ${o.cd}/${o.c})`).join('\n');
}
function build() {
  const en = read('en.json', {}), ex = {}, pat = []; for (const [k, v] of Object.entries(en)) if (/\{\d+\}/.test(k)) pat.push([k, v]); else if (/\{[a-z][\w.]*\}/.test(k)) { const at = [], num = s => s.replace(/\{[a-z][\w.]*\}/g, x => `{${at.includes(x) ? at.indexOf(x) : at.push(x) - 1}}`); pat.push([num(k), num(v)]); } else ex[k] = v;
  const extra = auto();
  fs.writeFileSync(path.join(ROOT, 'public/lang-en.js'), `// ทำจาก tools/lang.js อย่าแก้ไฟล์นี้ตรง ๆ\nwindow.EN = ${JSON.stringify({ ...extra, ...ex })};\nwindow.EN_P = ${JSON.stringify(pat)};\n`);
  return `คำตรง ${Object.keys({ ...extra, ...ex }).length} แบบมีช่องเติม ${pat.length}`;
}
const [, , cmd, a, b] = process.argv;
if (cmd === 'scan') console.log(scan(), 'ข้อความ\n' + stats());
else if (cmd === 'next') { const en = { ...auto(), ...read('en.json', {}) }; let left = +a || 100; read('th.json', []).forEach(([k, g], i) => { if (left > 0 && !en[k] && (!b || g === b)) { left--; console.log(`${i}|${k}`); } }); }
else if (cmd === 'add') { const th = read('th.json', []), en = read('en.json', {}); let n = 0; const bad = []; for (const l of fs.readFileSync(a, 'utf8').split(/\r?\n/)) { const m = /^(\d+)\|(.+)$/.exec(l); if (!m || !th[m[1]]) continue; const k = th[m[1]][0], v = m[2].trim(), h = s => (s.match(/\{[\w.]+\}/g) || []).sort().join(); if ((h(v).split(',').some(x => x && !h(k).includes(x)))) bad.push(m[1]); en[k] = v; n++; } save('en.json', en); console.log('เพิ่ม', n, bad.length ? 'ช่องเติมไม่ตรง ' + bad.join(' ') : '', '\n' + build() + '\n' + stats()); }
else if (cmd === 'build') console.log(build()); else console.log(stats());
