/**
 * AlbumV2_Pkg.gs — "ชุดสำเร็จรูป" (Package presets) สำหรับ QR/ลิงก์ส่งเมนูให้ลูกค้า (Menu Album 2)
 *
 * เพิ่มเป็นไฟล์ใหม่ — ไม่แก้ไฟล์เดิมนอกจาก AlbumV2_Link.gs (เรียกใช้ฟังก์ชันในไฟล์นี้) · ทุกฟังก์ชันขึ้นต้น av2_pkg
 *
 * แนวคิด
 *   - 1 ชุด = โครงสร้างของเมนู PDF 1 ใบ (เช่น Standard Buffet = แกง/ผัด/ยำ/ทอด/น้ำพริก อย่างละ 1 + ผลไม้ ข้าวสวย น้ำเปล่า ที่รวมให้ทุกเซ็ต)
 *   - จำนวนที่ลูกค้าเลือกได้ต่อหมวด · รายการที่รวมให้ · ขั้นต่ำกล่อง ฯลฯ "มาจากค่าชุดหลังบ้าน" (ไฟล์ album_v2_pkgs.json) ไม่ได้ฝังอยู่ในหน้าเว็บ
 *     ครั้งแรกใช้ค่าเริ่มต้นจาก PDF 8 ใบ (av2_pkgSeed_) · เจ้าของแก้ได้จากแท็บ "ส่งเมนู / QR" → ตั้งค่าชุดสำเร็จรูป
 *   - ตอนสร้าง QR ระบบ "ถ่ายสำเนา" ค่าชุดลงในลิงก์นั้น (คอลัมน์ PkgJSON) → แก้ค่าชุดทีหลังไม่กระทบ QR ที่ส่งไปแล้ว
 *   - หน้าเว็บเจ้าของจับคู่เมนูจาก Menu_List เข้าหมวดของชุดให้อัตโนมัติ (ตามประเภท/หมวดหมู่ย่อย/ชื่อเมนู) แล้วส่งมาเป็น assign { รหัสเมนู: คีย์หมวด }
 *     เซิร์ฟเวอร์ไม่เชื่อจำนวน/กติกาจากหน้าเว็บ — ใช้ค่าชุดบนเซิร์ฟเวอร์เท่านั้น
 *
 * ฟังก์ชันที่หน้าเว็บเรียก
 *   av2_pkgList(token)        เจ้าของ: รายการชุด (ค่าที่ใช้อยู่จริง) + custom=true ถ้าเจ้าของเคยแก้ไว้
 *   av2_pkgSave(token, json)  เจ้าของ: บันทึกค่าชุดที่แก้
 *   av2_pkgReset(token)       เจ้าของ: คืนค่าเริ่มต้นจาก PDF
 */
var AV2_PKG_PROP = 'AV2_PKG_FILE';
var AV2_PKG_UNIT = 'กล่อง';

