// อาชีพชุดเสริม: แนวอนิเมะ (anime) และคนธรรมดา (folk) ทุกอย่างของอาชีพหนึ่งอยู่ที่นี่ที่เดียว
// ข้อมูลตอนสร้างตัวละคร ทักษะ การ์ดประจำตัว และสายอาชีพ ไฟล์อื่น (data, rules, paths, spells) มาหยิบไปใช้
// ตัวละครและชื่อท่าคิดขึ้นเองทั้งหมด ไม่ได้ยกมาจากเรื่องใดเรื่องหนึ่ง
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Jobs = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const LIST = [];
  const around = (size, o) => ({ shape: 'self', size, ...o }), circle = (size, o) => ({ shape: 'circle', size, ...o }), cone = (size, o) => ({ shape: 'cone', size, ...o }), line = (size, o) => ({ shape: 'line', size, ...o });
  // การ์ด: [ชื่อ, ไอคอน, เลเวล, SP, kind, ระยะ, fx, { ช่องอื่น }, คำอธิบาย]
  const card = (id, [n, icon, lvl, cost, kind, range, fx, o, desc]) => ({ id, n, en: '', icon, classes: [], lvl, cost, kind, range, fx, shape: '', size: 0, dmg: '', save: '', half: false, status: '', rounds: 0, push: 0, drain: false, desc, job: true, ...o });
  // o: hd main cast gold wpn arm role diff saves skills expert martial r(สายฟีท) sp(ได้ SP มากต่อเลเวล) like(เรียนตำราเวทของอาชีพไหนได้) hero[ชื่อ, คำโปรย]
  // สาย: [รหัส, ชื่อ, ไอคอน, คำอธิบาย, ของติดตัว, การ์ดเลเวล 3, การ์ดเลเวล 9] รูปแบบเดียวกับ paths.js
  const job = (g, k, n, en, o, desc, cards, paths) => LIST.push({ g, k, n, en, cast: null, arm: ['', 0], gold: 80, diff: 'ง่าย', r: 'front', ...o, desc, cards: cards.map((c, i) => card('j' + k + (i + 1), c)), paths });

  // ================================================================ แนวอนิเมะ
  job('anime', 'ninja', 'นินจา', 'Ninja', { hd: 8, main: 'DEX', wpn: ['ดาบสั้นนินจา', '1d6'], arm: ['ชุดนินจา', 2], role: 'ตัวลุยว่องไว', saves: 'DEX INT', skills: 'stealth acrobatics sleight perception', expert: ['stealth', 'acrobatics'], martial: true, r: 'sly', like: 'rogue', hero: ['นินจาเงาจันทร์', 'ไว ซ่อนตัวเก่ง ปาดาว'] },
    'ซ่อนตัว ปาดาวกระจาย แยกเงาหลอกศัตรู แล้วพ่นไฟใส่ทั้งกลุ่ม ตัวบางแต่จับยากมาก',
    [['ปาดาวกระจาย', 'thrown-knife', 1, 0, 'attack', 60, 'arrow', { dmg: '1d6' }, 'ปาใส่ตัวที่อยู่ไกล ไม่เสีย SP'],
      ['แยกเงา', 'ninja-heroic-stance', 1, 2, 'buff', 0, 'arcane', { status: 'แยกเงา (Shadow Clones)', rounds: 3, mod: { guard: true }, quick: true }, 'มีร่างเงาวิ่งรอบตัว ใครโจมตีคุณเสียเปรียบ'],
      ['สลับกับท่อนไม้', 'wooden-crate', 1, 1, 'react', 0, 'nature', { when: 'hit', ac: 5 }, 'กำลังจะโดนตี ตรงนั้นเหลือแค่ท่อนไม้ AC +5'],
      ['วิ่งขึ้นกำแพง', 'run', 1, 0, 'free', 0, 'nature', { ask: 'วิ่งขึ้นไปถึงไหน แล้วเห็นอะไรจากตรงนั้น' }, 'วิ่งบนกำแพงหรือผิวน้ำได้ครู่หนึ่ง'],
      ['ม่านควันนินจา', 'poison-gas', 3, 2, 'zone', 30, 'arcane', circle(10, { fog: true, rounds: 3 }), 'ควันบังตา คนข้างในกับข้างนอกมองไม่เห็นกัน'],
      ['พ่นลูกไฟยักษ์', 'fireball', 5, 4, 'save', 60, 'fire', circle(15, { dmg: '6d6', save: 'DEX', half: true }), 'ประสานมือแล้วพ่นไฟลูกโตใส่ทั้งกลุ่ม'],
      ['พริบตาพันคม', 'sword-spin', 8, 6, 'save', 0, 'slash', around(15, { dmg: '8d6', save: 'DEX', half: true }), 'หายวับ แล้วฟันทุกคนรอบตัวก่อนใครทันกะพริบตา']],
    [['moon', 'เงาจันทร์', 'hidden', 'ฝีเท้าเบาจนไม่มีเสียง', { spd: 10 },
      ['ก้าวผ่านเงา', 'teleport', 2, 'teleport', 40, 'necro', { quick: true }, 'โผล่จากเงาอีกจุดแล้วยังลงมือได้'], ['ตัดคอในความมืด', 'plain-dagger', 5, 'attack', 'W', 'necro', { dmg: 'W+6d8' }, 'โผล่ข้างหลังแล้วฟันครั้งเดียว']],
    ['flame', 'สายไฟ', 'small-fire', 'ฝึกพ่นไฟจนชินความร้อน', { res: ['fire'] },
      ['ฝนดาวไฟ', 'burning-meteor', 2, 'save', 60, 'fire', circle(10, { dmg: '3d6', save: 'DEX', half: true }), 'ปาดาวติดไฟเป็นห่าฝน'], ['มังกรไฟเลื้อย', 'dragon-head', 5, 'save', 0, 'fire', line(60, { dmg: '7d6', save: 'DEX', half: true }), 'ไฟรูปมังกรพุ่งเป็นเส้นตรง']],
    ['toad', 'สายสัญญา', 'scroll-unfurled', 'มีเพื่อนตัวโตคอยช่วยให้ใจแข็ง', { sv: 1 },
      ['เรียกคางคกนินจา', 'scroll-unfurled', 2, 'summon', 30, 'nature', { pet: { n: 'คางคกนินจา', icon: 'art:frog', hp: 20, ac: 13, dmg: '1d8+2', dt: 'blunt', speed: 40, range: 10 }, rounds: 10 }, 'คางคกตัวโตออกมาสู้ข้างคุณ'], ['เรียกงูยักษ์', 'snake', 5, 'summon', 30, 'poison', { pet: { n: 'งูยักษ์', icon: 'art:serpent', hp: 55, ac: 15, dmg: '2d8+4', dt: 'poison', size: 2, speed: 40 }, rounds: 10 }, 'งูยักษ์เลื้อยออกจากม้วนคาถา']]]);

  job('anime', 'magical', 'สาวน้อยเวทมนตร์', 'Magical Guardian', { hd: 8, main: 'CHA', cast: 'CHA', sp: true, wpn: ['คทาหัวใจ', '1d6'], arm: ['ชุดแปลงร่าง', 3], role: 'สายเวทผสมซัพพอร์ต', saves: 'WIS CHA', skills: 'persuade insight perform', expert: ['persuade'], r: 'mage', like: 'sorcerer cleric', hero: ['เวทมนตร์สายรุ้ง', 'แปลงร่าง ยิงแสง ฮีลได้'] },
    'แปลงร่างแล้วสู้เพื่อเพื่อน ยิงแสงสีรุ้ง ปลอบคนให้หายเจ็บ จะเป็นสาวน้อยหรือหนุ่มน้อยก็ได้',
    [['ยิงดาวระยิบ', 'sparkles', 1, 0, 'attack', 90, 'holy', { dmg: '1d10' }, 'แสงรูปดาวพุ่งจากคทา ไม่เสีย SP'],
      ['แปลงร่าง', 'rainbow-star', 1, 2, 'buff', 0, 'holy', { status: 'แปลงร่าง (Transformed)', rounds: 10, mod: { ac: 2, atk: 1 }, quick: true }, 'ริบบิ้นหมุนรอบตัว ได้ AC +2 และโจมตี +1'],
      ['หัวใจให้กำลังใจ', 'health-increase', 1, 1, 'heal', 30, 'heal', { dmg: '2d6', up: '1d6' }, 'ส่งหัวใจไปหาเพื่อน แผลค่อย ๆ ปิด'],
      ['คุยกับตัวนำโชค', 'conversation', 1, 0, 'free', 0, 'holy', { ask: 'ตัวนำโชครู้อะไรเกี่ยวกับที่นี่บ้าง' }, 'ถามเพื่อนตัวจิ๋วที่พูดได้ข้างตัวคุณ'],
      ['ริบบิ้นรัดตัวร้าย', 'rope-coil', 3, 2, 'save', 60, 'holy', { save: 'STR', dmg: '2d6', status: 'ถูกมัด (Restrained)', rounds: 2 }, 'ริบบิ้นแสงพันศัตรูจนขยับไม่ได้'],
      ['ลำแสงสายรุ้ง', 'rainbow-star', 5, 4, 'save', 0, 'holy', line(60, { dmg: '6d6', save: 'DEX', half: true }), 'ยกคทาแล้วยิงแสงเจ็ดสีเป็นเส้นตรง'],
      ['ปาฏิหาริย์แห่งมิตรภาพ', 'shaking-hands', 8, 7, 'heal', 60, 'heal', circle(20, { dmg: '8d6', cure: true }), 'ทุกคนในวงหายเจ็บและหลุดจากอาการร้ายพร้อมกัน']],
    [['star', 'ผู้พิทักษ์ดวงดาว', 'rainbow-star', 'แสงดาวคุ้มกันจากความมืด', { res: ['necro', 'holy'] },
      ['ดาวตกจิ๋ว', 'burning-meteor', 2, 'save', 60, 'holy', circle(10, { dmg: '3d6', save: 'DEX', half: true }), 'เรียกดาวตกดวงเล็กลงกลางวง'], ['กาแล็กซีถล่ม', 'sparkles', 5, 'save', 90, 'holy', circle(20, { dmg: '7d6', save: 'DEX', half: true }), 'ดาวทั้งฟ้าหล่นลงมาพร้อมกัน']],
    ['heart', 'ผู้พิทักษ์หัวใจ', 'charm', 'ใจเข้มแข็งจนแผลหายเอง', { regen: 1 },
      ['โล่หัวใจ', 'round-shield', 2, 'heal', 60, 'heal', { dmg: '3d6', temp: true, quick: true }, 'หัวใจดวงโตรับแทน ได้ HP ชั่วคราว'], ['กอดทุกคนไว้', 'healing', 5, 'heal', 60, 'heal', circle(20, { dmg: '5d8' }), 'แสงอุ่นโอบเพื่อนทั้งวง']],
    ['moon', 'ผู้พิทักษ์รัตติกาล', 'night-sleep', 'พลังมืดในตัวทำให้ตีหนักขึ้น', { xd: '1d4', xt: 'necro' },
      ['จันทร์เสี้ยว', 'saber-slash', 2, 'attack', 60, 'necro', { dmg: '4d6' }, 'คมแสงรูปพระจันทร์ฟันจากไกล'], ['ราตรีไม่สิ้นสุด', 'night-sleep', 5, 'zone', 60, 'necro', circle(15, { foes: true, dmg: '3d8', save: 'WIS', half: true, rounds: 4 }), 'ความมืดกัดกินศัตรูในวงทุกเทิร์น']]]);

  job('anime', 'slayer', 'นักล่าอสูร', 'Demon Slayer', { hd: 10, main: 'DEX', wpn: ['ดาบคาตานะ', '1d8'], arm: ['เสื้อคลุมหน่วยล่า', 3], role: 'ตัวลุยประชิด', saves: 'STR DEX', skills: 'athletics perception survival', expert: ['perception'], martial: true, like: 'samurai ranger', hero: ['นักล่าอสูร', 'ดาบเร็ว ท่าดาบธาตุ'] },
    'คุมลมหายใจแล้วฟันเป็นกระบวนท่า แต่ละท่าออกมาเป็นน้ำ ไฟ และสายฟ้า ถนัดล่าตัวร้ายที่ใหญ่กว่า',
    [['ท่าที่หนึ่ง ตัดคลื่น', 'saber-slash', 1, 1, 'attack', 'W', 'ice', { dmg: 'W+1d8' }, 'ฟันลื่นเหมือนน้ำไหล เพิ่มดาเมจ 1d8'],
      ['คุมลมหายใจ', 'whirlwind', 1, 1, 'heal', 0, 'heal', { dmg: '1d10', quick: true, up: '1d6' }, 'สูดลึก หยุดเลือด แล้วสู้ต่อ'],
      ['ท่าที่สอง กงล้อไฟ', 'small-fire', 1, 2, 'save', 0, 'fire', around(5, { dmg: '2d8', save: 'DEX', half: true }), 'หมุนตัวฟันทุกตัวที่ยืนติด'],
      ['ดมกลิ่นอสูร', 'eyeball', 1, 0, 'free', 0, 'nature', { ask: 'มีตัวร้ายซ่อนอยู่แถวนี้ไหม อยู่ทางไหน' }, 'จับกลิ่นว่ามีอะไรไม่ใช่คนอยู่ใกล้ ๆ หรือเปล่า'],
      ['ท่าที่สาม สายฟ้าแลบ', 'lightning-arc', 3, 3, 'attack', 30, 'lightning', { dmg: 'W+4d6' }, 'พุ่งไปฟันไกล 30 ฟุตในพริบตา'],
      ['ท่าที่สี่ น้ำตกผ่าผา', 'sword-clash', 5, 4, 'save', 0, 'ice', line(30, { dmg: '6d6', save: 'STR', half: true, push: 2 }), 'ฟันลงตรงหน้า คลื่นดาบซัดทั้งแถวถอย'],
      ['ท่าสุดท้าย รุ่งสาง', 'sunbeams', 8, 6, 'attack', 'W', 'fire', { dmg: 'W+10d8' }, 'ดาบสว่างเหมือนตะวันขึ้น ฟันครั้งเดียวให้ขาด']],
    [['water', 'กระแสน้ำ', 'trident', 'เคลื่อนไหวไม่สะดุด', { ac: 1 },
      ['ก้าวตามน้ำ', 'dodging', 1, 'react', 0, 'ice', { when: 'hit', ac: 5 }, 'กำลังจะโดนตี ไหลหลบเหมือนสายน้ำ'], ['วังวนแปดทิศ', 'whirlwind', 5, 'save', 0, 'ice', around(15, { dmg: '7d6', save: 'STR', half: true, push: 1 }), 'คลื่นดาบหมุนกวาดรอบตัว']],
    ['thunder', 'อัสนี', 'lightning-storm', 'ขาไวกว่าใคร', { spd: 10 },
      ['ชักดาบสายฟ้า', 'lightning-arc', 2, 'attack', 'W', 'lightning', { dmg: 'W+2d6', quick: true }, 'ฟันแถมอีกครั้งในเทิร์นเดียวกัน'], ['หกแสงซ้อน', 'lightning-storm', 5, 'attack', 60, 'lightning', { dmg: 'W+6d8' }, 'พุ่งไปมาหกครั้ง เห็นเป็นแสงเส้นเดียว']],
    ['sun', 'ตะวัน', 'sunbeams', 'ใบดาบร้อนอยู่ตลอด', { xd: '1d4', xt: 'fire' },
      ['ดาบแดงฉาน', 'torch', 2, 'buff', 0, 'fire', { status: 'ดาบแดง (Crimson Blade)', rounds: 5, mod: { xd: '1d8', xt: 'fire' }, quick: true }, 'ทุกครั้งที่ฟันโดนมีไฟเพิ่ม 1d8'], ['ระบำสุริยะ', 'sunbeams', 5, 'save', 0, 'fire', around(15, { dmg: '7d6', save: 'DEX', half: true, status: 'ติดไฟ (Burning)', rounds: 2 }), 'ร่ายรำดาบต่อเนื่องจนรอบตัวเป็นทะเลไฟ']]]);

  job('anime', 'isekai', 'ผู้มาจากต่างโลก', 'Isekai Hero', { hd: 8, main: 'CHA', cast: 'CHA', sp: true, gold: 120, wpn: ['ดาบผู้กล้ามือใหม่', '1d8'], arm: ['ชุดวอร์มกับเสื้อเกราะ', 2], role: 'ทำได้ทุกอย่าง สายเวทผสมลุย', saves: 'CON CHA', skills: 'persuade investigate insight', like: 'wizard cleric', r: 'mage', hero: ['คนหลงมาต่างโลก', 'มีสกิลโกง ทำได้ทุกอย่าง'] },
    'เมื่อวานยังนั่งรถเมล์ วันนี้ตื่นมาในโลกแฟนตาซีพร้อมสกิลโกง ทำได้นิดหน่อยทุกเรื่อง',
    [['สกิลโกง ยิงมั่ว', 'magic-swirl', 1, 0, 'attack', 60, 'arcane', { dmg: '1d10' }, 'ไม่รู้ทำได้ยังไง แต่มือปล่อยแสงออกมา'],
      ['เปิดหน้าต่างสถานะ', 'scroll-unfurled', 1, 0, 'free', 60, 'arcane', { ask: 'หน้าต่างบอกอะไรเกี่ยวกับสิ่งนี้บ้าง' }, 'มีจอลอยขึ้นมาบอกข้อมูลของสิ่งที่มองอยู่'],
      ['สกิลโกง หลบอัตโนมัติ', 'dodging', 1, 1, 'react', 0, 'arcane', { when: 'hit', ac: 5 }, 'ตัวขยับเองก่อนโดนตี AC +5'],
      ['ยาฟื้นพลังจากกระเป๋ามิติ', 'health-potion', 1, 1, 'heal', 30, 'heal', { dmg: '2d6', up: '1d6' }, 'หยิบขวดยาออกจากอากาศ'],
      ['ความรู้จากโลกเดิม', 'spell-book', 3, 2, 'buff', 30, 'arcane', circle(15, { status: 'รู้ทัน (Prepared)', rounds: 5, mod: { atk: 1, sv: 1 }, quick: true }), 'เคยเล่นเกมแบบนี้มาก่อน เพื่อนในวงโจมตีและต้านผล +1'],
      ['เวทระดับโกง', 'burning-meteor', 5, 4, 'save', 90, 'arcane', circle(20, { dmg: '6d6', save: 'DEX', half: true }), 'ตั้งใจจะจุดเทียน แต่ระเบิดทั้งลาน'],
      ['เลเวลอัปกะทันหัน', 'muscle-up', 8, 6, 'buff', 0, 'holy', { status: 'เลเวลทะลุ (Overleveled)', rounds: 5, mod: { ac: 2, atk: 2, xd: '2d8', regen: 5 }, quick: true }, 'ทุกอย่างในตัวพุ่งขึ้นพร้อมกัน']],
    [['hero', 'ผู้กล้าที่ถูกเลือก', 'holy-symbol', 'โชคชะตาไม่ยอมให้ตายง่าย ๆ', { sv: 1 },
      ['ดาบศักดิ์สิทธิ์เลือกแล้ว', 'broadsword', 2, 'attack', 'W', 'holy', { dmg: 'W+3d8' }, 'ดาบส่องแสงแล้วฟันเอง'], ['แสงสังหารจอมมาร', 'sunbeams', 5, 'save', 0, 'holy', line(60, { dmg: '7d6', save: 'CON', half: true }), 'คลื่นแสงจากดาบผ่าสนามรบ']],
    ['craft', 'สายใช้ชีวิตสบาย', 'campfire', 'อยู่ดีกินดีจนแผลหายไว', { regen: 1 },
      ['ข้าวแกงกะหรี่ต่างโลก', 'meat', 2, 'heal', 30, 'heal', circle(10, { dmg: '3d6' }), 'กลิ่นหอมจนลืมเจ็บทั้งวง'], ['บ้านพกพา', 'village', 4, 'heal', 30, 'heal', circle(15, { dmg: '6d8', temp: true }), 'กางบ้านอุ่น ๆ ได้ HP ชั่วคราวทุกคน']],
    ['villain', 'เกิดใหม่เป็นตัวร้าย', 'imp', 'ร่างใหม่แข็งแรงผิดคน', { ac: 1 },
      ['รัศมีจอมมาร', 'screaming', 2, 'save', 0, 'necro', around(15, { save: 'WIS', status: 'หวาดกลัว (Frightened)', rounds: 2 }), 'แค่ยิ้มก็ถอยกันหมด'], ['กองทัพผู้ติดตาม', 'throne-king', 5, 'summon', 30, 'necro', { pet: { n: 'ผู้ติดตามจอมมาร', icon: 'art:shadow-demon', hp: 30, ac: 15, dmg: '2d6+3', dt: 'necro', speed: 40 }, count: 2, rounds: 10 }, 'ลูกน้องสองตนก้าวออกจากเงา']]]);

  job('anime', 'pilot', 'นักบินหุ่นรบ', 'Mech Pilot', { hd: 8, main: 'INT', wpn: ['ปืนพกนักบิน', '1d8'], arm: ['ชุดนักบิน', 3], role: 'ระยะไกล / อัญเชิญหุ่น', diff: 'ปานกลาง', saves: 'DEX INT', skills: 'investigate perception acrobatics', expert: ['investigate'], martial: true, r: 'archer', like: 'artificer', hero: ['นักบินหุ่นรบ', 'เรียกหุ่นยักษ์มาช่วย'] },
    'เรียกหุ่นรบคู่ใจลงมาจากฟ้า ยิงสนับสนุนจากข้างหลัง แล้วสั่งยิงจรวดเมื่อศัตรูมากระจุกกัน',
    [['เรียกหุ่นรบ', 'rock-golem', 1, 2, 'summon', 30, 'lightning', { pet: { n: 'หุ่นรบคู่ใจ', icon: 'art:mech', hp: 18, ac: 15, dmg: '1d8+2', dt: 'blunt', speed: 30 }, rounds: 10 }, 'หุ่นลงจากฟ้ามาสู้ข้างคุณ 10 เทิร์น'],
      ['ล็อกเป้า', 'bullseye', 1, 1, 'attack', 'W', 'arrow', { dmg: 'W+1d8' }, 'ช่วยเล็งด้วยเครื่อง เพิ่มดาเมจ 1d8'],
      ['เกราะพลังงาน', 'crystal-bars', 1, 1, 'react', 0, 'lightning', { when: 'dmg', cut: '1d10' }, 'โดนดาเมจแล้วเกราะรับไว้ 1d10'],
      ['สแกนพื้นที่', 'eyeball', 1, 0, 'free', 60, 'lightning', { ask: 'เครื่องสแกนเจออะไรบ้างในห้องนี้' }, 'หาสิ่งมีชีวิต ของโลหะ หรือช่องลับ'],
      ['จรวดนำวิถี', 'burning-meteor', 3, 3, 'save', 120, 'fire', circle(10, { dmg: '4d6', save: 'DEX', half: true }), 'จรวดชุดเล็กวิ่งตามเป้า'],
      ['ลำแสงอนุภาค', 'beams-aura', 5, 4, 'save', 0, 'lightning', line(90, { dmg: '6d6', save: 'DEX', half: true }), 'ปืนใหญ่ลำแสงกวาดเป็นเส้นตรง'],
      ['โหมดเกินขีดจำกัด', 'lightning-storm', 8, 6, 'buff', 0, 'lightning', { status: 'เกินพิกัด (Overdrive)', rounds: 5, mod: { atk: 3, xd: '2d8', xt: 'lightning', spd: 20 }, quick: true }, 'เครื่องร้อนจัด ตีแม่นและหนักขึ้นมาก']],
    [['ace', 'เอซ', 'bullseye', 'ยิงแม่นจากชั่วโมงบิน', { atk: 1 },
      ['ยิงซ้ำจุดเดิม', 'pistol-gun', 2, 'attack', 'W', 'arrow', { dmg: 'W+1d6', quick: true }, 'ยิงแถมอีกนัดในเทิร์นเดียวกัน'], ['ดิ่งโจมตี', 'harpy', 5, 'attack', 120, 'lightning', { dmg: '8d8' }, 'บินดิ่งลงมายิงระยะเผาขน']],
    ['heavy', 'หุ่นหนัก', 'breastplate', 'ชุดนักบินหุ้มเกราะหนา', { ac: 1 },
      ['ป้อมปืนติดหุ่น', 'crossbow', 2, 'summon', 30, 'arrow', { pet: { n: 'ป้อมปืนกล', icon: 'pistol-gun', hp: 22, ac: 15, dmg: '1d10+2', dt: 'pierce', speed: 0, range: 60 }, rounds: 10 }, 'วางป้อมปืนให้ยิงเอง'], ['หุ่นรบเกราะหนัก', 'rock-golem', 5, 'summon', 30, 'lightning', { pet: { n: 'หุ่นรบเกราะหนัก', icon: 'art:mech', hp: 60, ac: 17, dmg: '2d10+4', dt: 'blunt', size: 2, speed: 30 }, rounds: 10 }, 'หุ่นตัวใหญ่ลงมาแทนตัวเดิม']],
    ['sync', 'จิตเชื่อมหุ่น', 'aura', 'ใจเป็นหนึ่งกับเครื่อง ไม่หลุดง่าย', { sv: 1 },
      ['ซ่อมกลางสนาม', 'anvil', 2, 'heal', 60, 'lightning', { dmg: '4d6', quick: true }, 'โดรนซ่อมบินไปแปะแผลให้คนหรือหุ่น'], ['สนามพลังร่วม', 'aura', 5, 'zone', 0, 'lightning', around(15, { follow: true, aid: true, status: 'ในสนามพลัง (Shielded Field)', mod: { ac: 2 }, rounds: 5 }), 'เพื่อนที่อยู่ใกล้คุณได้ AC +2']]]);

  job('anime', 'tamer', 'ผู้ฝึกมอนสเตอร์', 'Monster Tamer', { hd: 8, main: 'CHA', cast: 'CHA', sp: true, wpn: ['แส้ฝึก', '1d6'], arm: ['เสื้อแจ็กเก็ตนักเดินทาง', 1], role: 'อัญเชิญ / ซัพพอร์ต', saves: 'WIS CHA', skills: 'animal nature survival', expert: ['animal'], r: 'healer', like: 'druid beastmaster', hero: ['ผู้ฝึกมอนสเตอร์', 'ปล่อยเพื่อนตัวน้อยออกไปสู้'] },
    'พกมอนสเตอร์คู่หูไว้ในลูกแก้ว ปล่อยออกมาสู้แทน สั่งท่า ให้ขนม และจับเพื่อนใหม่ระหว่างทาง',
    [['ปล่อยคู่หูสไลม์', 'slime', 1, 2, 'summon', 30, 'nature', { pet: { n: 'สไลม์คู่หู', icon: 'art:slime', hp: 18, ac: 12, dmg: '1d6+2', dt: 'acid', speed: 30 }, rounds: 10 }, 'โยนลูกแก้ว สไลม์เด้งออกมาช่วยสู้'],
      ['สั่งพุ่งชน', 'wolf-head', 1, 0, 'attack', 60, 'nature', { dmg: '1d8' }, 'เพื่อนตัวจิ๋วพุ่งชนแล้วกลับมาหา ไม่เสีย SP'],
      ['ให้ขนม', 'meat', 1, 1, 'heal', 30, 'heal', { dmg: '2d6', up: '1d6', quick: true }, 'ขนมชิ้นเดียว หายทั้งคนทั้งสัตว์'],
      ['เปิดสมุดมอนสเตอร์', 'spell-book', 1, 0, 'free', 60, 'nature', { ask: 'สมุดเขียนว่ามันกลัวอะไร ชอบอะไร' }, 'ดูนิสัยและจุดอ่อนของสิ่งมีชีวิตที่เห็น'],
      ['ลองจับด้วยลูกแก้ว', 'crystal-ball', 3, 2, 'save', 30, 'arcane', { save: 'WIS', status: 'ถูกสะกด (Charmed)', rounds: 3 }, 'ลูกแก้วสั่นสามครั้ง ถ้าจับติดมันจะไม่ทำร้ายคุณ'],
      ['ปล่อยคู่หูหมาป่า', 'wolf-head', 5, 4, 'summon', 30, 'nature', { pet: { n: 'หมาป่าคู่หู', icon: 'art:wolf', hp: 38, ac: 14, dmg: '2d6+3', dt: 'pierce', speed: 40, on: { n: 'กัดล้ม', status: 'ล้มลง (Prone)', save: 'STR' } }, rounds: 10 }, 'หมาป่ากระโจนออกมา กัดแล้วล้มได้'],
      ['ปล่อยคู่หูมังกร', 'dragon-head', 8, 7, 'summon', 30, 'fire', { pet: { n: 'มังกรคู่หู', icon: 'art:dragon', hp: 65, ac: 16, dmg: '3d8+4', dt: 'fire', size: 2, speed: 60, range: 30 }, rounds: 10 }, 'ตัวที่ฝึกมานานที่สุดออกโรง']],
    [['bond', 'เพื่อนแท้', 'shaking-hands', 'มีเพื่อนอยู่ข้าง ๆ แผลหายไว', { regen: 1 },
      ['สู้เพื่อเพื่อน', 'charm', 2, 'buff', 60, 'nature', { status: 'สู้เพื่อเพื่อน (Bonded)', rounds: 5, mod: { atk: 2, xd: '1d6' }, quick: true }, 'เพื่อนหนึ่งตัวโจมตี +2 และแรงขึ้น 1d6'], ['ไม่ทิ้งกัน', 'healing', 5, 'heal', 60, 'heal', circle(20, { dmg: '5d8' }), 'คู่หูทุกตัวล้อมวงให้กำลังใจ']],
    ['elem', 'ทีมสามธาตุ', 'gems', 'ฝึกกับไฟ น้ำแข็ง และสายฟ้าทุกวัน', { res: ['fire', 'ice', 'lightning'] },
      ['สั่งพ่นสามธาตุ', 'ice-bolt', 2, 'save', 0, 'ice', cone(20, { dmg: '3d6', save: 'DEX', half: true }), 'สามตัวพ่นพร้อมกันเป็นรูปกรวย'], ['ท่าประสานสามธาตุ', 'magic-swirl', 5, 'save', 60, 'lightning', circle(15, { dmg: '7d6', save: 'DEX', half: true }), 'ไฟ น้ำแข็ง สายฟ้า ชนกันกลางวง']],
    ['champ', 'แชมป์สนามประลอง', 'throne-king', 'สั่งท่าได้แม่นทุกครั้ง', { atk: 1 },
      ['ปล่อยนกพายุ', 'harpy', 2, 'summon', 30, 'lightning', { pet: { n: 'นกพายุ', icon: 'art:eagle', hp: 20, ac: 14, dmg: '1d8+3', dt: 'lightning', speed: 60 }, rounds: 10 }, 'นกตัวโตโฉบจากฟ้า'], ['ร่างวิวัฒน์', 'muscle-up', 5, 'buff', 60, 'nature', { status: 'วิวัฒน์ (Evolved)', rounds: 5, mod: { ac: 2, xd: '2d8', regen: 5 } }, 'เพื่อนหนึ่งตัวเปลี่ยนร่างกลางสนาม']]]);

  job('anime', 'esper', 'ผู้ใช้พลังจิต', 'Esper', { hd: 6, main: 'INT', cast: 'INT', sp: true, wpn: ['มีดพับ', '1d4'], arm: ['เสื้อฮู้ด', 1], role: 'สายเวท คุมสนาม', diff: 'ปานกลาง', saves: 'INT WIS', skills: 'insight perception investigate', expert: ['insight'], r: 'mage', like: 'sorcerer', hero: ['เด็กพลังจิต', 'ขว้างของด้วยความคิด'] },
    'ยกของด้วยความคิด ผลักคนกระเด็น อ่านใจ และหยุดกระสุนกลางอากาศ ตัวบอบบางแต่คุมทั้งสนาม',
    [['ปาของด้วยจิต', 'wooden-crate', 1, 0, 'attack', 60, 'arcane', { dmg: '1d10', dt: 'blunt' }, 'อะไรอยู่ใกล้ก็ลอยไปชน ไม่เสีย SP'],
      ['ผลักด้วยพลังจิต', 'sonic-boom', 1, 1, 'save', 60, 'arcane', { dmg: '2d6', save: 'STR', push: 3, dt: 'psychic', up: '1d6' }, 'ยกมือทีเดียว เป้าหมายปลิวไป 15 ฟุต'],
      ['หยุดกลางอากาศ', 'manacles', 1, 1, 'react', 0, 'arcane', { when: 'hit', ac: 5 }, 'อาวุธที่กำลังจะโดนหยุดค้าง AC +5'],
      ['อ่านใจ', 'eyeball', 1, 0, 'free', 30, 'arcane', { ask: 'ตอนนี้เขากำลังคิดเรื่องอะไร' }, 'ได้ยินความคิดผิว ๆ ของคนตรงหน้า'],
      ['ตรึงไว้กับที่', 'crystal-bars', 3, 3, 'save', 60, 'arcane', { save: 'WIS', status: 'อัมพาต (Paralyzed)', rounds: 3, re: true, conc: true }, 'ขยับไม่ได้จนกว่าจะฝืนหลุด'],
      ['คลื่นจิตระเบิด', 'aura', 5, 4, 'save', 0, 'arcane', around(20, { dmg: '6d6', save: 'WIS', half: true, dt: 'psychic', push: 1 }), 'ของทั้งห้องลอยแล้วกระแทกออกรอบตัว'],
      ['ยกทั้งตึก', 'stone-wall', 8, 7, 'save', 90, 'arcane', circle(20, { dmg: '9d6', save: 'DEX', half: true, dt: 'blunt', status: 'ล้มลง (Prone)', rounds: 1 }), 'ถอนพื้นขึ้นมาแล้วทุ่มลงกลางวง']],
    [['tele', 'พลังเคลื่อนของ', 'sonic-boom', 'มีแรงมองไม่เห็นคอยปัดให้', { ac: 1 },
      ['โล่เศษเหล็ก', 'round-shield', 2, 'buff', 0, 'arcane', { status: 'เศษเหล็กวน (Orbiting Scrap)', rounds: 5, mod: { ac: 2, th: '1d6', tht: 'slash' }, quick: true }, 'เศษเหล็กหมุนรอบตัว AC +2 ใครตีโดนบาดกลับ'], ['บีบด้วยมือเปล่า', 'manacles', 5, 'save', 60, 'arcane', { dmg: '9d6', save: 'STR', half: true, dt: 'psychic', status: 'ถูกมัด (Restrained)', rounds: 2 }, 'กำมือช้า ๆ แล้วเป้าหมายก็ตัวงอ']],
    ['mind', 'พลังอ่านใจ', 'eyeball', 'รู้ล่วงหน้าว่าเขาจะทำอะไร', { sv: 1 },
      ['เสียงในหัว', 'screaming', 2, 'save', 60, 'arcane', { dmg: '3d8', save: 'WIS', half: true, dt: 'psychic', status: 'เสียสมาธิ (Rattled)', rounds: 1 }, 'กรีดร้องใส่ในความคิด'], ['ยึดร่าง', 'imp', 5, 'save', 60, 'arcane', { save: 'WIS', status: 'ถูกสะกด (Charmed)', rounds: 10, re: true, conc: true }, 'ให้มันสู้แทนเราจนกว่าจะรู้ตัว']],
    ['warp', 'พลังข้ามที่', 'teleport', 'ก้าวเดียวไกลกว่าคนอื่น', { spd: 10 },
      ['กะพริบตัว', 'teleport', 2, 'teleport', 60, 'arcane', { quick: true }, 'หายไปโผล่อีกที่แล้วยังลงมือได้'], ['ตัดมิติ', 'magic-gate', 5, 'save', 0, 'arcane', line(60, { dmg: '7d6', save: 'DEX', half: true }), 'รอยแยกวิ่งผ่านทุกอย่างในแนวเดียว']]]);

  job('anime', 'fighterki', 'นักสู้พลังลมปราณ', 'Aura Brawler', { hd: 10, main: 'STR', wpn: ['สนับมือหมัดเหล็ก', '1d8'], arm: ['ชุดฝึก', 2], role: 'ตัวลุยประชิด', saves: 'STR CON', skills: 'athletics acrobatics threaten', expert: ['athletics'], martial: true, like: 'monk fighter', hero: ['นักสู้หัวตั้ง', 'ต่อยแรง ปล่อยคลื่นพลัง'] },
    'ตะโกนเร่งพลังจนผมตั้ง ต่อยรัว แล้วปล่อยคลื่นพลังจากฝ่ามือ ยิ่งโดนอัดยิ่งฮึด',
    [['หมัดพายุ', 'punch', 1, 1, 'attack', 'W', 'slash', { dmg: 'W+1d8', push: 1, dt: 'blunt' }, 'ต่อยสุดแรง เพิ่ม 1d8 แล้วดันถอย 5 ฟุต'],
      ['ยิงลมปราณ', 'magic-swirl', 1, 0, 'attack', 60, 'arcane', { dmg: '1d6' }, 'ลูกพลังเล็ก ๆ จากฝ่ามือ ไม่เสีย SP'],
      ['เร่งพลัง', 'muscle-up', 1, 2, 'buff', 0, 'holy', { status: 'เร่งพลัง (Powered Up)', rounds: 5, mod: { xd: '1d6', spd: 10 }, quick: true }, 'ออร่าลุกรอบตัว ตีแรงขึ้น 1d6 และวิ่งไวขึ้น'],
      ['ไม่ยอมแพ้', 'bleeding-wound', 1, 1, 'react', 0, 'holy', { when: 'dmg', cut: '1d10' }, 'กัดฟันรับ ลดดาเมจที่โดน 1d10'],
      ['จับพลังรอบตัว', 'aura', 1, 0, 'free', 0, 'arcane', { ask: 'ใครแถวนี้พลังแรงที่สุด อยู่ทางไหน' }, 'หลับตาแล้วรู้ว่ามีใครอยู่ตรงไหน เก่งแค่ไหน'],
      ['ย้ายร่างฉับพลัน', 'teleport', 3, 2, 'teleport', 60, 'arcane', { quick: true }, 'แตะหน้าผากแล้วไปโผล่ข้างหลังเขา'],
      ['คลื่นพลังสุดแรง', 'beams-aura', 5, 4, 'save', 0, 'arcane', line(60, { dmg: '6d6', save: 'DEX', half: true }), 'รวมพลังไว้ข้างเอวแล้วปล่อยเป็นลำ'],
      ['หมัดเดียวจบ', 'punch', 8, 6, 'attack', 'W', 'slash', { dmg: 'W+9d8', push: 4, dt: 'blunt' }, 'ไม่ต้องมีหมัดที่สอง']],
    [['limit', 'ทะลุขีดจำกัด', 'muscle-up', 'หมัดหนักขึ้นเรื่อย ๆ', { xd: '1d4' },
      ['รัวหมัดร้อยครั้ง', 'punch', 2, 'attack', 'W', 'slash', { dmg: 'W+2d6', quick: true, dt: 'blunt' }, 'ต่อยแถมอีกชุดในเทิร์นเดียวกัน'], ['ร่างผมทอง', 'aura', 5, 'buff', 0, 'holy', { status: 'ปลดขีดจำกัด (Limit Break)', rounds: 5, mod: { ac: 2, atk: 2, xd: '2d6', spd: 20 }, quick: true }, 'ผมตั้ง ตัวสว่าง ทุกอย่างแรงขึ้น']],
    ['sage', 'ศิษย์ปรมาจารย์', 'prayer', 'นิ่งเหมือนผิวน้ำ', { ac: 1 },
      ['ฝ่ามือสะท้อน', 'return-arrow', 2, 'react', 5, 'thunder', { when: 'hurt', dmg: '2d10', save: 'CON', half: true }, 'โดนตีแล้วส่งแรงกลับไป'], ['นิ้วจี้จุด', 'bullseye', 5, 'save', 5, 'arcane', { dmg: '6d8', save: 'CON', half: true, status: 'มึนงง (Stunned)', rounds: 1 }, 'จิ้มจุดเดียวแล้วเดินผ่านไป']],
    ['rival', 'คู่ปรับตลอดกาล', 'crossed-swords', 'ยิ่งศัตรูเก่งยิ่งเล็งแม่น', { atk: 1 },
      ['เข้ามาเลย', 'sonic-shout', 2, 'buff', 0, 'fire', { status: 'เลือดร้อน (Fired Up)', rounds: 5, mod: { atk: 2, th: '1d6' }, quick: true }, 'โจมตี +2 ใครตีคุณโดนสวน 1d6'], ['ฝนลูกพลัง', 'burning-meteor', 5, 'save', 90, 'arcane', circle(20, { dmg: '7d6', save: 'DEX', half: true }), 'ยิงลูกพลังรัว ๆ จนฝุ่นตลบ']]]);

  // ================================================================ คนธรรมดา
  job('folk', 'chemist', 'นักเคมี', 'Chemist', { hd: 8, main: 'INT', cast: 'INT', sp: true, gold: 100, wpn: ['ขวดกรด', '1d6'], arm: ['เสื้อกาวน์', 1], role: 'ระยะไกล / ซัพพอร์ต', saves: 'CON INT', skills: 'investigate medicine nature', expert: ['investigate'], r: 'mage', like: 'alchemist', hero: ['นักเคมีแว่นหนา', 'สาดกรด แช่แข็ง ระเบิด'] },
    'ไม่มีเวทเลยสักนิด มีแต่ตารางธาตุในหัว สาดกรด พ่นไนโตรเจนเหลว แล้วผสมสองขวดที่ไม่ควรผสมกัน',
    [['บีกเกอร์กรดเข้มข้น', 'round-bottom-flask', 1, 0, 'attack', 30, 'poison', { dmg: '1d10', dt: 'acid' }, 'กรดหนึ่งบีกเกอร์ ไม่เสีย SP'],
      ['ไนโตรเจนเหลว', 'snowflake-1', 1, 1, 'save', 30, 'ice', { dmg: '2d6', save: 'CON', half: true, status: 'เชื่องช้า (Slowed)', rounds: 2, up: '1d6' }, 'เย็นติดลบร้อยเก้าสิบหก แข็งจนเดินช้า'],
      ['อย่าผสมสองขวดนี้', 'molotov', 1, 2, 'save', 40, 'fire', circle(5, { dmg: '2d8', save: 'DEX', half: true, up: '1d8' }), 'ผสมแล้วขว้างทันที วงเล็กแต่แรง'],
      ['ตรวจสาร', 'potion-ball', 1, 0, 'free', 5, 'poison', { ask: 'สารนี้คืออะไร ใครเคยใช้ มีพิษไหม' }, 'หยดน้ำยาแล้วดูสี รู้ว่าอะไรอยู่ในนั้น'],
      ['แก๊สหัวเราะ', 'poison-gas', 3, 3, 'save', 40, 'poison', circle(10, { save: 'CON', status: 'มึนงง (Stunned)', rounds: 1 }), 'ทั้งวงขำจนทำอะไรไม่ได้หนึ่งเทิร์น'],
      ['เทอร์ไมต์', 'burning-meteor', 5, 4, 'save', 30, 'fire', { dmg: '8d8', save: 'DEX', half: true, status: 'ติดไฟ (Burning)', rounds: 2 }, 'ร้อนพอจะละลายเกราะเหล็ก'],
      ['ปฏิกิริยาลูกโซ่', 'fireball', 8, 7, 'save', 60, 'fire', circle(20, { dmg: '10d6', save: 'DEX', half: true }), 'ขวดแรกจุดขวดสอง ขวดสองจุดทั้งชั้น']],
    [['acid', 'สายกัดกร่อน', 'round-bottom-flask', 'ผิวชินกรดและพิษ', { res: ['acid', 'poison'] },
      ['กรดกัดเกราะ', 'breastplate', 2, 'save', 30, 'poison', { dmg: '2d8', save: 'DEX', half: true, dt: 'acid', status: 'เกราะผุ (Corroded)', rounds: 5, mod: { ac: -2 } }, 'โดนแล้ว AC ลดลง 2'], ['สระกรด', 'poison-gas', 5, 'zone', 60, 'poison', circle(15, { foes: true, dmg: '3d8', dt: 'acid', save: 'DEX', half: true, slow: true, rounds: 4 }), 'พื้นเป็นกรด เดินช้าและโดนกัดทุกเทิร์น']],
    ['cryo', 'สายเยือกแข็ง', 'snowflake-1', 'ใส่ชุดกันเย็นติดตัว', { res: ['ice'] },
      ['โฟมแช่แข็ง', 'ice-bolt', 2, 'save', 0, 'ice', cone(20, { dmg: '3d6', save: 'CON', half: true, status: 'เชื่องช้า (Slowed)', rounds: 1 }), 'พ่นโฟมเย็นเป็นรูปกรวย'], ['แช่แข็งทั้งตัว', 'snowflake-1', 5, 'save', 30, 'ice', { dmg: '6d8', save: 'CON', half: true, status: 'อัมพาต (Paralyzed)', rounds: 1 }, 'หยุดทุกอย่างไว้หนึ่งเทิร์น']],
    ['pharma', 'สายเภสัช', 'health-potion', 'กินวิตามินตรงเวลา', { regen: 1 },
      ['ยาแก้ปวดแรง', 'health-potion', 2, 'heal', 30, 'heal', { dmg: '4d6', cure: true, quick: true }, 'หายเจ็บและหลุดจากอาการร้าย'], ['สารกระตุ้น', 'potion-ball', 5, 'buff', 30, 'poison', circle(10, { status: 'ตื่นตัว (Stimulated)', rounds: 5, mod: { atk: 2, xd: '1d8', spd: 10 } }), 'ทั้งวงตื่นเต็มตา โจมตีดีขึ้น']]]);

  job('folk', 'doctor', 'หมอ', 'Doctor', { hd: 8, main: 'WIS', cast: 'WIS', sp: true, wpn: ['มีดผ่าตัด', '1d4'], arm: ['เสื้อกาวน์หนา', 2], role: 'ซัพพอร์ต / ฮีล', saves: 'INT WIS', skills: 'medicine insight investigate', expert: ['medicine'], r: 'healer', like: 'cleric', hero: ['หมอประจำหมู่บ้าน', 'รักษาเพื่อน ไม่ให้ใครล้ม'] },
    'เย็บแผลกลางสนามรบ ฉีดยาชา และปลุกคนที่ล้มไปแล้วให้ลุกขึ้นมา มีหมอสักคนทีมก็อุ่นใจ',
    [['เย็บแผล', 'healing', 1, 1, 'heal', 5, 'heal', { dmg: '2d8', up: '1d8' }, 'เจ็บนิดเดียวเอง ฟื้น 2d8'],
      ['ปาเข็มฉีดยา', 'thrown-knife', 1, 0, 'attack', 30, 'poison', { dmg: '1d8' }, 'เข็มยาสลบปาแม่น ไม่เสีย SP'],
      ['ปฐมพยาบาลไกล', 'health-increase', 1, 1, 'heal', 60, 'heal', { dmg: '1d6', quick: true, up: '1d6' }, 'โยนผ้าพันแผลให้ แล้วยังลงมืออย่างอื่นได้'],
      ['ตรวจอาการ', 'eyeball', 1, 0, 'free', 5, 'heal', { ask: 'เขาเป็นอะไร โดนอะไรมา เหลือเวลาอีกเท่าไร' }, 'ดูคนเจ็บหรือศพแล้วบอกได้ว่าเกิดอะไรขึ้น'],
      ['ฉีดยาชา', 'sleepy', 3, 2, 'save', 30, 'poison', { save: 'CON', status: 'อ่อนแรง (Weakened)', rounds: 3 }, 'แขนขาหนัก ตีไม่ค่อยเข้า'],
      ['ผ่าตัดด่วน', 'plain-dagger', 5, 4, 'heal', 5, 'heal', { dmg: '8d8', cure: true }, 'หายเกือบเต็มและหลุดจากอาการร้าย'],
      ['ปั๊มหัวใจทั้งวอร์ด', 'lightning-arc', 8, 7, 'heal', 30, 'heal', circle(20, { dmg: '9d6', cure: true }), 'ไม่มีใครตายในเวรของฉัน']],
    [['surgeon', 'ศัลยแพทย์', 'plain-dagger', 'มือนิ่งมาก', { atk: 1 },
      ['กรีดจุดสำคัญ', 'plain-dagger', 2, 'attack', 5, 'slash', { dmg: '4d8' }, 'รู้ว่าเส้นเลือดอยู่ตรงไหน'], ['ปลูกถ่ายพลัง', 'bleeding-wound', 5, 'attack', 5, 'necro', { dmg: '8d8', drain: true }, 'ดาเมจครึ่งหนึ่งกลับมาเป็น HP ของคุณ']],
    ['field', 'หมอสนาม', 'knapsack', 'ใส่เสื้อเกราะทับกาวน์', { ac: 1 },
      ['แบกออกมาก่อน', 'run', 2, 'react', 30, 'heal', { when: 'ally', ac: 5 }, 'เพื่อนกำลังจะโดนตี ดึงหลบได้ทัน AC +5'], ['เต็นท์พยาบาล', 'camping-tent', 5, 'zone', 30, 'heal', circle(15, { aid: true, dmg: '2d8', rounds: 5 }), 'เพื่อนที่อยู่ในเต็นท์ฟื้น HP ทุกเทิร์น']],
    ['plague', 'หมอโรคระบาด', 'hood', 'อยู่กับโรคมาจนไม่ป่วย', { res: ['poison', 'necro'] },
      ['ปล่อยเชื้อ', 'poison-gas', 2, 'save', 30, 'poison', circle(10, { dmg: '2d8', save: 'CON', half: true, status: 'ติดพิษ (Poisoned)', rounds: 2 }), 'ใครอยู่ในวงป่วยทันที'], ['โรคที่ไม่มีชื่อ', 'death-skull', 5, 'zone', 60, 'poison', circle(15, { foes: true, dmg: '3d8', save: 'CON', half: true, rounds: 4 }), 'ศัตรูในวงทรุดลงทุกเทิร์น']]]);

  job('folk', 'chef', 'เชฟ', 'Chef', { hd: 10, main: 'STR', wpn: ['มีดปังตอ', '1d6'], arm: ['ผ้ากันเปื้อนหนา', 2], role: 'ตัวลุยผสมซัพพอร์ต', saves: 'CON WIS', skills: 'sleight persuade nature', expert: ['sleight'], martial: true, like: 'alchemist', hero: ['เชฟกระทะเหล็ก', 'ฟาดกระทะ ทำอาหารฮีล'] },
    'ฟาดด้วยกระทะ สับด้วยปังตอ แล้วทำข้าวกล่องให้เพื่อนกินกลางดันเจี้ยน อิ่มแล้วสู้เก่งขึ้นจริง',
    [['กระทะฟาดหน้า', 'round-shield', 1, 1, 'attack', 'W', 'slash', { dmg: 'W+1d6', dt: 'blunt', status: 'เสียสมาธิ (Rattled)', rounds: 1 }, 'เสียงดังแป๊ง โดนแล้วมึนจนตีครั้งต่อไปเสียเปรียบ'],
      ['ข้าวกล่องอุ่น ๆ', 'meat', 1, 1, 'heal', 30, 'heal', { dmg: '1d10', up: '1d8' }, 'กินคำเดียวก็หายเหนื่อย'],
      ['สาดน้ำมันเดือด', 'campfire', 1, 2, 'save', 0, 'fire', cone(15, { dmg: '2d8', save: 'DEX', half: true }), 'ระวังร้อนนะ'],
      ['ชิมดู', 'beer-stein', 1, 0, 'free', 5, 'nature', { ask: 'ในนี้มีอะไรผสมอยู่ ใครเป็นคนทำ' }, 'ชิมนิดเดียวรู้ว่ามีพิษไหม มาจากที่ไหน'],
      ['สำรับเพิ่มพลัง', 'table', 3, 3, 'buff', 30, 'heal', circle(15, { status: 'อิ่มท้อง (Well Fed)', rounds: 10, mod: { atk: 1, regen: 2 } }), 'ทั้งวงโจมตี +1 และฟื้น 2 HP ทุกเทิร์น'],
      ['แล่ในพริบตา', 'saber-slash', 5, 4, 'attack', 'W', 'slash', { dmg: 'W+6d6' }, 'ยังไม่ทันรู้ตัวก็เป็นซาชิมิแล้ว'],
      ['งานเลี้ยงใหญ่', 'meat', 8, 6, 'heal', 30, 'heal', circle(20, { dmg: '10d6', temp: true }), 'ทุกคนอิ่มจนได้ HP ชั่วคราวก้อนโต']],
    [['spice', 'มือเผ็ด', 'small-fire', 'กินเผ็ดจนไม่กลัวไฟ', { res: ['fire'] },
      ['พริกป่นใส่ตา', 'small-fire', 2, 'save', 0, 'fire', cone(15, { dmg: '2d6', save: 'CON', half: true, status: 'ตาบอด (Blinded)', rounds: 1 }), 'แสบจนลืมตาไม่ขึ้น'], ['ไฟลุกกระทะ', 'fireball', 5, 'save', 0, 'fire', cone(30, { dmg: '7d6', save: 'DEX', half: true }), 'ไฟจากกระทะพุ่งทั้งแถบ']],
    ['home', 'รสมือแม่', 'healing', 'กินดีอยู่ดี', { regen: 1 },
      ['ซุปหม้อใหญ่', 'potion-ball', 2, 'heal', 30, 'heal', circle(10, { dmg: '3d6' }), 'ตักแจกทั้งวง'], ['สูตรลับประจำตระกูล', 'scroll-unfurled', 5, 'heal', 30, 'heal', { dmg: '9d8', cure: true, quick: true }, 'กินแล้วน้ำตาไหล หายทุกอย่าง']],
    ['butcher', 'นักชำแหละ', 'meat', 'รู้ว่าข้อต่ออยู่ตรงไหน', { xd: '1d4' },
      ['สับแถม', 'battle-axe', 2, 'attack', 'W', 'slash', { dmg: 'W+1d8', quick: true }, 'สับซ้ำอีกครั้งในเทิร์นเดียวกัน'], ['แยกชิ้นส่วน', 'battle-axe', 5, 'attack', 'W', 'slash', { dmg: 'W+6d8' }, 'ทำทีละข้อ ไม่ต้องรีบ']]]);

  job('folk', 'student', 'นักเรียน', 'Student', { hd: 8, main: 'INT', cast: 'INT', sp: true, gold: 40, wpn: ['ไม้เบสบอล', '1d6'], arm: ['ชุดนักเรียน', 1], role: 'ซัพพอร์ต ใช้หัว', saves: 'DEX INT', skills: 'history investigate persuade athletics', r: 'healer', like: 'wizard', hero: ['นักเรียนเข้าสาย', 'หัวไว โชคดี เพื่อนเยอะ'] },
    'ยังส่งการบ้านไม่ครบแต่ต้องมาช่วยโลก รู้หลายเรื่องนิดหน่อย โชคช่วยบ่อย และดึงเพื่อนให้สู้ต่อ',
    [['ปาชอล์ก', 'thrown-knife', 1, 0, 'attack', 60, 'arrow', { dmg: '1d8', dt: 'blunt' }, 'จำมาจากครู แม่นเหมือนกัน'],
      ['ติวให้หน่อย', 'spell-book', 1, 1, 'buff', 30, 'holy', { status: 'จำเนื้อหาได้ (Tutored)', rounds: 5, mod: { atk: 1, xd: '1d4' }, quick: true }, 'บอกจุดอ่อนให้เพื่อน โจมตี +1 แรงขึ้น 1d4'],
      ['เดาข้อ ค.', 'perspective-dice-six', 1, 1, 'react', 0, 'holy', { when: 'hit', ac: 5 }, 'หลบไปทางไหนไม่รู้ แต่ถูก AC +5'],
      ['เปิดเลกเชอร์', 'bookshelf', 1, 0, 'free', 0, 'holy', { ask: 'เรื่องนี้เคยเรียนไหม ในสมุดจดไว้ว่าอะไร' }, 'หาในสมุดว่าเคยเรียนเรื่องนี้หรือเปล่า'],
      ['ขนมจากสหกรณ์', 'health-increase', 3, 2, 'heal', 30, 'heal', { dmg: '4d6', quick: true }, 'แบ่งครึ่งกับเพื่อน'],
      ['สูตรที่เพิ่งท่องมา', 'quill-ink', 5, 4, 'save', 60, 'arcane', circle(15, { dmg: '6d6', save: 'INT', half: true, dt: 'psychic' }), 'เขียนสมการกลางอากาศ ใครเห็นปวดหัวทันที'],
      ['พลังก่อนสอบ', 'hourglass', 8, 6, 'buff', 30, 'holy', circle(20, { status: 'ไฟลนก้น (Last Minute)', rounds: 5, mod: { atk: 2, sv: 2, xd: '1d8', spd: 10 } }), 'พรุ่งนี้ส่ง ทุกคนเก่งขึ้นทันตา']],
    [['council', 'ประธานนักเรียน', 'visored-helm', 'ใจนิ่งต่อหน้าคนเยอะ', { sv: 1 },
      ['ทุกคนฟังทางนี้', 'conversation', 2, 'buff', 30, 'holy', circle(15, { status: 'เป็นระเบียบ (Organized)', rounds: 3, mod: { atk: 2 }, quick: true }), 'เพื่อนในวงโจมตี +2'], ['ไล่ออกจากห้อง', 'sonic-shout', 5, 'save', 0, 'thunder', cone(30, { dmg: '6d6', save: 'WIS', half: true, push: 3 }), 'เสียงดังจนถอยไปทั้งแถบ']],
    ['sport', 'นักกีฬาโรงเรียน', 'run', 'ซ้อมทุกเย็น', { spd: 10 },
      ['โฮมรัน', 'warhammer', 2, 'attack', 'W', 'slash', { dmg: 'W+3d6', push: 3, dt: 'blunt' }, 'หวดปลิวไป 15 ฟุต'], ['วิ่งผลัดสี่คูณร้อย', 'run', 5, 'buff', 60, 'nature', circle(20, { status: 'เร่งความเร็ว (Hasted)', rounds: 3 }), 'ทั้งทีมเร็วขึ้นพร้อมกัน']],
    ['club', 'ชมรมเรื่องลี้ลับ', 'ghost', 'เจอผีจนชิน', { res: ['necro', 'psychic'] },
      ['เล่นผีถ้วยแก้ว', 'ghost', 2, 'summon', 30, 'necro', { pet: { n: 'ผีชมรม', icon: 'art:ghost', hp: 18, ac: 13, dmg: '1d8+3', dt: 'necro', speed: 30 }, rounds: 10 }, 'มีเพื่อนใหม่มาช่วย แต่ตัวโปร่งแสง'], ['ตำนานเจ็ดเรื่อง', 'night-sleep', 5, 'save', 60, 'necro', circle(20, { dmg: '6d6', save: 'WIS', half: true, status: 'หวาดกลัว (Frightened)', rounds: 2 }), 'เล่าจบแล้วไฟดับพอดี']]]);

  job('folk', 'mechanic', 'ช่างซ่อม', 'Mechanic', { hd: 10, main: 'STR', wpn: ['ประแจเหล็ก', '1d8'], arm: ['ชุดช่างหนา', 3], role: 'ตัวลุย / อุปกรณ์', saves: 'STR INT', skills: 'athletics investigate sleight', expert: ['investigate'], martial: true, like: 'artificer', hero: ['ช่างซ่อมมือเลอะ', 'ทุบด้วยประแจ วางป้อม'] },
    'มีประแจกับเทปพันสายไฟก็พอ ทุบก็ได้ ซ่อมก็ได้ ประกอบป้อมยิงตะปูจากเศษเหล็กก็ยังได้',
    [['ประแจเคาะหัว', 'warhammer', 1, 1, 'attack', 'W', 'slash', { dmg: 'W+1d8', dt: 'blunt' }, 'ปกติเคาะเครื่อง แต่หัวก็ได้ เพิ่ม 1d8'],
      ['ป้อมยิงตะปู', 'crossbow', 1, 2, 'summon', 30, 'arrow', { pet: { n: 'ป้อมยิงตะปู', icon: 'crossbow', hp: 14, ac: 14, dmg: '1d6+2', dt: 'pierce', speed: 0, range: 60 }, rounds: 10 }, 'ประกอบจากเศษเหล็ก ยิงให้เอง 10 เทิร์น'],
      ['เทปพันสายไฟ', 'rope-coil', 1, 1, 'heal', 5, 'heal', { dmg: '1d10', temp: true, up: '1d6' }, 'พันไว้ก่อน ได้ HP ชั่วคราว ใช้กับคนก็ได้'],
      ['ดูว่ามันทำงานยังไง', 'key', 1, 0, 'free', 5, 'lightning', { ask: 'เครื่องหรือกลไกนี้ทำงานยังไง ปิดตรงไหน' }, 'เปิดฝาแล้วไล่สายดูได้หมด'],
      ['ช็อตแบตเตอรี่', 'lightning-arc', 3, 2, 'save', 30, 'lightning', { dmg: '4d6', save: 'CON', half: true, status: 'เสียสมาธิ (Rattled)', rounds: 1 }, 'สายแดงแตะสายดำ'],
      ['ถังแก๊สกลิ้ง', 'barrel', 5, 4, 'save', 40, 'fire', circle(15, { dmg: '6d6', save: 'DEX', half: true, push: 1 }), 'เตะถังไปแล้วยิงตาม'],
      ['รถขุดดัดแปลง', 'old-wagon', 8, 7, 'summon', 30, 'lightning', { pet: { n: 'รถขุดดัดแปลง', icon: 'art:mech', hp: 70, ac: 17, dmg: '3d8+5', dt: 'blunt', size: 2, speed: 30 }, rounds: 10 }, 'ใช้เวลาแต่งมาทั้งเดือน']],
    [['garage', 'ช่างอู่', 'anvil', 'ชุดหนาทนมือทนเท้า', { ac: 1 },
      ['ตีขึ้นรูปเกราะ', 'breastplate', 2, 'buff', 5, 'arcane', { status: 'เสริมแผ่นเหล็ก (Plated)', rounds: 10, mod: { ac: 2 }, quick: true }, 'เพื่อนหนึ่งคนได้ AC +2'], ['ค้อนลมสุดแรง', 'warhammer', 5, 'attack', 'W', 'thunder', { dmg: 'W+6d8', push: 3 }, 'แรงดันเต็มถัง']],
    ['electric', 'ช่างไฟ', 'lightning-arc', 'โดนไฟดูดจนชิน', { res: ['lightning'] },
      ['ปลั๊กรั่ว', 'lightning-arc', 2, 'react', 5, 'lightning', { when: 'hurt', dmg: '2d10', save: 'CON', half: true }, 'ใครตีคุณโดนไฟดูด'], ['ไฟฟ้าแรงสูง', 'lightning-storm', 5, 'save', 60, 'lightning', circle(15, { dmg: '7d6', save: 'DEX', half: true }), 'สายส่งขาดกลางวง']],
    ['scrap', 'นักดัดแปลงของเก่า', 'swap-bag', 'มีอะไหล่ใช้ได้ทุกเรื่อง', { sv: 1 },
      ['หุ่นเศษเหล็ก', 'rock-golem', 2, 'summon', 30, 'lightning', { pet: { n: 'หุ่นเศษเหล็ก', icon: 'art:golem', hp: 24, ac: 14, dmg: '1d8+3', dt: 'blunt', speed: 25 }, rounds: 10 }, 'เดินเอียง ๆ แต่ต่อยหนัก'], ['กับดักรวมมิตร', 'wolf-trap', 5, 'zone', 60, 'slash', circle(15, { foes: true, slow: true, dmg: '3d8', save: 'DEX', half: true, rounds: 4 }), 'ลวด ตะปู สปริง เหยียบแล้วเจ็บทุกเทิร์น']]]);

  job('folk', 'detective', 'นักสืบ', 'Detective', { hd: 8, main: 'DEX', wpn: ['ปืนลูกโม่', '1d8'], arm: ['โค้ตยาว', 2], role: 'ระยะไกล ใช้หัว', saves: 'DEX INT', skills: 'investigate insight perception deceive', expert: ['investigate', 'insight'], martial: true, r: 'archer', like: 'rogue ranger', hero: ['นักสืบโค้ตยาว', 'หาเบาะแส ยิงแม่น'] },
    'สังเกตละเอียด จับโกหกได้ ชี้จุดอ่อนให้เพื่อนตี แล้วยิงนัดเดียวตรงจุด เหมาะกับเรื่องที่มีปริศนา',
    [['ยิงจุดที่สังเกตไว้', 'pistol-gun', 1, 1, 'attack', 'W', 'arrow', { dmg: 'W+1d8' }, 'ดูมาสักพักแล้ว เพิ่มดาเมจ 1d8'],
      ['ชี้จุดอ่อน', 'bullseye', 1, 1, 'save', 60, 'holy', { save: 'WIS', status: 'ถูกจับทาง (Read)', rounds: 3, mod: { ac: -2 }, quick: true }, 'บอกเพื่อนว่าตีตรงไหน เป้าหมาย AC ลด 2'],
      ['ใส่กุญแจมือ', 'manacles', 1, 1, 'save', 5, 'slash', { save: 'DEX', dmg: '1d6', status: 'ถูกมัด (Restrained)', rounds: 2 }, 'คุณมีสิทธิ์ที่จะไม่พูด'],
      ['หาเบาะแส', 'eyeball', 1, 0, 'free', 30, 'holy', { ask: 'ในที่นี้มีอะไรผิดปกติ หรือใครกำลังโกหก' }, 'มองรอบห้องแล้วเห็นสิ่งที่คนอื่นพลาด'],
      ['คาดไว้แล้ว', 'dodging', 3, 1, 'react', 0, 'holy', { when: 'hit', ac: 5 }, 'รู้อยู่แล้วว่าจะยิงมาทางนี้ AC +5'],
      ['คนร้ายคือแก', 'screaming', 5, 4, 'save', 60, 'holy', { dmg: '7d8', save: 'WIS', half: true, dt: 'psychic', status: 'มึนงง (Stunned)', rounds: 1 }, 'ชี้หน้าแล้วเล่าทุกอย่าง เขาไปไม่เป็น'],
      ['นัดสุดท้ายของคดี', 'bullseye', 8, 6, 'attack', 'W', 'arrow', { dmg: 'W+9d8' }, 'เก็บกระสุนนี้ไว้ตั้งแต่ต้นเรื่อง']],
    [['noir', 'นักสืบเอกชน', 'hood', 'เห็นมาเยอะจนใจแข็ง', { sv: 1 },
      ['หลบเข้าเงาตึก', 'hidden', 2, 'buff', 0, 'necro', { status: 'ซ่อนตัว (Hidden)', rounds: 2, quick: true }, 'ยกปกเสื้อแล้วหายไปกับฝน'], ['ซุ่มยิงจากระเบียง', 'pistol-gun', 5, 'attack', 120, 'arrow', { dmg: 'W+7d8' }, 'รอทั้งคืนเพื่อนัดนี้']],
    ['cop', 'ตำรวจ', 'round-shield', 'ใส่เสื้อเกราะใต้โค้ต', { ac: 1 },
      ['โล่ปราบจลาจล', 'round-shield', 2, 'react', 0, 'slash', { when: 'dmg', cut: '2d8' }, 'โดนดาเมจแล้วโล่รับไว้ 2d8'], ['ขอกำลังเสริม', 'ringing-bell', 5, 'summon', 30, 'slash', { pet: { n: 'ตำรวจหนุน', icon: 'art:guard', hp: 28, ac: 15, dmg: '2d6+3', dt: 'pierce', speed: 30, range: 30 }, count: 2, rounds: 10 }, 'มาถึงเร็วกว่าที่คิด สองคน']],
    ['genius', 'อัจฉริยะไขคดี', 'crystal-ball', 'คำนวณก่อนยิงทุกครั้ง', { atk: 1 },
      ['อ่านท่าล่วงหน้า', 'hourglass', 2, 'buff', 0, 'arcane', { status: 'อ่านขาด (Foreseen)', rounds: 3, mod: { adv: true }, quick: true }, 'โจมตีได้เปรียบ 3 เทิร์น'], ['ต่อจิ๊กซอว์ครบ', 'key', 5, 'buff', 60, 'holy', circle(20, { status: 'รู้แผนศัตรู (Case Solved)', rounds: 5, mod: { atk: 2, xd: '1d8', sv: 1 } }), 'เล่าแผนของศัตรูให้ทั้งทีมฟัง']]]);

  job('folk', 'idol', 'ไอดอล', 'Idol', { hd: 8, main: 'CHA', cast: 'CHA', sp: true, wpn: ['ไมโครโฟนเหล็ก', '1d6'], arm: ['ชุดขึ้นเวที', 1], role: 'ซัพพอร์ต / ฮีล', saves: 'DEX CHA', skills: 'perform persuade acrobatics', expert: ['perform', 'persuade'], r: 'healer', like: 'bard', hero: ['ไอดอลดาวรุ่ง', 'ร้องเพลงให้ทีมเก่งขึ้น'] },
    'ร้องเพลงให้เพื่อนฮึด เต้นหลบ ส่งวิ้งจนศัตรูลืมสู้ และมีแฟนคลับโผล่มาช่วยทุกเมือง',
    [['ร้องเสียงสูง', 'sonic-shout', 1, 0, 'save', 60, 'thunder', { dmg: '1d8', save: 'CON' }, 'โน้ตเดียวแก้วแตก ไม่เสีย SP'],
      ['เพลงเปิดเวที', 'lyre', 1, 2, 'buff', 30, 'thunder', circle(15, { status: 'ฮัมตามเพลง (In Tune)', rounds: 5, mod: { atk: 1, xd: '1d4' }, quick: true }), 'เพื่อนในวงโจมตี +1 แรงขึ้น 1d4'],
      ['เพลงช้าซึ้ง ๆ', 'health-increase', 1, 1, 'heal', 60, 'heal', { dmg: '1d8', up: '1d8', quick: true }, 'ฟังแล้วหายเหนื่อย'],
      ['ขอความช่วยเหลือจากแฟนคลับ', 'shaking-hands', 1, 0, 'free', 0, 'holy', { ask: 'ในเมืองนี้มีแฟนคลับไหม เขาช่วยอะไรได้' }, 'มักมีใครสักคนในฝูงชนที่ตามเพลงคุณ'],
      ['ส่งวิ้ง', 'charm', 3, 2, 'save', 60, 'holy', { save: 'WIS', status: 'ถูกสะกด (Charmed)', rounds: 2 }, 'เขายืนยิ้มอยู่อย่างนั้น'],
      ['ลำโพงแตก', 'sonic-boom', 5, 4, 'save', 0, 'thunder', cone(30, { dmg: '6d6', save: 'CON', half: true, push: 2 }), 'เร่งเสียงสุดแล้วหันไปทางศัตรู'],
      ['คอนเสิร์ตใหญ่', 'rainbow-star', 8, 7, 'buff', 60, 'holy', circle(30, { status: 'ไฟเวทีส่อง (Encore)', rounds: 5, mod: { ac: 1, atk: 2, xd: '1d8', regen: 4 } }), 'ไฟเปิด เพลงมา ทั้งทีมเก่งขึ้นทุกด้าน']],
    [['center', 'เซ็นเตอร์', 'rainbow-star', 'ทุกสายตามองแล้วยิ่งนิ่ง', { sv: 1 },
      ['แย่งซีน', 'charm', 2, 'save', 60, 'holy', { dmg: '3d8', save: 'WIS', half: true, dt: 'psychic', status: 'เสียสมาธิ (Rattled)', rounds: 2 }, 'มองแต่คุณจนไม่ได้มองดาบ'], ['เพลงฮิตติดหู', 'lyre', 5, 'save', 60, 'thunder', circle(20, { dmg: '6d6', save: 'WIS', half: true, dt: 'psychic', status: 'เสียสมาธิ (Rattled)', rounds: 2 }), 'เพลงวนในหัวจนสู้ไม่เป็น']],
    ['dance', 'สายเต้น', 'run', 'ก้าวเท้าไม่เคยพลาด', { ac: 1 },
      ['หมุนหลบ', 'dodging', 1, 'react', 0, 'holy', { when: 'hit', ac: 5 }, 'อยู่ในท่าเต้นพอดี AC +5'], ['เต้นเบรกกวาดพื้น', 'whirlwind', 5, 'save', 0, 'thunder', around(15, { dmg: '7d6', save: 'DEX', half: true, status: 'ล้มลง (Prone)', rounds: 1 }), 'กวาดขารอบตัว ล้มกันเป็นแถว']],
    ['voice', 'เสียงสวรรค์', 'angel-wings', 'ร้องแล้วตัวเองก็หายเหนื่อย', { regen: 1 },
      ['ประสานเสียง', 'ringing-bell', 2, 'heal', 60, 'heal', circle(15, { dmg: '2d8' }), 'ทั้งวงฟื้นพร้อมกัน'], ['เพลงสุดท้ายเพื่อทุกคน', 'angel-wings', 5, 'heal', 60, 'heal', circle(20, { dmg: '5d8', cure: true }), 'หายเจ็บและหลุดจากอาการร้ายทั้งวง']]]);

  job('folk', 'farmer', 'ชาวนา', 'Farmer', { hd: 12, main: 'STR', gold: 50, wpn: ['ส้อมพรวนดิน (หอก)', '1d8'], arm: ['เสื้อม่อฮ่อม', 1], role: 'ตัวลุย / แทงค์', saves: 'STR CON', skills: 'athletics animal nature survival', expert: ['animal'], martial: true, like: 'druid', hero: ['ชาวนาใจสู้', 'อึดมาก มีไก่ช่วยตี'] },
    'แค่จะมาตามหาควายที่หาย แต่ตื่นเช้าทำงานหนักทุกวันจนอึดกว่าอัศวิน แถมมีไก่ดุอยู่หนึ่งตัว',
    [['แทงด้วยส้อม', 'trident', 1, 1, 'attack', 'W', 'slash', { dmg: 'W+1d8', dt: 'pierce' }, 'แทงฟางทุกวัน เพิ่มดาเมจ 1d8'],
      ['ปล่อยไก่ชน', 'harpy', 1, 2, 'summon', 30, 'nature', { pet: { n: 'ไก่ชนตัวแสบ', icon: 'art:hen', hp: 14, ac: 14, dmg: '1d6+3', dt: 'pierce', speed: 40 }, rounds: 10 }, 'ตัวเล็กแต่ดุมาก สู้ข้างคุณ 10 เทิร์น'],
      ['ข้าวเหนียวหมูปิ้ง', 'meat', 1, 1, 'heal', 5, 'heal', { dmg: '1d10', quick: true, up: '1d8' }, 'พักกินก่อน แล้วค่อยสู้ต่อ'],
      ['ดูฟ้าดูดิน', 'oak-leaf', 1, 0, 'free', 0, 'nature', { ask: 'ฝนจะตกไหม มีอะไรเพิ่งเดินผ่านตรงนี้' }, 'รู้อากาศ รอยเท้า และดินตรงไหนเพิ่งถูกขุด'],
      ['ไถกลบ', 'plant-roots', 3, 3, 'save', 0, 'nature', line(30, { dmg: '4d6', save: 'STR', half: true, status: 'ล้มลง (Prone)', rounds: 1 }), 'ลากคันไถผ่านทั้งแถว'],
      ['ทำงานมาหนักกว่านี้', 'muscle-up', 5, 4, 'buff', 0, 'nature', { status: 'อึดถึก (Tough as Mud)', rounds: 5, mod: { ac: 2, regen: 4, res: ['slash', 'pierce', 'blunt'] }, quick: true }, 'AC +2 ฟื้นทุกเทิร์น อาวุธฟันแทงเข้าแค่ครึ่ง'],
      ['ปล่อยควายเผือก', 'minotaur', 8, 6, 'summon', 30, 'nature', { pet: { n: 'ควายเผือก', icon: 'minotaur', hp: 75, ac: 15, dmg: '3d8+5', dt: 'blunt', size: 2, speed: 40, on: { n: 'ขวิดล้ม', status: 'ล้มลง (Prone)', save: 'STR' } }, rounds: 10 }, 'เจอตัวแล้ว และมันกำลังโกรธ']],
    [['rice', 'ทุ่งข้าว', 'plant-roots', 'กินข้าวครบสามมื้อ', { regen: 1 },
      ['โคลนดูดเท้า', 'plant-roots', 2, 'zone', 60, 'nature', circle(15, { foes: true, slow: true, dmg: '1d6', save: 'STR', half: true, rounds: 5 }), 'พื้นเป็นโคลน ศัตรูเดินช้าและเจ็บทุกเทิร์น'], ['เกี่ยวทั้งนา', 'saber-slash', 5, 'save', 0, 'slash', around(15, { dmg: '7d6', save: 'DEX', half: true }), 'เคียวกวาดรอบตัวเหมือนฤดูเก็บเกี่ยว']],
    ['barn', 'เจ้าของคอก', 'wolf-head', 'สัตว์ในคอกปกป้องคุณ', { ac: 1 },
      ['ฝูงไก่ทั้งเล้า', 'harpy', 3, 'summon', 30, 'nature', { pet: { n: 'ไก่ในเล้า', icon: 'art:hen', hp: 10, ac: 13, dmg: '1d6+2', dt: 'pierce', speed: 40 }, count: 3, rounds: 10 }, 'สามตัวพร้อมกัน ใครจะกล้า'], ['ช้างลากซุง', 'rock-golem', 5, 'summon', 30, 'nature', { pet: { n: 'ช้างลากซุง', icon: 'art:elephant', hp: 60, ac: 14, dmg: '2d10+5', dt: 'blunt', size: 3, speed: 40 }, rounds: 10 }, 'เพื่อนบ้านให้ยืมมา']],
    ['militia', 'ชาวบ้านบางใจ', 'torch', 'ตีด้วยแรงโมโห', { xd: '1d4' },
      ['ลุยด้วยกัน', 'torch', 2, 'buff', 30, 'fire', circle(15, { status: 'ใจสู้ (Villager Spirit)', rounds: 3, mod: { atk: 2 }, quick: true }), 'ทั้งวงโจมตี +2'], ['ปกป้องหมู่บ้าน', 'village', 5, 'attack', 'W', 'slash', { dmg: 'W+6d8', push: 3 }, 'ถอยไม่ได้แล้ว ข้างหลังคือบ้าน']]]);

  // ชุดเสริมรอบสอง อยู่อีกไฟล์เพราะยาว ในเบราว์เซอร์ต้องโหลดก่อนไฟล์นี้
  (typeof module !== 'undefined' && module.exports ? require('./jobs-more.js') : self.JobsMore)({ job, around, circle, cone, line });

  const BY = Object.fromEntries(LIST.map(j => [j.k, j])), find = (k) => (typeof k === 'string' && Object.hasOwn(BY, k) ? BY[k] : null);
  // ช่องที่หน้าสร้างตัวละครใช้ (รูปแบบเดียวกับ GAME.CLASSES)
  const CLASSES = LIST.map(({ g, k, n, en, hd, main, cast, gold, wpn, arm, role, diff, desc }) => ({ g, k, n, en, hd, main, cast, gold, wpn, arm, role, diff, desc }));
  return { LIST, CLASSES, find, cardsOf: (ch) => find(ch?.classKey)?.cards || [], like: (k) => (find(k)?.like || '').split(' ').filter(Boolean) };
});
