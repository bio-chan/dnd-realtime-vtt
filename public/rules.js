// กติกากลางที่เซิร์ฟเวอร์กับเบราว์เซอร์ใช้ร่วมกัน: ชนิดดาเมจ ทักษะ การถนัด เลเวลอัป พรสวรรค์ และความยากของฉากสู้
// ดัดแปลงจาก SRD 5.2.1 (CC-BY-4.0) ส่วนพรสวรรค์และการเลือกทุกเลเวลคู่เป็นของเกมนี้เอง
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Rules = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const PATHS = typeof module !== 'undefined' && module.exports ? require('./paths.js') : typeof Paths !== 'undefined' ? Paths : null;
  const JOBS = typeof module !== 'undefined' && module.exports ? require('./jobs.js') : typeof Jobs !== 'undefined' ? Jobs : null;
  const mod = (v) => Math.floor(((v || 10) - 10) / 2), profOf = (lvl) => 2 + Math.floor((lvl - 1) / 4);

  // ---------- ชนิดดาเมจ: มากับหน้าตาเอฟเฟกต์ จึงไม่ต้องตั้งค่าเพิ่ม
  const TYPES = { slash: 'ฟัน', pierce: 'แทง', blunt: 'ทุบ', fire: 'ไฟ', ice: 'ความเย็น', lightning: 'สายฟ้า', thunder: 'เสียง', acid: 'กรด', poison: 'พิษ', holy: 'แสงศักดิ์สิทธิ์', necro: 'ความมืด', psychic: 'จิตใจ', arcane: 'พลังเวท' };
  const FX_TYPE = { arrow: 'pierce', bullet: 'pierce', nature: 'blunt', heal: '' };
  const typeOfFx = (fx) => TYPES[fx] ? fx : FX_TYPE[fx] || '';
  // รูปของอาวุธดูจากชื่อ อาวุธเริ่มต้นทุกอาชีพและที่ตั้งชื่อเองจึงไม่กลายเป็นดาบไปหมด
  const WEAPON_ICONS = [[/กรด|ขวดยา|บีกเกอร์/, 'round-bottom-flask'], [/ระเบิด|ขวด|bomb/i, 'molotov'], [/ปืน|gun/i, 'pistol-gun'], [/หน้าไม้|crossbow/i, 'crossbow'], [/ธนู|bow/i, 'bow-arrow'], [/หอก|ส้อม|ตรีศูล|สามง่าม|spear/i, 'trident'], [/ขวาน|axe/i, 'battle-axe'], [/ไมโครโฟน/, 'sonic-shout'], [/แส้|whip/i, 'rope-coil'], [/หมัด|กำปั้น|fist/i, 'punch'],
    [/ค้อน|กระบอง|ประแจ|เบสบอล|พลอง|กระทะ|hammer|mace/i, 'warhammer'], [/ไม้เท้า|คทา|staff|wand/i, 'wizard-staff'], [/มีด|dagger|knife/i, 'plain-dagger'], [/คาตานะ|เคียว|katana/i, 'saber-slash'],
    [/ด้าย/, 'rope-coil'], [/การ์ด/, 'pawn'], [/ไม้ถู|ไม้เรียว/, 'wizard-staff'], [/กรงเล็บ/, 'bleeding-wound'], [/เข็ม/, 'plain-dagger'], [/พัด/, 'whirlwind'], [/กระเป๋า/, 'swap-bag'], [/หมวก/, 'visored-helm'], [/คีย์บอร์ด/, 'warhammer']];
  const iconOfWeapon = (name) => (WEAPON_ICONS.find(([re]) => re.test(String(name || ''))) || [0, 'broadsword'])[1];
  function typeOfWeapon(it) {
    if (!it) return 'blunt'; if (TYPES[it.dt]) return it.dt; const n = String(it.name || '');
    if (/ระเบิด|ไฟ|เพลิง|bomb/i.test(n)) return 'fire'; if (/กรด|acid/i.test(n)) return 'acid'; if (/กระบอง|ค้อน|ไม้เท้า|หมัด|พลอง|ตุ้ม|สลิง|ประแจ|ไม้เบสบอล|ไมโครโฟน|กระทะ|สนับมือ|mace|hammer|staff|club|fist/i.test(n)) return 'blunt';
    if (/หอก|ธนู|หน้าไม้|มีด|ปืน|เรเปียร์|ทวน|ลูกดอก|สามง่าม|bow|gun|dagger|spear|rapier|pistol|musket/i.test(n)) return 'pierce'; return 'slash';
  }
  const BODY = ['slash', 'pierce', 'blunt'];

  // ---------- เผ่า: สิ่งที่คำอธิบายเผ่าบอกไว้ ระบบคิดให้จริง
  const RACE_RES = { dragonborn: ['fire'], tiefling: ['fire'], dwarf: ['poison'], warforged: ['poison'], aasimar: ['holy', 'necro'], genasi: ['lightning', 'ice'], triton: ['ice'], goliath: ['ice'] };
  for (const r of (typeof module !== 'undefined' && module.exports ? require('./races-more.js') : typeof RacesMore !== 'undefined' ? RacesMore : null)?.LIST || []) RACE_RES[r.k] = r.res;

  // แพ้ 2 เท่า ทนครึ่งหนึ่ง กันได้หมด 0 ถ้าทั้งแพ้ทั้งทนให้หักล้างกัน
  function affinity(type, o) {
    if (!type) return 1; if ((o.imm || []).includes(type)) return 0;
    const res = (o.res || []).includes(type), vul = (o.vul || []).includes(type); return res && vul ? 1 : res ? .5 : vul ? 2 : 1;
  }

  // ---------- ทักษะ 18 อย่างตาม SRD
  const SKILLS = [['athletics', 'ใช้แรงกาย', 'STR'], ['acrobatics', 'กายกรรม', 'DEX'], ['stealth', 'ลอบเร้น', 'DEX'], ['sleight', 'มือไว', 'DEX'], ['arcana', 'เวทมนตร์', 'INT'], ['history', 'ประวัติศาสตร์', 'INT'],
    ['investigate', 'สืบสวน', 'INT'], ['nature', 'ธรรมชาติ', 'INT'], ['religion', 'ศาสนา', 'INT'], ['perception', 'สังเกต', 'WIS'], ['insight', 'อ่านใจคน', 'WIS'], ['medicine', 'รักษาโรค', 'WIS'], ['animal', 'เข้าใจสัตว์', 'WIS'],
    ['survival', 'เอาตัวรอดในป่า', 'WIS'], ['persuade', 'เกลี้ยกล่อม', 'CHA'], ['deceive', 'หลอกลวง', 'CHA'], ['threaten', 'ข่มขู่', 'CHA'], ['perform', 'การแสดง', 'CHA']].map(([k, n, stat]) => ({ k, n, stat }));
  const SKILL = Object.fromEntries(SKILLS.map(s => [s.k, s]));
  // ถนัดทอยป้องกัน 2 ค่า และทักษะประจำอาชีพ
  const CLASS = {
    fighter: ['STR CON', 'athletics perception threaten'], barbarian: ['STR CON', 'athletics survival threaten'], paladin: ['WIS CHA', 'athletics religion persuade'], knight: ['STR CON', 'athletics insight persuade'],
    ranger: ['STR DEX', 'survival stealth perception nature'], beastmaster: ['STR DEX', 'animal survival perception'], rogue: ['DEX INT', 'stealth sleight acrobatics investigate'], assassin: ['DEX INT', 'stealth deceive acrobatics perception'],
    gunslinger: ['DEX CHA', 'sleight perception acrobatics'], monk: ['STR DEX', 'acrobatics insight stealth'], samurai: ['STR WIS', 'athletics insight history'], cleric: ['WIS CHA', 'medicine religion insight'],
    druid: ['INT WIS', 'nature animal survival'], shaman: ['WIS CHA', 'medicine nature religion'], bard: ['DEX CHA', 'perform persuade deceive insight'], wizard: ['INT WIS', 'arcana history investigate'],
    necromancer: ['INT WIS', 'arcana religion medicine'], sorcerer: ['CON CHA', 'arcana deceive persuade'], warlock: ['WIS CHA', 'arcana deceive threaten'], spellblade: ['STR INT', 'athletics arcana perception'],
    artificer: ['CON INT', 'investigate arcana sleight'], alchemist: ['CON INT', 'medicine nature investigate'], custom: ['CON WIS', 'perception persuade investigate'],
  };
  const EXPERT = { rogue: ['stealth', 'sleight'], assassin: ['stealth', 'deceive'], bard: ['perform', 'persuade'], ranger: ['survival'] };
  const HD = { barbarian: 12, fighter: 10, paladin: 10, knight: 10, ranger: 10, beastmaster: 10, samurai: 10, wizard: 6, necromancer: 6, sorcerer: 6 };
  const MARTIAL = new Set(['fighter', 'barbarian', 'paladin', 'knight', 'ranger', 'beastmaster', 'gunslinger', 'monk', 'samurai', 'spellblade']);
  for (const j of JOBS?.LIST || []) { CLASS[j.k] = [j.saves, j.skills]; if (j.expert) EXPERT[j.k] = j.expert; if (j.hd !== 8) HD[j.k] = j.hd; if (j.martial) MARTIAL.add(j.k); }
  const cls = (ch) => CLASS[ch?.classKey] || CLASS.custom, savesOf = (ch) => cls(ch)[0].split(' '), hitDie = (ch) => HD[ch?.classKey] || 8;
  const hasFeat = (ch, k) => !!ch?.feats?.includes(k);
  function skillsOf(ch) {
    if (Array.isArray(ch?.prof)) return ch.prof; const l = cls(ch)[1].split(' ');
    if (ch?.raceKey === 'halfelf') for (const k of ['persuade', 'insight', 'perception', 'history']) if (l.length < cls(ch)[1].split(' ').length + 2 && !l.includes(k)) l.push(k); return l;
  }
  // บวกเท่าไรเวลาทอยทักษะ -> { n, known, expert }
  // โบนัสตอนทอยลำดับเริ่มสู้ ใช้ทั้งตอนทอยจริงและบนแผ่นตัวละคร
  const initBonus = (ch, lvl) => mod(ch?.stats?.DEX) + (hasFeat(ch, 'alert') ? 5 : 0) + (ch?.raceKey === 'harengon' ? profOf(lvl) : 0) - 2 * exhaustion(ch?.statuses);
  function skillBonus(ch, key, lvl) {
    const s = SKILL[key], p = profOf(lvl), known = skillsOf(ch).includes(key), expert = known && !!EXPERT[ch?.classKey]?.includes(key), half = !known && hasFeat(ch, 'jack');
    return { n: mod(ch.stats[s.stat]) + (expert ? p * 2 : known ? p : half ? Math.floor(p / 2) : 0), known, expert };
  }
  const saveBonus = (ch, stat, lvl) => mod(ch.stats[stat]) + (savesOf(ch).includes(stat) ? profOf(lvl) : 0) + (hasFeat(ch, 'resolve') ? 1 : 0);
  // ตีได้กี่ครั้งต่อแอ็กชันโจมตี
  const attacks = (ch, lvl) => !MARTIAL.has(ch?.classKey) || lvl < 5 ? 1 : ch.classKey === 'fighter' && lvl >= 11 ? (lvl >= 20 ? 4 : 3) : 2;
  // คาถาพื้นฐานแรงขึ้นที่เลเวล 5, 11, 17
  const cantripDice = (lvl) => 1 + (lvl >= 5) + (lvl >= 11) + (lvl >= 17);
  const timesDice = (expr, n) => n < 2 ? expr : String(expr).replace(/(\d*)d(\d+)/g, (_, a, b) => `${(+a || 1) * n}d${b}`);

  // ---------- เหนื่อยล้ามีขั้น: ทอยทุกอย่าง -2 ต่อขั้น เดินช้าลง 5 ฟุตต่อขั้น ครบ 6 คือตาย
  const exhaustion = (st) => { const s = (st || []).find(x => /Exhaustion|เหนื่อยล้า/.test(x)); return s ? +(/(\d)/.exec(s)?.[1] || 1) : 0; };
  const exhaustName = (n) => n > 1 ? `เหนื่อยล้า ${n} (Exhaustion)` : 'เหนื่อยล้า (Exhaustion)';

  // ---------- พรสวรรค์: เลือกได้ทุกเลเวลคู่ ทุกอย่างมีผลจริงที่ระบบคิดให้
  const FEATS = [
    { k: 'tough', n: 'อึดเป็นพิเศษ', icon: 'health-increase', d: 'HP สูงสุด +2 ต่อเลเวล รวมเลเวลที่ผ่านมาแล้ว', for: 'front' },
    { k: 'stone', n: 'หนังหนา', icon: 'breastplate', d: 'AC +1 ตลอดเวลา', for: 'front' },
    { k: 'savage', n: 'มือหนัก', icon: 'muscle-up', d: 'ดาเมจจากอาวุธ +2 ทุกครั้ง', for: 'front archer' },
    { k: 'keen', n: 'จ้องจุดตาย', icon: 'bullseye', d: 'ทอยโจมตีได้ 19 หรือ 20 ก็เป็นคริติคอล', for: 'front archer' },
    { k: 'cleave', n: 'ล้มแล้วต่อ', icon: 'sword-spin', d: 'ตีด้วยอาวุธจนศัตรูล้ม ได้ตีเพิ่มทันทีหนึ่งครั้งต่อเทิร์น', for: 'front' },
    { k: 'sentinel', n: 'ไม่ให้ผ่าน', icon: 'visored-helm', d: 'โจมตีฉวยโอกาสโดนแล้ว ศัตรูหยุดเดินตรงนั้น', for: 'front' },
    { k: 'sharp', n: 'ตาเหยี่ยว', icon: 'bow-arrow', d: 'ยิงไกลไม่เสียเปรียบ และไม่สนที่กำบังบางส่วน', for: 'archer' },
    { k: 'swift', n: 'ขาไว', icon: 'run', d: 'เดินได้เพิ่ม 10 ฟุตทุกเทิร์น', for: 'archer sly' },
    { k: 'alert', n: 'ตื่นตัวเสมอ', icon: 'eyeball', d: 'บวก 5 ตอนทอยลำดับ และไม่เคยถูกจู่โจมโดยไม่รู้ตัว', for: 'archer sly' },
    { k: 'jack', n: 'รู้ทุกเรื่องนิดหน่อย', icon: 'spell-book', d: 'ทักษะที่ไม่ถนัด บวกครึ่งหนึ่งของค่าความชำนาญ', for: 'sly' },
    { k: 'lucky', n: 'ดวงแข็ง', icon: 'charm', d: 'พักยาวเสร็จได้แรงบันดาลใจหนึ่งครั้งเสมอ', for: 'sly mage healer' },
    { k: 'calm', n: 'ใจนิ่ง', icon: 'crystal-ball', d: 'โดนตีแล้วทอยรักษาสมาธิของคาถาแบบได้เปรียบ', for: 'mage healer' },
    { k: 'pierce', n: 'เวทเจาะเกราะ', icon: 'crystal-bars', d: 'คาถาของคุณไม่ถูกลดดาเมจเพราะศัตรูทนธาตุนั้น', for: 'mage' },
    { k: 'well', n: 'บ่อเวทลึก', icon: 'potion-ball', d: 'SP สูงสุด +1 ต่อเลเวล รวมเลเวลที่ผ่านมาแล้ว', for: 'mage healer' },
    { k: 'medic', n: 'หมอสนาม', icon: 'healing', d: 'ท่ารักษาทุกท่าฟื้นเพิ่มเท่าค่าความชำนาญ', for: 'healer' },
    { k: 'resolve', n: 'ใจสู้', icon: 'aura', d: 'ทอยป้องกันทุกแบบ +1', for: 'front mage healer sly' },
  ];
  const FEAT = Object.fromEntries(FEATS.map(f => [f.k, f]));
  const ROLE = { ranger: 'archer', gunslinger: 'archer', beastmaster: 'archer', rogue: 'sly', assassin: 'sly', monk: 'sly', bard: 'healer', cleric: 'healer', druid: 'healer', shaman: 'healer', wizard: 'mage', necromancer: 'mage', sorcerer: 'mage', warlock: 'mage', artificer: 'mage', alchemist: 'healer', spellblade: 'front' };
  const featsFor = (ch) => { const r = ROLE[ch?.classKey] || 'front', left = FEATS.filter(f => !hasFeat(ch, f.k)); return left.filter(f => f.for.includes(r)).concat(left.filter(f => !f.for.includes(r))); };
  const picksAt = (lvl) => lvl > 1 && lvl % 2 === 0 ? 1 : 0;
  const CASTER = new Set(['wizard', 'sorcerer', 'warlock', 'necromancer', 'cleric', 'druid', 'shaman', 'bard', 'artificer', 'alchemist']);
  for (const j of JOBS?.LIST || []) { ROLE[j.k] = j.r; if (j.sp) CASTER.add(j.k); }
  const gainAt = (ch) => ({ hp: Math.max(1, Math.floor(hitDie(ch) / 2) + 1 + mod(ch.stats.CON) + (hasFeat(ch, 'tough') ? 2 : 0)), sp: (CASTER.has(ch.classKey) ? 3 : 2) + (hasFeat(ch, 'well') ? 1 : 0) });

  // ---------- ความยากของฉากสู้: งบ XP ต่อคนต่อเลเวล (SRD 5.2.1 Combat Encounter Difficulty)
  const BUDGET = [[50, 75, 100], [100, 150, 200], [150, 225, 400], [250, 375, 500], [500, 750, 1100], [600, 1000, 1400], [750, 1300, 1700], [1000, 1700, 2100], [1300, 2000, 2600], [1600, 2300, 3100], [1900, 2900, 4100], [2200, 3700, 4700], [2600, 4200, 5400], [2900, 4900, 6200], [3300, 5400, 7800], [3800, 6100, 9800], [4500, 7200, 11700], [5000, 8700, 14200], [5500, 10700, 17200], [6400, 13200, 22000]];
  // ปรับตามผลที่บอตเล่นจริง (test/measure-balance.js): ตั้งแต่เลเวล 5 งบเดิมทำให้ปาร์ตี้ที่ไม่มีของวิเศษแพ้บ่อยเกินชื่อเกจ
  const FIT = (l) => l < 5 ? 1 : l < 7 ? .8 : .7;
  const budget = (levels) => levels.reduce((a, l) => { const b = BUDGET[Math.max(1, Math.min(20, l)) - 1], f = FIT(l); return a.map((v, i) => v + Math.round(b[i] * f)); }, [0, 0, 0]);
  const GAUGE = [['none', 'ไม่มีศัตรู'], ['easy', 'ง่ายมาก'], ['low', 'ง่าย'], ['mid', 'พอดี'], ['high', 'โหด'], ['deadly', 'อันตรายถึงตาย']];
  function gauge(levels, xp) {
    const [a, b, c] = budget(levels.length ? levels : [1]), i = !xp ? 0 : xp <= a * .6 ? 1 : xp <= a * 1.15 ? 2 : xp <= b * 1.15 ? 3 : xp <= c * 1.15 ? 4 : 5; return { k: GAUGE[i][0], n: GAUGE[i][1], i, xp, max: c };
  }

  // ---------- ลักษณะพิเศษของมอนสเตอร์ คำอธิบายนี้โชว์ให้ DM
  const TRAITS = {
    pack: ['รุมกัด', 'ได้เปรียบเมื่อมีพวกเดียวกันยืนติดเป้าหมาย'], magres: ['ต้านเวท', 'ได้เปรียบเวลาทอยป้องกันคาถา'], tough: ['ไม่ยอมตาย', 'HP หมดแล้วทอยความอึด ผ่านก็ลุกเหลือ 1 ยกเว้นโดนแสงศักดิ์สิทธิ์หรือคริติคอล'],
    nimble: ['ลื่นไหล', 'เดินหนีได้โดยไม่โดนฉวยโอกาส'], ambush: ['ซุ่มโจมตี', 'รอบแรกโจมตีได้เปรียบ'], blood: ['คลั่งเลือด', 'ได้เปรียบกับเป้าหมายที่บาดเจ็บ'], shade: ['กลืนกับเงา', 'แมพมืดโจมตีได้เปรียบ แมพสว่างเสียเปรียบ'], coward: ['ใจเสาะ', 'HP น้อยแล้วถอยหนี'],
    fly: ['บินได้', 'ข้ามพื้นเดินยาก ลาวา และกับดักบนพื้นได้'], swarm: ['ฝูง', 'อาวุธฟัน แทง ทุบโดนครึ่งเดียว HP เหลือครึ่งแล้วตีเบาลงครึ่งหนึ่ง'], charge: ['พุ่งชน', 'วิ่งมา 20 ฟุตขึ้นไปก่อนตี ดาเมจครั้งแรกแรงขึ้น'],
  };
  // ---------- ผลต่อเนื่องที่ผูกกับสถานะ: o.eff[ชื่อสถานะ] = { ac, atk, ... } นับเฉพาะสถานะที่ยังติดตัวอยู่ จึงหายไปพร้อมกันเสมอ
  // ac spd regen เป็นตัวเลข · atk sv เป็นตัวเลขหรือเต๋า ('1d4' '-1d4') · xd xt ดาเมจเพิ่มต่อการตี · res imm vul ธาตุ · adv ตีได้เปรียบ · guard คนตีเสียเปรียบ · th tht สวนคนตีประชิด · weak ดาเมจเหลือครึ่ง · stop ทำอะไรไม่ได้
  function cleanMod(d) {
    if (!d || typeof d !== 'object') return null; const o = {}, DICE = /^-?\d{0,2}d\d{1,3}([+-]\d{1,3})?$/;
    for (const k of ['ac', 'spd', 'regen']) { const v = Math.max(-60, Math.min(60, Math.round(+d[k] || 0))); if (v) o[k] = v; }
    for (const k of ['atk', 'sv']) { if (DICE.test(d[k])) o[k] = d[k]; else { const v = Math.max(-20, Math.min(20, Math.round(+d[k] || 0))); if (v) o[k] = v; } }
    for (const k of ['xd', 'th']) if (DICE.test(d[k]) || /^\d{1,3}$/.test(d[k])) o[k] = String(d[k]); for (const k of ['xt', 'tht']) if (TYPES[d[k]]) o[k] = d[k];
    for (const k of ['res', 'imm', 'vul']) { const l = (Array.isArray(d[k]) ? d[k] : []).filter(t => TYPES[t]); if (l.length) o[k] = l; } for (const k of ['adv', 'guard', 'weak', 'stop']) if (d[k]) o[k] = true;
    return Object.keys(o).length ? o : null;
  }
  const mods = (o) => o?.eff || o?.path ? (o.eff ? (o.statuses || []).map(s => o.eff[s]).filter(Boolean) : []).concat(PATHS && o.path ? PATHS.modsOf(o) : []) : [];
  const sum = (o, k) => mods(o).reduce((a, m) => a + (+m[k] || 0), 0), any = (o, k) => mods(o).some(m => m[k]), all = (o, k) => mods(o).flatMap(m => m[k] || []);
  const modText = (m) => !m ? [] : [m.ac && `AC ${m.ac > 0 ? '+' : ''}${m.ac}`, m.atk && `โจมตี ${/^-/.test(m.atk) ? '' : '+'}${m.atk}`, m.sv && `ทอยป้องกัน ${/^-/.test(m.sv) ? '' : '+'}${m.sv}`, m.xd && `ตีแรงขึ้น ${m.xd}${m.xt ? ' ' + TYPES[m.xt] : ''}`, m.spd && `เดิน ${m.spd > 0 ? '+' : ''}${m.spd} ฟุต`, m.adv && 'โจมตีได้เปรียบ', m.guard && 'คนตีใส่เสียเปรียบ', m.regen && `ฟื้น ${m.regen} HP ทุกตา`,
    m.th && `คนตีประชิดโดนสวน ${m.th}`, m.res && `ทน${m.res.map(t => TYPES[t]).join(' ')}`, m.imm && `กัน${m.imm.map(t => TYPES[t]).join(' ')}`, m.vul && `แพ้${m.vul.map(t => TYPES[t]).join(' ')}`, m.weak && 'ดาเมจเหลือครึ่ง', m.stop && 'ทำอะไรไม่ได้'].filter(Boolean);
  const RARITY = ['ทั่วไป', 'พิเศษ', 'หายาก', 'หายากมาก', 'ในตำนาน'];
  // ---------- กติกาเสริมที่ DM เปิดปิดได้ (ผลจริงอยู่ใน house.js) [คีย์, ชื่อ, คำอธิบาย, ใช้ได้เฉพาะโหมดจริงจัง]
  const HOUSE = [
    ['ตีมันขึ้น', [['flank', 'โอบสองข้าง', 'เพื่อนยืนคนละฝั่งของศัตรู ตีประชิดได้ +2', true], ['crit', 'คริติคอลแรงขึ้น', 'ดาเมจเต็มลูก บวกทอยอีกครั้ง'], ['mastery', 'ท่าเฉพาะอาวุธ', 'สายนักสู้ตีแล้วผลัก ล้ม หรือฟันต่อเนื่อง แล้วแต่อาวุธ'], ['minion', 'ลูกกระจ๊อก', 'ศัตรูที่อ่อนกว่าปาร์ตี้มาก โดนทีเดียวล้ม']]],
    ['ศัตรูฉลาดขึ้น', [['morale', 'เสียขวัญแล้วหนี', 'พวกล้มไปครึ่งหนึ่ง ที่เหลืออาจวิ่งหนี ได้ XP เหมือนเดิม'], ['lair', 'รังบอส', 'บอสอยู่ในฉาก ทุกรอบสถานที่จะเล่นงานปาร์ตี้หนึ่งอย่าง']]],
    ['โหดขึ้น', [['fumble', 'พลาดท่า', 'ทอยได้ 1 แล้วล้ม เสียจังหวะ หรือโดนสวน'], ['wounds', 'บาดแผลติดตัว', 'HP หมดแล้วได้แผลหนึ่งอย่าง หายเมื่อพักยาว'], ['gritty', 'พักแล้วหายไม่หมด', 'พักยาวฟื้น HP กับ SP แค่ครึ่งเดียว'], ['oneitem', 'ใช้ของได้ตาละชิ้น', 'ตอนต่อสู้ ใช้ได้เฉพาะตาตัวเอง'], ['reinit', 'ทอยลำดับใหม่ทุกรอบ', 'ไม่มีใครรู้ว่ารอบหน้าใครเล่นก่อน']]],
  ], HOUSE_KEYS = new Set(HOUSE.flatMap(g => g[1].map(x => x[0])));
  const WOUNDS = [['แขนเจ็บ (Hurt Arm)', { atk: -1 }], ['ขาเจ็บ (Hurt Leg)', { spd: -10 }], ['ซี่โครงร้าว (Cracked Rib)', { sv: -1 }], ['ไหล่หลุด (Bad Shoulder)', { ac: -1 }]];
  const SKY = { '': ['ปกติ', ''], rain: ['ฝนตก', 'ดาเมจไฟเหลือครึ่งเดียว'], snow: ['หิมะตก', 'ทุกคนเดินช้าลง 10 ฟุต ยกเว้นตัวที่บินได้'], wind: ['ลมแรง', 'ยิงธนู ปืน และขว้างของเสียเปรียบ'], mist: ['หมอกลง', 'เป้าหมายไกลกว่า 30 ฟุตโจมตีเสียเปรียบ'] };
  // ท่าเฉพาะอาวุธตาม SRD 5.2 จับจากชื่ออาวุธ ทั้งไทยและอังกฤษ ตัวที่เจาะจงกว่าอยู่ก่อน
  const MASTER = { cleave: ['ฟันกวาด', 'ตีโดนแล้วคมเลยไปโดนอีกตัวที่ยืนติดกัน'], graze: ['เฉียดก็เจ็บ', 'ตีพลาดก็ยังโดนดาเมจนิดหน่อย'], nick: ['มือไว', 'ตีโดนแล้วตีได้อีกครั้ง ตาละหนึ่งหน'], push: ['กระแทกถอย', 'ตีโดนแล้วผลักถอย 10 ฟุต'], sap: ['เบี่ยงจังหวะ', 'ตีโดนแล้วเป้าหมายโจมตีเสียเปรียบหนึ่งตา'], slow: ['ถ่วงขา', 'ตีโดนแล้วเป้าหมายเดินได้ครึ่งเดียวหนึ่งตา'], topple: ['เกี่ยวล้ม', 'ตีโดนแล้วเป้าหมายอาจล้ม'], vex: ['จับทาง', 'ตีโดนแล้วโจมตีตัวเดิมครั้งหน้าได้เปรียบ'] };
  const ARMS = [['graze', /ดาบใหญ่|ดาบสองมือ|ง้าว|greatsword|glaive/i], ['cleave', /ขวานใหญ่|ขวานศึก|ฮัลเบิร์ด|greataxe|halberd/i], ['push', /กระบองใหญ่|ค้อนศึก|หน้าไม้ใหญ่|หน้าไม้หนัก|หลาว|greatclub|warhammer|pike|heavy crossbow/i], ['topple', /ไม้เท้า|ไม้พลอง|พลอง|ค้อนใหญ่|สามง่าม|ตรีศูล|ทวน|staff|maul|lance|trident/i], ['slow', /ธนูยาว|หน้าไม้|สลิง|แส้|ปืนยาว|ปืนคาบ|longbow|crossbow|sling|whip|musket|rifle/i], ['nick', /มีด|กริช|เคียว|dagger|knife|sickle|scimitar/i], ['vex', /ธนู|ปืน|เรเปียร์|ดาบสั้น|ขวาน|bow|gun|pistol|rapier|shortsword|axe/i], ['sap', /ดาบ|คาตานะ|หอก|กระบอง|คทา|ค้อน|sword|katana|spear|mace|flail|hammer|club/i]];
  const mastery = (name, cls) => { if (!MARTIAL.has(cls) && cls !== 'rogue' && cls !== 'assassin') return null; const x = ARMS.find(([, re]) => re.test(String(name || ''))); return x ? { k: x[0], n: MASTER[x[0]][0], d: MASTER[x[0]][1] } : null; };
  const concDc = (dmg) => Math.min(30, Math.max(10, Math.floor(dmg / 2)));
  return { mod, profOf, TYPES, BODY, typeOfFx, typeOfWeapon, iconOfWeapon, RACE_RES, affinity, SKILLS, SKILL, savesOf, hitDie, skillsOf, skillBonus, saveBonus, initBonus, attacks, cantripDice, timesDice, exhaustion, exhaustName, FEATS, FEAT, hasFeat, featsFor, picksAt, gainAt, budget, gauge, cleanMod, mods, sum, any, all, modText, TRAITS, RARITY, concDc, HOUSE, HOUSE_KEYS, WOUNDS, SKY, mastery };
});
