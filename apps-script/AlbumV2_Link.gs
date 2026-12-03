/**
 * AlbumV2_Link.gs — QR / ลิงก์ส่งเมนูให้ลูกค้า "ใช้ครั้งเดียว" (Menu Album 2)
 *
 * หลักการ
 *   - QR 1 ใบ = รายการเมนูที่เจ้าของเลือกไว้ 1 ชุด (เลือกจาก Menu_List ตามประเภท/หมวดหมู่) ส่งให้ลูกค้า 1 ราย
 *   - ลูกค้ากด "ยืนยัน" แล้ว QR/ลิงก์นั้นใช้ไม่ได้อีกทันที (เซิร์ฟเวอร์ตรวจและปิดลิงก์ในล็อกเดียวกับการบันทึกใบสั่ง)
 *   - มีเพดานเวลา (เจ้าของเลือกตอนสร้าง) · เจ้าของยกเลิกลิงก์ได้ · ราคา/ต้นทุนไม่ถูกส่งให้ลูกค้า
 *   - ใบสั่งบันทึกลง Album_SetOrders + Album_Orders เหมือนใบสั่งเซ็ตเดิม (หน้าออเดอร์/ค้นหา/พิมพ์ใช้ต่อได้)
 *
 * ฟังก์ชันที่หน้าเว็บเรียก
 *   av2_linkCreate(token, o)    เจ้าของ: สร้างลิงก์ { type, codes[], quota{หมวด:จำนวน}, files[], label, hours, lang } · จองรหัสออเดอร์ให้ตั้งแต่ตอนสร้าง
 *   (ลูกค้าเลือกอาหารเองจากดรอปดาวน์ต่อหมวด · ฟอร์มมีรายละเอียดเพิ่มเติม/แพ้อาหาร/แนบ PDF — ดู av2_linkSubmit)
 *   ถ้ามี o.pkg = { id, assign:{รหัสเมนู:คีย์หมวด} } = ใช้ "ชุดสำเร็จรูป" (ไฟล์ AlbumV2_Pkg.gs): จำนวน/กติกา/รายการที่รวมให้มาจากค่าชุดบนเซิร์ฟเวอร์
 *   av2_linkList(token)         เจ้าของ: รายการลิงก์ที่สร้างไว้ + สถานะ
 *   av2_linkRevoke(token, k)    เจ้าของ: ยกเลิกลิงก์
 *   av2_linkOpen(k)             ลูกค้า: เปิดลิงก์ (ไม่ต้อง login) → เมนูที่ถูกเลือกไว้ หรือเหตุผลที่ใช้ไม่ได้
 *   av2_linkSubmit(o)           ลูกค้า: กดยืนยัน → บันทึกใบสั่ง + ปิดลิงก์
 *   av2_backupCfg(token) / av2_backupList(token) / av2_restoreBackup(token, id)   สำรอง/กู้คืนค่าอัลบั้มก่อนรีเซ็ต
 *
 * ชีตใหม่ (สร้างเองครั้งแรก): Album_Links
 */
var AV2_LINK_SHEET = 'Album_Links';
var AV2_LINK_HEAD = ['Token', 'Type', 'Label', 'CodesJSON', 'FilesJSON', 'Lang', 'CreatedAt', 'ExpiresAt', 'Status', 'UsedAt', 'OrderNo', 'Rid', 'OpenedAt', 'QuotaJSON', 'PkgJSON'];
var AV2_SET_HEAD_X = ['Extra', 'Allergy', 'Files'];     // คอลัมน์เพิ่มท้ายชีต Album_SetOrders: รายละเอียดเพิ่มเติม / แพ้อาหาร / ไฟล์แนบ (คอลัมน์ 24–26)
var AV2_ALLERGY_RE = /แพ้|allerg|过敏|過敏|anaphyl/i;    // ข้อความที่ต้องมีรายละเอียดแพ้อาหารประกอบ
var AV2_FILE_MAX = 3000000, AV2_FILE_TOTAL = 6000000, AV2_FILE_N = 3;
var AV2_LINK_SCAN = 3000;           // อ่านย้อนหลังสูงสุดกี่แถวเมื่อหาลิงก์
var AV2_LINK_MAXH = 24 * 90;        // เพดานเวลาสูงสุด 90 วัน
var AV2_LINK_DEFH = 24 * 7;         // ค่าเริ่มต้น 7 วัน
var AV2_BACKUP_KEY = 'AV2_BACKUPS';