/* ---------- ค่าเริ่มต้นจาก PDF 8 ใบ ---------- */
function av2_pkgSeed_() {
  function L(s) { return String(s).split('|'); }
  function G(key, name, o) {
    o = o || {};
    return { key: key, name: name, need: o.need || 1, dup: !!o.dup, opt: !!o.opt, min: o.min || 1, note: o.note || '',
      subs: o.subs || [], cats: o.cats || [], dishes: o.dishes || [], pool: o.pool || [], hints: o.hints || {} };
  }
  function I(arr, per) { return arr.map(function (n, i) { return { id: 'i' + (i + 1), name: n, per: per || '' }; }); }
  var SUB = { curry: ['แกง', 'ต้ม'], stir: ['ผัด'], salad: ['ยำ', 'ลาบ'], fry: ['ทอด'], dip: ['น้ำพริก'], fish: ['ปลา'], sweet: ['ของหวาน', 'ผลไม้'] };

  // ---- Premium Buffet ----
  var PM = {
    curry: L('แกงเขียวหวาน ไก่ หมู|แกงเขียวหวานลูกชิ้นปลากราย|ต้มยำขาหมู|ต้มโคล้งไก่|ต้มแซ่บซี่โครงหมู|แกงส้มชะอมกุ้ง|แกงพะแนง ไก่ หมู|แกงคั่วซี่โครงหมู|แกงเหลืองหน่อไม้ดอง ไก่ หมู|แกงมัสมั่นไก่|ต้มยำไก่บ้าน|ต้มยำปลากระพง|แกงจืดเต้าหู้หมูสับสาหร่าย|แกงป่า ไก่ หมู'),
    fish: L('ห่อหมกปลากราย|ปลาทอดกระเทียม|ปลาทอดสมุนไพร|ปลาลุยสวน|ปลา 3 รส|ปลา 5 รส|ปลาราดพริก|ปลาทอดน้ำปลา|ปลาฉู่ฉี่'),
    stir: L('บรอกโคลี่หมูกรอบ|คะน้าหมูกรอบ|ผัดเปรี้ยวหวาน ไก่ , หมู|ผัดเผ็ดหมูป่า|ผัดพริกไทยดำ หมู ไก่|ถั่วลันเตาผัดหมูกรอบ|เต้าหู้ทรงเครื่อง|ผัดเผ็ดปลาดุก|ผัดผงกะหรี่ หมู , ไก่ , ปลาหมึก'),
    salad: L('ยำปลาดุกฟู|พล่าไก่|ยำรวมมิตร|ยำคอหมูย่างสูตรโบราณ|ยำหัวปลี|ยำผักบุ้งกรอบ|ยำตะไคร้กุ้งสด + หมูสับ|ยำยอดมะพร้าวอ่อนคอหมูย่าง|หมูมะนาว|ยำไส้กรอกไก่'),
    fry: L('ปีกไก่ทอด|ไก่ทอดสมุนไพร|หอมทอดชีส|ไข่ลูกเขย|ปีกไก่เหล้าแดง|ไส้กรอกทอด|ไก่ทอดกระเทียม|ทอดมันปลากราย|ไก่ทอดยอดหญ้า|ปอเปี๊ยะทอด'),
    dip: L('น้ำพริกปูหลน + ผักสด|น้ำพริกเต้าเจี้ยวหลน + ผักสด|น้ำพริกอ่อง + ผักสด|น้ำพริกไข่เค็ม + ผักสด|น้ำพริกลงเรือ + ผักสด|น้ำพริกกระปิ + ผักทอด + ผักสด|น้ำพริกตาแดง + ผักสด'),
    sweet: L('ผลไม้ตามฤดูกาล|มะม่วง + น้ำปลาหวาน|รวมมิตรกะทิสด|ลอดช่อง|สาคูข้าวโพดกะทิสด|ลอดช่องสิงคโปร์|ทับทิมกรอบ|บัวลอยเผือก|ซาหริ่มกะทิสด|บัวลอยน้ำกะทิ')
  };
  var JUICE = L('น้ำส้ม|น้ำลิ้นจี่|น้ำองุ่น|น้ำเก๊กฮวย|น้ำพันช์');
  function pmGroups(stirN, saladN) {
    return [G('curry', 'แกง', { subs: SUB.curry, dishes: PM.curry }),
      G('fish', 'ปลา', { subs: SUB.fish, dishes: PM.fish, note: 'เลือกชนิดปลาได้: ปลาช่อน / ปลาทับทิม / ปลากระพง (แจ้งชนิดปลาที่ช่องหมายเหตุ)' }),
      G('stir', 'ผัด', { need: stirN, subs: SUB.stir, dishes: PM.stir }),
      G('salad', 'ยำ / ลาบ', { need: saladN, subs: SUB.salad, dishes: PM.salad }),
      G('fry', 'ทอด', { subs: SUB.fry, dishes: PM.fry }),
      G('dip', 'น้ำพริก', { subs: SUB.dip, dishes: PM.dip }),
      G('sweet', 'ของหวาน / ผลไม้', { subs: SUB.sweet, dishes: PM.sweet })];
  }
  var pm350 = pmGroups(1, 1), pm400 = pmGroups(1, 1), pm500 = pmGroups(2, 2);
  pm400.push(G('bonus', 'เพิ่มอีก 1 รายการ (ผัด หรือ ยำ / ลาบ)', { pool: ['stir', 'salad'] }));
  pm500.push(G('juice', 'น้ำผลไม้ (แถมฟรี)', { cats: ['เวลคัมดริ้ง/น้ำผลไม้'], dishes: JUICE }));
  var pmInc = ['ข้าวสวย', 'น้ำดื่ม'];

  // ---- Standard Buffet / Standard Set ----
  var SD = {
    curry: L('แกงจืดเต้าหู้หมูสับสาหร่าย|แกงจืดผักกาดดองซี่โครงหมู|ต้มจืดฝักน่องไก่|ต้มจืดแครอทหัวไชเท้าน่องไก่|ไก่ตุ๋นมะนาวดอง|ต้มยำไก่บ้าน|ไข่พะโล้น่องไก่|ต้มโคล้งไก่|แกงป่า หมู ไก่'),
    stir: L('ผัดผักรวมแฮม|ผัดคะน้าหมูชิ้น|ผัดขี้เมา หมู|ผัดขี้เมาไก่|ผัดพริกแกง หมู|ผัดพริกแกงไก่|ผัดขิงไก่|ผัดขิงหมู|ผัดกระหล่ำปลีแฮม|ผัดกระเพรา หมู|ผัดกระเพราหมู ไก่'),
    salad: L('ลาบไก่|ลาบหมู|ยำวุ้นเส้น|ไก่มะนาว|ลาบวุ้นเส้น|ยำแหนมทรงเครื่อง|ยำใหญ่'),
    fryB: L('ปีกไก่ทอด|ไก่ทอดสมุนไพร|หอมทอดชีส|ไข่ลูกเขย|ปีกไก่เหล้าแดง|ไส้กรอกไก่ทอด|ไก่ทอดกระเทียม|ทอดมันปลากราย|ยำมะเขือยาวทรงเครื่อง'),
    fryS: L('ปีกไก่ทอด|ไก่ทอดสมุนไพร|หอมทอดชีส|ไข่ลูกเขย|ปีกไก่เหล้าแดง|ไส้กรอกไก่ทอด|ไก่ทอดกระเทียม|ทอดมันปลากราย'),
    dip: L('น้ำพริกปูหลน + ผักสด|น้ำพริกเต้าเจี้ยวหลน + ผักสด|น้ำพริกไข่เค็ม + ผักสด|น้ำพริกลงเรือ + ผักสด|น้ำพริกกะปิ + ผักทอด + ผักสด')
  };
  function sdGroups(fry) {
    return [G('curry', 'แกง / ต้ม', { subs: SUB.curry.concat(['แกงจืด', 'ต้มจืด']), dishes: SD.curry }),
      G('stir', 'ผัด', { subs: SUB.stir, dishes: SD.stir }),
      G('salad', 'ยำ / ลาบ', { subs: SUB.salad, dishes: SD.salad }),
      G('fry', 'ทอด', { subs: SUB.fry, dishes: fry }),
      G('dip', 'น้ำพริก', { subs: SUB.dip, dishes: SD.dip })];
  }
  var sdInc = ['ผลไม้ตามฤดูกาล', 'ข้าวสวย', 'น้ำเปล่า'];

  // ---- Coffee Break ----
  var SNACK = L('ซอสเซจโรล|ขนมปังไส้แฮมหัวหอม|ขนมปังไส้กะหรี่ไก่|ขนมปังหน้าพิซซ่า|ขนมปังไส้นมฮอกไกโด|ขนมปังนมสดสังขยาใบเตย|เค้กกล้วยหอม|มาม่อนเค้กฝอยทอง|เค้กส้มหน้านิ่ม|เค้กช็อกโกแลตหน้านิ่ม|เค้กชาเขียวหน้านิ่ม|ชิฟฟ่อนกาแฟ|ชิฟฟ่อนสตรอว์เบอร์รี่|ชิฟฟ่อนช็อกโกแลต|ชิฟฟ่อนวนิลลา');
  var CB_CATS = ['คอฟฟี่เบรค'], JU_CATS = ['เวลคัมดริ้ง/น้ำผลไม้'];
  var cbInc = ['กาแฟ (ฟรี)', 'โอวัลติน (ฟรี)', 'ชา แบบร้อน (ฟรี)'];
  var cPrem = L('ครัวซองต์|ทาร์ตไข่|ท็อฟฟี่ เค้ก');
  var cHints = {
    'ครัวซองต์': 'เซ็ตพรีเมียม — จับคู่กับ: เค้กกล้วยหอม · มาม่อนเค้กฝอยทอง',
    'ทาร์ตไข่': 'เซ็ตพรีเมียม — จับคู่กับ: ขนมปังไส้กะหรี่ไก่ · ขนมปังหน้าพิซซ่า · เค้กกล้วยหอม · มาม่อนเค้กฝอยทอง · ชิฟฟ่อนสตรอว์เบอร์รี่ · ชิฟฟ่อนช็อกโกแลต · ชิฟฟ่อนวนิลลา',
    'ท็อฟฟี่ เค้ก': 'เซ็ตพรีเมียม — จับคู่กับขนมใดก็ได้ ยกเว้น: ซอสเซจโรล · ขนมปังไส้แฮมหัวหอม · ขนมปังไส้นมฮอกไกโด · เค้กส้มหน้านิ่ม · เค้กชาเขียวหน้านิ่ม'
  };
  function cb(id, name, nSnack, dup, extra) {
    return { id: id, name: name, fam: 'Coffee Break', mode: 'pick', cats: CB_CATS.concat(JU_CATS), file: 'coffee[\\s_-]*break.*set[\\s_-]*' + id.slice(-1),
      groups: [G('snack', nSnack > 1 ? 'ขนม ' + nSnack + ' ชิ้น (เลือกซ้ำได้)' : 'ขนม 1 ชิ้น', { need: nSnack, dup: dup, cats: CB_CATS, dishes: SNACK.concat(extra ? cPrem : []), hints: extra ? cHints : {} }),
        G('juice', 'น้ำผลไม้ 1 ขวด', { cats: JU_CATS, dishes: JUICE })], inc: I(cbInc) };
  }

  // ---- Box Meal / Field Trip ----
  var BOX = L('ข้าวปีกไก่ทอด|สปาเก็ตตี้ซอสหมู|ข้าวผัดสับปะรด|ข้าวผัดต้มยำทะเล|ข้าวหมูทอดกระเทียม|ข้าวผัดกุ้ง|สปาเก็ตตี้ต้มยำทะเล|ผัดไทยกุ้งสด|ข้าวกระเพราปลาหมึก+ไข่ดาว|กระเพราหมูสับ+ไข่ดาว|ข้าวไก่เทริยากิ|สปาเก็ตตี้หมูย่าง|ข้าวปลาดอลี่ 3 รส|ข้าวไก่ผัดพริกเผา|ข้าวไก่ผัดเม็ดมะม่วงหิมพานต์|ข้าวกระเพราไก่+ไข่ดาว|ผัดมักกะโรนีไส้กรอกไก่|ข้าวปลาดอลี่ผัดฉ่า|ข้าวไก่ผัดฉ่า|ข้าวผัดทะเลซอสน้ำพริกกุ้ง');
  var FT = L('ข้าวผัดไข่ + ปีกไก่ทอด + ไส้กรอกไก่ทอด|ข้าวอกไก่ชุบแป้งทอด|ข้าวหมูทอดกระเทียม|ข้าวไก่ทอดกระเทียม|หมี่คลุกไก่ฉีก|ข้าวกะเพราไก่|ข้าวกะเพราหมู|ข้าวไก่เทริยากิ|ผัดมักกะโรนีไส้กรอกไก่|ข้าวนักเก็ตไก่ซอสมะเขือเทศ');

  return [
    { id: 'prem350', name: 'Premium Buffet 350', fam: 'Premium Buffet', mode: 'pick', cats: ['บุฟเฟ่ต์(PM)'], file: 'premium', groups: pm350, inc: I(pmInc) },
    { id: 'prem400', name: 'Premium Buffet 400', fam: 'Premium Buffet', mode: 'pick', cats: ['บุฟเฟ่ต์(PM)'], file: 'premium', groups: pm400, inc: I(pmInc) },
    { id: 'prem500', name: 'Premium Buffet พิเศษ 500', fam: 'Premium Buffet', mode: 'pick', cats: ['บุฟเฟ่ต์(PM)', 'เวลคัมดริ้ง/น้ำผลไม้'], file: 'premium', groups: pm500,
      inc: I(pmInc.concat(['แถมฟรี ส้มตำไทย / ปูปลาร้า 1 ถาด ต่อ 1 ไลน์บุฟเฟต์'])) },
    { id: 'stdbuf', name: 'Standard Buffet', fam: 'Standard Buffet', mode: 'pick', cats: ['บุฟเฟ่ต์(SD)'], file: 'standard[\\s_-]*buffet', groups: sdGroups(SD.fryB), inc: I(sdInc) },
    { id: 'stdset', name: 'Standard Set', fam: 'Standard Set', mode: 'pick', cats: ['เซ็ตโต๊ะ(SD)'], file: 'standard[\\s_-]*set', groups: sdGroups(SD.fryS), inc: I(sdInc) },
    cb('cbA', 'Coffee Break Set A', 1, false, false),
    cb('cbB', 'Coffee Break Set B', 2, true, false),
    cb('cbC', 'Coffee Break Set C', 2, true, true),
    { id: 'box', name: 'Box Meal (อาหารกล่อง)', fam: 'Box Meal', mode: 'qty', unit: AV2_PKG_UNIT, cats: ['อาหารกล่อง'], file: 'box[\\s_-]*meal',
      groups: [G('box', 'เมนูอาหารกล่อง / อาหารจานเดียว', { min: 5, cats: ['อาหารกล่อง'], dishes: BOX })], inc: [] },
    { id: 'field', name: 'Field Trip (น้องนักเรียน)', fam: 'Field Trip', mode: 'qty', unit: AV2_PKG_UNIT, cats: ['อาหารกล่อง(นร)'], file: 'field[\\s_-]*trip',
      groups: [G('box', 'เมนูอาหารกล่อง', { min: 1, cats: ['อาหารกล่อง(นร)'], dishes: FT }),
        G('teacher', 'พิเศษสำหรับคุณครู', { opt: true, min: 1, dishes: ['ผัดไทยโบราณ'], note: 'เมนูผัดไทยสูตรโบราณ เสิร์ฟในจาน' })],
      inc: I(['ข้าว 1 กล่อง', 'น้ำเปล่า 350 มล. 1 ขวด'], 'box').concat([{ id: 'i3', name: 'แถมฟรี น้ำอัญชัน · มะนาวเย็น', per: '' }]) }
  ];
}

