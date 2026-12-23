// รันทุกชุดพร้อมกัน แต่ละชุดมีเซิร์ฟเวอร์และฐานข้อมูลของตัวเอง
const { spawn } = require('child_process'), fs = require('fs'), path = require('path');
const suites = fs.readdirSync(__dirname).filter(f => f.endsWith('.test.js')).sort(), t0 = Date.now(); let left = suites.length; const bad = [];
for (const f of suites) {
    const c = spawn(process.execPath, [path.join(__dirname, f)], { stdio: ['ignore', 'pipe', 'pipe'] }), out = [], from = Date.now(); c.stdout.on('data', d => out.push(d)); c.stderr.on('data', d => out.push(d));
    c.on('exit', code => { const text = Buffer.concat(out).toString(); if (code) { bad.push(f); console.log(`✗ ${f}\n${text}`); } else console.log(`✓ ${f.padEnd(20)} ${(text.match(/✓/g) || []).length} ข้อ ${((Date.now() - from) / 1000).toFixed(1)} วินาที`); if (!--left) { console.log(bad.length ? `ไม่ผ่าน: ${bad.join(', ')}` : `ผ่านครบ ${suites.length} ชุด ใน ${((Date.now() - t0) / 1000).toFixed(1)} วินาที`); process.exit(bad.length ? 1 : 0); } });
}
