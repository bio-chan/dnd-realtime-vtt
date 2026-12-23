// =====================================================================
//  รูปที่ผู้ใช้อัป: แมพ ตัวละคร มอนสเตอร์ ประกาศ
//  เก็บเป็นไฟล์แยกใน DATA_DIR/img ฐานข้อมูลเก็บแค่ชื่อไฟล์ จึงบันทึกเกมได้เร็วแม้รูปแมพใหญ่
//  รูปรุ่นเก่าที่เป็น data URL ในฐานข้อมูลยังเปิดได้ตามเดิม
// =====================================================================
const fs = require('fs'), path = require('path'), express = require('express');
const MB = 1024 * 1024, MAX_FILE = 12 * MB, MAX_USER = 300 * MB;

// ดูชนิดจากเนื้อไฟล์จริง ไม่เชื่อชื่อไฟล์หรือ Content-Type ที่ส่งมา
function kind(b) {
    if (b.length < 12) return null;
    if (b.readUInt32BE(0) === 0x89504e47) return ['png', 'image/png'];
    if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return ['jpg', 'image/jpeg'];
    if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return ['webp', 'image/webp'];
    if (/^GIF8[79]a/.test(b.toString('latin1', 0, 6))) return ['gif', 'image/gif'];
    return null;
}

// รูปแถมที่มากับเกม อ้างด้วยชื่อ art:ชื่อไฟล์
// ภาพวาดเส้น (.svg) ไม่ต้องใส่นามสกุล รูปแมพ (.webp) ใส่นามสกุลด้วย
const ART = new Set(fs.readdirSync(path.join(__dirname, 'public', 'art')).filter(f => /\.(svg|webp)$/.test(f)).map(f => 'art:' + f.replace(/\.svg$/, '')));

module.exports = function createImages({ app, db, dir, uid, save, userOf }) {
    const has = (id) => typeof id === 'string' && (ART.has(id) || Object.hasOwn(db.images, id));
    const used = (key) => Object.values(db.images).reduce((a, d) => a + (d?.by === key ? d.n : 0), 0);

    app.get('/img/:id', (req, res) => {
        const d = Object.hasOwn(db.images, req.params.id) && db.images[req.params.id]; if (!d) return res.status(404).end();
        res.set({ 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' });
        if (typeof d === 'object') return res.type(d.t).sendFile(d.f, { root: dir, dotfiles: 'deny' }, (e) => { if (e && !res.headersSent) res.status(404).end(); });
        const m = /^data:(image\/(?:png|jpeg|webp|gif));base64,(.+)$/.exec(d); if (!m) return res.status(404).end();
        res.type(m[1]).send(Buffer.from(m[2], 'base64'));
    });

    app.post('/upload',
        (req, res, next) => { req.who = userOf(String(req.get('x-token') || '')); req.who ? next() : res.status(401).json({ error: 'กรุณาล็อกอินก่อนอัปรูป' }); },
        express.raw({ type: () => true, limit: MAX_FILE }),
        (req, res) => {
            const b = req.body, k = Buffer.isBuffer(b) && kind(b); if (!k) return res.status(400).json({ error: 'ไฟล์นี้ไม่ใช่รูป ใช้ได้เฉพาะ PNG JPG WEBP และ GIF' });
            if (used(req.who.key) + b.length > MAX_USER) return res.status(413).json({ error: 'อัปรูปรวมเกิน 300 MB แล้ว' });
            const id = uid('img'), f = `${id}.${k[0]}`;
            try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, f), b); } catch (e) { console.error('บันทึกรูปไม่สำเร็จ:', e.message); return res.status(500).json({ error: 'เซิร์ฟเวอร์บันทึกรูปไม่สำเร็จ' }); }
            db.images[id] = { f, t: k[1], n: b.length, by: req.who.key, at: Date.now() }; save(); res.json({ id });
        });
    app.use('/upload', (e, req, res, next) => res.headersSent ? next(e) : res.status(e.status || 500).json({ error: e.type === 'entity.too.large' ? 'รูปใหญ่เกิน 12 MB' : 'อัปรูปไม่สำเร็จ' }));

    // ลบรูปเก่าของเจ้าของ เมื่อไม่มีใครใช้อยู่แล้วเท่านั้น
    function drop(id, key) {
        const d = Object.hasOwn(db.images, id) && db.images[id]; if (!d || d.by !== key || JSON.stringify([db.users, db.rooms]).includes(id)) return;
        delete db.images[id]; fs.rm(path.join(dir, d.f), { force: true }, () => { });
    }
    // รูปที่ไม่มีโต๊ะ ตัวละคร หรือคลังไหนใช้แล้วเกิน 7 วัน ลบทิ้งเอง พื้นที่จะได้ไม่เต็ม
    const KEEP = 7 * 864e5;
    function sweep(now = Date.now()) {
        const all = JSON.stringify([db.users, db.rooms]), old = Object.entries(db.images).filter(([id, d]) => d?.f && now - d.at > KEEP && !all.includes(id));
        for (const [id, d] of old) { delete db.images[id]; fs.rm(path.join(dir, d.f), { force: true }, () => { }); } if (old.length) save(); return old.length;
    }
    setInterval(sweep, 864e5).unref(); setTimeout(sweep, 6e4).unref();
    return { has, drop, sweep };
};
