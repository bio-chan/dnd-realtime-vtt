// ห้องวาดแมพ: เปิดหน้าเว็บที่วาดทุกแมพใน content/places.js แล้วบันทึกเป็น public/art/place-*.webp
// ใช้ตอนทำงานเท่านั้น เกมไม่ได้เรียกไฟล์นี้   node tools/paint/serve.js
const fs = require('fs'), path = require('path'), express = require('express'), { mark } = require('./mark.js');
const app = express(), ART = path.join(__dirname, '..', '..', 'public', 'art'), PORT = process.env.PORT || 3066;
app.use(express.static(__dirname, { etag: false, maxAge: 0 }));
app.use('/art', express.static(ART));
app.get('/places', (req, res) => { for (const k of Object.keys(require.cache)) if (/[\\/]content[\\/]/.test(k)) delete require.cache[k]; const P = require('../../content/places.js'); res.json(Object.keys(P.all).map(P.sheet)); });
app.post('/save/:name', express.raw({ type: () => true, limit: '20mb' }), (req, res) => {
    if (!/^(place-[a-z0-9-]+(\.s)?|map-town\.s)$/.test(req.params.name) || req.body.toString('latin1', 8, 12) !== 'WEBP') return res.status(400).end();
    const id = /^place-([a-z0-9-]+)$/.exec(req.params.name)?.[1]; if (id) { const f = path.join(__dirname, 'painted.json'), all = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {}; all[id] = mark(require('../../content/places.js').sheet(id)); fs.writeFileSync(f, JSON.stringify(all, null, 1) + '\n'); }
    fs.writeFileSync(path.join(ART, req.params.name + '.webp'), req.body); res.json({ n: req.body.length });
});
app.listen(PORT, '127.0.0.1', () => console.log('ห้องวาดแมพ http://localhost:' + PORT));
