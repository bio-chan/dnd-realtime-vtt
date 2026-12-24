// เผ่าชุดเสริม ทุกอย่างของเผ่าหนึ่งอยู่บรรทัดเดียว: ค่าพลัง ของติดตัว และท่าประจำเผ่า
// ไฟล์อื่นมาหยิบไปใช้เอง: data (หน้าสร้างตัว) rules (ต้านทาน) spells (ท่าประจำเผ่า) battle (มองในที่มืด) server (AC)
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RacesMore = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const TH = { fire: 'ไฟ', ice: 'น้ำแข็ง', lightning: 'สายฟ้า', acid: 'กรด', poison: 'พิษ', necro: 'มืด', holy: 'ศักดิ์สิทธิ์', psychic: 'จิต' };
  const self = (size, o) => ({ shape: 'self', size, ...o }), circle = (size, o) => ({ shape: 'circle', size, ...o }), cone = (size, o) => ({ shape: 'cone', size, ...o });
  // o: res ต้านทาน | dark มองในที่มืด | ac เกราะติดตัว | tough ทนพิษ | spd ความเร็ว | size ขนาด
  // ท่า: [ชื่อ, อังกฤษ, ไอคอน, SP, kind, ระยะ, fx, ช่องอื่น, คำอธิบาย] ใช้ได้ตั้งแต่เลเวล 1
  const LIST = [], race = (k, n, en, b, o, desc, card) => LIST.push({ k, n, en, b, res: [], spd: 30, size: 'กลาง', ...o, desc, card });

  // ---- เผ่าจากนิทานและเรื่องผี
  race('vampire', 'แวมไพร์', 'Vampire', { CHA: 2, DEX: 1 }, { res: ['necro'], dark: true }, 'อายุสามร้อยปีแต่หน้ายังยี่สิบ ผิวซีด มารยาทดี และไม่เคยรับคำเชิญไปทะเล', ['กัดคอ', 'Blood Bite', 'vampire-dracula', 1, 'attack', 5, 'necro', { dmg: '2d6', drain: true, up: '1d6' }, 'กัดแล้วฟื้น HP ครึ่งหนึ่งของดาเมจ']);
  race('bonefolk', 'มนุษย์กระดูก', 'Bonefolk', { DEX: 2, CON: 1 }, { res: ['poison'], dark: true, tough: true }, 'ตายไปแล้วรอบหนึ่งแต่ลืมหยุดเดิน ร่าเริงเกินคาด ชอบเล่นมุกเรื่องกระดูก', ['ถอดแขนปา', 'Bone Toss', 'return-arrow', 1, 'attack', 30, 'arrow', { dmg: '2d6', dt: 'blunt', up: '1d6' }, 'ปาแขนตัวเอง แล้วแขนคลานกลับมาต่อ']);
  race('ghostfolk', 'วิญญาณ', 'Wraithborn', { CHA: 2, INT: 1 }, { res: ['necro'], dark: true }, 'มีเรื่องค้างใจจนไปไหนไม่ได้ เลยออกผจญภัยระหว่างรอ', ['ทะลุผ่านตัว', 'Phase Out', 'ghost', 1, 'react', 0, 'necro', { when: 'hit', ac: 5 }, 'อาวุธผ่านตัวไปเฉย ๆ AC +5']);
  race('slimefolk', 'มนุษย์สไลม์', 'Slimefolk', { CON: 2, CHA: 1 }, { res: ['acid'] }, 'ตัวใสเด้งดึ๋ง ปั้นหน้าเป็นคนได้พอดูรู้เรื่อง กินได้ทุกอย่างรวมถึงกุญแจ', ['เด้งดึ๋ง', 'Squish', 'slime', 1, 'react', 0, 'nature', { when: 'dmg', cut: '2d6' }, 'โดนดาเมจแล้วตัวยุบรับไว้ 2d6']);
  race('shadowfolk', 'ชาวเงา', 'Shadowfolk', { DEX: 2, INT: 1 }, { dark: true, spd: 35 }, 'เกิดจากเงาของใครสักคนที่เจ้าของทิ้งไป เงียบ จำหน้าคนเก่ง', ['จมลงในเงา', 'Shadow Dive', 'hidden', 1, 'teleport', 30, 'necro', { quick: true }, 'หายลงไปในเงาแล้วโผล่อีกที่']);
  race('impfolk', 'ปีศาจจิ๋ว', 'Impling', { DEX: 2, CHA: 1 }, { res: ['fire'], dark: true, size: 'เล็ก' }, 'ตัวเท่าเข่า ปีกเล็กบินไม่ขึ้น ถูกส่งมาทำเรื่องร้ายแต่ชอบขนมมากกว่า', ['แกล้งแล้วหาย', 'Prank and Vanish', 'imp', 1, 'buff', 0, 'fire', { status: 'ล่องหน (Invisible)', rounds: 1 }, 'ได้ยินแต่เสียงหัวเราะ']);

  // ---- เผ่าจากวรรณคดีไทย
  race('garudafolk', 'ครุฑ', 'Garudin', { STR: 2, DEX: 1 }, { spd: 40 }, 'ปีกกว้างสีทองแดง ถือศักดิ์ศรี และไม่ถูกกับนาคมาตั้งแต่ปู่ทวด', ['โฉบลงมา', 'Garuda Dive', 'angel-wings', 1, 'teleport', 40, 'holy', { quick: true }, 'บินข้ามหัวทุกคนไปลงอีกจุด']);
  race('nagafolk', 'นาคา', 'Nagakin', { CON: 2, CHA: 1 }, { res: ['poison'], dark: true, tough: true }, 'ลูกหลานพญานาค มีเกล็ดเขียวที่คอ ว่ายน้ำเก่ง และรู้ว่าฝนจะมาเมื่อไร', ['พ่นพิษนาค', 'Naga Venom', 'snake', 1, 'save', 0, 'poison', cone(15, { dmg: '2d6', save: 'CON', half: true, up: '1d6' }), 'ลมหายใจสีเขียวใส่ทุกคนข้างหน้า']);
  race('kinnari', 'กินรี', 'Kinnari', { CHA: 2, DEX: 1 }, { res: ['holy'], spd: 35 }, 'ครึ่งคนครึ่งนกจากป่าหิมพานต์ รำสวย ร้องเพราะ และหวงผ้าคลุมไหล่มาก', ['เพลงป่าหิมพานต์', 'Himmapan Song', 'lyre', 1, 'heal', 30, 'heal', { dmg: '1d8', quick: true, up: '1d6' }, 'ร้องท่อนเดียว เพื่อนหายเจ็บ']);
  race('yakfolk', 'ลูกหลานยักษ์', 'Yakshin', { STR: 2, WIS: 1 }, { res: ['fire'], size: 'กลาง (ตัวใหญ่)' }, 'เขี้ยวโง้ง ตาโต เสียงดัง ปู่เคยเฝ้าประตูวัด ใจดีกว่าหน้าตา', ['กระทืบเท้า', 'Yaksha Stomp', 'giant', 1, 'save', 0, 'thunder', self(10, { dmg: '1d8', dt: 'blunt', save: 'DEX', half: true, status: 'ล้มลง (Prone)', rounds: 1, up: '1d6' }), 'พื้นสั่น คนรอบตัวล้ม']);

  // ---- เผ่าสัตว์
  race('foxfolk', 'จิ้งจอกแปลงกาย', 'Kitsune', { CHA: 2, DEX: 1 }, { res: ['fire'], spd: 35 }, 'แปลงเป็นคนได้แต่ลืมเก็บหาง ฉลาด ขี้เล่น หลอกคนเก่งแต่แพ้เต้าหู้ทอด', ['ดวงไฟหางจิ้งจอก', 'Foxfire', 'small-fire', 1, 'save', 60, 'fire', { dmg: '2d6', save: 'DEX', half: true, up: '1d6' }, 'ดวงไฟสีฟ้าลอยตามศัตรู']);
  race('wolffolk', 'มนุษย์หมาป่า', 'Wolfkin', { STR: 1, DEX: 2 }, { dark: true, spd: 35 }, 'จมูกดี รักฝูง หวงเพื่อน คืนพระจันทร์เต็มดวงจะคุยไม่ค่อยรู้เรื่อง', ['หอนเรียกฝูง', 'Pack Howl', 'wolf-head', 1, 'buff', 0, 'nature', self(15, { status: 'ใจเดียวกับฝูง (Pack Spirit)', rounds: 2, mod: { atk: 1 }, quick: true }), 'เพื่อนรอบตัวโจมตี +1 สองเทิร์น']);
  race('bearfolk', 'มนุษย์หมี', 'Bearkin', { STR: 2, CON: 1 }, { res: ['ice'], size: 'กลาง (ตัวใหญ่)' }, 'ตัวใหญ่ ขนหนา ใจเย็น กินน้ำผึ้งเป็นอาหารเช้า และหลับลึกมาก', ['กอดหมี', 'Bear Hug', 'bear-head', 1, 'save', 5, 'nature', { dmg: '1d8', dt: 'blunt', save: 'STR', half: true, status: 'ถูกมัด (Restrained)', rounds: 1, up: '1d6' }, 'กอดแน่นจนขยับไม่ได้']);
  race('duckfolk', 'มนุษย์เป็ด', 'Duckfolk', { CHA: 2, CON: 1 }, { res: ['ice'], size: 'เล็ก' }, 'ลอยน้ำได้ เดินเตาะแตะแต่ใจใหญ่ ไม่ยอมให้ใครเรียกว่าไก่เด็ดขาด', ['ก้าบ', 'Mighty Quack', 'sonic-shout', 1, 'save', 0, 'thunder', cone(15, { dmg: '1d8', save: 'WIS', half: true, status: 'หวาดกลัว (Frightened)', rounds: 1, up: '1d6' }), 'เสียงดังเกินตัวจนศัตรูตกใจ']);
  race('frogfolk', 'มนุษย์กบ', 'Frogfolk', { DEX: 2, WIS: 1 }, { res: ['poison'], tough: true }, 'อารมณ์ดีเวลาฝนตก ผิวชื้น กระโดดได้ไกลกว่าที่ใครคิด', ['กระโดดสูง', 'Great Leap', 'run', 1, 'teleport', 30, 'nature', { quick: true }, 'กระโดดข้ามหัวไปลงอีกจุดแล้วยังลงมือได้']);
  race('dinofolk', 'มนุษย์ไดโนเสาร์', 'Saurian', { STR: 2, CON: 1 }, { size: 'กลาง (ตัวใหญ่)', ac: 1 }, 'บอกทุกคนว่าเผ่าของตัวเองยังไม่สูญพันธุ์ ฟันเยอะ แขนสั้น หนังหนา', ['งับเต็มปาก', 'Big Chomp', 'spiked-dragon-head', 1, 'attack', 5, 'slash', { dmg: '1d8+W', dt: 'pierce', up: '1d6' }, 'งับแล้วสะบัด']);
  race('spiderfolk', 'ชาวแมงมุม', 'Arachnen', { DEX: 2, INT: 1 }, { dark: true, spd: 35 }, 'มีตาหกดวง ช่างทอที่เก่งที่สุดในตลาด คนกลัวก่อนจะรู้จักกันเสมอ', ['พ่นใย', 'Web Shot', 'spider-web', 1, 'save', 30, 'nature', { save: 'DEX', status: 'ถูกมัด (Restrained)', rounds: 1, dmg: '1d4' }, 'ใยเหนียวพันตัวหนึ่งเทิร์น']);

  // ---- เผ่าจากธรรมชาติและที่ไกล ๆ
  race('fairyfolk', 'แฟรี่', 'Fairy', { CHA: 2, WIS: 1 }, { size: 'เล็ก', spd: 35 }, 'ตัวเท่าฝ่ามือถึงเข่า ปีกใส พูดเร็ว สัญญาอะไรแล้วต้องทำ', ['โปรยผงภูต', 'Fairy Dust', 'sparkles', 1, 'buff', 30, 'holy', { status: 'ผงภูตติดตัว (Fairy Dusted)', rounds: 2, mod: { ac: 1, atk: 1 }, quick: true }, 'เพื่อนหนึ่งคน AC +1 โจมตี +1 สองเทิร์น']);
  race('mushfolk', 'มนุษย์เห็ด', 'Myconid', { CON: 2, WIS: 1 }, { res: ['poison'], dark: true, tough: true }, 'คุยกันด้วยสปอร์ ใจเย็นมาก อยู่เป็นวง ไม่เข้าใจว่าทำไมต้องรีบ', ['สปอร์อุ่นใจ', 'Soothing Spores', 'aura', 1, 'heal', 0, 'nature', self(10, { dmg: '1d6', up: '1d4' }), 'ทุกคนรอบตัวหายเจ็บเล็กน้อย']);
  race('treefolk', 'พฤกษา', 'Barkling', { CON: 2, WIS: 1 }, { ac: 1, spd: 25 }, 'ผิวเป็นเปลือกไม้ ผมเป็นใบ หน้าหนาวผมร่วงหมดหัว โกรธยากแต่โกรธนาน', ['รากเลื้อย', 'Creeping Roots', 'tree-roots', 1, 'zone', 30, 'nature', circle(10, { foes: true, slow: true, rounds: 3 }), 'รากโผล่จากพื้น ศัตรูเดินช้าในวงนี้']);
  race('merfolk', 'เงือก', 'Merfolk', { CHA: 2, CON: 1 }, { res: ['ice'] }, 'มีขาเฉพาะตอนตัวแห้ง เสียงเพราะ เก็บช้อนส้อมจากเรืออับปาง', ['เพลงเรียกเรือ', 'Siren Song', 'lyre', 1, 'save', 60, 'ice', { save: 'WIS', status: 'ถูกสะกด (Charmed)', rounds: 1, dmg: '1d4', dt: 'psychic' }, 'ฟังแล้วลืมว่ากำลังจะทำอะไร']);
  race('starfolk', 'ลูกดาวตก', 'Starborn', { WIS: 2, CHA: 1 }, { res: ['holy'], dark: true }, 'ตกลงมาจากฟ้าเมื่อคืนก่อน ผมเรืองแสง ถามคำถามแปลก ๆ เรื่องโลกนี้', ['แสงดาววาบ', 'Star Flash', 'rainbow-star', 1, 'save', 0, 'holy', cone(15, { dmg: '1d8', save: 'CON', half: true, status: 'ตาบอด (Blinded)', rounds: 1, up: '1d6' }), 'แสงขาววาบใส่ตาทุกคนข้างหน้า']);
  race('android', 'แอนดรอยด์', 'Android', { INT: 2, CON: 1 }, { res: ['lightning'], ac: 1, tough: true }, 'หน้าเหมือนคนทุกอย่าง แต่ไม่กะพริบตา กำลังเรียนรู้ว่ามุกตลกคืออะไร', ['แสงจากฝ่ามือ', 'Palm Beam', 'beams-aura', 1, 'attack', 60, 'lightning', { dmg: '2d6', up: '1d6' }, 'ยกมือขึ้นแล้วยิงลำแสง']);

  // คำอธิบายของติดตัวแต่งจากค่าจริง จะได้ไม่มีวันเขียนไม่ตรงกับที่เกมทำ
  for (const r of LIST) r.trait = [r.res.length && `ดาเมจ${r.res.map(x => TH[x]).join('และ')}เข้าครึ่งเดียว`, r.dark && 'เห็นในที่มืด', r.ac && `AC +${r.ac}`, r.tough && 'ทนพิษ', r.spd !== 30 && `เดิน ${r.spd} ฟุต`, `มีท่า ${r.card[0]}`].filter(Boolean).join(' · ');
  const BY = Object.fromEntries(LIST.map(r => [r.k, r]));
  return { LIST, find: (k) => (typeof k === 'string' && Object.hasOwn(BY, k) ? BY[k] : null), RACES: LIST.map(r => ({ k: r.k, n: r.n, en: r.en, b: r.b, spd: r.spd + 'ft', size: r.size, desc: r.desc, trait: r.trait })) };
});