function av2_linkSheet_() {
  var sh = SS.getSheetByName(AV2_LINK_SHEET);
  if (!sh) {
    sh = SS.insertSheet(AV2_LINK_SHEET);
    sh.getRange(1, 1, 1, AV2_LINK_HEAD.length).setValues([AV2_LINK_HEAD]).setFontWeight('bold').setFontColor('#ffffff').setBackground('#6B5B95');
    sh.setFrozenRows(1);
  } else if (sh.getRange(1, AV2_LINK_HEAD.length).getValue() !== AV2_LINK_HEAD[AV2_LINK_HEAD.length - 1]) {
    // ชีตที่สร้างไว้ก่อนหน้า (13 คอลัมน์) → เติมหัวคอลัมน์ใหม่
    if (sh.getMaxColumns() < AV2_LINK_HEAD.length) sh.insertColumnsAfter(sh.getMaxColumns(), AV2_LINK_HEAD.length - sh.getMaxColumns());
    sh.getRange(1, AV2_LINK_HEAD.length).setValue(AV2_LINK_HEAD[AV2_LINK_HEAD.length - 1]).setFontWeight('bold').setFontColor('#ffffff').setBackground('#6B5B95');
  }
  return sh;
}
/** เติมหัวคอลัมน์ Extra / Allergy / Files ท้ายชีต Album_SetOrders (ชีตเดิมที่มีอยู่แล้วก็เติมให้) */
function av2_setExtraHead_(sh) {
  var n = AV2_SET_HEAD.length, w = n + AV2_SET_HEAD_X.length;
  if (sh.getMaxColumns() < w) sh.insertColumnsAfter(sh.getMaxColumns(), w - sh.getMaxColumns());
  if (String(sh.getRange(1, n + 1).getValue() || '') !== AV2_SET_HEAD_X[0]) {
    sh.getRange(1, n + 1, 1, AV2_SET_HEAD_X.length).setValues([AV2_SET_HEAD_X]).setFontWeight('bold').setFontColor('#ffffff').setBackground('#6B5B95');
    sh.getRange(2, n + 1, Math.max(1, sh.getMaxRows() - 1), AV2_SET_HEAD_X.length).setNumberFormat('@');
  }
}
/** จัดกลุ่มเมนูตามหมวดหมู่ (sub) + จำนวนที่ลูกค้าต้องเลือกต่อหมวด (quota ค่าเริ่มต้น 1 · ไม่เกินจำนวนเมนูในหมวด) */
function av2_linkGroups_(menus, type, quota) {
  var by = {}, out = [];
  menus.forEach(function (m) {
    var g = String(m.sub || type || 'เมนู');
    if (!by[g]) { by[g] = { name: g, items: [], need: 1 }; out.push(by[g]); }
    by[g].items.push(m);
  });
  out.forEach(function (g) {
    var q = Math.floor(Number(quota && quota[g.name]) || 1);
    g.need = Math.max(1, Math.min(10, g.items.length, q));
  });
  return out;
}
/** รหัสออเดอร์ถัดไป AO+yyMMdd+4หลัก — นับทั้งใบสั่งที่บันทึกแล้วและรหัสที่จองไว้กับ QR (เรียกในล็อก) */
function av2_reserveNo_(osh, lsh, now) {
  var pre = 'AO' + Utilities.formatDate(now, TZ, 'yyMMdd'), max = 0;
  function scan(sh, col) {
    var last = sh.getLastRow();
    if (last < 2) return;
    var from = Math.max(2, last - 600 + 1);
    sh.getRange(from, col, last - from + 1, 1).getValues().forEach(function (r) {
      var s = String(r[0] || '');
      if (s.indexOf(pre) === 0 && /^\d{4}$/.test(s.substr(pre.length))) max = Math.max(max, Number(s.substr(pre.length)));
    });
  }
  scan(osh, 1); scan(lsh, 11);
  return pre + ('0000' + (max + 1)).slice(-4);
}
function av2_ms_(v) { return v instanceof Date ? v.getTime() : (Number(v) || 0); }
function av2_json_(s, d) { try { var v = JSON.parse(String(s || '')); return v == null ? d : v; } catch (e) { return d; } }
function av2_linkOnly_() { var c = av2_readCfg_(); return !!(c && c.linkOnly); }
function av2_linkKeyOk_(k) { return /^[a-f0-9]{32}$/.test(String(k || '')); }

/** หาแถวลิงก์จากรหัส → { row, v } หรือ null */
function av2_linkFind_(sh, k) {
  if (!av2_linkKeyOk_(k)) return null;
  var last = sh.getLastRow();
  if (last < 2) return null;
  var from = Math.max(2, last - AV2_LINK_SCAN + 1), n = last - from + 1;
  var keys = sh.getRange(from, 1, n, 1).getValues();
  for (var i = keys.length - 1; i >= 0; i--) {
    if (String(keys[i][0]) === k) {
      var row = from + i;
      var w = Math.max(1, Math.min(AV2_LINK_HEAD.length, sh.getMaxColumns())), v = sh.getRange(row, 1, 1, w).getValues()[0];
      while (v.length < AV2_LINK_HEAD.length) v.push('');   // ชีตเก่าที่ยังไม่มีคอลัมน์ PkgJSON
      return { row: row, v: v };
    }
  }
  return null;
}
/** สถานะที่คำนวณจริง: active | used | revoked | expired */
function av2_linkStatus_(v, nowMs) {
  var st = String(v[8] || 'active');
  if (st === 'used' || st === 'revoked') return st;
  var exp = av2_ms_(v[7]);
  if (exp && nowMs > exp) return 'expired';
  return 'active';
}

