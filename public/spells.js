// คาถาและท่าไม้ตายเริ่มต้น + กติกาที่เซิร์ฟเวอร์กับเบราว์เซอร์ใช้ร่วมกัน (ดัดแปลงจาก SRD 5.2.1, CC-BY-4.0)
// range/size หน่วยเป็นฟุต · dmg ใส่ W = ดาเมจอาวุธที่ถืออยู่ · range 'W' = ระยะของอาวุธ
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Spells = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const NODE = typeof module !== 'undefined' && !!module.exports;
  const KINDS = { attack: 'ทอยโจมตี', save: 'ศัตรูทอยป้องกัน', auto: 'โดนแน่นอน', heal: 'รักษา', buff: 'เสริมพลัง', teleport: 'เคลื่อนย้าย', zone: 'พื้นที่ค้างบนแมพ', summon: 'เรียกผู้ช่วย', react: 'สวนกลับอัตโนมัติ', free: 'อย่างอื่น (DM ตัดสิน)' };
  const SHAPES = { '': 'เป้าหมายเดียว', circle: 'วงกลม', cone: 'กรวย', line: 'เส้นตรง', self: 'รอบตัว' };
  const FX = { fire: 'ไฟ', ice: 'น้ำแข็ง', lightning: 'สายฟ้า', holy: 'แสงศักดิ์สิทธิ์', necro: 'ความมืด', arcane: 'เวทบริสุทธิ์', poison: 'พิษ', nature: 'ธรรมชาติ', thunder: 'คลื่นเสียง', heal: 'รักษา', slash: 'ฟัน', arrow: 'ลูกธนู' };
  const s = (id, n, en, icon, classes, lvl, cost, kind, range, fx, o, desc) => ({ id, n, en, icon, classes: classes.split(' '), lvl, cost, kind, range, fx, shape: '', size: 0, dmg: '', save: '', half: false, status: '', rounds: 0, push: 0, drain: false, desc, ...o });
  const DEFAULTS = [
    // ---- คาถาพื้นฐาน (ไม่ใช้ SP)
    s('firebolt', 'ลูกไฟ', 'Fire Bolt', '🔥', 'wizard sorcerer artificer spellblade', 1, 0, 'attack', 120, 'fire', { dmg: '1d10' }, 'ยิงลูกไฟใส่ศัตรูหนึ่งตัว'),
    s('frostray', 'ลำแสงเยือกแข็ง', 'Ray of Frost', '❄️', 'wizard sorcerer', 1, 0, 'attack', 60, 'ice', { dmg: '1d8', status: 'เชื่องช้า (Slowed)', rounds: 1 }, 'ดาเมจน้ำแข็ง และทำให้เป้าหมายเดินได้ครึ่งเดียว 1 เทิร์น'),
    s('eldritch', 'กระสุนมนตร์ดำ', 'Eldritch Blast', '🟣', 'warlock', 1, 0, 'attack', 120, 'arcane', { dmg: '1d10' }, 'ลำพลังจากผู้ทำสัญญา ยิงได้ไม่จำกัด'),
    s('chilltouch', 'มือยมทูต', 'Chill Touch', '💀', 'necromancer', 1, 0, 'attack', 60, 'necro', { dmg: '1d10' }, 'มือแห่งความตายคว้าจับเป้าหมาย'),
    s('sacredflame', 'เปลวศักดิ์สิทธิ์', 'Sacred Flame', '✨', 'cleric paladin', 1, 0, 'save', 60, 'holy', { dmg: '1d8', save: 'DEX' }, 'แสงศักดิ์สิทธิ์ตกจากฟ้า ศัตรูต้องหลบเอง ที่กำบังไม่ช่วย'),
    s('thornwhip', 'แส้หนาม', 'Thorn Whip', '🌿', 'druid shaman ranger', 1, 0, 'attack', 30, 'nature', { dmg: '1d6' }, 'เถาวัลย์หนามฟาดศัตรู'),
    s('mockery', 'เย้ยหยันเสียดแทง', 'Vicious Mockery', '🎵', 'bard', 1, 0, 'save', 60, 'thunder', { dmg: '1d6', save: 'WIS', status: 'เสียสมาธิ (Rattled)', rounds: 1 }, 'คำด่าผสมเวท โดนแล้วโจมตีครั้งต่อไปเสียเปรียบ'),
    s('poisonspray', 'พ่นพิษ', 'Poison Spray', '☠️', 'alchemist assassin', 1, 0, 'save', 10, 'poison', { dmg: '1d12', save: 'CON' }, 'ละอองพิษระยะใกล้'),
    // ---- ท่าอาวุธ
    s('powerstrike', 'ฟันสุดแรง', 'Power Strike', '💥', 'fighter knight samurai barbarian spellblade', 1, 1, 'attack', 'W', 'slash', { dmg: 'W+1d8' }, 'โจมตีด้วยอาวุธ เพิ่มดาเมจ 1d8'),
    s('sneak', 'แทงจุดตาย', 'Sneak Attack', '🗡️', 'rogue assassin', 1, 1, 'attack', 'W', 'slash', { dmg: 'W+1d10' }, 'แทงจุดอ่อน เพิ่มดาเมจ 1d10'),
    s('aimedshot', 'เล็งจุดอ่อน', 'Aimed Shot', '🎯', 'ranger gunslinger beastmaster', 1, 1, 'attack', 'W', 'arrow', { dmg: 'W+1d8' }, 'เล็งให้ดีก่อนยิง เพิ่มดาเมจ 1d8'),
    s('flurry', 'หมัดรัว', 'Flurry of Blows', '👊', 'monk', 1, 1, 'attack', 'W', 'slash', { dmg: 'W+1d6', push: 1 }, 'ต่อยรัว เพิ่มดาเมจ 1d6 และผลักถอย 5 ฟุต'),
    s('smite', 'ฟันพิพากษา', 'Divine Smite', '⚜️', 'paladin', 1, 2, 'attack', 'W', 'holy', { dmg: 'W+2d8', up: '1d8' }, 'อัดพลังศักดิ์สิทธิ์ลงอาวุธ เพิ่มดาเมจ 2d8'),
    s('whirlwind', 'หมุนฟันรอบตัว', 'Whirlwind', '🌀', 'barbarian samurai fighter', 1, 2, 'save', 0, 'slash', { shape: 'self', size: 5, dmg: '2d6', save: 'DEX', half: true }, 'ฟันทุกตัวที่ยืนติดคุณ'),
    s('fanfire', 'กราดยิง', 'Fan the Hammer', '🔫', 'gunslinger', 1, 2, 'save', 0, 'arrow', { shape: 'cone', size: 30, dmg: '2d8', save: 'DEX', half: true }, 'ยิงรัวเป็นรูปกรวย'),
    s('companion', 'สั่งสัตว์คู่ใจ', 'Companion Strike', '🐺', 'beastmaster', 1, 1, 'attack', 60, 'slash', { dmg: '2d6' }, 'สัตว์คู่ใจพุ่งเข้ากัด'),
    s('bomb', 'ระเบิดขวด', 'Alchemist’s Bomb', '💣', 'alchemist artificer', 1, 2, 'save', 40, 'fire', { shape: 'circle', size: 5, dmg: '2d8', save: 'DEX', half: true }, 'ขว้างขวดระเบิด วงเล็ก'),
    // ---- คาถาใช้ SP
    s('missile', 'ลูกศรเวท', 'Magic Missile', '💫', 'wizard sorcerer spellblade', 1, 2, 'auto', 120, 'arcane', { dmg: '3d4+3', up: '1d4+1' }, 'ลูกศรเวท 3 ดอก ไม่มีวันพลาด'),
    s('burninghands', 'ฝ่ามือเพลิง', 'Burning Hands', '🔥', 'wizard sorcerer', 1, 2, 'save', 0, 'fire', { shape: 'cone', size: 15, dmg: '3d6', save: 'DEX', half: true, up: '1d6' }, 'พ่นไฟเป็นรูปกรวย'),
    s('thunderwave', 'คลื่นอัสนี', 'Thunderwave', '🌩️', 'wizard bard druid shaman', 1, 2, 'save', 0, 'thunder', { shape: 'self', size: 10, dmg: '2d8', save: 'CON', half: true, push: 2, up: '1d8' }, 'คลื่นกระแทกรอบตัว ผลักศัตรูถอย 10 ฟุต'),
    s('curewounds', 'รักษาบาดแผล', 'Cure Wounds', '💚', 'cleric druid paladin bard ranger shaman', 1, 2, 'heal', 5, 'heal', { dmg: '2d8', up: '1d8' }, 'แตะตัวเพื่อฟื้น HP'),
    s('healingword', 'ถ้อยคำเยียวยา', 'Healing Word', '🎶', 'cleric bard druid shaman alchemist', 1, 1, 'heal', 60, 'heal', { quick: true, dmg: '1d8', up: '1d6' }, 'รักษาจากระยะไกล ปลุกเพื่อนที่ล้มได้'),
    s('secondwind', 'ฮึดสู้', 'Second Wind', '💪', 'fighter knight samurai barbarian monk', 1, 2, 'heal', 0, 'heal', { quick: true, dmg: '1d10' }, 'ฟื้น HP ให้ตัวเอง'),
    s('bless', 'อวยพร', 'Bless', '🌟', 'cleric paladin shaman', 1, 2, 'buff', 30, 'holy', { shape: 'circle', size: 10, status: 'ได้รับพร (Blessed)', rounds: 10, conc: true }, 'เพื่อนในวงบวก 1d4 ทุกการทอยโจมตีและทอยป้องกัน'),
    s('shieldfaith', 'โล่ศรัทธา', 'Shield of Faith', '🛡️', 'cleric paladin knight', 1, 2, 'buff', 60, 'holy', { quick: true, status: 'โล่เวท (Shielded)', rounds: 10, conc: true }, 'เป้าหมายได้ AC +2'),
    s('entangle', 'รากไม้พันธนาการ', 'Entangle', '🌱', 'druid ranger shaman', 1, 2, 'save', 90, 'nature', { shape: 'circle', size: 10, save: 'STR', status: 'ถูกมัด (Restrained)', rounds: 5, re: true, conc: true }, 'รากไม้มัดทุกตัวในวง ทอยดิ้นหลุดได้ทุกท้ายเทิร์น'),
    s('shatter', 'เสียงสลาย', 'Shatter', '🔔', 'wizard sorcerer bard warlock', 3, 3, 'save', 60, 'thunder', { shape: 'circle', size: 10, dmg: '3d8', save: 'CON', half: true, up: '1d8' }, 'ระเบิดเสียงในวงกลาง'),
    s('mistystep', 'ก้าวหมอก', 'Misty Step', '🌫️', 'wizard sorcerer warlock spellblade', 1, 2, 'teleport', 30, 'arcane', { quick: true }, 'วาร์ปไปช่องที่มองเห็น'),
    s('holdperson', 'ตรึงร่าง', 'Hold Person', '⛓️', 'wizard cleric bard warlock', 3, 3, 'save', 60, 'arcane', { save: 'WIS', status: 'อัมพาต (Paralyzed)', rounds: 5, re: true, conc: true }, 'เป้าหมายขยับไม่ได้ ทอยดิ้นหลุดได้ทุกท้ายเทิร์น'),
    s('drain', 'ดูดวิญญาณ', 'Vampiric Touch', '🩸', 'necromancer warlock', 3, 3, 'attack', 5, 'necro', { dmg: '3d6', drain: true, up: '1d6' }, 'ดูดเลือดครึ่งหนึ่งของดาเมจกลับมาเป็น HP'),
    s('fireball', 'บอลเพลิง', 'Fireball', '☄️', 'wizard sorcerer', 5, 5, 'save', 150, 'fire', { shape: 'circle', size: 20, dmg: '8d6', save: 'DEX', half: true, up: '1d6' }, 'ระเบิดเพลิงวงกว้าง ระวังโดนเพื่อน'),
    s('lightningbolt', 'สายฟ้าฟาด', 'Lightning Bolt', '⚡', 'wizard sorcerer artificer', 5, 5, 'save', 0, 'lightning', { shape: 'line', size: 100, dmg: '8d6', save: 'DEX', half: true, up: '1d6' }, 'สายฟ้าพุ่งทะลุเป็นเส้นตรง'),
    s('massheal', 'ฝนเยียวยา', 'Mass Healing Word', '🌈', 'cleric bard druid', 5, 5, 'heal', 60, 'heal', { quick: true, shape: 'circle', size: 15, dmg: '3d4', up: '1d4' }, 'รักษาเพื่อนทุกคนในวง'),
    // ================= ชุดเพิ่ม =================
    // ---- คาถาพื้นฐานเพิ่ม (ไม่ใช้ SP แรงขึ้นเองที่เลเวล 5, 11, 17)
    s('shockgrasp', 'มือไฟฟ้า', 'Shocking Grasp', 'lightning-arc', 'wizard sorcerer artificer spellblade', 1, 0, 'attack', 5, 'lightning', { dmg: '1d8', status: 'เสียสมาธิ (Rattled)', rounds: 1 }, 'แตะแล้วช็อต เป้าหมายโจมตีครั้งต่อไปเสียเปรียบ'),
    s('acidsplash', 'สาดกรด', 'Acid Splash', 'round-bottom-flask', 'wizard sorcerer artificer alchemist', 1, 0, 'save', 60, 'poison', { shape: 'circle', size: 5, dmg: '1d6', save: 'DEX', dt: 'acid' }, 'กรดกระเด็นเป็นวงเล็ก เหมาะกับศัตรูที่ฟื้นตัวเองได้'),
    s('mindsliver', 'เข็มทิ่มใจ', 'Mind Sliver', 'crystal-ball', 'wizard sorcerer warlock', 1, 0, 'save', 60, 'arcane', { dmg: '1d6', save: 'INT', dt: 'psychic', status: 'เสียสมาธิ (Rattled)', rounds: 1 }, 'แทงเข้ากลางความคิด'),
    s('shillelagh', 'ไม้เท้าโอ๊ก', 'Oaken Staff', 'wizard-staff', 'druid shaman', 1, 0, 'attack', 5, 'nature', { dmg: '1d10' }, 'ไม้เท้าแข็งดั่งเหล็ก ฟาดด้วยพลังธรรมชาติแทนแรงแขน'),
    s('swordburst', 'วงดาบเวท', 'Sword Burst', 'sword-spin', 'spellblade wizard warlock', 1, 0, 'save', 0, 'arcane', { shape: 'self', size: 5, dmg: '1d6', save: 'DEX' }, 'ใบดาบเวทหมุนรอบตัวหนึ่งรอบ'),
    s('tollbell', 'ระฆังคนตาย', 'Toll the Dead', 'ringing-bell', 'cleric necromancer', 1, 0, 'save', 60, 'necro', { dmg: '1d10', save: 'WIS' }, 'เสียงระฆังเรียกวิญญาณ ยิ่งใกล้ตายยิ่งได้ยินชัด'),
    s('throwknife', 'ขว้างมีดซ่อน', 'Hidden Knife', 'thrown-knife', 'rogue assassin bard', 1, 0, 'attack', 30, 'arrow', { dmg: '1d6' }, 'มีดเล่มเล็กที่ไม่มีใครรู้ว่าพกมา'),
    s('gustpalm', 'ฝ่ามือลม', 'Gust Palm', 'whirlwind', 'monk druid shaman', 1, 0, 'save', 10, 'thunder', { dmg: '1d4', save: 'STR', push: 2 }, 'กระแทกลมใส่ ผลักถอย 10 ฟุต ใช้ผลักตกเหวหรือลงลาวาได้'),
    // ---- ท่าของสายบู๊
    s('tripstrike', 'ฟันขัดขา', 'Trip Attack', 'saber-slash', 'fighter monk samurai knight', 1, 1, 'attack', 'W', 'slash', { dmg: 'W+1d6', status: 'ล้มลง (Prone)' }, 'ตีโดนแล้วเป้าหมายล้ม เพื่อนที่ยืนติดจะตีได้เปรียบ'),
    s('parrystance', 'ตั้งรับ', 'Parry Stance', 'round-shield', 'fighter knight samurai spellblade', 1, 1, 'buff', 0, 'arcane', { quick: true, status: 'โล่เวท (Shielded)', rounds: 2 }, 'ตั้งการ์ด AC +2 เป็นเวลา 2 เทิร์น'),
    s('challenge', 'ท้าดวล', 'Challenge', 'conversation', 'knight samurai paladin barbarian', 1, 1, 'save', 30, 'thunder', { save: 'WIS', status: 'เสียสมาธิ (Rattled)', rounds: 2 }, 'ตะโกนท้า ศัตรูเสียสมาธิ โจมตีเสียเปรียบ'),
    s('rage', 'คลุ้มคลั่ง', 'Rage', 'muscle-up', 'barbarian', 1, 2, 'buff', 0, 'fire', { quick: true, status: 'คลั่ง (Raging)', rounds: 10 }, 'ดาเมจอาวุธ +2 และรับดาเมจจากอาวุธครึ่งเดียว 10 เทิร์น'),
    s('rally', 'ปลุกใจทีม', 'Rally', 'shaking-hands', 'fighter knight bard paladin', 1, 2, 'heal', 30, 'heal', { quick: true, shape: 'circle', size: 15, dmg: '1d8', temp: true }, 'เพื่อนในวงได้ HP ชั่วคราวเป็นเกราะซับดาเมจ'),
    s('layhands', 'วางมือรักษา', 'Lay on Hands', 'healing', 'paladin', 1, 1, 'heal', 5, 'heal', { dmg: '1d8', up: '1d8' }, 'พลังจากคำสาบาน เติมได้มากเท่าที่ยอมจ่าย SP'),
    s('steadyaim', 'กลั้นหายใจยิง', 'Steady Aim', 'bullseye', 'ranger gunslinger rogue assassin', 3, 2, 'attack', 'W', 'arrow', { dmg: 'W+2d8' }, 'นิ่งที่สุดในชีวิตแล้วค่อยยิง เพิ่มดาเมจ 2d8'),
    s('pinshot', 'ยิงตรึงขา', 'Pinning Shot', 'return-arrow', 'ranger gunslinger beastmaster', 3, 2, 'attack', 'W', 'arrow', { dmg: 'W+1d6', status: 'เชื่องช้า (Slowed)', rounds: 3 }, 'ยิงใส่ขา เป้าหมายเดินได้ครึ่งเดียว 3 เทิร์น'),
    s('volley', 'ห่าธนู', 'Volley', 'bow-arrow', 'ranger', 5, 4, 'save', 100, 'arrow', { shape: 'circle', size: 15, dmg: '5d8', save: 'DEX', half: true }, 'ยิงขึ้นฟ้าทั้งกำ ตกลงมาเป็นวง'),
    s('ricochet', 'กระสุนชิ่ง', 'Ricochet', 'pistol-gun', 'gunslinger', 5, 3, 'save', 0, 'arrow', { shape: 'line', size: 60, dmg: '4d8', save: 'DEX', half: true }, 'กระสุนทะลุแถวศัตรูเป็นเส้นตรง'),
    s('smokebomb', 'ระเบิดควัน', 'Smoke Bomb', 'poison-gas', 'rogue assassin alchemist', 1, 2, 'buff', 0, 'poison', { quick: true, status: 'ซ่อนตัว (Hidden)', rounds: 2 }, 'หายไปในควัน โจมตีครั้งต่อไปได้เปรียบ'),
    s('poisonblade', 'อาบพิษคมมีด', 'Envenom', 'plain-dagger', 'assassin rogue alchemist', 1, 2, 'attack', 'W', 'poison', { dmg: 'W+1d6', status: 'ติดพิษ (Poisoned)', rounds: 3 }, 'โดนแล้วติดพิษ โจมตีเสียเปรียบ 3 เทิร์น'),
    s('execute', 'ปลิดชีพ', 'Assassinate', 'death-skull', 'assassin', 7, 5, 'attack', 'W', 'slash', { dmg: 'W+6d6' }, 'การโจมตีเดียวที่ซ้อมมาทั้งชีวิต'),
    s('stunfist', 'หมัดจุดตาย', 'Stunning Strike', 'punch', 'monk', 5, 3, 'save', 5, 'slash', { dmg: '2d8', save: 'CON', half: true, status: 'มึนงง (Stunned)', rounds: 1 }, 'กดจุดให้ขยับไม่ได้ทั้งเทิร์น'),
    s('windstep', 'ย่างเมฆา', 'Step of the Wind', 'run', 'monk', 3, 2, 'teleport', 40, 'nature', { quick: true }, 'พุ่งข้ามหัวศัตรูไปโผล่อีกฝั่ง'),
    s('iaido', 'ฟันชักดาบ', 'Iaido Slash', 'crossed-swords', 'samurai', 5, 4, 'save', 0, 'slash', { shape: 'line', size: 30, dmg: '5d8', save: 'DEX', half: true }, 'พุ่งผ่านแล้วค่อยได้ยินเสียงดาบ'),
    s('earthbreaker', 'ทุบแผ่นดิน', 'Earthbreaker', 'warhammer', 'barbarian fighter', 5, 4, 'save', 0, 'nature', { shape: 'self', size: 10, dmg: '4d8', save: 'STR', half: true, status: 'ล้มลง (Prone)' }, 'ทุบพื้นจนทุกตัวรอบข้างล้ม'),
    s('actionsurge', 'เฮือกสุดท้าย', 'Battle Surge', 'sword-clash', 'fighter', 7, 5, 'attack', 'W', 'slash', { dmg: 'W+5d8' }, 'รวมแรงทั้งหมดในดาบเดียว'),
    s('bulwark', 'กำแพงโล่', 'Bulwark', 'visored-helm', 'knight paladin', 5, 4, 'buff', 0, 'holy', { shape: 'self', size: 10, status: 'โล่เวท (Shielded)', rounds: 5 }, 'เพื่อนรอบตัวทุกคนได้ AC +2'),
    s('packhunt', 'ล่าเป็นฝูง', 'Pack Hunt', 'wolf-head', 'beastmaster', 5, 4, 'save', 60, 'slash', { shape: 'circle', size: 10, dmg: '5d6', save: 'DEX', half: true, status: 'ล้มลง (Prone)' }, 'เรียกฝูงเข้ารุมทั้งวง'),
    s('beastbond', 'ใจถึงใจ', 'Beast Bond', 'bear-head', 'beastmaster druid ranger', 1, 1, 'save', 30, 'nature', { save: 'WIS', status: 'ถูกสะกด (Charmed)', rounds: 3, conc: true }, 'ทำให้สัตว์หรืออสูรสงบลงและฟังคุณ'),
    s('flameblade', 'อาบเพลิงดาบ', 'Flame Blade', 'broadsword', 'spellblade', 1, 2, 'attack', 'W', 'fire', { dmg: 'W+2d6', status: 'ติดไฟ (Burning)', rounds: 2, up: '1d6' }, 'ใบดาบลุกเป็นไฟ โดนแล้วไหม้ต่อ 2 เทิร์น'),
    s('stormblade', 'ดาบสายฟ้า', 'Storm Blade', 'lightning-storm', 'spellblade', 5, 4, 'attack', 'W', 'lightning', { dmg: 'W+4d8', push: 2, up: '1d8' }, 'ฟันพร้อมฟ้าผ่า ผลักถอย 10 ฟุต'),
    s('turret', 'ป้อมปืนกล', 'Force Turret', 'anvil', 'artificer', 1, 2, 'attack', 120, 'arcane', { dmg: '2d8', push: 1, up: '1d8' }, 'ป้อมปืนเล็กที่ประกอบเสร็จในสามวินาที'),
    s('infuse', 'ฝังเวทใส่ของ', 'Infuse', 'crystal-bars', 'artificer spellblade', 3, 3, 'buff', 30, 'arcane', { status: 'ได้รับพร (Blessed)', rounds: 10, conc: true }, 'อาวุธและเกราะของเพื่อนหนึ่งคนตื่นขึ้น บวก 1d4 ตอนโจมตีและป้องกัน'),
    s('fulldose', 'ยาแรงเต็มขวด', 'Full Dose', 'potion-ball', 'alchemist', 3, 3, 'heal', 30, 'heal', { dmg: '4d8', up: '1d8' }, 'ขว้างขวดยาใส่เพื่อน ไม่ต้องดื่ม โดนก็หาย'),
    s('haste', 'ยาเร่งความเร็ว', 'Haste', 'hourglass', 'wizard sorcerer artificer alchemist', 5, 5, 'buff', 30, 'lightning', { status: 'เร่งความเร็ว (Hasted)', rounds: 10, conc: true }, 'เดินได้สองเท่า AC +2 และหลบเก่งขึ้น'),
    // ---- คาถาเลเวล 1
    s('sleep', 'หลับใหล', 'Sleep', 'sleepy', 'wizard sorcerer bard', 1, 2, 'save', 60, 'arcane', { shape: 'circle', size: 5, save: 'WIS', status: 'ไร้ความสามารถ (Incapacitated)', rounds: 3, re: true, conc: true }, 'ทุกตัวในวงง่วงจนทำอะไรไม่ได้'),
    s('charm', 'มนตร์เสน่ห์', 'Charm Person', 'gems', 'wizard sorcerer bard warlock druid', 1, 1, 'save', 30, 'arcane', { save: 'WIS', status: 'ถูกสะกด (Charmed)', rounds: 10 }, 'อีกฝ่ายเห็นคุณเป็นเพื่อน ใช้นอกการต่อสู้ได้ผลดีมาก'),
    s('faeriefire', 'ไฟภูตพราย', 'Faerie Fire', 'aura', 'druid bard shaman artificer', 1, 2, 'save', 60, 'holy', { shape: 'circle', size: 10, save: 'DEX', status: 'เรืองแสง (Glowing)', rounds: 5, conc: true }, 'ศัตรูในวงเรืองแสง ทุกคนโจมตีได้เปรียบ แม้มันล่องหนอยู่'),
    s('hex', 'คำสาปร้าย', 'Hex', 'eyeball', 'warlock shaman necromancer', 1, 2, 'save', 90, 'necro', { dmg: '1d8', save: 'WIS', half: true, status: 'ถูกสาป (Cursed)', rounds: 5, conc: true, up: '1d8' }, 'เป้าหมายลบ 1d4 ทุกการทอยโจมตีและป้องกัน'),
    s('hellrebuke', 'เพลิงแค้น', 'Hellish Rebuke', 'burning-meteor', 'warlock', 1, 2, 'save', 60, 'fire', { dmg: '3d6', save: 'DEX', half: true, up: '1d10' }, 'ชี้นิ้วใส่คนที่ทำร้ายคุณ แล้วไฟก็มา'),
    s('icestorm1', 'เข็มน้ำแข็ง', 'Ice Knife', 'ice-bolt', 'wizard sorcerer druid', 1, 2, 'save', 60, 'ice', { shape: 'circle', size: 5, dmg: '2d8', save: 'DEX', half: true, up: '1d6' }, 'แท่งน้ำแข็งแตกกระจาย'),
    s('grease', 'น้ำมันลื่น', 'Grease', 'slime', 'wizard artificer alchemist', 1, 1, 'save', 60, 'poison', { shape: 'circle', size: 10, save: 'DEX', status: 'ล้มลง (Prone)' }, 'พื้นลื่นจนยืนไม่อยู่'),
    s('invisself', 'ล่องหน', 'Invisibility', 'hidden', 'wizard sorcerer bard warlock', 3, 3, 'buff', 5, 'arcane', { status: 'ล่องหน (Invisible)', rounds: 10, conc: true }, 'มองไม่เห็นตัว ศัตรูโจมตีเสียเปรียบ คุณโจมตีได้เปรียบ'),
    s('guidingbolt', 'ลำแสงนำทาง', 'Guiding Bolt', 'beams-aura', 'cleric paladin', 1, 2, 'attack', 120, 'holy', { dmg: '4d6', status: 'เรืองแสง (Glowing)', rounds: 1, up: '1d6' }, 'แสงศักดิ์สิทธิ์แรงจัด เป้าหมายเรืองแสงให้คนถัดไปโจมตีได้เปรียบ'),
    s('sanctuary', 'เขตปลอดภัย', 'Sanctuary', 'prayer', 'cleric', 1, 2, 'heal', 30, 'heal', { dmg: '2d6', temp: true, up: '1d6' }, 'แสงห่มตัวเพื่อนเป็น HP ชั่วคราว'),
    s('raisebones', 'ปลุกกระดูก', 'Raise Bones', 'skeleton', 'necromancer', 1, 2, 'attack', 60, 'necro', { dmg: '2d6', status: 'ถูกจับ (Grappled)', rounds: 1, up: '1d6' }, 'มือกระดูกโผล่จากพื้นมาฉีกและฉุดขาไว้'),
    s('spiritwolf', 'หมาป่าวิญญาณ', 'Spirit Wolf', 'wolf-head', 'shaman druid', 1, 2, 'attack', 60, 'nature', { dmg: '2d8', status: 'ล้มลง (Prone)', up: '1d8' }, 'วิญญาณบรรพบุรุษในร่างหมาป่ากระโจนใส่'),
    s('speakdead', 'ถามคนตาย', 'Speak with Dead', 'tombstone', 'cleric necromancer bard shaman', 3, 2, 'free', 10, 'necro', {}, 'ถามศพได้ห้าคำถาม ศพตอบเท่าที่รู้ตอนมีชีวิต DM เล่าคำตอบ'),
    s('detect', 'จับกระแสเวท', 'Detect Magic', 'crystal-ball', 'wizard cleric druid bard sorcerer artificer', 1, 0, 'free', 30, 'arcane', {}, 'รู้ว่ารอบตัวมีเวทมนตร์ไหม และเป็นเวทแบบไหน DM บอกผล'),
    s('familiar', 'เรียกสัตว์รับใช้', 'Find Familiar', 'rat', 'wizard warlock', 1, 1, 'free', 60, 'arcane', {}, 'ส่งสัตว์ตัวเล็กไปสอดแนม มองผ่านตามันได้'),
    s('illusion', 'ภาพลวงตา', 'Minor Illusion', 'magic-gate', 'bard wizard sorcerer warlock', 1, 0, 'free', 30, 'arcane', {}, 'สร้างเสียงหรือภาพหลอก เล่าให้ DM ฟังว่าหลอกใครยังไง'),
    // ---- เลเวล 3
    s('scorchray', 'ลำเพลิงสามสาย', 'Scorching Ray', 'fireball', 'wizard sorcerer', 3, 3, 'attack', 120, 'fire', { dmg: '6d6', up: '2d6' }, 'ลำไฟสามสายรวมใส่เป้าหมายเดียว'),
    s('web', 'ใยแมงมุมเวท', 'Web', 'spider-web', 'wizard sorcerer warlock', 3, 3, 'save', 60, 'nature', { shape: 'circle', size: 15, save: 'DEX', status: 'ถูกมัด (Restrained)', rounds: 5, re: true, conc: true }, 'ใยเหนียวคลุมทั้งวง'),
    s('spiritweapon', 'อาวุธวิญญาณ', 'Spiritual Weapon', 'holy-symbol', 'cleric', 3, 3, 'attack', 60, 'holy', { dmg: '3d8', up: '1d8' }, 'ค้อนแสงลอยเข้าไปทุบ'),
    s('moonbeam', 'ลำแสงจันทร์', 'Moonbeam', 'sunbeams', 'druid shaman', 3, 3, 'save', 120, 'holy', { shape: 'circle', size: 5, dmg: '4d8', save: 'CON', half: true, up: '1d10' }, 'แสงจันทร์เผาเงา อันเดดและปีศาจเงาเกลียดมาก'),
    s('barkskin', 'ผิวเปลือกไม้', 'Barkskin', 'oak-leaf', 'druid ranger', 3, 2, 'buff', 5, 'nature', { status: 'โล่เวท (Shielded)', rounds: 10 }, 'ผิวแข็งเหมือนเปลือกไม้ AC +2'),
    s('mirror', 'ร่างแยก', 'Mirror Image', 'ninja-heroic-stance', 'wizard sorcerer rogue warlock', 3, 3, 'buff', 0, 'arcane', { status: 'ล่องหน (Invisible)', rounds: 3 }, 'ภาพหลอกรอบตัว ศัตรูไม่รู้จะตีตัวไหน 3 เทิร์น'),
    s('blind', 'มืดบอด', 'Blindness', 'coma', 'cleric necromancer bard sorcerer', 3, 2, 'save', 60, 'necro', { save: 'CON', status: 'ตาบอด (Blinded)', rounds: 5, re: true }, 'เป้าหมายมองไม่เห็น โจมตีเสียเปรียบ'),
    s('lesserrestore', 'ล้างสถานะ', 'Lesser Restoration', 'health-increase', 'cleric druid paladin shaman alchemist', 3, 2, 'heal', 5, 'heal', { dmg: '2d8', cure: true }, 'ฟื้น HP และล้างพิษ ตาบอด อัมพาต คำสาป'),
    s('fear', 'ฝันร้าย', 'Fear', 'screaming', 'wizard warlock necromancer bard', 5, 4, 'save', 0, 'necro', { shape: 'cone', size: 30, dmg: '2d6', dt: 'psychic', save: 'WIS', half: true, status: 'หวาดกลัว (Frightened)', rounds: 3, re: true, conc: true }, 'ทุกตัวในกรวยเห็นสิ่งที่กลัวที่สุด'),
    // ---- เลเวล 5
    s('spiritguard', 'วิญญาณพิทักษ์', 'Spirit Guardians', 'angel-wings', 'cleric', 5, 5, 'save', 0, 'holy', { shape: 'self', size: 15, dmg: '4d8', save: 'WIS', half: true, status: 'เชื่องช้า (Slowed)', rounds: 2, up: '1d8' }, 'วิญญาณบินวนรอบตัว เผาศัตรูที่เข้าใกล้'),
    s('calllightning', 'เรียกฟ้าผ่า', 'Call Lightning', 'lightning-storm', 'druid shaman', 5, 5, 'save', 120, 'lightning', { shape: 'circle', size: 10, dmg: '5d10', save: 'DEX', half: true, up: '1d10' }, 'ฟ้าผ่าลงกลางวง'),
    s('counterlife', 'ดูดพลังหมู่', 'Life Siphon', 'bleeding-wound', 'necromancer', 5, 5, 'save', 60, 'necro', { shape: 'circle', size: 10, dmg: '6d6', save: 'CON', half: true, up: '1d6' }, 'พลังชีวิตถูกดูดออกจากทุกตัวในวง'),
    s('hypnotic', 'ลวดลายสะกดใจ', 'Hypnotic Pattern', 'rainbow-star', 'bard sorcerer wizard warlock', 5, 5, 'save', 120, 'arcane', { shape: 'circle', size: 15, save: 'WIS', status: 'ไร้ความสามารถ (Incapacitated)', rounds: 5, re: true, conc: true }, 'แสงสีหมุนวน ใครมองแล้วยืนนิ่ง'),
    s('revive', 'ปลุกชีพ', 'Revivify', 'sunbeams', 'cleric paladin druid', 5, 5, 'heal', 5, 'heal', { dmg: '4d10' }, 'ดึงเพื่อนที่ล้มกลับมาพร้อมแรงลุก'),
    s('hungry', 'หิวกระหายแห่งความมืด', 'Hunger of the Void', 'hole', 'warlock', 5, 5, 'save', 120, 'ice', { shape: 'circle', size: 15, dmg: '6d8', save: 'DEX', half: true, status: 'ตาบอด (Blinded)', rounds: 1, up: '1d8' }, 'เปิดช่องสู่ที่ที่ไม่มีแสงดาว'),
    s('regrow', 'เมล็ดพันธุ์ฟื้นตัว', 'Regrowth', 'oak-leaf', 'druid shaman alchemist', 5, 3, 'buff', 30, 'heal', { status: 'ฟื้นตัว (Regenerating)', rounds: 5 }, 'ฟื้น 1d8 HP ทุกต้นเทิร์น 5 เทิร์น'),
    // ---- เลเวล 7 ขึ้นไป
    s('icestorm', 'พายุน้ำแข็ง', 'Ice Storm', 'snowflake-1', 'wizard sorcerer druid', 7, 7, 'save', 300, 'ice', { shape: 'circle', size: 20, dmg: '8d8', save: 'DEX', half: true, status: 'เชื่องช้า (Slowed)', rounds: 1, up: '1d8' }, 'ลูกเห็บเท่ากำปั้นถล่มทั้งวง'),
    s('banish', 'เนรเทศ', 'Banishment', 'magic-gate', 'cleric paladin wizard warlock sorcerer', 7, 7, 'save', 60, 'holy', { save: 'CHA', status: 'ไร้ความสามารถ (Incapacitated)', rounds: 10, re: true, conc: true }, 'ส่งเป้าหมายไปอยู่ที่อื่นชั่วคราว ทำอะไรไม่ได้จนกว่าจะหลุด'),
    s('blight', 'เหี่ยวเฉา', 'Blight', 'poison-gas', 'necromancer druid sorcerer', 7, 7, 'save', 30, 'necro', { dmg: '10d8', save: 'CON', half: true, up: '1d8' }, 'น้ำและชีวิตถูกสูบออกจากเป้าหมายเดียว'),
    s('wallfire', 'กำแพงเพลิง', 'Wall of Fire', 'small-fire', 'wizard sorcerer druid', 7, 7, 'save', 120, 'fire', { shape: 'line', size: 60, dmg: '6d10', save: 'DEX', half: true, status: 'ติดไฟ (Burning)', rounds: 3, up: '1d8' }, 'เปลวไฟลุกเป็นแนวยาว'),
    s('conecold', 'กรวยเหมันต์', 'Cone of Cold', 'ice-bolt', 'wizard sorcerer', 9, 9, 'save', 0, 'ice', { shape: 'cone', size: 60, dmg: '10d8', save: 'CON', half: true, up: '1d8' }, 'ลมหนาวจนเหล็กร้าว'),
    s('flamestrike', 'เพลิงสวรรค์', 'Flame Strike', 'burning-meteor', 'cleric paladin', 9, 9, 'save', 60, 'holy', { shape: 'circle', size: 10, dmg: '10d6', save: 'DEX', half: true, up: '1d6' }, 'เสาไฟจากฟ้าลงกลางวง'),
    s('masscure', 'แสงแห่งชีวิต', 'Mass Cure Wounds', 'healing', 'cleric druid bard shaman', 9, 9, 'heal', 60, 'heal', { shape: 'circle', size: 30, dmg: '5d8', up: '1d8' }, 'รักษาทั้งทีมพร้อมกัน'),
    s('holdmonster', 'ตรึงอสูร', 'Hold Monster', 'manacles', 'wizard warlock bard sorcerer', 9, 9, 'save', 90, 'arcane', { save: 'WIS', status: 'อัมพาต (Paralyzed)', rounds: 10, re: true, conc: true }, 'ตรึงได้แม้แต่มังกร ถ้ามันทอยพลาด'),
    s('chainlight', 'สายฟ้าลูกโซ่', 'Chain Lightning', 'lightning-arc', 'wizard sorcerer artificer', 11, 11, 'save', 150, 'lightning', { shape: 'circle', size: 30, dmg: '10d8', save: 'DEX', half: true, up: '1d8' }, 'สายฟ้ากระโดดจากตัวหนึ่งไปอีกตัว'),
    s('disintegrate', 'สลายเป็นผง', 'Disintegrate', 'magic-swirl', 'wizard sorcerer spellblade artificer', 11, 11, 'save', 60, 'arcane', { dmg: '10d6+40', save: 'DEX', up: '3d6' }, 'ลำแสงเขียวเส้นเดียว ไม่หลบก็ไม่เหลือ'),
    s('meteor', 'ฝนดาวตก', 'Meteor Swarm', 'burning-meteor', 'wizard sorcerer', 17, 17, 'save', 600, 'fire', { shape: 'circle', size: 40, dmg: '20d6+20', save: 'DEX', half: true }, 'ท้องฟ้าร่วงลงมาทั้งผืน'),
  ];
  // ชุดใหญ่ในตำรา (public/spells-more.js) ต้องเรียนก่อนถึงจะใช้ได้
  const MORE = NODE ? require('./spells-more.js') : typeof SpellsMore !== 'undefined' ? SpellsMore : null, PATHS = NODE ? require('./paths.js') : typeof Paths !== 'undefined' ? Paths : null, JOBS = NODE ? require('./jobs.js') : typeof Jobs !== 'undefined' ? Jobs : null, BOOK = MORE ? MORE(s).map(x => ({ ...x, book: true })) : [];
  // ท่าประจำเผ่า ได้มาพร้อมเผ่า ไม่ต้องตั้งค่า
  const RACES = typeof module !== 'undefined' && module.exports ? require('./races-more.js') : typeof RacesMore !== 'undefined' ? RacesMore : null;
  const RACE = Object.fromEntries(Object.entries({
    ...Object.fromEntries((RACES?.LIST || []).map(r => [r.k, r.card])),
    dragonborn: ['ลมหายใจมังกร', 'Dragon Breath', 'dragon-head', 2, 'save', 0, 'fire', { shape: 'cone', size: 15, dmg: '2d8', save: 'DEX', half: true, up: '1d8' }, 'พ่นไฟจากสายเลือดมังกร'],
    aasimar: ['สัมผัสแห่งแสง', 'Healing Hands', 'healing', 1, 'heal', 5, 'heal', { dmg: '2d4', up: '1d4' }, 'แตะแล้วแผลปิด'],
    tiefling: ['เพลิงนรก', 'Infernal Flame', 'small-fire', 1, 'save', 60, 'fire', { dmg: '2d6', save: 'DEX', half: true, up: '1d6' }, 'สายเลือดปีศาจตอบโต้'],
    drow: ['ม่านมืด', 'Drow Darkness', 'hidden', 1, 'buff', 0, 'necro', { status: 'ซ่อนตัว (Hidden)', rounds: 2 }, 'กลืนไปกับความมืด'],
    minotaur: ['ขวิดกระเด็น', 'Goring Charge', 'minotaur', 1, 'attack', 5, 'slash', { dmg: '1d6+W', push: 2 }, 'ก้มหัวแล้วพุ่งขวิด'],
    centaur: ['ดีดกีบหลัง', 'Hoof Kick', 'warhammer', 1, 'attack', 5, 'slash', { dmg: '2d4+W', push: 2, dt: 'blunt' }, 'ดีดด้วยกีบ ผลักถอย 10 ฟุต'],
    firbolg: ['ก้าวซ่อนกาย', 'Hidden Step', 'forest', 1, 'buff', 0, 'nature', { status: 'ล่องหน (Invisible)', rounds: 1 }, 'กลืนไปกับธรรมชาติหนึ่งเทิร์น'],
    genasi: ['คลื่นธาตุ', 'Elemental Surge', 'whirlwind', 1, 'save', 0, 'lightning', { shape: 'self', size: 5, dmg: '2d6', save: 'CON', half: true, up: '1d6' }, 'ปล่อยธาตุในตัวออกมารอบทิศ'],
    triton: ['เรียกคลื่น', 'Tidal Push', 'trident', 1, 'save', 30, 'ice', { dmg: '1d8', save: 'STR', push: 2, up: '1d8' }, 'คลื่นน้ำซัดศัตรูถอย'],
    kenku: ['เลียนเสียง', 'Mimicry', 'raven', 0, 'free', 60, 'arcane', {}, 'เลียนเสียงใครก็ได้ที่เคยได้ยิน DM บอกว่าใครหลงเชื่อ'],
    changeling: ['เปลี่ยนหน้า', 'Change Shape', 'ninja-heroic-stance', 0, 'free', 0, 'arcane', {}, 'กลายเป็นใครก็ได้ที่เคยเห็น DM บอกว่าใครจับได้'],
    tortle: ['หดเข้ากระดอง', 'Shell Defense', 'round-shield', 0, 'buff', 0, 'nature', { status: 'โล่เวท (Shielded)', rounds: 1 }, 'หดตัวเข้ากระดอง AC +2 หนึ่งเทิร์น'],
  }).map(([k, [n, en, icon, cost, kind, range, fx, o, desc]]) => [k, [{ ...s('race' + k, n, en, icon === 'raven' ? 'conversation' : icon, '', 1, cost, kind, range, fx, o, desc), race: true }]]));
  // คาถาที่ตัวละครใช้ได้: ตรงอาชีพ หรือมีชื่อคาถาอยู่ในช่อง "สกิล" ของตัวละคร, อาชีพกำหนดเองใช้ได้ทุกอัน
  // DM ปิดท่าไหนไว้ (off) จะใช้ไม่ได้ ปลดล็อกก่อนเลเวลให้ (early) ใช้ได้ทันที
  function known(ch, list) {
    const off = ch?.off || [], early = ch?.early || [], l = allOf(ch, list);
    return off.length || early.length ? l.filter(x => !off.includes(x.id)).map(x => early.includes(x.id) && x.lvl > 1 ? { ...x, lvl: 1 } : x) : l;
  }
  function allOf(ch, list) {
    const text = String(ch?.skills || '').toLowerCase(); const cls = ch?.classKey || 'custom', book = ch?.book || [];
    return (ch?.cards || []).concat(RACE[ch?.raceKey] || [], JOBS?.cardsOf(ch) || [], PATHS?.cardsOf(ch) || [], (list || []).filter(x => book.includes(x.id) || (!x.book && (cls === 'custom' || x.classes.includes('*') || x.classes.includes(cls)
      || (x.n && text.includes(x.n.toLowerCase())) || (x.en && text.includes(x.en.toLowerCase()))))));
  }
  // ---------- ตำราเวท: คาถาชุดใหญ่ไม่ขึ้นบนมือเอง ผู้เล่นเลือกเรียนเท่าที่จำไหว
  const FULL = new Set(['wizard', 'sorcerer', 'warlock', 'necromancer', 'cleric', 'druid', 'shaman', 'bard', 'artificer', 'alchemist', 'custom', ...(JOBS?.LIST || []).filter(j => j.sp).map(j => j.k)]), ALT_AT = 4;
  const bookSize = (ch, lvl) => FULL.has(ch?.classKey) || !ch?.classKey ? 2 + lvl : 1 + Math.ceil(lvl / 3);
  // อาชีพใน jobs.js เรียนตำราของอาชีพที่ใกล้เคียงได้ (ช่อง like)
  const inClass = (sp, k) => k === 'custom' || sp.classes.includes('*') || sp.classes.includes(k) || !!(sp.book && JOBS?.like(k).some(c => sp.classes.includes(c)));
  // เรียนไม่ได้เพราะอะไร -> ข้อความ | null
  function cantLearn(ch, sp, lvl) {
    const own = inClass(sp, ch?.classKey || 'custom'); if (own && !sp.book) return 'ใช้ได้อยู่แล้ว ไม่ต้องเรียน'; if (own) return lvl < sp.lvl ? `ต้องเลเวล ${sp.lvl}` : null;
    if (ch?.alt && inClass(sp, ch.alt)) return Math.floor(lvl / 2) < sp.lvl ? `ข้ามอาชีพ ต้องเลเวล ${sp.lvl * 2}` : null; return 'ไม่ใช่คาถาของอาชีพนี้';
  }
  // ระยะอาวุธเริ่มต้นจากชื่อ (ฟุต) ถ้า DM ไม่ได้กำหนดเอง
  function weaponRange(it) {
    if (!it) return 5; if (it.range) return it.range; const n = String(it.name || '');
    if (/ธนูยาว|longbow/i.test(n)) return 150; if (/ธนู|หน้าไม้|bow/i.test(n)) return 80;
    if (/ปืน|gun|pistol|musket/i.test(n)) return 60; if (/ขวด|ระเบิด|ขว้าง|bomb/i.test(n)) return 30;
    if (/หอก|ง้าว|ทวน|spear|halberd|lance/i.test(n)) return 10; return 5;
  }
  const weaponFx = (it) => { const n = String(it?.name || ''); return /ปืน|gun/i.test(n) ? 'bullet' : /กรด|acid/i.test(n) ? 'poison' : /ระเบิด|ขวด|bomb/i.test(n) ? 'fire' : weaponRange(it) > 10 ? 'arrow' : 'slash'; };
  return { KINDS, SHAPES, FX, DEFAULTS, BOOK, RACE, known, allOf, bookSize, cantLearn, inClass, ALT_AT, weaponRange, weaponFx };
});
