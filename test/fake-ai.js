// Claude ปลอมสำหรับเทสต์: ไม่ต่อเน็ต ไม่เสียเงิน ตอบตามรูปแบบที่ขอ และจดคำขอไว้ในไฟล์ให้เทสต์ตรวจ
const fs = require('fs'), LOG = process.env.AI_DM_FAKE_LOG; let n = 0;
const reply = (o, stop = 'end_turn') => ({ stop_reason: stop, content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: typeof o === 'string' ? o : JSON.stringify(o) }] });
module.exports = { beta: { messages: { async create(q) {
    fs.appendFileSync(LOG, JSON.stringify(q) + '\n'); const mode = fs.existsSync(LOG + '.mode') ? fs.readFileSync(LOG + '.mode', 'utf8') : ''; await new Promise(r => setTimeout(r, 15));
    if (/^\d+$/.test(mode)) throw Object.assign(new Error('fake ' + mode), { status: +mode }); if (mode === 'refusal') return reply('', 'refusal'); if (mode === 'cut') return reply('{"say":"คร', 'max_tokens'); if (mode === 'junk') return reply('ไม่ใช่ JSON');
    const has = Object.keys(q.output_config.format.schema.properties), text = q.messages[0].content;
    if (has.includes('fact')) return reply({ say: 'เอไอตอบเป็น NPC ' + ++n, mood: 1, fact: null, skill: null, job: false });
    if (has.includes('foes')) { n++; return reply({ title: 'ฉากสด ' + n, say: 'เล่าสดครั้งที่ ' + n, place: n === 1 ? 'harbor' : 'ไม่มีที่นี่', choices: n === 2 ? [] : [{ text: 'เคาะประตูเรือ', skill: 'perception', dc: 99 }, { text: 'เดินต่อไป', skill: 'แฮกระบบ', dc: 1 }], foes: n === 3 ? [{ name: 'หนูยักษ์', n: 50 }, { name: 'พระเจ้าผู้สร้างโลก', n: 1 }] : [], loot: 'small', end: n === 5, memo: 'จำฉาก ' + n }); }
    if (has.includes('kind')) { const said = (text.match(/ขอทำ: <player>(.*?)<\/player>/) || [])[1] || ''; const id = (text.match(/(\S+:\S+) = เลือกฉันสิ/) || [])[1] || null; return reply({ kind: /บิน/.test(said) ? 'no' : /ถาม/.test(said) ? 'yes' : 'roll', skill: 'athletics', dc: 999, say: 'เอไอว่าได้', sayNo: 'เอไอว่าพลาด', effect: 'damage', power: 'big', item: /หยิบ/.test(said) ? 'ก้อนหินกลม' : null, choice: id, next: true }); }
    return reply({ say: 'เอไอเล่าแทนบท ' + ++n });
} } } };
