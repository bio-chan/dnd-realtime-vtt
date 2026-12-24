// สายอาชีพ: เลือกได้เมื่อถึงเลเวล 3 อาชีพละ 3 สาย ของติดตัวตลอดหนึ่งอย่าง (mod) และการ์ดใหม่ที่เลเวล 3 กับ 9
// ชื่อ ผล และคำอธิบายของเกมนี้เอง ช่อง mod ใช้คำเดียวกับผลของคาถา (Rules.cleanMod) ระบบจึงคิดให้ทุกครั้งโดยไม่ต้องกด
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Paths = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const AT = 3, LIST = [];
  // การ์ด: [ชื่อ, ไอคอน, SP, kind, ระยะ, fx, { ช่องอื่น }, คำอธิบาย]
  const card = (id, lvl, [n, icon, cost, kind, range, fx, o, desc]) => ({ id, n, en: '', icon, classes: [], lvl, cost, kind, range, fx, shape: '', size: 0, dmg: '', save: '', half: false, status: '', rounds: 0, push: 0, drain: false, desc, path: true, ...o });
  const p = (cls, k, n, icon, d, mod, a, b) => LIST.push({ id: cls + '-' + k, cls, n, icon, d, mod, cards: [card('p' + cls + k + '3', 3, a), card('p' + cls + k + '9', 9, b)] });
  const near = { shape: 'self', size: 5 }, circle = (size, o) => ({ shape: 'circle', size, ...o });

  // ---------------- สายบู๊
  p('fighter', 'champion', 'แชมเปี้ยน', 'crossed-swords', 'ตีหนักขึ้นทุกครั้งที่โดน', { xd: '1d4' },
    ['ฟันไม่ยั้ง', 'sword-clash', 2, 'attack', 'W', 'slash', { dmg: 'W+1d6', quick: true }, 'ฟันแถมอีกครั้งในเทิร์นเดียวกัน'], ['จบในดาบเดียว', 'broadsword', 5, 'attack', 'W', 'slash', { dmg: 'W+6d8' }, 'ทุ่มทั้งตัวลงดาบเดียว']);
  p('fighter', 'captain', 'หัวหน้าหมู่', 'visored-helm', 'ใจนิ่ง ต้านผลร้ายได้ดี และสั่งเพื่อนให้สู้ดีขึ้น', { sv: 1 },
    ['ตามข้ามา', 'conversation', 2, 'buff', 30, 'holy', circle(15, { status: 'ฮึกเหิม (Rallied)', rounds: 3, mod: { atk: 2 }, quick: true }), 'เพื่อนในวงโจมตี +2 นาน 3 เทิร์น'], ['ตั้งแถว', 'round-shield', 4, 'buff', 30, 'holy', circle(15, { status: 'ตั้งแถว (Formation)', rounds: 5, mod: { ac: 2, sv: 1 } }), 'เพื่อนในวง AC +2 ทอยป้องกัน +1']);
  p('fighter', 'duelist', 'นักดวล', 'saber-slash', 'ตีแม่นและพลิ้วกว่าใคร', { atk: 1 },
    ['ปัดดาบ', 'plain-dagger', 1, 'react', 5, 'slash', { when: 'hit', ac: 4 }, 'กำลังจะโดนตี AC +4 ให้การโจมตีนั้นพลาด'], ['แทงทะลุ', 'spear-hook', 3, 'attack', 'W', 'slash', { dmg: 'W+3d8', status: 'เกราะแตก (Sundered)', rounds: 3, mod: { ac: -2 } }, 'โดนแล้วเป้าหมาย AC -2 นาน 3 เทิร์น']);

  p('barbarian', 'fury', 'คลั่งเลือด', 'muscle-up', 'ยิ่งตียิ่งแรง', { xd: '1d4' },
    ['คำรามใส่หน้า', 'screaming', 2, 'save', 0, 'thunder', { ...near, size: 15, save: 'WIS', status: 'หวาดกลัว (Frightened)', rounds: 2, quick: true }, 'ศัตรูรอบตัวขวัญเสีย 2 เทิร์น'], ['ทุบแผ่นดิน', 'warhammer', 5, 'save', 0, 'nature', { ...near, size: 15, dmg: '6d8', save: 'STR', half: true, status: 'ล้มลง (Prone)' }, 'พื้นแตกรอบตัว ศัตรูล้มทั้งวง']);
  p('barbarian', 'bear', 'วิญญาณหมี', 'bear-head', 'หนังหนา ทนไฟ ความเย็น และสายฟ้า', { res: ['fire', 'ice', 'lightning'] },
    ['กอดหมี', 'bear-head', 2, 'attack', 5, 'slash', { dmg: 'W+1d8', status: 'ถูกจับ (Grappled)', rounds: 2, dt: 'blunt' }, 'ตีแล้วรัดไว้ เป้าหมายเดินไม่ได้ 2 เทิร์น'], ['ยืนแทนเพื่อน', 'stone-wall', 3, 'react', 10, 'nature', { when: 'ally', ac: 6 }, 'เพื่อนใกล้ตัวกำลังจะโดนตี รับแทนให้การโจมตีพลาด']);
  p('barbarian', 'storm', 'พายุในอก', 'lightning-storm', 'ใครมาตีประชิดโดนไฟช็อต', { th: '1d4', tht: 'lightning' },
    ['ฟ้าคลั่ง', 'lightning-arc', 2, 'zone', 0, 'lightning', { shape: 'self', size: 10, follow: true, foes: true, dmg: '1d8', save: 'DEX', half: true, rounds: 3, quick: true }, 'สายฟ้าหมุนรอบตัว ศัตรูที่อยู่ใกล้โดนทุกตา'], ['ฟาดเหมือนฟ้าผ่า', 'lightning-storm', 5, 'attack', 'W', 'lightning', { dmg: 'W+6d8', status: 'มึนงง (Stunned)', rounds: 1 }, 'โดนแล้วเป้าหมายมึนไปหนึ่งเทิร์น']);

  p('paladin', 'oath', 'คำสัตย์แห่งแสง', 'holy-symbol', 'ต้านผลร้ายทุกชนิดได้ดีขึ้น', { sv: 1 },
    ['อาวุธศักดิ์สิทธิ์', 'broadsword', 2, 'buff', 0, 'holy', { status: 'อาวุธศักดิ์สิทธิ์ (Sacred Weapon)', rounds: 5, mod: { atk: 2, xd: '1d4', xt: 'holy' }, quick: true }, 'โจมตี +2 และดาเมจแสงเพิ่ม 1d4'], ['ล้อมด้วยแสง', 'sunbeams', 5, 'zone', 0, 'holy', { shape: 'self', size: 15, follow: true, aid: true, dmg: '1d8', rounds: 5 }, 'เพื่อนที่ยืนใกล้ฟื้น HP ทุกต้นตา']);
  p('paladin', 'vow', 'คำสาบานล่า', 'bullseye', 'ล็อกเป้าแล้วไม่ค่อยพลาด', { atk: 1 },
    ['ประกาศชื่อศัตรู', 'eyeball', 2, 'save', 60, 'holy', { save: 'WIS', status: 'ถูกหมายหัว (Marked)', rounds: 5, mod: { ac: -2, spd: -10 }, quick: true }, 'เป้าหมาย AC -2 และเดินช้าลง 5 เทิร์น'], ['พิพากษา', 'warhammer', 5, 'attack', 'W', 'holy', { dmg: 'W+6d8' }, 'ฟันด้วยแสงที่อัดไว้ทั้งหมด']);
  p('paladin', 'warden', 'โล่ของผู้อ่อนแอ', 'round-shield', 'ยืนอึดกว่าเดิม', { ac: 1 },
    ['โล่ปกป้อง', 'round-shield', 1, 'react', 10, 'holy', { when: 'ally', ac: 4 }, 'เพื่อนใกล้ตัวกำลังจะโดนตี ยื่นโล่กันให้'], ['ปราการแสง', 'stone-wall', 5, 'buff', 30, 'holy', circle(15, { status: 'ปราการแสง (Bulwark)', rounds: 3, mod: { ac: 2, res: ['fire', 'necro', 'poison'] } }), 'เพื่อนในวง AC +2 และทนไฟ ความมืด พิษ']);

  p('knight', 'bastion', 'ป้อมเคลื่อนที่', 'stone-wall', 'เกราะแน่นขึ้น', { ac: 1 },
    ['ยกโล่รับ', 'round-shield', 1, 'react', 5, 'slash', { when: 'hit', ac: 5 }, 'กำลังจะโดนตี AC +5 ให้การโจมตีนั้นพลาด'], ['ไม่มีใครผ่าน', 'stone-wall', 4, 'zone', 0, 'slash', { shape: 'self', size: 10, follow: true, foes: true, slow: true, dmg: '2d6', save: 'STR', half: true, rounds: 5, dt: 'blunt' }, 'ศัตรูใกล้ตัวเดินช้าและโดนกระแทกทุกตา']);
  p('knight', 'lancer', 'หอกนำทัพ', 'spear-hook', 'เดินไวขึ้น พุ่งถึงตัวก่อนใคร', { spd: 10 },
    ['ควบเข้าชน', 'run', 2, 'attack', 30, 'slash', { dmg: 'W+1d8', push: 2, dt: 'pierce' }, 'พุ่งใส่เป้าในระยะ 30 ฟุต ผลักถอย 10 ฟุต'], ['ทะลวงแถว', 'spear-hook', 5, 'save', 0, 'slash', { shape: 'line', size: 40, dmg: '7d8', save: 'DEX', half: true, dt: 'pierce' }, 'พุ่งเป็นเส้นตรง โดนทุกตัวที่ขวาง']);
  p('knight', 'banner', 'ผู้ถือธง', 'throne-king', 'เห็นธงแล้วใจไม่สั่น', { sv: 1 },
    ['ปักธง', 'tavern-sign', 2, 'zone', 30, 'holy', circle(10, { aid: true, status: 'ใต้ธง (Bannered)', mod: { atk: 1, ac: 1 }, rounds: 5 }), 'เพื่อนที่ยืนใกล้ธงโจมตี +1 AC +1'], ['ลุกขึ้นอีกครั้ง', 'angel-wings', 5, 'heal', 60, 'holy', circle(20, { dmg: '4d8' }), 'เพื่อนทั้งวงฟื้น HP พร้อมกัน']);

  p('ranger', 'hunter', 'นักล่าตัวใหญ่', 'bow-arrow', 'ทุกลูกที่โดนเจ็บขึ้น', { xd: '1d4' },
    ['หมายหัวเหยื่อ', 'bullseye', 1, 'save', 90, 'nature', { save: 'WIS', status: 'เหยื่อ (Hunted)', rounds: 5, mod: { ac: -2 }, quick: true }, 'เป้าหมาย AC -2 นาน 5 เทิร์น'], ['ฝนธนู', 'bow-arrow', 5, 'save', 120, 'arrow', circle(15, { dmg: '6d8', save: 'DEX', half: true }), 'ลูกธนูตกทั้งวง']);
  p('ranger', 'gloom', 'เงาในป่า', 'hidden', 'เดินไวและหาตัวยาก', { spd: 10 },
    ['กลืนกับพุ่มไม้', 'forest', 1, 'buff', 0, 'nature', { status: 'ซ่อนตัว (Hidden)', rounds: 2, quick: true }, 'ซ่อนตัวทันที โจมตีครั้งต่อไปได้เปรียบ'], ['ลูกศรเงา', 'return-arrow', 4, 'attack', 'W', 'necro', { dmg: 'W+4d8', status: 'หวาดกลัว (Frightened)', rounds: 2 }, 'โดนแล้วเป้าหมายขวัญเสีย']);
  p('ranger', 'warden', 'ผู้เฝ้าพงไพร', 'oak-leaf', 'หนังเหนียวขึ้น', { ac: 1 },
    ['กับดักหนาม', 'plant-roots', 2, 'zone', 60, 'nature', circle(10, { slow: true, foes: true, dmg: '1d6', rounds: 5, dt: 'pierce' }), 'พื้นหนามค้างบนแมพ ศัตรูเดินช้าและเจ็บ'], ['เรียกหมีป่า', 'bear-head', 5, 'summon', 30, 'nature', { pet: { n: 'หมีป่า', icon: 'art:bear', hp: 45, ac: 13, dmg: '2d6+4', dt: 'slash', size: 2, speed: 40, multi: 2 }, rounds: 10 }, 'หมีออกมาสู้ข้างคุณ']);

  p('beastmaster', 'pack', 'จ่าฝูง', 'wolf-head', 'ตีพร้อมฝูง โจมตีแม่นขึ้น', { atk: 1 },
    ['หมาป่าคู่ใจ', 'wolf-head', 2, 'summon', 30, 'nature', { pet: { n: 'หมาป่าคู่ใจ', icon: 'art:wolf', hp: 18, ac: 13, dmg: '1d8+2', dt: 'pierce', speed: 40, on: { n: 'กัดล้ม', status: 'ล้มลง (Prone)', save: 'STR' } }, rounds: 10 }, 'หมาป่ามาสู้ข้างคุณ กัดแล้วศัตรูอาจล้ม'], ['เรียกทั้งฝูง', 'wolf-head', 5, 'summon', 30, 'nature', { count: 3, pet: { n: 'หมาป่า', icon: 'art:wolf', hp: 20, ac: 13, dmg: '1d8+3', dt: 'pierce', speed: 40 }, rounds: 10 }, 'หมาป่าสามตัวออกมาพร้อมกัน']);
  p('beastmaster', 'hawk', 'ตาเหยี่ยว', 'eyeball', 'เหยี่ยวบอกทาง เดินไวขึ้น', { spd: 10 },
    ['เหยี่ยวโฉบ', 'harpy', 1, 'attack', 60, 'slash', { dmg: '2d6', status: 'เสียสมาธิ (Rattled)', rounds: 1, quick: true }, 'เหยี่ยวจิกหน้า เป้าหมายโจมตีเสียเปรียบ'], ['ฝูงนกบังฟ้า', 'harpy', 5, 'zone', 60, 'nature', circle(15, { fog: true, foes: true, dmg: '3d6', save: 'DEX', half: true, rounds: 4, dt: 'slash' }), 'ฝูงนกบังตาและจิกศัตรูทั้งวง']);
  p('beastmaster', 'bond', 'ผูกวิญญาณ', 'charm', 'แผลสมานเองระหว่างสู้', { regen: 1 },
    ['เลียแผลให้', 'healing', 2, 'heal', 30, 'heal', { dmg: '2d6', quick: true }, 'สัตว์คู่ใจช่วยรักษา ยังลงมือได้อีก'], ['กลายเป็นหนึ่ง', 'werewolf', 5, 'buff', 0, 'nature', { status: 'ร่างสัตว์ (Beast Form)', rounds: 5, mod: { xd: '1d8', ac: 1, spd: 10 }, quick: true }, 'ตีแรงขึ้น 1d8 AC +1 เดินไวขึ้น']);

  p('rogue', 'thief', 'มือเบา', 'key', 'ไวกว่าใครในทีม', { spd: 10 },
    ['ฉากหนี', 'run', 1, 'teleport', 20, 'arcane', { quick: true }, 'หลบไปโผล่อีกจุดโดยยังลงมือได้'], ['ขโมยแรง', 'swap-bag', 4, 'attack', 'W', 'necro', { dmg: 'W+4d6', drain: true }, 'แทงแล้วได้ HP คืนครึ่งหนึ่งของดาเมจ']);
  p('rogue', 'trickster', 'นักลวงตา', 'magic-swirl', 'หลบได้เก่งขึ้น', { ac: 1 },
    ['ร่างปลอม', 'hood', 2, 'react', 0, 'arcane', { when: 'hit', ac: 6 }, 'กำลังจะโดนตี ทิ้งร่างปลอมไว้แทน'], ['ควันพราง', 'poison-gas', 4, 'zone', 60, 'arcane', circle(15, { fog: true, rounds: 5 }), 'ควันค้างบนแมพ มองผ่านไม่ชัด ยิงเสียเปรียบ']);
  p('rogue', 'blade', 'นักฟันดาบเร็ว', 'saber-slash', 'ปลายดาบคมขึ้น', { xd: '1d4' },
    ['แทงซ้ำ', 'plain-dagger', 2, 'attack', 'W', 'slash', { dmg: 'W', quick: true }, 'แทงแถมอีกครั้งในเทิร์นเดียวกัน'], ['ร่ายรำมีด', 'sword-spin', 5, 'save', 0, 'slash', { ...near, dmg: '7d6', save: 'DEX', half: true }, 'ฟันทุกตัวที่ยืนติด']);

  p('assassin', 'venom', 'มือพิษ', 'poison-gas', 'อาวุธทาพิษตลอดเวลา', { xd: '1d4', xt: 'poison' },
    ['พิษชา', 'poison-gas', 2, 'attack', 'W', 'poison', { dmg: 'W+1d6', status: 'อ่อนแรง (Weakened)', rounds: 2, mod: { weak: true } }, 'โดนแล้วดาเมจของเป้าหมายเหลือครึ่ง 2 เทิร์น'], ['ลมหายใจสุดท้าย', 'skull-crossed-bones', 6, 'save', 5, 'poison', { dmg: '10d8', save: 'CON', half: true }, 'พิษเข้มข้นใส่เป้าเดียว']);
  p('assassin', 'shadow', 'เงา', 'ninja-heroic-stance', 'เดินเงียบและเร็ว', { spd: 10 },
    ['ก้าวเงา', 'hidden', 2, 'teleport', 40, 'necro', { quick: true }, 'หายจากเงาหนึ่งไปโผล่อีกเงา'], ['แทงจากเงา', 'plain-dagger', 5, 'attack', 'W', 'necro', { dmg: 'W+7d6' }, 'มีดเดียวที่ไม่มีใครเห็น']);
  p('assassin', 'mask', 'พันหน้า', 'hood', 'อ่านทางศัตรูออก', { atk: 1 },
    ['หลอกให้เปิด', 'conversation', 1, 'save', 30, 'arcane', { save: 'INT', status: 'เปิดช่อง (Exposed)', rounds: 2, mod: { ac: -3 }, quick: true, dt: 'psychic' }, 'เป้าหมาย AC -3 นาน 2 เทิร์น'], ['ฆ่ากันเอง', 'magic-swirl', 5, 'save', 60, 'arcane', circle(10, { dmg: '5d8', save: 'WIS', half: true, status: 'เสียสมาธิ (Rattled)', rounds: 2, dt: 'psychic' }), 'ศัตรูในวงสับสนและฟันกันเอง']);

  p('gunslinger', 'deadeye', 'ตาเดียว', 'bullseye', 'ยิงแม่นขึ้น', { atk: 1 },
    ['ยิงขา', 'pistol-gun', 1, 'attack', 'W', 'arrow', { dmg: 'W', status: 'เชื่องช้า (Slowed)', rounds: 2, quick: true }, 'ยิงเร็วหนึ่งนัด เป้าหมายเดินช้า'], ['นัดเดียวจบ', 'bullseye', 5, 'attack', 'W', 'arrow', { dmg: 'W+7d6' }, 'เล็งนาน ยิงครั้งเดียว']);
  p('gunslinger', 'powder', 'ดินปืนเยอะ', 'molotov', 'กระสุนมีประกายไฟ', { xd: '1d4', xt: 'fire' },
    ['ถังดินปืน', 'barrel', 2, 'zone', 60, 'fire', circle(10, { dmg: '1d8', save: 'DEX', half: true, rounds: 4 }), 'ไฟไหม้ค้างบนพื้น ใครเดินผ่านโดนเผา'], ['กระสุนระเบิด', 'burning-meteor', 5, 'save', 90, 'fire', circle(15, { dmg: '7d6', save: 'DEX', half: true, push: 1 }), 'ระเบิดทั้งวงและกระเด็นถอย']);
  p('gunslinger', 'quick', 'ชักไว', 'pistol-gun', 'ขยับไวขึ้น', { spd: 10 },
    ['ยิงสวน', 'pistol-gun', 1, 'react', 60, 'arrow', { when: 'hurt', dmg: '2d6', dt: 'pierce' }, 'โดนตีแล้วยิงสวนทันที'], ['สาดหมดโม่', 'crossbow', 5, 'save', 0, 'arrow', { shape: 'cone', size: 40, dmg: '7d8', save: 'DEX', half: true }, 'ยิงรัวเป็นรูปกรวย']);

  p('monk', 'palm', 'ฝ่ามือเปิด', 'punch', 'ตัวเบาขึ้นทุกก้าว', { spd: 10 },
    ['ฝ่ามือสะเทือน', 'punch', 2, 'attack', 5, 'slash', { dmg: 'W+1d6', status: 'มึนงง (Stunned)', rounds: 1, dt: 'blunt' }, 'โดนแล้วเป้าหมายมึนหนึ่งเทิร์น'], ['ฝ่ามือพันชั้น', 'sonic-boom', 5, 'save', 0, 'thunder', { shape: 'cone', size: 30, dmg: '7d8', save: 'STR', half: true, push: 3 }, 'คลื่นกระแทกผลักถอย 15 ฟุต']);
  p('monk', 'shadow', 'หมัดเงา', 'ninja-heroic-stance', 'หลบไวขึ้น', { ac: 1 },
    ['คว้าลูกธนู', 'return-arrow', 1, 'react', 0, 'slash', { when: 'dmg', cut: '1d10', types: ['pierce', 'slash', 'blunt'] }, 'โดนอาวุธแล้วลดดาเมจ 1d10 และตามเลเวล'], ['ม่านรัตติกาล', 'hidden', 4, 'zone', 60, 'necro', circle(15, { fog: true, rounds: 5 }), 'ความมืดค้างบนแมพ มองผ่านไม่ชัด']);
  p('monk', 'element', 'หมัดธาตุ', 'fireball', 'หมัดมีไฟติดตลอด', { xd: '1d4', xt: 'fire' },
    ['หมัดเพลิง', 'fireball', 2, 'save', 0, 'fire', { shape: 'cone', size: 15, dmg: '3d6', save: 'DEX', half: true }, 'ต่อยอากาศ ไฟพุ่งเป็นรูปกรวย'], ['น้ำวนมังกร', 'sea-dragon', 5, 'zone', 60, 'ice', circle(15, { slow: true, foes: true, dmg: '3d8', save: 'STR', half: true, rounds: 4 }), 'น้ำวนดูดศัตรู เดินช้าและเจ็บทุกตา']);

  p('samurai', 'iai', 'ชักดาบครั้งเดียว', 'saber-slash', 'ฟันแม่นขึ้น', { atk: 1 },
    ['อิไอ', 'saber-slash', 2, 'attack', 'W', 'slash', { dmg: 'W+2d8' }, 'ชักดาบฟันในจังหวะเดียว'], ['ซากุระร่วง', 'sword-spin', 5, 'save', 0, 'slash', { shape: 'line', size: 40, dmg: '7d8', save: 'DEX', half: true }, 'ฟันผ่านทั้งแถวในพริบตา']);
  p('samurai', 'spirit', 'ใจไม่หวั่น', 'aura', 'ต้านผลร้ายได้ดีขึ้น', { sv: 1 },
    ['ปลุกใจสู้', 'muscle-up', 2, 'buff', 0, 'holy', { status: 'ใจสู้ (Fighting Spirit)', rounds: 2, mod: { adv: true }, quick: true }, 'โจมตีได้เปรียบทุกครั้ง 2 เทิร์น'], ['ยืนหยัด', 'visored-helm', 4, 'heal', 0, 'heal', { dmg: '6d8', temp: true, quick: true }, 'ได้ HP ชั่วคราวก้อนใหญ่']);
  p('samurai', 'demon', 'หน้ากากอสูร', 'imp', 'ดาบกินเลือด', { xd: '1d4', xt: 'necro' },
    ['จ้องให้ถอย', 'eyeball', 1, 'save', 30, 'necro', { save: 'WIS', status: 'หวาดกลัว (Frightened)', rounds: 2, quick: true }, 'เป้าหมายขวัญเสีย โจมตีเสียเปรียบ'], ['ดาบดูดวิญญาณ', 'bleeding-wound', 5, 'attack', 'W', 'necro', { dmg: 'W+5d8', drain: true }, 'ฟันแล้วได้ HP คืนครึ่งหนึ่ง']);

  p('spellblade', 'flame', 'ดาบเพลิง', 'small-fire', 'ดาบติดไฟตลอดเวลา', { xd: '1d4', xt: 'fire' },
    ['ฟันทิ้งรอยไฟ', 'small-fire', 2, 'zone', 0, 'fire', { shape: 'line', size: 20, dmg: '1d8', save: 'DEX', half: true, rounds: 4 }, 'รอยไฟค้างบนพื้น 4 เทิร์น'], ['เพลิงล้างบาง', 'fireball', 5, 'save', 0, 'fire', { shape: 'self', size: 15, dmg: '7d8', save: 'DEX', half: true }, 'ไฟระเบิดรอบตัว โดนเฉพาะศัตรู']);
  p('spellblade', 'ward', 'ดาบเกราะ', 'crystal-bars', 'เวทหุ้มตัวตลอด', { ac: 1 },
    ['ม่านดาบ', 'crystal-bars', 2, 'react', 0, 'arcane', { when: 'dmg', cut: 'half', types: ['fire', 'ice', 'lightning', 'thunder', 'acid'] }, 'โดนธาตุแล้วลดดาเมจครึ่งหนึ่ง'], ['คืนเวท', 'magic-gate', 4, 'react', 60, 'arcane', { when: 'cast', save: 'CON' }, 'ศัตรูกำลังใช้ท่าพิเศษ ลองขัดให้หายไป']);
  p('spellblade', 'blink', 'ดาบวาร์ป', 'teleport', 'เคลื่อนที่ไวขึ้น', { spd: 10 },
    ['วาร์ปฟัน', 'teleport', 1, 'teleport', 30, 'arcane', { quick: true }, 'วาร์ปเข้าหาแล้วยังตีต่อได้'], ['ฟันห้ามิติ', 'magic-swirl', 5, 'attack', 60, 'arcane', { dmg: 'W+6d8' }, 'ฟันจากไกล 60 ฟุตด้วยแรงเต็ม']);

  // ---------------- สายรักษาและเสริม
  p('cleric', 'life', 'แสงแห่งชีวิต', 'healing', 'แผลสมานเองระหว่างสู้', { regen: 1 },
    ['มือเร็วเยียวยา', 'healing', 2, 'heal', 60, 'heal', { dmg: '2d6', quick: true }, 'รักษาแล้วยังลงมือได้อีก'], ['สวนแห่งชีวิต', 'oak-leaf', 6, 'zone', 60, 'heal', circle(15, { aid: true, dmg: '2d8', rounds: 5 }), 'เพื่อนที่อยู่ในวงฟื้น HP ทุกต้นตา']);
  p('cleric', 'war', 'เทพสงคราม', 'warhammer', 'ตีโดนง่ายขึ้น', { atk: 1 },
    ['ค้อนแห่งศรัทธา', 'warhammer', 2, 'attack', 60, 'holy', { dmg: '1d8+3', quick: true, again: true, rounds: 5 }, 'ค้อนแสงลอยตีให้ ใช้ซ้ำฟรีทุกตา 5 รอบ'], ['ทัพเทวดา', 'angel-wings', 6, 'summon', 60, 'holy', { count: 2, pet: { n: 'ทหารเทวดา', icon: 'art:angel', hp: 32, ac: 15, dmg: '1d10+4', dt: 'holy', speed: 30, tr: ['fly'] }, rounds: 5 }, 'เทวดาสองตนลงมาสู้ข้างคุณ']);
  p('cleric', 'sun', 'เปลวอรุณ', 'sunbeams', 'ทนไฟและแสง', { res: ['fire', 'holy'] },
    ['แสงแยงตา', 'sunbeams', 1, 'react', 30, 'holy', { when: 'ally', ac: 4 }, 'เพื่อนกำลังจะโดนตี แสงวาบทำให้พลาด'], ['ดวงอาทิตย์ดวงเล็ก', 'sunbeams', 5, 'save', 90, 'holy', circle(15, { dmg: '7d8', save: 'CON', half: true, status: 'ตาบอด (Blinded)', rounds: 1 }), 'แสงระเบิดทั้งวง ศัตรูตาบอดหนึ่งเทิร์น']);

  p('druid', 'land', 'ผืนดิน', 'pine-tree', 'ป่าช่วยสมานแผล', { regen: 1 },
    ['สวนหนาม', 'plant-roots', 2, 'zone', 60, 'nature', circle(15, { slow: true, foes: true, dmg: '1d6', rounds: 5, dt: 'pierce' }), 'หนามเต็มพื้น ศัตรูเดินช้าและเจ็บ'], ['ต้นไม้เดินได้', 'oak-leaf', 6, 'summon', 60, 'nature', { pet: { n: 'ต้นไม้เดินได้', icon: 'art:tree', hp: 70, ac: 15, dmg: '3d6+4', dt: 'blunt', size: 2, speed: 30, multi: 2 }, rounds: 10 }, 'ต้นไม้ใหญ่ออกมาสู้ข้างคุณ']);
  p('druid', 'moon', 'จันทร์เสี้ยว', 'werewolf', 'หนังสัตว์ป่าหุ้มตัว', { ac: 1 },
    ['ร่างหมี', 'bear-head', 2, 'buff', 0, 'nature', { status: 'ร่างหมี (Bear Form)', rounds: 10, mod: { xd: '1d6', res: ['slash', 'pierce', 'blunt'], spd: 10 }, quick: true }, 'ทนอาวุธ ตีแรงขึ้น 1d6'], ['ร่างมังกรดิน', 'spiked-dragon-head', 6, 'buff', 0, 'nature', { status: 'ร่างมังกรดิน (Drake Form)', rounds: 10, mod: { xd: '2d8', ac: 2, spd: 20, th: '1d8', tht: 'pierce' }, quick: true }, 'ตีแรงขึ้น 2d8 AC +2 มีหนามสวน']);
  p('druid', 'storm', 'ฟ้าฝน', 'lightning-storm', 'ทนสายฟ้าและความเย็น', { res: ['lightning', 'ice', 'thunder'] },
    ['เมฆเหนือหัว', 'lightning-storm', 3, 'save', 60, 'lightning', { dmg: '2d8', save: 'DEX', half: true, again: true, rounds: 5 }, 'เรียกฟ้าผ่าซ้ำได้ฟรีทุกตา 5 รอบ'], ['ตาพายุ', 'whirlwind', 6, 'zone', 90, 'thunder', circle(20, { slow: true, foes: true, dmg: '3d8', save: 'STR', half: true, rounds: 5 }), 'พายุค้างบนแมพ ศัตรูเดินช้าและโดนฟาด']);

  p('shaman', 'ancestor', 'เสียงบรรพบุรุษ', 'ghost', 'ผีบรรพบุรุษช่วยกันภัย', { sv: 1 },
    ['ผีปู่ช่วยรับ', 'ghost', 1, 'react', 30, 'necro', { when: 'ally', ac: 4 }, 'เพื่อนกำลังจะโดนตี ผีบรรพบุรุษยื่นมือมากัน'], ['เรียกนักรบเก่า', 'skeleton', 6, 'summon', 60, 'necro', { count: 2, pet: { n: 'นักรบบรรพบุรุษ', icon: 'art:ghost', hp: 30, ac: 14, dmg: '1d10+4', dt: 'necro', speed: 30, tr: ['fly'] }, rounds: 5 }, 'นักรบเก่าสองตนกลับมาสู้']);
  p('shaman', 'totem', 'เสาโทเทม', 'tavern-sign', 'รากยึดแน่น', { ac: 1 },
    ['โทเทมน้ำ', 'potion-ball', 2, 'zone', 30, 'heal', circle(10, { aid: true, dmg: '1d6', rounds: 5 }), 'เสาน้ำค้างบนแมพ เพื่อนใกล้เสาฟื้นทุกตา'], ['โทเทมไฟ', 'torch', 5, 'zone', 60, 'fire', circle(15, { foes: true, dmg: '4d6', save: 'DEX', half: true, rounds: 5 }), 'เสาไฟเผาศัตรูที่อยู่ใกล้ทุกตา']);
  p('shaman', 'thunder', 'คนเรียกฝน', 'lightning-storm', 'ใครตีประชิดโดนช็อต', { th: '1d4', tht: 'lightning' },
    ['อาวุธสายฟ้า', 'lightning-arc', 2, 'buff', 30, 'lightning', { status: 'อาวุธสายฟ้า (Stormbrand)', rounds: 5, mod: { xd: '1d6', xt: 'lightning' }, quick: true }, 'เพื่อนหนึ่งคนตีแรงขึ้น 1d6 สายฟ้า'], ['ฟ้าผ่าเรียงตัว', 'lightning-arc', 5, 'save', 90, 'lightning', circle(20, { dmg: '7d6', save: 'DEX', half: true }), 'ฟ้าผ่าทั้งวง']);

  p('bard', 'lore', 'นักเล่าเรื่องเก่า', 'spell-book', 'รู้มาก ต้านผลร้ายดีขึ้น', { sv: 1 },
    ['แทรกคำพูด', 'conversation', 1, 'react', 60, 'arcane', { when: 'hit', ac: 4 }, 'กำลังจะโดนตี พูดขัดจนศัตรูพลาด'], ['บทที่ไม่มีใครรู้', 'spell-book', 5, 'save', 90, 'arcane', circle(15, { dmg: '6d8', save: 'WIS', half: true, status: 'เสียสมาธิ (Rattled)', rounds: 2, dt: 'psychic' }), 'คำโบราณแทงเข้าในหัวทั้งวง']);
  p('bard', 'valor', 'เพลงศึก', 'lyre', 'จังหวะเพลงช่วยให้ตีโดน', { atk: 1 },
    ['เพลงปลุกใจ', 'lyre', 2, 'buff', 60, 'holy', circle(20, { status: 'ฮึกเหิม (Rallied)', rounds: 3, mod: { atk: '1d4' }, quick: true }), 'เพื่อนในวงโจมตีเพิ่ม 1d4'], ['ท่อนฮุก', 'sonic-shout', 5, 'heal', 60, 'heal', circle(20, { dmg: '4d8', temp: true, quick: true }), 'เพื่อนทั้งวงได้ HP ชั่วคราว']);
  p('bard', 'dance', 'ระบำดาบ', 'run', 'พลิ้วไหวตลอดเวลา', { spd: 10 },
    ['หมุนตัวหลบ', 'dodging', 1, 'buff', 0, 'arcane', { status: 'พลิ้ว (Swaying)', rounds: 1, mod: { guard: true }, quick: true }, 'คนโจมตีใส่คุณเสียเปรียบ 1 เทิร์น'], ['ระบำคมดาบ', 'sword-spin', 5, 'save', 0, 'slash', { ...near, size: 10, dmg: '6d8', save: 'DEX', half: true, status: 'ถูกสะกด (Charmed)', rounds: 1 }, 'ฟันรอบตัวพร้อมสะกดสายตา']);

  p('alchemist', 'healer', 'หมอยา', 'health-potion', 'กลิ่นยาช่วยสมานแผล', { regen: 1 },
    ['ขวดยาลอยฟ้า', 'health-potion', 2, 'heal', 30, 'heal', { dmg: '2d6', cure: true, quick: true }, 'ขว้างยาให้เพื่อน ล้างพิษด้วย'], ['หม้อยาใบใหญ่', 'potion-ball', 5, 'zone', 30, 'heal', circle(10, { aid: true, dmg: '2d8', rounds: 5 }), 'ไอระเหยรักษาเพื่อนที่ยืนใกล้']);
  p('alchemist', 'bomber', 'นักวางระเบิด', 'molotov', 'ทนไฟและกรด', { res: ['fire', 'acid'] },
    ['ขวดไฟแถม', 'molotov', 2, 'save', 40, 'fire', circle(5, { dmg: '2d6', save: 'DEX', half: true, quick: true }), 'ขว้างเพิ่มอีกขวดในเทิร์นเดียวกัน'], ['บ่อกรด', 'round-bottom-flask', 5, 'zone', 60, 'poison', circle(15, { dmg: '4d6', save: 'DEX', half: true, slow: true, rounds: 5, dt: 'acid', status: 'เกราะละลาย (Corroded)', mod: { ac: -2 } }), 'กรดนองพื้น ใครอยู่ในนั้น AC -2']);
  p('alchemist', 'mutagen', 'ดื่มเอง', 'muscle-up', 'ร่างกายเปลี่ยนไปแล้ว', { ac: 1 },
    ['ยาเพิ่มพลัง', 'muscle-up', 2, 'buff', 5, 'poison', { status: 'กลายพันธุ์ (Mutated)', rounds: 5, mod: { xd: '1d8', spd: 10 }, quick: true }, 'ใครดื่มตีแรงขึ้น 1d8 เดินไวขึ้น'], ['ร่างอสูรกาย', 'ogre', 5, 'buff', 0, 'poison', { status: 'ร่างอสูรกาย (Hulk)', rounds: 5, mod: { xd: '2d8', ac: 2, regen: 5 }, quick: true }, 'ตีแรงขึ้น 2d8 AC +2 ฟื้น 5 HP ทุกตา']);

  // ---------------- สายเวท
  p('wizard', 'evoker', 'นักปลดปล่อย', 'fireball', 'คุ้นกับพลังดิบจนไฟแทบไม่ระคาย', { res: ['fire', 'ice', 'lightning'] },
    ['เปลวต่อเนื่อง', 'small-fire', 2, 'zone', 60, 'fire', circle(10, { foes: true, dmg: '1d8', save: 'DEX', half: true, rounds: 4 }), 'ไฟค้างบนพื้น เผาเฉพาะศัตรู'], ['ระเบิดเลือกเป้า', 'burning-meteor', 6, 'save', 0, 'fire', { shape: 'self', size: 25, dmg: '8d6', save: 'DEX', half: true }, 'ระเบิดรอบตัว เพื่อนไม่โดน']);
  p('wizard', 'abjurer', 'นักเขียนยันต์', 'crystal-bars', 'ยันต์หุ้มตัวตลอด', { ac: 1 },
    ['ยันต์รับแทน', 'crystal-bars', 2, 'react', 0, 'arcane', { when: 'dmg', cut: '2d8' }, 'โดนดาเมจแล้วยันต์รับไว้ 2d8 และตามเลเวล'], ['ฉีกคาถา', 'scroll-unfurled', 4, 'react', 60, 'arcane', { when: 'cast' }, 'ศัตรูใช้ท่าพิเศษแล้วหายไปเปล่า ๆ']);
  p('wizard', 'illusion', 'นักมายา', 'crystal-ball', 'จิตใจแข็ง', { sv: 1 },
    ['ภาพซ้อน', 'magic-swirl', 2, 'buff', 0, 'arcane', { status: 'ภาพซ้อน (Mirrored)', rounds: 3, mod: { guard: true }, quick: true }, 'คนโจมตีใส่คุณเสียเปรียบ 3 เทิร์น'], ['ฝันร้ายจริง', 'coma', 6, 'save', 90, 'arcane', circle(15, { dmg: '6d8', save: 'INT', half: true, status: 'หวาดกลัว (Frightened)', rounds: 2, dt: 'psychic' }), 'ภาพหลอนทำร้ายได้จริงทั้งวง']);

  p('necromancer', 'master', 'นายศพ', 'shambling-zombie', 'ทนความมืดและพิษ', { res: ['necro', 'poison'] },
    ['ปลุกโครงกระดูก', 'skeleton', 2, 'summon', 30, 'necro', { pet: { n: 'โครงกระดูกรับใช้', icon: 'art:skeleton', hp: 16, ac: 13, dmg: '1d8+2', dt: 'slash', speed: 30 }, rounds: 10 }, 'โครงกระดูกลุกมาสู้ให้'], ['กองทัพหลุมศพ', 'tombstone', 6, 'summon', 60, 'necro', { count: 4, pet: { n: 'โครงกระดูก', icon: 'art:skeleton', hp: 18, ac: 13, dmg: '1d8+3', dt: 'slash', speed: 30 }, rounds: 10 }, 'โครงกระดูกสี่ตัวพร้อมกัน']);
  p('necromancer', 'reaper', 'เก็บวิญญาณ', 'death-skull', 'ดูดชีวิตทีละนิดระหว่างสู้', { regen: 1 },
    ['เกี่ยววิญญาณ', 'death-skull', 2, 'attack', 60, 'necro', { dmg: '3d6', drain: true }, 'ดาเมจครึ่งหนึ่งกลับมาเป็น HP'], ['วงความตาย', 'skull-crossed-bones', 6, 'zone', 60, 'necro', circle(15, { foes: true, dmg: '4d8', save: 'CON', half: true, rounds: 4 }), 'ศัตรูในวงถูกสูบชีวิตทุกตา']);
  p('necromancer', 'bone', 'เกราะกระดูก', 'skull-slices', 'กระดูกหุ้มตัวตลอด', { ac: 1 },
    ['หนามกระดูก', 'skull-slices', 2, 'buff', 0, 'necro', { status: 'หนามกระดูก (Bone Spikes)', rounds: 5, mod: { th: '1d8', tht: 'pierce', ac: 1 }, quick: true }, 'AC +1 คนตีประชิดโดนสวน 1d8'], ['กำแพงกระดูก', 'stone-wall', 5, 'zone', 60, 'necro', { shape: 'circle', size: 5, solid: true, rounds: 5 }, 'กองกระดูกขวางทาง เดินผ่านและมองผ่านไม่ได้']);

  p('sorcerer', 'dragon', 'เลือดมังกร', 'dragon-head', 'เกล็ดขึ้นตามตัว', { ac: 1 },
    ['ลมหายใจสายเลือด', 'dragon-head', 2, 'save', 0, 'fire', { shape: 'cone', size: 20, dmg: '3d6', save: 'DEX', half: true, up: '1d6' }, 'พ่นไฟเป็นรูปกรวย'], ['ปีกมังกร', 'angel-wings', 5, 'buff', 0, 'fire', { status: 'ปีกมังกร (Dragon Wings)', rounds: 10, mod: { spd: 30, xd: '1d8', xt: 'fire' }, quick: true }, 'เดินไวขึ้น 30 ฟุต โจมตีมีไฟ 1d8']);
  p('sorcerer', 'wild', 'เวทคลั่ง', 'perspective-dice-six', 'โชคชะตาเอียงมาข้างคุณ', { sv: '1d4' },
    ['เบี้ยวโชค', 'dice-twenty-faces-twenty', 1, 'react', 0, 'arcane', { when: 'hit', ac: 5 }, 'กำลังจะโดนตี บิดโชคให้พลาด'], ['คลื่นคลั่ง', 'rainbow-star', 6, 'save', 120, 'arcane', circle(20, { dmg: '4d20', save: 'DEX', half: true }), 'ไม่รู้ว่าจะแรงแค่ไหนจนกว่าจะทอย']);
  p('sorcerer', 'storm', 'เลือดพายุ', 'lightning-arc', 'ลมพยุงตัวตลอด', { spd: 10 },
    ['สายฟ้าสวน', 'lightning-arc', 2, 'react', 60, 'lightning', { when: 'hurt', dmg: '2d8', save: 'DEX', half: true }, 'โดนตีแล้วฟ้าผ่าคนตี'], ['ใจกลางพายุ', 'lightning-storm', 5, 'zone', 0, 'lightning', { shape: 'self', size: 15, follow: true, foes: true, dmg: '3d8', save: 'DEX', half: true, rounds: 5 }, 'พายุหมุนรอบตัวไปทุกที่']);

  p('warlock', 'fiend', 'สัญญากับมาร', 'imp', 'ทนไฟนรก', { res: ['fire', 'necro'] },
    ['ไฟนรกสวน', 'small-fire', 2, 'react', 60, 'fire', { when: 'hurt', dmg: '2d10', save: 'DEX', half: true }, 'โดนตีแล้วไฟนรกลุกใส่คนตี'], ['โยนลงนรก', 'cave-entrance', 6, 'save', 60, 'fire', { dmg: '10d8', save: 'CHA', half: true, dt: 'psychic' }, 'เป้าหมายเห็นนรกหนึ่งวินาที']);
  p('warlock', 'fey', 'สัญญากับภูต', 'oak-leaf', 'ก้าวเบาอย่างภูต', { spd: 10 },
    ['หายตัวหนี', 'teleport', 2, 'teleport', 40, 'arcane', { quick: true }, 'วาร์ปแล้วยังลงมือได้'], ['งานเลี้ยงภูต', 'magic-swirl', 5, 'save', 60, 'arcane', circle(15, { save: 'WIS', status: 'ถูกสะกด (Charmed)', rounds: 3, dmg: '4d8', half: true, dt: 'psychic' }), 'ศัตรูทั้งวงหลงใหล โจมตีเสียเปรียบ']);
  p('warlock', 'deep', 'สัญญากับก้นทะเล', 'sea-dragon', 'ใครแตะตัวโดนความเย็น', { th: '1d4', tht: 'ice' },
    ['หนวดจากพื้น', 'vines', 2, 'zone', 60, 'ice', circle(10, { foes: true, slow: true, dmg: '1d8', save: 'STR', half: true, rounds: 5 }), 'หนวดรั้งศัตรูในวง เดินช้าและเจ็บ'], ['เรียกสิ่งในน้ำ', 'sea-dragon', 6, 'summon', 60, 'ice', { pet: { n: 'ลูกหลานคราเคน', icon: 'art:octopus', hp: 65, ac: 14, dmg: '2d8+4', dt: 'ice', size: 2, speed: 30, range: 10, multi: 2 }, rounds: 10 }, 'สัตว์ทะเลลึกโผล่มาสู้ให้']);

  p('artificer', 'armorer', 'ช่างเกราะ', 'breastplate', 'เกราะที่ทำเองแน่นกว่า', { ac: 1 },
    ['เกราะสะท้อน', 'breastplate', 2, 'react', 0, 'lightning', { when: 'dmg', cut: 'half' }, 'โดนดาเมจแล้วลดครึ่งหนึ่ง'], ['หมัดจรวด', 'punch', 5, 'attack', 60, 'thunder', { dmg: '7d8', push: 3 }, 'ยิงหมัดเหล็ก ผลักถอย 15 ฟุต']);
  p('artificer', 'turret', 'ช่างป้อม', 'crossbow', 'คำนวณมุมให้แม่น', { atk: 1 },
    ['ป้อมหน้าไม้', 'crossbow', 2, 'summon', 30, 'arrow', { pet: { n: 'ป้อมหน้าไม้', icon: 'crossbow', hp: 20, ac: 15, dmg: '1d10+2', dt: 'pierce', speed: 0, range: 60 }, rounds: 10 }, 'ป้อมยิงศัตรูให้ทุกตา ขยับไม่ได้'], ['หุ่นเหล็ก', 'rock-golem', 6, 'summon', 30, 'arcane', { pet: { n: 'หุ่นเหล็กคู่ใจ', icon: 'art:golem', hp: 75, ac: 16, dmg: '2d8+4', dt: 'blunt', size: 2, speed: 30, multi: 2 }, rounds: 10 }, 'หุ่นเหล็กเดินมาสู้ข้างคุณ']);
  p('artificer', 'tinker', 'ช่างซ่อม', 'anvil', 'มีของแก้ปัญหาติดตัวเสมอ', { sv: 1 },
    ['ลับคมให้เพื่อน', 'anvil', 2, 'buff', 30, 'arcane', { status: 'ลับคม (Honed)', rounds: 5, mod: { atk: 1, xd: '1d4' }, quick: true }, 'เพื่อนโจมตี +1 และแรงขึ้น 1d4'], ['ทุ่นไฟฟ้า', 'lightning-arc', 5, 'zone', 60, 'lightning', circle(15, { foes: true, dmg: '4d6', save: 'CON', half: true, rounds: 5, status: 'เชื่องช้า (Slowed)' }), 'ศัตรูในวงโดนช็อตและเดินช้า']);

  // สายของอาชีพแนวอนิเมะและคนธรรมดา เขียนไว้คู่กับอาชีพใน jobs.js
  const JOBS = typeof module !== 'undefined' && module.exports ? require('./jobs.js') : typeof Jobs !== 'undefined' ? Jobs : null;
  for (const j of JOBS?.LIST || []) for (const q of j.paths) p(j.k, ...q);

  const BY = Object.fromEntries(LIST.map(q => [q.id, q])), find = (id) => (typeof id === 'string' && Object.hasOwn(BY, id) ? BY[id] : null);
  const forClass = (cls) => LIST.filter(q => q.cls === cls), modsOf = (o) => { const q = find(o?.path); return q ? [q.mod] : []; }, cardsOf = (ch) => find(ch?.path)?.cards || [];
  return { LIST, AT, find, forClass, modsOf, cardsOf };
});