/* ---------- ทำความสะอาด/ตรวจโครงสร้างค่าชุด (ใช้ทั้งค่าเริ่มต้นและค่าที่เจ้าของแก้) ---------- */
function av2_pkgStrs_(a, n, len) {
  var out = [];
  (Array.isArray(a) ? a : []).slice(0, n).forEach(function (s) { s = _safe(s, len); if (s) out.push(s); });
  return out;
}
function av2_pkgInt_(v, lo, hi, d) { var n = Math.floor(Number(v)); if (!isFinite(n)) n = d; return Math.max(lo, Math.min(hi, n)); }
function av2_pkgClean_(list) {
  if (!Array.isArray(list)) throw new Error('รูปแบบข้อมูลชุดไม่ถูกต้อง');
  var out = [], ids = {};
  list.slice(0, 30).forEach(function (p) {
    if (!p || typeof p !== 'object') return;
    var id = String(p.id || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 30);
    if (!id || ids[id]) return;
    var qty = p.mode === 'qty';
    var q = { id: id, name: _safe(p.name, 60), fam: _safe(p.fam, 60), mode: qty ? 'qty' : 'pick', unit: qty ? (_safe(p.unit, 16) || AV2_PKG_UNIT) : '',
      on: p.on !== false, cats: av2_pkgStrs_(p.cats, 12, 60), file: _safe(p.file, 120), groups: [], inc: [] };
    var gk = {};
    (Array.isArray(p.groups) ? p.groups : []).slice(0, 12).forEach(function (g) {
      if (!g || typeof g !== 'object') return;
      var key = String(g.key || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 20);
      if (!key || gk[key]) return;
      gk[key] = 1;
      var hints = {};
      if (g.hints && typeof g.hints === 'object') Object.keys(g.hints).slice(0, 40).forEach(function (h) { var t = _safe(g.hints[h], 300); if (t) hints[_safe(h, 100)] = t; });
      q.groups.push({ key: key, name: _safe(g.name, 80), need: av2_pkgInt_(g.need, 1, 20, 1), dup: !!g.dup, opt: !!g.opt, min: av2_pkgInt_(g.min, 1, 999, 1),
        note: _safe(g.note, 300), subs: av2_pkgStrs_(g.subs, 10, 40), cats: av2_pkgStrs_(g.cats, 6, 60), dishes: av2_pkgStrs_(g.dishes, 80, 100),
        pool: av2_pkgStrs_(g.pool, 6, 20), hints: hints });
    });
    q.groups.forEach(function (g) { g.pool = g.pool.filter(function (k) { return gk[k] && k !== g.key; }); });
    (Array.isArray(p.inc) ? p.inc : []).slice(0, 12).forEach(function (x, i) {
      var n = _safe(x && x.name, 80);
      if (n) q.inc.push({ id: 'i' + (i + 1), name: n, per: (x.per === 'box' && qty) ? 'box' : '' });
    });
    if (!q.name || !q.groups.length) return;
    ids[id] = 1; out.push(q);
  });
  if (!out.length) throw new Error('ไม่มีชุดที่ใช้งานได้');
  return out;
}

