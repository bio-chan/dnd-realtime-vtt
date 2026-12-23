// กติกากลางที่เซิร์ฟเวอร์กับเบราว์เซอร์ใช้ร่วมกัน: ชนิดดาเมจ ทักษะ การถนัด เลเวลอัป พรสวรรค์ และความยากของฉากสู้
// ดัดแปลงจาก SRD 5.2.1 (CC-BY-4.0) ส่วนพรสวรรค์และการเลือกทุกเลเวลคู่เป็นของเกมนี้เอง
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Rules = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const mod = (v) => Math.floor(((v || 10) - 10) / 2), profOf = (lvl) => 2 + Math.floor((lvl - 1) / 4);

  // ---------- ชนิดดาเมจ: มากับหน้าตาเอฟเฟกต์ จึงไม่ต้องตั้งค่าเพิ่ม
  const TYPES = { slash: 'ฟัน', pierce: 'แทง', blunt: 'ทุบ', fire: 'ไฟ', ice: 'ความเย็น', lightning: 'สายฟ้า', thunder: 'เสียง', acid: 'กรด', poison: 'พิษ', holy: 'แสงศักดิ์สิทธิ์', necro: 'ความมืด', psychic: 'จิตใจ', arcane: 'พลังเวท' };
  const FX_TYPE = { arrow: 'pierce', bullet: 'pierce', nature: 'blunt', heal: '' };
  const typeOfFx = (fx) => TYPES[fx] ? fx : FX_TYPE[fx] || '';
  function typeOfWeapon(it) {
    if (!it) return 'blunt'; if (TYPES[it.dt]) return it.dt; const n = String(it.name || '');
    if (/ระเบิด|ไฟ|เพลิง|bomb/i.test(n)) return 'fire'; if (/กระบอง|ค้อน|ไม้เท้า|หมัด|พลอง|ตุ้ม|สลิง|mace|hammer|staff|club|fist/i.test(n)) return 'blunt';
    if (/หอก|ธนู|หน้าไม้|มีด|ปืน|เรเปียร์|ทวน|ลูกดอก|สามง่าม|bow|gun|dagger|spear|rapier|pistol|musket/i.test(n)) return 'pierce'; return 'slash';
  }
  const BODY = ['slash', 'pierce', 'blunt'];

  // ---------- เผ่า: สิ่งที่คำอธิบายเผ่าบอกไว้ ระบบคิดให้จริง
  const RACE_RES = { dragonborn: ['fire'], tiefling: ['fire'], dwarf: ['poison'], warforged: ['poison'], aasimar: ['holy', 'necro'], genasi: ['lightning', 'ice'], triton: ['ice'], goliath: ['ice'] };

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
  const cls = (ch) => CLASS[ch?.classKey] || CLASS.custom, savesOf = (ch) => cls(ch)[0].split(' '), hitDie = (ch) => HD[ch?.classKey] || 8;
  const hasFeat = (ch, k) => !!ch?.feats?.includes(k);
  function skillsOf(ch) {
    if (Array.isArray(ch?.prof)) return ch.prof; const l = cls(ch)[1].split(' ');
    if (ch?.raceKey === 'halfelf') for (const k of ['persuade', 'insight', 'perception', 'history']) if (l.length < cls(ch)[1].split(' ').length + 2 && !l.includes(k)) l.push(k); return l;
  }
  // บวกเท่าไรเวลาทอยทักษะ -> { n, known, expert }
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
  };
  const RARITY = ['ทั่วไป', 'พิเศษ', 'หายาก', 'หายากมาก', 'ในตำนาน'];
  const concDc = (dmg) => Math.min(30, Math.max(10, Math.floor(dmg / 2)));
  return { mod, profOf, TYPES, BODY, typeOfFx, typeOfWeapon, RACE_RES, affinity, SKILLS, SKILL, savesOf, hitDie, skillsOf, skillBonus, saveBonus, attacks, cantripDice, timesDice, exhaustion, exhaustName, FEATS, FEAT, hasFeat, featsFor, picksAt, gainAt, budget, gauge, TRAITS, RARITY, concDc };
});