/* ---------- เจ้าของ: สร้างลิงก์ ---------- */
function av2_linkCreate(token, o) {
  _requireOwner(token);
  o = o || {};
  var type = _safe(o.type, 80);
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    var menus = av2_baseMenus_(), by = {};
    menus.forEach(function (m) { by[String(m.code)] = m; });
    var seen = {}, codes = [], P = null, pkgSnap = null;
    if (o.pkg && o.pkg.id) {
      // ชุดสำเร็จรูป: จำนวน/กติกามาจากค่าชุดบนเซิร์ฟเวอร์ · หน้าเว็บส่งมาแค่ว่าเมนูไหนอยู่หมวดไหน
      P = av2_pkgFind_(o.pkg.id);
      if (!P || P.on === false) return { success: false, error: 'ไม่พบชุดสำเร็จรูปนี้ (หรือถูกปิดใช้งาน) กรุณารีเฟรชหน้าแล้วลองใหม่' };
      var sn = av2_pkgSnap_(P, o.pkg.assign, menus);
      if (!sn.ok) return { success: false, error: sn.error };
      pkgSnap = sn.snap; codes = sn.codes; type = P.name;
      codes.forEach(function (c) { seen[c] = 1; });
    } else {
      (Array.isArray(o.codes) ? o.codes : []).slice(0, 300).forEach(function (c) {
        c = String(c || '').trim();
        var m = by[c];
        if (!c || seen[c] || !m || m.gone) return;
        if (type && String(m.cat || 'อื่นๆ') !== type) return;
        seen[c] = 1; codes.push(c);
      });
    }
    if (!codes.length) return { success: false, error: 'ยังไม่ได้เลือกเมนูที่จะส่งให้ลูกค้า (หรือเมนูที่เลือกปิดขายแล้ว)' };
    var cfg = av2_readCfg_() || {}, fileIds = [];
    (Array.isArray(o.files) ? o.files : []).slice(0, 30).forEach(function (id) {
      id = String(id || '');
      (cfg.pages || []).forEach(function (p) { if (p && p.type === 'file' && p.img && String(p.id) === id && fileIds.indexOf(id) < 0) fileIds.push(id); });
    });
    var hours = Math.max(1, Math.min(AV2_LINK_MAXH, Math.floor(Number(o.hours) || AV2_LINK_DEFH)));
    var lang = /^(th|en|zh|en-th|zh-th)$/.test(String(o.lang || '')) ? String(o.lang) : 'th';
    var label = _safe(o.label, 80) || (P ? P.name : (type ? 'เมนู ' + type : 'เมนูที่ทีมงานเลือกให้'));
    var k = Utilities.getUuid().replace(/-/g, '').toLowerCase();
    var now = new Date(), exp = new Date(now.getTime() + hours * 3600000);
    var sh = av2_linkSheet_();
    var picked = menus.filter(function (m) { return seen[String(m.code)]; });
    var gq = pkgSnap ? pkgSnap.groups : av2_linkGroups_(picked, type, o.quota), quota = {};
    if (!pkgSnap) gq.forEach(function (g) { quota[g.name] = g.need; });
    var orderNo = av2_reserveNo_(av2_setOrderSheet_(), sh, now);
    sh.getRange(sh.getLastRow() + 1, 1, 1, AV2_LINK_HEAD.length).setValues([[
      k, type, label, JSON.stringify(codes), JSON.stringify(fileIds), lang, now, exp, 'active', '', orderNo, '', '', JSON.stringify(quota), pkgSnap ? JSON.stringify(pkgSnap) : '']]);
    SpreadsheetApp.flush();
    return { success: true, k: k, count: codes.length, files: fileIds.length, expiresAt: exp.getTime(), hours: hours, lang: lang, label: label, orderNo: orderNo, groups: gq.length, pkg: P ? P.name : '' };
  } catch (e) { return { success: false, error: e.message }; }
  finally { lock.releaseLock(); }
}

/* ---------- เจ้าของ: รายการลิงก์ ---------- */
function av2_linkList(token) {
  _requireOwner(token);
  var sh = SS.getSheetByName(AV2_LINK_SHEET);
  if (!sh || sh.getLastRow() < 2) return [];
  var last = sh.getLastRow(), n = Math.min(300, last - 1);
  var rows = sh.getRange(last - n + 1, 1, n, AV2_LINK_HEAD.length).getValues(), now = Date.now(), out = [];
  for (var i = rows.length - 1; i >= 0; i--) {
    var v = rows[i];
    out.push({
      k: String(v[0]), type: String(v[1] || ''), label: String(v[2] || ''), count: av2_json_(v[3], []).length, files: av2_json_(v[4], []).length,
      lang: String(v[5] || 'th'), createdAt: av2_ms_(v[6]), expiresAt: av2_ms_(v[7]), status: av2_linkStatus_(v, now),
      usedAt: av2_ms_(v[9]), orderNo: String(v[10] || ''), opened: !!v[12], rsv: String(v[8] || 'active') !== 'used'
    });
  }
  return out;
}