/* ---------- เก็บ/อ่านค่าชุดที่เจ้าของแก้ (ไฟล์แยกจากค่าอัลบั้ม จึงไม่ถูกทับเวลาบันทึกอัลบั้ม) ---------- */
function av2_pkgFile_() {
  var p = PropertiesService.getScriptProperties(), id = p.getProperty(AV2_PKG_PROP);
  if (id) { try { return DriveApp.getFileById(id); } catch (e) {} }
  var f = _albumFolder().createFile('album_v2_pkgs.json', '', MimeType.PLAIN_TEXT);
  p.setProperty(AV2_PKG_PROP, f.getId());
  return f;
}
/** { list, custom } — ค่าที่เจ้าของบันทึกไว้ ถ้าไม่มี/อ่านไม่ได้ใช้ค่าเริ่มต้นจาก PDF */
function av2_pkgRead_() {
  var txt = '';
  try { txt = av2_pkgFile_().getBlob().getDataAsString(); } catch (e) {}
  if (txt) { try { return { list: av2_pkgClean_(JSON.parse(txt)), custom: true }; } catch (e) {} }
  return { list: av2_pkgClean_(av2_pkgSeed_()), custom: false };
}
function av2_pkgFind_(id) {
  var l = av2_pkgRead_().list;
  for (var i = 0; i < l.length; i++) if (l[i].id === String(id || '')) return l[i];
  return null;
}
function av2_pkgList(token) {
  _requireOwner(token);
  return av2_pkgRead_();
}
function av2_pkgSave(token, json) {
  _requireOwner(token);
  json = String(json || '');
  if (json.length > 400000) throw new Error('ข้อมูลใหญ่เกินไป');
  var list = av2_pkgClean_(JSON.parse(json));
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  try { av2_pkgFile_().setContent(JSON.stringify(list)); } finally { lock.releaseLock(); }
  return { success: true, list: list, custom: true };
}
function av2_pkgReset(token) {
  _requireOwner(token);
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  try { av2_pkgFile_().setContent(''); } finally { lock.releaseLock(); }
  return { success: true, list: av2_pkgClean_(av2_pkgSeed_()), custom: false };
}

