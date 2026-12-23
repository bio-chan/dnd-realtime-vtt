// สร้างบัญชีสำหรับเข้าไปลองเกมบนเว็บจริง: node tools/make-accounts.js
// - test-accounts.json      มีแต่ค่าที่เข้ารหัสแล้ว ขึ้น GitHub ได้
// - test-accounts.local.md  มีรหัสจริง อยู่ในเครื่องนี้เท่านั้น (.gitignore กันไว้)
// รันซ้ำเมื่อไรก็ได้รหัสชุดใหม่ รหัสเดิมจะใช้ไม่ได้หลังเอาขึ้นเว็บรอบถัดไป
const crypto = require('crypto'), fs = require('fs'), path = require('path');
const ACCOUNTS = [['gm', 'dm', 'GM และแอดมิน (เปิดโต๊ะ สร้างแมพ ให้ยศคนอื่น)'], ['player1', 'player', 'ผู้เล่นคนที่ 1'], ['player2', 'player', 'ผู้เล่นคนที่ 2']];
const ABC = 'abcdefghjkmnpqrstuvwxyz23456789';      // ตัดตัวที่อ่านสับสนออก (i l o 0 1)
const word = () => Array.from({ length: 4 }, () => ABC[crypto.randomInt(ABC.length)]).join(''), pass = () => [word(), word(), word()].join('-');
const root = path.join(__dirname, '..'), rows = [], safe = [];
for (const [username, role, about] of ACCOUNTS) { const pw = pass(), salt = crypto.randomBytes(16).toString('hex'); safe.push({ username, role, salt, hash: crypto.scryptSync(pw, salt, 64).toString('hex') }); rows.push(`| ${about} | \`${username}\` | \`${pw}\` |`); }
fs.writeFileSync(path.join(root, 'test-accounts.json'), JSON.stringify(safe, null, 2) + '\n');
fs.writeFileSync(path.join(root, 'test-accounts.local.md'), `# บัญชีทดสอบบนเว็บ\n\nเข้าที่ https://dnd-realtime-vtt.onrender.com แล้วกดเข้าสู่ระบบ\n\n| ใช้เป็น | ชื่อผู้ใช้ | รหัสผ่าน |\n|---|---|---|\n${rows.join('\n')}\n\nไฟล์นี้อยู่ในเครื่องนี้เท่านั้น ไม่ขึ้น GitHub อย่าย้ายรหัสไปใส่ในโค้ด เพราะ GitHub ของโปรเจกต์นี้เป็นสาธารณะ\n\nอยากได้รหัสชุดใหม่ รัน \`node tools/make-accounts.js\` แล้วเอาขึ้นเว็บอีกรอบ\n`);
console.log(`สร้างแล้ว ${safe.length} บัญชี รหัสอยู่ใน test-accounts.local.md`);