function av2_linkRevoke(token, k) {
  _requireOwner(token);
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    var sh = av2_linkSheet_(), f = av2_linkFind_(sh, String(k || ''));
    if (!f) return { success: false, error: 'ไม่พบลิงก์นี้' };
    if (String(f.v[8]) === 'used') return { success: false, error: 'ลิงก์นี้ลูกค้ายืนยันไปแล้ว' };
    sh.getRange(f.row, 9).setValue('revoked');
    return { success: true };
  } catch (e) { return { success: false, error: e.message }; }
  finally { lock.releaseLock(); }
}

/* ---------- ลูกค้า: เปิดลิงก์ ---------- */
function av2_linkOpen(k) {
  k = String(k || '');
  if (!av2_linkKeyOk_(k)) return { ok: false, reason: 'invalid' };
  var sh = SS.getSheetByName(AV2_LINK_SHEET);
  if (!sh) return { ok: false, reason: 'invalid' };
  var f = av2_linkFind_(sh, k);
  if (!f) return { ok: false, reason: 'invalid' };
  var st = av2_linkStatus_(f.v, Date.now());
  if (st !== 'active') return { ok: false, reason: st };
  if (!f.v[12]) { try { sh.getRange(f.row, 13).setValue(new Date()); } catch (e) {} }
  var codes = av2_json_(f.v[3], []), want = {};
  codes.forEach(function (c) { want[String(c)] = 1; });
  var type = String(f.v[1] || '');
  var allMenus = av2_baseMenus_();
  var menus = allMenus.filter(function (m) { return want[String(m.code)] && !m.gone; })
    .map(function (m) { return { code: m.code, name: m.name, sub: m.sub || '', desc: m.desc || '', img: m.img || '' }; });   // ไม่ส่งราคา
  if (!menus.length) return { ok: false, reason: 'empty' };
  // ชุดสำเร็จรูป: ใช้สำเนาค่าชุดที่เก็บไว้ในลิงก์ (ไม่ใช่ค่าชุดปัจจุบัน) + ตัดเมนูที่ปิดขายออก
  var snap = av2_json_(f.v[14], null), pkgView = null;
  if (snap && snap.groups) {
    var byc = {}; allMenus.forEach(function (m) { byc[String(m.code)] = m; });
    var live = av2_pkgLive_(snap, byc);
    if (live.dead) return { ok: false, reason: 'empty' };
    var inPkg = {}; live.groups.forEach(function (g) { g.codes.forEach(function (c) { inPkg[String(c)] = 1; }); });
    menus = menus.filter(function (m) { return inPkg[String(m.code)]; });
    pkgView = { id: String(snap.id || ''), name: String(snap.name || type), mode: snap.mode === 'qty' ? 'qty' : 'pick', unit: String(snap.unit || ''),
      groups: live.groups, inc: (snap.inc || []).map(function (x) { return { name: String(x.name), per: x.per || '' }; }), total: av2_pkgTotal_(snap, live) };
  }
  var cfg = av2_readCfg_() || {}, fids = av2_json_(f.v[4], []), files = [];
  (cfg.pages || []).forEach(function (p) {
    if (p && p.type === 'file' && p.img && fids.indexOf(String(p.id)) >= 0) files.push({ id: String(p.id), title: String(p.title || ''), img: String(p.img), iw: p.iw || 0, ih: p.ih || 0, cap: String(p.cap || ''), showTitle: !!p.showTitle });
  });
  // คำแปลเฉพาะข้อความที่ใช้ในลิงก์นี้ (ไม่ส่งคำแปลทั้งระบบ)
  var tr = { en: {}, zh: {} }, src = (cfg.tr || {});
  var texts = [String(f.v[2] || ''), type];
  menus.forEach(function (m) { texts.push(m.name, m.sub, m.desc); });
  if (pkgView) {
    texts.push(pkgView.name);
    pkgView.groups.forEach(function (g) { texts.push(g.name, g.note); Object.keys(g.hints || {}).forEach(function (c) { texts.push(g.hints[c]); }); });
    pkgView.inc.forEach(function (x) { texts.push(x.name); });
  }
  ['en', 'zh'].forEach(function (L) { texts.forEach(function (t) { if (t && src[L] && src[L][t]) tr[L][t] = src[L][t]; }); });
  var need = {};
  av2_linkGroups_(menus, type, av2_json_(f.v[13], {})).forEach(function (g) { need[g.name] = g.need; });
  return {
    ok: true, label: String(f.v[2] || ''), type: type, lang: String(f.v[5] || 'th'), expiresAt: av2_ms_(f.v[7]),
    orderNo: String(f.v[10] || ''), need: need, pkg: pkgView,
    menus: menus, files: files, tr: tr, style: cfg.style || null,
    ver: av2_sum_(JSON.stringify([menus, files, f.v[2], need, pkgView]))
  };
}