/* ---------- ถ่ายสำเนาค่าชุด + เมนูที่เจ้าของจัดเข้าหมวด → snapshot เก็บในลิงก์ ----------
 * assign = { รหัสเมนู: คีย์หมวด } · menus = เมนูจาก Menu_List (เรียงตามลำดับ) → { ok, error, snap } */
function av2_pkgSnap_(P, assign, menus) {
  var byCode = {}, ord = {};
  menus.forEach(function (m, i) { byCode[String(m.code)] = m; ord[String(m.code)] = i; });
  var by = {};
  Object.keys(assign && typeof assign === 'object' ? assign : {}).slice(0, 400).forEach(function (c) {
    var m = byCode[String(c)], k = String(assign[c] || '');
    if (!m || m.gone) return;
    (by[k] = by[k] || []).push(String(c));
  });
  function sorted(a) { return a.slice().sort(function (x, y) { return ord[x] - ord[y]; }); }
  var groups = [], err = '';
  P.groups.forEach(function (g) {
    var codes = [];
    if (g.pool && g.pool.length) g.pool.forEach(function (pk) { (by[pk] || []).forEach(function (c) { if (codes.indexOf(c) < 0) codes.push(c); }); });
    else codes = (by[g.key] || []).slice();
    codes = sorted(codes);
    if (!codes.length) { if (!g.opt && !err) err = 'หมวด "' + g.name + '" ยังไม่มีเมนูที่ติ๊กไว้ — ติ๊กอย่างน้อย 1 รายการ'; return; }
    var hints = {};
    codes.forEach(function (c) {
      var nm = av2_pkgNk_(byCode[c].name);
      Object.keys(g.hints || {}).forEach(function (h) { if (av2_pkgNk_(h) === nm) hints[c] = g.hints[h]; });
    });
    groups.push({ key: g.key, name: g.name, need: g.need, dup: !!g.dup, opt: !!g.opt, min: g.min, note: g.note || '', codes: codes, hints: hints });
  });
  if (err) return { ok: false, error: err };
  if (!groups.length) return { ok: false, error: 'ยังไม่ได้เลือกเมนูให้ชุดนี้' };
  var all = [];
  groups.forEach(function (g) { g.codes.forEach(function (c) { if (all.indexOf(c) < 0) all.push(c); }); });
  return { ok: true, codes: all, snap: { v: 1, id: P.id, name: P.name, mode: P.mode, unit: P.unit || '', groups: groups,
    inc: P.inc.map(function (x) { return { id: x.id, name: x.name, per: x.per || '' }; }) } };
}
function av2_pkgNk_(s) { return String(s == null ? '' : s).toLowerCase().replace(/[\s+,.\/()\-_·]+/g, '').replace(/[่-์]/g, ''); }

