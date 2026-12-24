// อ่านประโยคที่ผู้เล่นพิมพ์ แล้วเดาว่าควรทอยอะไรและเกิดผลแบบไหน
// ใช้ชุดเดียวกันทั้งจอ DM (ค่าเริ่มต้นที่แก้ได้) และ DM เอไอฝั่งเซิร์ฟเวอร์
const Guess = (() => {
const Rules = typeof module !== 'undefined' && module.exports ? require('./rules.js') : globalThis.Rules || window.Rules;
const EFF0 = () => ({ dmg: '', heal: '', status: '', rounds: 0, push: 0, size: 0, move: false, fx: 'slash', sp: 0, half: false });
const HINTS = [[/ผลัก|ถีบ|กระแทก|พุ่งชน/, 'STR', { push: 2, status: 'ล้มลง (Prone)' }, 1], [/จับ|รัด|มัด|ล็อก|กอด/, 'STR', { status: 'ถูกจับ (Grappled)', rounds: 2 }, 1], [/ไฟ|เผา|จุด|ระเบิด|น้ำมัน/, 'DEX', { dmg: '2d6', fx: 'fire', size: 10 }], [/น้ำแข็ง|แช่แข็ง|ลื่น/, 'INT', { status: 'ล้มลง (Prone)', fx: 'ice', size: 10 }], [/สายฟ้า|ฟ้าผ่า/, 'INT', { dmg: '2d8', fx: 'lightning' }],
  [/ขว้าง|ปา(?!ก)|ยิง|เหวี่ยง|โยน/, 'DEX', { dmg: '1d6', fx: 'arrow' }], [/กระโดด|ปีน|โหน|โรยตัว|ไต่|วิ่งขึ้น/, 'DEX', { move: true }], [/ซ่อน|แอบ|ย่อง|พราง/, 'DEX', { status: 'ล่องหน (Invisible)', rounds: 1 }], [/ขู่|ข่ม|คำราม|ตะคอก/, 'CHA', { status: 'หวาดกลัว (Frightened)', rounds: 2 }], [/โน้มน้าว|หลอก|โกหก|เกลี้ยกล่อม|ขอร้อง|ขอให้|คุย|พูด|ถาม|ชวน|จีบ|ต่อรอง|ต่อราคา/, 'CHA', {}],
  [/สำรวจ|มองหา|ค้น|สังเกต|ฟัง|ดม|แกะรอย/, 'WIS', {}], [/รักษา|ปฐมพยาบาล|ทำแผล|ปลุก/, 'WIS', { heal: '1d6', fx: 'heal' }], [/อ่าน|จำ|ไข(?!่)|ถอดรหัส|รู้จัก|วิเคราะห์|เสก|ร่าย/, 'INT', { fx: 'arcane' }], [/งัด|พัง|(?<!คุ)ยก|ดัน(?!เจ)|แบก|ทุบ/, 'STR', {}], [/ทน|กลั้น|ดื่ม|ฝืน/, 'CON', {}], [/ฟัน|แทง|ต่อย|เตะ|โจมตี|ตี|กัด/, 'STR', { dmg: '1d8' }], [/หลบ|กลิ้ง|ขโมย|ล้วง|ปลดกับดัก|สะเดาะ/, 'DEX', {}]];
const SK_HINT = [[/ผลัก|ถีบ|กระแทก|จับ|รัด|มัด|ปีน|งัด|พัง|(?<!คุ)ยก|ดัน(?!เจ)|แบก/, 'athletics'], [/กระโดด|โหน|โรยตัว|ไต่|หลบ|กลิ้ง|ทรงตัว/, 'acrobatics'], [/ซ่อน|แอบ|ย่อง|พราง/, 'stealth'], [/ขโมย|ล้วง|สะเดาะ|ปลดกับดัก|สับเปลี่ยน/, 'sleight'], [/ขู่|ข่ม|คำราม|ตะคอก/, 'threaten'], [/หลอก|โกหก|ปลอม/, 'deceive'], [/โน้มน้าว|เกลี้ยกล่อม|ขอร้อง|ขอให้|จีบ|ต่อรอง|ต่อราคา|ชวน|ถาม|คุย|พูด/, 'persuade'], [/ร้องเพลง|เต้น|เล่นดนตรี|แสดง/, 'perform'], [/แกะรอย|ล่าสัตว์|หาอาหาร|นำทาง/, 'survival'], [/ค้น|ตรวจ|วิเคราะห์|ไข(?!่)|ถอดรหัส/, 'investigate'], [/สำรวจ|มองหา|สังเกต|ฟัง|ดม/, 'perception'], [/รักษา|ปฐมพยาบาล|ทำแผล/, 'medicine'], [/อ่านใจ|จับโกหก|ดูท่าที/, 'insight'], [/สวด|ภาวนา/, 'religion'], [/เวท|คาถา|รูน/, 'arcana']];
const SPEECH = /^(ขอ)?(ถาม|คุย|พูด|ชวน|จีบ|ต่อรอง|ต่อราคา|เล่า|บอก|เลี้ยง|หลอก|โกหก|โน้มน้าว|เกลี้ยกล่อม|ขอร้อง|ขอให้|ขอค่า|ขอลด|ปลอบ|ชม)/;
function suggest(a, { spells = [], byId, casual, tells } = {}) {
  const found = HINTS.find(([re]) => re.test(a.text)), s = a.card && spells.find(x => x.id === a.card.id), foe = a.target?.[0] === 'm', talk = !s && !/ขู่|ข่ม/.test(a.text) && (SPEECH.test(a.text.trim()) || (!found && byId(a.target)?.ally)), hit = talk ? [0, 'CHA', {}] : found, e = { ...EFF0(), ...(hit?.[2] || {}) };
  if (s) Object.assign(e, { dmg: s.kind === 'heal' ? '' : (s.dmg || '').replace('W', '1d8'), heal: s.kind === 'heal' ? s.dmg : '', status: s.status || e.status, rounds: s.rounds || e.rounds, push: s.push || e.push, size: s.shape ? s.size : e.size, fx: s.fx, sp: s.cost, move: s.kind === 'teleport' || e.move });
  if (!foe && !a.at && e.push) e.push = 0; if (!a.at) e.move = false;
  if (!s && !a.at && (!foe || byId(a.target)?.ally) && (e.dmg || /Prone|Grappled|Frightened/.test(e.status))) Object.assign(e, EFF0());      // ไม่มีศัตรูเป็นเป้า: อย่าเดาผลร้ายให้ เดี๋ยวโดนคนทำเอง
  const u = a.use, dealt = Object.values({ ...e, fx: '' }).some(v => v && v !== 'slash'), handOn = !!u && (u.prop ? /หยิบ|เก็บ|เอา/ : u.ch === 'C' ? /เปิด/ : /เปิด|ปิด|พัง|สะเดาะ|ถีบ|งัด/).test(a.text);
  const fallen = a.target?.[0] === 'p' && byId(a.target)?.char.hp <= 0; if (fallen && !s) Object.assign(e, { ...EFF0(), heal: '1d4', fx: 'heal' });      // เข้าไปช่วยเพื่อนที่ล้ม
  const sk = s ? '' : fallen ? 'medicine' : talk ? /หลอก|โกหก/.test(a.text) ? 'deceive' : 'persuade' : SK_HINT.find(([re]) => re.test(a.text))?.[1] || '';
  return { id: a.id, verdict: (fallen && casual) || (u && !/แอบฟัง|กับดัก|สะเดาะ|พัง|งัด/.test(a.text)) ? 'yes' : 'roll', tell: !!tells, say: '', sayNo: '', give: '', act: handOn, more: (dealt || fallen) && !u, skill: sk, guess: !s && !hit && !sk, stat: Rules.SKILL[sk]?.stat || hit?.[1] || (s ? 'INT' : 'WIS'), dc: fallen ? 10 : 15, mode: 'NORMAL', prof: true, contest: !!(hit?.[3] && foe), hide: false, reason: '', cost: a.when === 'turn', eff: e, bad: '' };
}
return { EFF0, HINTS, SK_HINT, SPEECH, suggest };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Guess;
