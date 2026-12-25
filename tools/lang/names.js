/* ชื่อที่มีคำอังกฤษเขียนกำกับไว้ในข้อมูลเกมอยู่แล้ว หยิบมาใช้เลย ไม่ต้องแปลซ้ำ
   คืนค่าเป็น { ข้อความไทย: อังกฤษ } */
const fs = require('fs');
const path = require('path');

module.exports = function names(ROOT) {
  // คำอธิบายรุ่นเก่าที่ยังค้างอยู่ในคลังของบัญชีที่สมัครไว้ก่อน
  const out = {
    'รากไม้มัดทุกตัวในวง 2 เทิร์น': 'Roots tie up everyone in the area for 2 turns',
    'เพื่อนในวงบวก 1d4 ทุกการทอยโจมตี': 'Friends in the area add 1d4 to every attack roll',
    'เป้าหมายขยับไม่ได้ 2 เทิร์น': 'The target cannot move for 2 turns',
  };
  const put = (th, en) => { if (/[฀-๿]/.test(th) && en && !/[฀-๿]/.test(en) && !out[th]) out[th] = en.trim(); };
  const read = f => { try { return fs.readFileSync(path.join(ROOT, f), 'utf8'); } catch { return ''; } };

  // คาถา s('id', 'ไทย', 'English', …) และเผ่า race('id', 'ไทย', 'English', …)
  for (const f of ['public/spells.js', 'public/spells-more.js', 'public/races-more.js', 'public/rules.js', 'public/data.js']) {
    for (const m of read(f).matchAll(/\b(?:s|race|sp|spell)\(\s*'[^']*',\s*'([^']+)',\s*'([A-Z][^']+)'/g)) put(m[1], m[2]);
  }
  // ข้อความแบบ "ไทย (English)"
  const list = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/lang/th.json'), 'utf8'));
  for (const [th] of list) {
    const m = th.match(/^([^()]*[฀-๿][^()]*?)\s*\(([A-Z][A-Za-z' \-]+)\)$/);
    if (m) { put(th, m[2]); put(m[1], m[2]); }
  }
  return out;
};