/* ---------- มุมมองสด: เอาเมนูที่ปิดขายออก · ปรับจำนวนไม่ให้เกินจำนวนเมนูที่เหลือ ---------- */
function av2_pkgLive_(snap, byCode) {
  var out = [], dead = false;
  ((snap && snap.groups) || []).forEach(function (g) {
    var codes = (g.codes || []).filter(function (c) { var m = byCode[String(c)]; return m && !m.gone; });
    if (!codes.length) { if (!g.opt) dead = true; return; }
    var need = snap.mode === 'qty' ? 0 : (g.dup ? g.need : Math.max(1, Math.min(g.need, codes.length)));
    out.push({ key: g.key, name: g.name, need: need, dup: !!g.dup, opt: !!g.opt, min: g.min || 1, note: g.note || '', codes: codes, hints: g.hints || {} });
  });
  return { groups: out, dead: dead || !out.length };
}
/** จำนวนรายการทั้งหมดที่ลูกค้าจะได้รับ (เลือกเอง + รวมให้) — โหมดเลือกจากหมวดเท่านั้น */
function av2_pkgTotal_(snap, live) {
  if (snap.mode === 'qty') return 0;
  var n = 0; live.groups.forEach(function (g) { n += g.need; });
  return n + ((snap.inc || []).length);
}