/* ---------- ลูกค้า: กดยืนยัน → บันทึกใบสั่ง + ปิดลิงก์ ----------
 * o = { k, name, phone, date(yyyy-MM-dd), guests, serveAt(HH:mm), picks:[รหัสเมนู], extra, allergy:{what,count,none}, files:[{name,data}], note, rid, lang }
 * - ลูกค้าเลือกอาหารเองจากดรอปดาวน์ต่อหมวด: เซิร์ฟเวอร์ตรวจว่ารหัสอยู่ในลิงก์นี้ และเลือกครบตามโควตาของทุกหมวด
 * - "รายละเอียดเพิ่มเติม" (extra) ถูกบันทึกและแจ้งเตือนทุกครั้ง · ถ้ามีคำว่า "แพ้" ต้องมีรายละเอียดที่แพ้ หรือแนบ PDF หรือกดยืนยันว่าไม่มีผู้แพ้
 * - ไฟล์แนบ: PDF เท่านั้น (ตรวจหัวไฟล์ %PDF-) ไม่เกิน 3 ไฟล์ · 3 MB/ไฟล์ · 6 MB รวม · เก็บใน Drive โฟลเดอร์อัลบั้ม (ไม่เปิดสาธารณะ) */
function av2_extraLine_(extra, allergyText, nFiles, note) {
  var p = [];
  if (allergyText) p.push('⚠️ ' + allergyText);
  if (extra) p.push('รายละเอียด: ' + extra);
  if (nFiles) p.push('ไฟล์แนบ PDF ' + nFiles + ' ไฟล์ (ดูชีต Album_SetOrders)');
  if (note) p.push('หมายเหตุ: ' + note);
  return _safe(p.join(' | '), 900);
}
function av2_linkSubmit(o) {
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    o = o || {};
    var k = String(o.k || '');
    if (!av2_linkKeyOk_(k)) return { success: false, error: 'ลิงก์นี้ใช้ไม่ได้', reason: 'invalid' };
    var name = _safe(o.name, 80);
    if (name.length < 3) return { success: false, error: 'กรุณากรอกชื่อลูกค้า / บริษัท อย่างน้อย 3 ตัวอักษร' };
    var phone = _safe(o.phone, 30);
    if (phone.replace(/\D/g, '').length < 9) return { success: false, error: 'กรุณากรอกเบอร์โทรให้ถูกต้อง' };
    var date = String(o.date || '').trim();
    if (!date) return { success: false, error: 'กรุณาเลือกวันที่จัดงาน' };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { success: false, error: 'รูปแบบวันที่ไม่ถูกต้อง' };
    if (date < Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd')) return { success: false, error: 'วันที่จัดงานต้องไม่ใช่วันที่ผ่านมาแล้ว' };
    var guests = Math.floor(Number(o.guests) || 0);
    if (guests < 1 || guests > 99999) return { success: false, error: 'กรุณากรอกจำนวนลูกค้า (ผู้เข้าร่วมงาน)' };
    var serveAt = _safe(o.serveAt, 10);
    if (serveAt && !/^\d{2}:\d{2}$/.test(serveAt)) return { success: false, error: 'รูปแบบเวลาไม่ถูกต้อง' };
    var rid = String(o.rid || '').trim();
    if (rid && !/^[A-Za-z0-9_-]{8,40}$/.test(rid)) rid = '';
    var extra = _safe(o.extra, 1000), note = _safe(o.note, 300);
    var al = (o.allergy && typeof o.allergy === 'object') ? o.allergy : {};
    var alNone = al.none === true, alWhat = _safe(al.what, 500), alCount = _safe(al.count, 10);
    var upl = Array.isArray(o.files) ? o.files : [];
    if (upl.length > AV2_FILE_N) return { success: false, error: 'แนบไฟล์ได้ไม่เกิน ' + AV2_FILE_N + ' ไฟล์' };
    var flagged = AV2_ALLERGY_RE.test(extra);
    if (flagged && !alNone && alWhat.length < 2 && !upl.length) return { success: false, error: 'กรุณาระบุรายละเอียดอาหารที่แพ้ (หรือแนบไฟล์ PDF)', reason: 'allergy' };

    var lsh = av2_linkSheet_(), f = av2_linkFind_(lsh, k);
    if (!f) return { success: false, error: 'ไม่พบลิงก์นี้', reason: 'invalid' };
    var st = av2_linkStatus_(f.v, Date.now());
    var sh = av2_setOrderSheet_(), cache = CacheService.getScriptCache();
    if (st === 'used') {
      // ส่งซ้ำจากลูกค้าคนเดิม (เน็ตหลุดแล้วกดใหม่) → ได้ใบสั่งเดิม ไม่สร้างใหม่ · ถ้าไม่ใช่รหัสเดิม = ลิงก์ถูกใช้แล้ว
      if (rid && String(f.v[11]) === rid) return { success: true, id: String(f.v[10]), dup: true };
      return { success: false, error: 'ลิงก์/QR นี้ถูกใช้ยืนยันเมนูไปแล้ว', reason: 'used' };
    }
    if (st === 'revoked') return { success: false, error: 'ลิงก์/QR นี้ถูกยกเลิกแล้ว', reason: 'revoked' };
    if (st === 'expired') return { success: false, error: 'ลิงก์/QR นี้หมดอายุแล้ว', reason: 'expired' };

    // ใบสั่งถูกบันทึกแล้วแต่ยังไม่ทันปิดลิงก์ (เช่นสคริปต์หยุดกลางทาง) → ปิดลิงก์แล้วคืนเลขเดิม
    if (rid) {
      var hit = cache.get('AV2_RID_' + rid) || av2_findRid_(sh, rid);
      if (hit) { av2_linkMarkUsed_(lsh, f.row, hit, rid); return { success: true, id: hit, dup: true }; }
    }
    var rk = 'AS_RATE_' + Utilities.formatDate(new Date(), TZ, 'yyyyMMddHHmm'), cnt = Number(cache.get(rk) || 0);
    if (cnt >= 10) return { success: false, error: 'ส่งใบสั่งถี่เกินไป กรุณารอสักครู่' };

    // เมนูมาจากลิงก์บนเซิร์ฟเวอร์เท่านั้น (ไม่เชื่อรายการที่หน้าเว็บส่งมา) — รหัสที่ลูกค้าเลือกต้องอยู่ในลิงก์และครบตามโควตาทุกหมวด
    var want = {}; av2_json_(f.v[3], []).forEach(function (c) { want[String(c)] = 1; });
    var menus = av2_baseMenus_().filter(function (m) { return want[String(m.code)] && !m.gone; });
    if (!menus.length) return { success: false, error: 'เมนูในลิงก์นี้ไม่พร้อมให้บริการแล้ว กรุณาติดต่อทีมงาน', reason: 'empty' };
    var type = String(f.v[1] || ''), label = _safe(f.v[2], 80) || (type ? 'เมนู ' + type : 'เมนูที่ทีมงานเลือกให้');
    var order = [], incRows = [], boxes = 0, snap = av2_json_(f.v[14], null), isPkg = !!(snap && snap.groups), isQty = isPkg && snap.mode === 'qty';
    if (isPkg) {
      // ชุดสำเร็จรูป: ตรวจจากสำเนาค่าชุดในลิงก์ (ไม่เชื่อจำนวน/กติกาที่หน้าเว็บส่งมา) · เมนูเดียวกันห้ามอยู่หลายหมวด · เลือกซ้ำได้เฉพาะหมวดที่ตั้งไว้
      var byc = {}; menus.forEach(function (m) { byc[String(m.code)] = m; });
      var live = av2_pkgLive_(snap, byc);
      if (live.dead) return { success: false, error: 'เมนูในลิงก์นี้ไม่พร้อมให้บริการแล้ว กรุณาติดต่อทีมงาน', reason: 'empty' };
      var chk = av2_pkgCheck_(snap, live, o.sel, byc);
      if (!chk.ok) return { success: false, error: chk.error, reason: chk.reason || 'picks' };
      order = chk.order; boxes = chk.boxes; incRows = av2_pkgIncRows_(snap, boxes);
    } else {
    var picks = (Array.isArray(o.picks) ? o.picks : []).map(function (c) { return String(c || ''); }), pset = {}, known = {};
    menus.forEach(function (m) { known[String(m.code)] = 1; });
    for (var pi = 0; pi < picks.length; pi++) {
      if (!known[picks[pi]] || pset[picks[pi]]) return { success: false, error: 'รายการอาหารที่เลือกไม่ถูกต้อง กรุณาเลือกใหม่', reason: 'picks' };
      pset[picks[pi]] = 1;
    }
    var groups = av2_linkGroups_(menus, type, av2_json_(f.v[13], {}));
    for (var gi = 0; gi < groups.length; gi++) {
      var g = groups[gi], chosen = g.items.filter(function (m) { return pset[String(m.code)]; });
      if (chosen.length !== g.need) return { success: false, error: 'ยังเลือกไม่ครบ: ' + g.name + (g.need > 1 ? ' (เลือก ' + g.need + ' รายการ)' : ''), reason: 'picks' };
      order.push({ cat: 'g' + gi, catName: g.name, items: chosen.map(function (m) { return { id: String(m.code), name: String(m.name || ''), opt: '' }; }) });
    }
    }

    // ไฟล์แนบ: ตรวจให้ครบก่อนเริ่มเขียนอะไร (ตรวจชนิด/ขนาด/หัวไฟล์ PDF)
    var blobsIn = [], total = 0;
    for (var ui = 0; ui < upl.length; ui++) {
      var raw = String((upl[ui] && upl[ui].data) || ''), mm = /^data:application\/pdf;base64,(.+)$/.exec(raw);
      if (mm) raw = mm[1];
      if (!raw || !/^[A-Za-z0-9+\/=\s]+$/.test(raw)) return { success: false, error: 'ไฟล์แนบไม่ถูกต้อง (รับเฉพาะ PDF)', reason: 'file' };
      var bytes = Utilities.base64Decode(raw);
      if (bytes.length < 8 || bytes[0] !== 37 || bytes[1] !== 80 || bytes[2] !== 68 || bytes[3] !== 70 || bytes[4] !== 45) return { success: false, error: 'ไฟล์แนบต้องเป็น PDF เท่านั้น', reason: 'file' };
      if (bytes.length > AV2_FILE_MAX) return { success: false, error: 'ไฟล์ PDF แต่ละไฟล์ต้องไม่เกิน 3 MB', reason: 'file' };
      total += bytes.length;
      if (total > AV2_FILE_TOTAL) return { success: false, error: 'ไฟล์แนบรวมกันต้องไม่เกิน 6 MB', reason: 'file' };
      blobsIn.push({ bytes: bytes, name: String((upl[ui] && upl[ui].name) || ('file' + (ui + 1))).replace(/\.pdf$/i, '').replace(/[^\w฀-๿.-]+/g, '_').slice(0, 40) || ('file' + (ui + 1)) });
    }

    cache.put(rk, String(cnt + 1), 120);
    var now = new Date(), rsv = String(f.v[10] || '');
    var id = (/^AO\d{10}$/.test(rsv) && !av2_findNo_(sh, rsv)) ? rsv : av2_nextNo_(sh, now);
    var saved = [];
    try {
      blobsIn.forEach(function (b, i) {
        var file = _albumFolder().createFile(Utilities.newBlob(b.bytes, 'application/pdf', id + '_' + (i + 1) + '_' + b.name + '.pdf'));   // ไม่เปิดสาธารณะ (อาจมีข้อมูลสุขภาพเด็ก)
        saved.push({ name: b.name + '.pdf', id: file.getId(), url: 'https://drive.google.com/file/d/' + file.getId() + '/view' });
      });
    } catch (e) { return { success: false, error: 'บันทึกไฟล์แนบไม่สำเร็จ กรุณาลองใหม่ (ยังไม่ได้ส่งใบสั่ง)', reason: 'file' }; }

    var allergyText = '';
    if (flagged || alWhat || alNone) {
      allergyText = alNone && !alWhat ? 'ผู้สั่งแจ้งว่าไม่มีผู้แพ้อาหาร'
        : ['แพ้: ' + (alWhat || 'ดูไฟล์แนบ'), alCount ? 'จำนวนผู้แพ้ ' + alCount + ' คน' : '', saved.length ? 'แนบ PDF ' + saved.length + ' ไฟล์' : ''].filter(String).join(' · ');
    }
    var lang = /^(th|en|zh)$/.test(String(o.lang || '')) ? String(o.lang) : 'th';
    var hash = av2_sum_(['lk', k, name.toLowerCase(), phone.replace(/\D/g, ''), date].join('|'));
    var pkg = type || label, line = av2_extraLine_(extra, allergyText, saved.length, note);
    if (isQty && boxes !== guests) line = _safe(line + (line ? ' | ' : '') + 'ℹ️ จำนวนกล่องรวม ' + boxes + ' ไม่เท่ากับจำนวนลูกค้า ' + guests, 900);
    var itemsText = av2_itemsText_(order, incRows);
    av2_setExtraHead_(sh);
    var w = AV2_SET_HEAD.length + AV2_SET_HEAD_X.length;
    sh.getRange(sh.getLastRow() + 1, 1, 1, w).setValues([[
      id, now, 'new', pkg, 'lk' + k.slice(0, 8), label, isQty ? (snap.unit || 'กล่อง') : 'ท่าน', isQty ? boxes : guests, guests, 0, 0,
      name, phone, date, serveAt, '', note, itemsText, JSON.stringify({ groups: order, inc: incRows.map(function (x) { return { id: x.id, name: x.name }; }) }), lang, rid, hash, now,
      extra, allergyText, saved.length ? JSON.stringify(saved) : '']]);
    var rows = [], nItems = [];
    order.forEach(function (g) {
      g.items.forEach(function (i) {
        var q = i.qty || 1;
        rows.push([id, now, name, _custKey(name), date, i.id, i.name, g.catName, pkg, q, 0, line, AV2_SET_MARK, '',
          phone, label, '', String(guests), serveAt, i.opt || '', 'new', now]);
        nItems.push({ name: g.catName + ': ' + i.name + (i.opt ? ' (' + i.opt + ')' : ''), qty: q });
      });
    });
    incRows.forEach(function (i) {   // รายการ "รวมในทุกเซ็ต" ของชุด — บันทึกแบบเดียวกับใบสั่งเซ็ตเมนู
      rows.push([id, now, name, _custKey(name), date, i.id, i.name, AV2_INC_CAT, pkg, i.qty || 1, 0, line, AV2_SET_MARK, '',
        phone, label, '', String(guests), serveAt, 'รวมในเซ็ต', 'new', now]);
      nItems.push({ name: AV2_INC_CAT + ': ' + i.name, qty: i.qty || 1 });
    });
    var osh = av2_orderSheet_();
    osh.getRange(osh.getLastRow() + 1, 1, rows.length, AV2_COLS).setValues(rows);
    // ปิดลิงก์ทันที (ใช้ครั้งเดียว) — ทำก่อนแจ้งเตือน เพื่อให้ลิงก์ตายแน่นอนแม้การแจ้งเตือนล้มเหลว
    av2_linkMarkUsed_(lsh, f.row, id, rid);
    SpreadsheetApp.flush();
    if (rid) cache.put('AV2_RID_' + rid, id, 21600);
    var notified = true;
    try {
      _notifyAlbumOrder({ id: id, name: name, date: date, items: nItems, total: 0,
        note: [pkg + ' (' + guests + ' ท่าน' + (isQty ? ' · รวม ' + boxes + ' ' + (snap.unit || 'กล่อง') : '') + ')', serveAt ? '⏰ ' + serveAt : '', 'โทร ' + phone, line].filter(String).join(' | ') });
    } catch (e) { notified = false; }
    return { success: true, id: id, count: rows.length, notified: notified, files: saved.length, ts: Utilities.formatDate(now, TZ, 'yyyy-MM-dd HH:mm:ss') };
  } catch (e) { return { success: false, error: e.message }; }
  finally { lock.releaseLock(); }
}
/** มีเลขที่ใบสั่งนี้ในชีตแล้วหรือยัง (กันเลขที่จองไว้ชนกับใบสั่งเดิม) */
function av2_findNo_(sh, no) {
  var last = sh.getLastRow();
  if (last < 2) return false;
  var from = Math.max(2, last - 600 + 1), v = sh.getRange(from, 1, last - from + 1, 1).getValues();
  for (var i = v.length - 1; i >= 0; i--) if (String(v[i][0]) === no) return true;
  return false;
}
function av2_linkMarkUsed_(sh, row, orderNo, rid) {
  sh.getRange(row, 9, 1, 4).setValues([['used', new Date(), String(orderNo), String(rid || '')]]);   // Status, UsedAt, OrderNo, Rid
}