/* ---------- ตรวจสิ่งที่ลูกค้าเลือก (เซิร์ฟเวอร์ตรวจเองทั้งหมด) ----------
 * sel = { คีย์หมวด: [รหัสเมนู,…] }   (โหมดเลือกจากหมวด · เลือกซ้ำได้เฉพาะหมวดที่ dup)
 *     | { คีย์หมวด: [{c:รหัสเมนู,q:จำนวน},…] } (โหมดจำนวนกล่อง)
 * → { ok, error, reason, order:[{cat,catName,items:[{id,name,opt,qty}]}], boxes } */
function av2_pkgCheck_(snap, live, sel, byCode) {
  sel = (sel && typeof sel === 'object') ? sel : {};
  var qty = snap.mode === 'qty', unit = snap.unit || AV2_PKG_UNIT, order = [], used = {}, boxes = 0, bad = null;
  function fail(msg) { return { ok: false, error: msg, reason: 'picks' }; }
  Object.keys(sel).forEach(function (k) { if (!live.groups.some(function (g) { return g.key === k; })) bad = bad || 'พบหมวดที่ไม่มีในชุดนี้'; });
  if (bad) return fail(bad);
  for (var gi = 0; gi < live.groups.length; gi++) {
    var g = live.groups[gi], arr = Array.isArray(sel[g.key]) ? sel[g.key].slice(0, 200) : [], ok = {}, cnt = {}, seq = [];
    g.codes.forEach(function (c) { ok[String(c)] = 1; });
    if (qty) {
      var rows = [];
      for (var i = 0; i < arr.length; i++) {
        var e = arr[i] || {}, c = String(e.c || ''), q = Math.floor(Number(e.q) || 0);
        if (!ok[c] || cnt[c]) return fail('รายการอาหารที่เลือกไม่ถูกต้อง กรุณาเลือกใหม่');
        if (q < g.min) return fail('"' + byCode[c].name + '" สั่งขั้นต่ำ ' + g.min + ' ' + unit + ' / เมนู');
        if (q > 9999) return fail('จำนวนมากเกินไป: ' + byCode[c].name);
        if (used[c]) return fail('รายการอาหารที่เลือกไม่ถูกต้อง กรุณาเลือกใหม่');
        cnt[c] = q; used[c] = 1; seq.push(c); boxes += q;
      }
      if (!seq.length) { if (g.opt) continue; return { ok: false, error: 'ยังเลือกไม่ครบ: ' + g.name, reason: 'picks' }; }
      order.push({ cat: g.key, catName: g.name, items: seq.map(function (c) { return { id: c, name: String(byCode[c].name || ''), opt: '× ' + cnt[c] + ' ' + unit, qty: cnt[c] }; }) });
    } else {
      for (var j = 0; j < arr.length; j++) {
        var cc = String(arr[j] || '');
        if (!ok[cc]) return fail('รายการอาหารที่เลือกไม่ถูกต้อง กรุณาเลือกใหม่');
        if (cnt[cc] && !g.dup) return fail('รายการอาหารที่เลือกไม่ถูกต้อง กรุณาเลือกใหม่');
        if (!cnt[cc]) { cnt[cc] = 0; seq.push(cc); }
        cnt[cc]++;
      }
      var n = arr.length;
      if (g.opt && n === 0) continue;
      if (n !== g.need) return { ok: false, error: 'ยังเลือกไม่ครบ: ' + g.name + (g.need > 1 ? ' (เลือก ' + g.need + ' รายการ)' : ''), reason: 'picks' };
      for (var s = 0; s < seq.length; s++) {
        if (used[seq[s]]) return fail('รายการอาหารที่เลือกไม่ถูกต้อง กรุณาเลือกใหม่');   // เมนูเดียวกันห้ามไปอยู่หลายหมวด (เช่น ผัด + เพิ่มผัด/ยำ)
        used[seq[s]] = 1;
      }
      order.push({ cat: g.key, catName: g.name, items: seq.map(function (c) { return { id: c, name: String(byCode[c].name || ''), opt: cnt[c] > 1 ? '× ' + cnt[c] : '', qty: cnt[c] }; }) });
    }
  }
  if (!order.length) return { ok: false, error: 'ยังไม่ได้เลือกรายการอาหาร', reason: 'picks' };
  return { ok: true, order: order, boxes: boxes };
}
/** รายการที่รวมให้ในชุด (ต่อกล่อง = คูณจำนวนกล่องรวม) */
function av2_pkgIncRows_(snap, boxes) {
  return (snap.inc || []).map(function (x) {
    var per = x.per === 'box' && boxes > 0;
    return { id: String(x.id), name: x.name + (per ? ' × ' + boxes : ''), qty: per ? boxes : 1 };
  });
}