/* ---------- สำรอง / กู้คืนค่าอัลบั้ม (ใช้คู่กับปุ่ม "รีเซ็ตระบบเมนู") ---------- */
function av2_backupCfg(token) {
  _requireOwner(token);
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    var txt = '';
    try { txt = av2_cfgFile_().getBlob().getDataAsString(); } catch (e) {}
    var now = new Date(), stamp = Utilities.formatDate(now, TZ, 'yyyyMMdd_HHmmss');
    var f = _albumFolder().createFile('album_v2_backup_' + stamp + '.json', txt || '{}', MimeType.PLAIN_TEXT);
    var pr = PropertiesService.getScriptProperties(), list = av2_json_(pr.getProperty(AV2_BACKUP_KEY), []);
    var pages = 0; try { pages = ((JSON.parse(txt || '{}').pages) || []).length; } catch (e) {}
    list.unshift({ id: f.getId(), ts: now.getTime(), pages: pages, bytes: String(txt || '').length });
    pr.setProperty(AV2_BACKUP_KEY, JSON.stringify(list.slice(0, 20)));
    return { success: true, id: f.getId(), ts: now.getTime(), pages: pages };
  } catch (e) { return { success: false, error: e.message }; }
  finally { lock.releaseLock(); }
}
function av2_backupList(token) {
  _requireOwner(token);
  return av2_json_(PropertiesService.getScriptProperties().getProperty(AV2_BACKUP_KEY), []);
}
function av2_restoreBackup(token, id) {
  _requireOwner(token);
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    var list = av2_json_(PropertiesService.getScriptProperties().getProperty(AV2_BACKUP_KEY), []), ok = false;
    list.forEach(function (b) { if (String(b.id) === String(id)) ok = true; });
    if (!ok) return { success: false, error: 'ไม่พบไฟล์สำรองนี้' };
    var txt = DriveApp.getFileById(String(id)).getBlob().getDataAsString();
    var o = JSON.parse(txt || '{}');
    if (!o || !Array.isArray(o.pages)) return { success: false, error: 'ไฟล์สำรองนี้ไม่มีข้อมูลอัลบั้ม (ตอนนั้นยังไม่เคยบันทึกค่า)' };
    av2_cfgFile_().setContent(txt);
    PropertiesService.getScriptProperties().setProperty(AV2_VER_KEY, String(Date.now()));
    av2_cacheClear_();
    return { success: true };
  } catch (e) { return { success: false, error: e.message }; }
  finally { lock.releaseLock(); }
}
