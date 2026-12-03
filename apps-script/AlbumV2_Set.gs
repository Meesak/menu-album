/**
 * AlbumV2_Set.gs — ระบบสั่งอาหารแบบเซ็ตเมนู (Menu Album 2) ฝั่งเซิร์ฟเวอร์
 *
 * เพิ่มเป็นไฟล์ใหม่ในโปรเจกต์เดิม — ไม่แก้/ไม่ลบฟังก์ชันเดิม ทุกฟังก์ชันขึ้นต้นด้วย av2_
 * ใช้ของเดิม: _requireOwner, _sessionInfo, _safe, _custKey, _dstr, _notifyAlbumOrder, TZ, SS,
 *            av2_readCfg_, av2_orderSheet_, av2_orders, av2_setStatus (ไฟล์ AlbumV2.gs)
 *
 * ฟังก์ชันที่หน้าเว็บเรียก:
 *   av2_submitSetOrder(o)            ลูกค้าส่งใบสั่งเซ็ต (ไม่ต้อง login)  ← ตรวจทุกอย่างซ้ำฝั่งเซิร์ฟเวอร์
 *   av2_findOrders(token, q)         เจ้าของระบบค้นหา/ดูใบสั่งเซ็ตย้อนหลัง (เลขที่ใบสั่ง/ชื่อ/เบอร์/วันงาน/เมนู)
 *   av2_webUrl(token)                ลิงก์เว็บแอปสำหรับทำ QR Code
 *
 * ชีตที่เกี่ยวข้อง
 *   Album_Orders      (เดิม)   เพิ่ม "แถวละ 1 เมนู" ของใบสั่งเซ็ต เพื่อให้หน้าจอออเดอร์/สถานะ/แจ้งเตือนเดิมใช้ต่อได้
 *   Album_SetOrders   (ใหม่)   "แถวละ 1 ใบสั่ง" เก็บแพ็กเกจ รูปแบบ จำนวน ลูกค้า วันงาน รายการอาหารตามหมวด และราคา (เห็นเฉพาะเจ้าของ)
 */
var AV2_SET_SHEET = 'Album_SetOrders';
var AV2_SET_HEAD = ['OrderNo', 'Timestamp', 'Status', 'Package', 'PackageId', 'Format', 'Unit', 'Qty', 'Guests', 'UnitPrice', 'EstTotal',
  'Customer', 'Phone', 'EventDate', 'ServeAt', 'Place', 'Note', 'ItemsText', 'ItemsJSON', 'Lang', 'Rid', 'Hash', 'UpdatedAt'];
var AV2_INC_CAT = 'รวมในทุกเซ็ต';
var AV2_SET_MARK = 'เซ็ตเมนู'; // ค่าในคอลัมน์ M ของ Album_Orders — ต่างจาก "รอนำเข้า" เพื่อไม่ให้ระบบนำเข้าเดิมหยิบไปปนกับออเดอร์เมนูปกติ

/* ---------- ชีตใบสั่งเซ็ต (สร้างเองครั้งแรกที่มีออเดอร์) ---------- */
function av2_setOrderSheet_() {
  var sh = SS.getSheetByName(AV2_SET_SHEET);
  if (!sh) {
    sh = SS.insertSheet(AV2_SET_SHEET);
    sh.getRange(1, 1, 1, AV2_SET_HEAD.length).setValues([AV2_SET_HEAD]).setFontWeight('bold').setFontColor('#ffffff').setBackground('#6B5B95');
    sh.setFrozenRows(1);
    // คอลัมน์ที่เป็นเลข/ข้อความยาว ตั้งเป็นข้อความ กัน Sheets แปลงเบอร์โทร/วันที่เอง
    [1, 12, 13, 14, 15, 16, 17, 21, 22].forEach(function (c) { sh.getRange(2, c, Math.max(1, sh.getMaxRows() - 1), 1).setNumberFormat('@'); });
  }
  return sh;
}

/* ---------- ช่วยอ่าน config ---------- */
function av2_findSet_(cfg, id) {
  var ps = (cfg && cfg.pages) || [];
  for (var i = 0; i < ps.length; i++) if (ps[i] && ps[i].type === 'set' && String(ps[i].id) === String(id)) return ps[i];
  return null;
}
function av2_catNeed_(c) { return Math.max(1, Math.floor(Number(c.pick) || 1)); }

/** รายการ "รวมในทุกเซ็ต" ที่เซ็ตนี้ได้รับ (กำหนดจากหลังบ้าน cfg.inc; ปิดรายเซ็ตได้ด้วย p.incOn=false) */
function av2_incList_(cfg, p) {
  if (!p || p.incOn === false) return [];
  var out = [];
  ((cfg && cfg.inc) || []).forEach(function (x) {
    if (!x || x.off) return;
    var n = String(x.name || '').trim();
    if (n) out.push({ id: String(x.id || ('inc' + out.length)), name: n });
  });
  return out;
}

function av2_ownerToken_(token) {
  if (!token) return false;
  try { var s = _sessionInfo(token); return !!(s && s.level === 4); } catch (e) { return false; }
}

/** ตรวจ picks เทียบกับเซ็ตใน config → { ok, error, groups:[{cat,catName,items:[{id,name,opt}]}] } */
function av2_validatePicks_(p, picks) {
  var by = {}, bad = '';
  (Array.isArray(picks) ? picks : []).slice(0, 200).forEach(function (s) {
    if (!s) return;
    var cid = String(s.cat || ''), iid = String(s.id || '');
    (by[cid] = by[cid] || []).push({ id: iid, opt: String(s.opt || '') });
  });
  var groups = [], missing = [];
  (p.cats || []).forEach(function (c) {
    var need = av2_catNeed_(c), got = by[String(c.id)] || [], seen = {}, items = [];
    got.forEach(function (s) {
      if (seen[s.id]) { bad = bad || ('เลือกซ้ำในประเภท ' + c.name); return; }
      seen[s.id] = 1;
      var it = null;
      (c.items || []).forEach(function (x) { if (String(x.id) === s.id) it = x; });
      if (!it) { bad = bad || ('ไม่พบเมนูที่เลือกในประเภท ' + c.name); return; }
      if (it.off) { bad = bad || ('เมนู "' + it.name + '" หมดชั่วคราว กรุณาเลือกใหม่'); return; }
      var hasOpt = !!(it.opt && c.opts && c.opts.length);
      if (hasOpt && (!s.opt || c.opts.indexOf(s.opt) < 0)) { bad = bad || ('กรุณาเลือก' + (c.optLabel || 'ตัวเลือกเสริม') + 'ของ ' + it.name); return; }
      items.push({ id: String(it.id), name: String(it.name || ''), opt: hasOpt ? s.opt : '' });
    });
    if (items.length !== need) missing.push(c.name);
    groups.push({ cat: String(c.id), catName: String(c.name || ''), items: items });
  });
  Object.keys(by).forEach(function (cid) {
    var known = false;
    (p.cats || []).forEach(function (c) { if (String(c.id) === cid) known = true; });
    if (!known) bad = bad || 'พบประเภทอาหารที่ไม่มีในเซ็ต';
  });
  if (bad) return { ok: false, error: bad };
  if (missing.length) return { ok: false, error: 'ยังเลือกไม่ครบ: ' + missing.join(', '), missing: missing };
  return { ok: true, groups: groups };
}

function av2_nextNo_(sh, now) {
  var pre = 'AO' + Utilities.formatDate(now, TZ, 'yyMMdd'), last = sh.getLastRow(), max = 0;
  if (last >= 2) {
    var from = Math.max(2, last - 400 + 1), vals = sh.getRange(from, 1, last - from + 1, 1).getValues();
    vals.forEach(function (r) {
      var s = String(r[0] || '');
      if (s.indexOf(pre) === 0 && /^\d{4}$/.test(s.substr(pre.length))) max = Math.max(max, Number(s.substr(pre.length)));
    });
  }
  return pre + ('0000' + (max + 1)).slice(-4);
}

function av2_itemsText_(groups, inc) {
  var t = groups.map(function (g) {
    return g.catName + ': ' + g.items.map(function (i) { return i.name + (i.opt ? ' (' + i.opt + ')' : ''); }).join(', ');
  });
  if (inc.length) t.push(AV2_INC_CAT + ': ' + inc.map(function (i) { return i.name; }).join(', '));
  return t.join(' | ');
}

/**
 * ลูกค้าส่งใบสั่งเซ็ตเมนู
 * o = { page, format, qty, name, phone, place, date, serveAt, guests, note, picks:[{cat,id,opt}], rid, lang, token? }
 * - ไม่เชื่อค่าจากหน้าเว็บ: ชื่อเมนู ราคา รายการ "รวมในทุกเซ็ต" มาจาก config บนเซิร์ฟเวอร์ทั้งหมด
 * - rid = รหัสกันส่งซ้ำ (หน้าเว็บสร้างครั้งเดียวต่อการส่ง) ส่งซ้ำกี่ครั้งก็ได้ใบสั่งเดิม
 */
function av2_submitSetOrder(o) {
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    o = o || {};
    if (av2_linkOnly_() && !av2_ownerToken_(o.token)) return { success: false, error: 'ระบบรับออเดอร์ผ่าน QR/ลิงก์ที่ทีมงานส่งให้เท่านั้น กรุณาติดต่อทีมงาน' };
    var name = _safe(o.name, 80);
    if (name.length < 3) return { success: false, error: 'กรุณากรอกชื่อลูกค้า / บริษัท อย่างน้อย 3 ตัวอักษร' };
    var phone = _safe(o.phone, 30);
    if (phone.replace(/\D/g, '').length < 9) return { success: false, error: 'กรุณากรอกเบอร์โทรให้ถูกต้อง' };
    var date = String(o.date || '').trim();
    if (!date) return { success: false, error: 'กรุณาเลือกวันที่จัดงาน' };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { success: false, error: 'รูปแบบวันที่ไม่ถูกต้อง' };
    if (date < Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd') && !av2_ownerToken_(o.token)) return { success: false, error: 'วันที่จัดงานต้องไม่ใช่วันที่ผ่านมาแล้ว' };
    var guestsReq = Math.floor(Number(o.guests) || 0);
    if (guestsReq < 1 || guestsReq > 99999) return { success: false, error: 'กรุณากรอกจำนวนผู้เข้าร่วมงาน' };
    var serveAt = _safe(o.serveAt, 10);
    if (serveAt && !/^\d{2}:\d{2}$/.test(serveAt)) return { success: false, error: 'รูปแบบเวลาไม่ถูกต้อง' };
    var rid = String(o.rid || '').trim();
    if (rid && !/^[A-Za-z0-9_-]{8,40}$/.test(rid)) rid = '';

    var cache = CacheService.getScriptCache(), sh = av2_setOrderSheet_();

    // 1) กันส่งซ้ำด้วยรหัส rid (แคช 6 ชม. + ค้นในชีตย้อนหลัง)
    if (rid) {
      var hit = cache.get('AV2_RID_' + rid);
      if (!hit) hit = av2_findRid_(sh, rid);
      if (hit) return { success: true, id: hit, dup: true };
    }

    var cfg = av2_readCfg_();
    var p = av2_findSet_(cfg, o.page);
    if (!p) return { success: false, error: 'ไม่พบเซ็ตเมนูนี้ กรุณารีเฟรชหน้าแล้วลองใหม่' };
    if (p.pub === false && !av2_ownerToken_(o.token)) return { success: false, error: 'เซ็ตเมนูนี้ยังไม่เปิดรับออเดอร์' };

    var f = null;
    (p.formats || []).forEach(function (x) { if (String(x.id) === String(o.format)) f = x; });
    if (!f || f.off) return { success: false, error: 'รูปแบบการสั่งไม่ถูกต้อง หรือปิดรับแล้ว' };
    var qty = Math.floor(Number(o.qty) || 0), unit = String(f.unit || 'หน่วย');
    if (qty < 1 || qty > 9999) return { success: false, error: 'กรุณากรอกจำนวน' + unit };
    if (qty < (Number(f.min) || 1)) return { success: false, error: 'ขั้นต่ำ ' + f.min + ' ' + unit };

    var v = av2_validatePicks_(p, o.picks);
    if (!v.ok) return { success: false, error: v.error };

    // 2) กันส่งซ้ำด้วยเนื้อหา: ชื่อ+เบอร์+เซ็ต+รายการเดียวกันภายใน 2 นาที
    var picksKey = v.groups.map(function (g) { return g.cat + '=' + g.items.map(function (i) { return i.id + ':' + i.opt; }).join(','); }).join(';');
    var hash = av2_sum_([String(p.id), String(f.id), qty, name.toLowerCase(), phone.replace(/\D/g, ''), date, picksKey].join('|'));
    var dupHit = av2_findRecentHash_(sh, hash, 120000);
    if (dupHit) { if (rid) cache.put('AV2_RID_' + rid, dupHit, 21600); return { success: true, id: dupHit, dup: true }; }

    // 3) จำกัดความถี่
    var rk = 'AS_RATE_' + Utilities.formatDate(new Date(), TZ, 'yyyyMMddHHmm'), cnt = Number(cache.get(rk) || 0);
    if (cnt >= 10) return { success: false, error: 'ส่งใบสั่งถี่เกินไป กรุณารอสักครู่' };
    cache.put(rk, String(cnt + 1), 120);

    var now = new Date(), id = av2_nextNo_(sh, now);
    var inc = av2_incList_(cfg, p);
    var perUnit = Math.max(1, Number(f.per) || 1);
    var guestsIn = Math.floor(Number(o.guests) || 0);
    var guests = guestsIn > 0 && guestsIn < 100000 ? guestsIn : qty * perUnit;
    var note = _safe(o.note, 300), place = _safe(o.place, 80);
    var lang = /^(th|en|zh)$/.test(String(o.lang || '')) ? String(o.lang) : 'th';
    var price = Number(f.price) || 0, est = price * qty;
    var pkg = _safe(p.title, 80);

    // 4) บันทึกชีตใบสั่งเซ็ต (1 แถวต่อ 1 ใบสั่ง)
    var snap = { groups: v.groups, inc: inc };
    var itemsText = av2_itemsText_(v.groups, inc);
    sh.getRange(sh.getLastRow() + 1, 1, 1, AV2_SET_HEAD.length).setValues([[
      id, now, 'new', pkg, String(p.id), _safe(f.name, 60), unit, qty, guests, price, est,
      name, phone, date, serveAt, place, note, itemsText, JSON.stringify(snap), lang, rid, hash, now]]);

    // 5) บันทึกลง Album_Orders แถวละเมนู (ให้หน้าจอออเดอร์ สถานะเรียลไทม์ และการแจ้งเตือนเดิมใช้ต่อได้)
    var rows = [], nItems = [];
    v.groups.forEach(function (g) {
      g.items.forEach(function (i) {
        rows.push([id, now, name, _custKey(name), date, i.id, i.name, g.catName, pkg, 1, 0, note, AV2_SET_MARK, '',
          phone, _safe(f.name, 40), place, String(guests), serveAt, i.opt || '', 'new', now]);
        nItems.push({ name: g.catName + ': ' + i.name + (i.opt ? ' (' + i.opt + ')' : ''), qty: 1 });
      });
    });
    inc.forEach(function (i) {
      rows.push([id, now, name, _custKey(name), date, i.id, i.name, AV2_INC_CAT, pkg, 1, 0, note, AV2_SET_MARK, '',
        phone, _safe(f.name, 40), place, String(guests), serveAt, 'รวมในเซ็ต', 'new', now]);
      nItems.push({ name: AV2_INC_CAT + ': ' + i.name, qty: 1 });
    });
    var osh = av2_orderSheet_();
    osh.getRange(osh.getLastRow() + 1, 1, rows.length, AV2_COLS).setValues(rows);
    SpreadsheetApp.flush();

    if (rid) cache.put('AV2_RID_' + rid, id, 21600);

    // 6) แจ้งทีมงานด้วยระบบแจ้งเตือนเดิม (ล้มเหลวก็ไม่ทำให้ใบสั่งหาย)
    var notified = true;
    try {
      _notifyAlbumOrder({
        id: id, name: name, date: date, items: nItems, total: est,
        note: [pkg + ' · ' + _safe(f.name, 40) + ' ' + qty + ' ' + unit + ' (' + guests + ' ท่าน)', place, 'โทร ' + phone, note].filter(String).join(' | ')
      });
    } catch (e) { notified = false; }
    return { success: true, id: id, count: rows.length, notified: notified, ts: Utilities.formatDate(now, TZ, 'yyyy-MM-dd HH:mm:ss') };
  } catch (e) { return { success: false, error: e.message }; }
  finally { lock.releaseLock(); }
}

function av2_findRid_(sh, rid) {
  var last = sh.getLastRow();
  if (last < 2) return '';
  var from = Math.max(2, last - 300 + 1), vals = sh.getRange(from, 1, last - from + 1, 21).getValues();
  for (var i = vals.length - 1; i >= 0; i--) if (String(vals[i][20]) === rid) return String(vals[i][0]);
  return '';
}
function av2_findRecentHash_(sh, hash, ms) {
  var last = sh.getLastRow();
  if (last < 2) return '';
  var from = Math.max(2, last - 40 + 1), vals = sh.getRange(from, 1, last - from + 1, 22).getValues(), now = Date.now();
  for (var i = vals.length - 1; i >= 0; i--) {
    var t = vals[i][1] instanceof Date ? vals[i][1].getTime() : 0;
    if (String(vals[i][21]) === hash && now - t <= ms) return String(vals[i][0]);
  }
  return '';
}

/** อัปเดตสถานะในชีตใบสั่งเซ็ต (เรียกจาก av2_setStatus เดิม) */
function av2_syncSetStatus_(id, status) {
  var sh = SS.getSheetByName(AV2_SET_SHEET);
  if (!sh || sh.getLastRow() < 2) return;
  var ids = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues();
  for (var i = ids.length - 1; i >= 0; i--) {
    if (String(ids[i][0]) === String(id)) { sh.getRange(i + 2, 3).setValue(status); sh.getRange(i + 2, 23).setValue(new Date()); return; }
  }
}

/**
 * เจ้าของระบบค้นหาใบสั่งเซ็ต: q ว่าง = ล่าสุด 100 ใบ
 * ค้นจาก เลขที่ใบสั่ง / ชื่อลูกค้า / เบอร์ / วันงาน (yyyy-mm-dd) / ชื่อแพ็กเกจ / ชื่อเมนู — ตัวพิมพ์เล็กใหญ่ไม่สำคัญ
 */
function av2_findOrders(token, q) {
  _requireOwner(token);
  var sh = SS.getSheetByName(AV2_SET_SHEET);
  if (!sh || sh.getLastRow() < 2) return [];
  var last = sh.getLastRow(), n = Math.min(1500, last - 1);
  var wc = Math.max(AV2_SET_HEAD.length, Math.min(sh.getLastColumn(), AV2_SET_HEAD.length + 3));   // +3 = Extra / Allergy / Files (ใบสั่งจากลิงก์ QR)
  var rows = sh.getRange(last - n + 1, 1, n, wc).getValues();
  var qq = String(q || '').trim().toLowerCase(), qd = qq.replace(/\D/g, ''), out = [];
  for (var i = rows.length - 1; i >= 0; i--) {
    var r = rows[i], hay = [r[0], r[11], r[13], r[3], r[17], r[12], r[23] || '', r[24] || ''].join(' ').toLowerCase();
    if (qq && hay.indexOf(qq) < 0 && !(qd.length >= 4 && String(r[12]).replace(/\D/g, '').indexOf(qd) >= 0)) continue;
    var snap = {};
    try { snap = JSON.parse(r[18] || '{}'); } catch (e) {}
    out.push({
      no: String(r[0]), ts: r[1] instanceof Date ? r[1].toISOString() : String(r[1] || ''), status: String(r[2] || 'new'),
      pkg: String(r[3]), pkgId: String(r[4]), fmt: String(r[5]), unit: String(r[6]), qty: Number(r[7]) || 0, guests: Number(r[8]) || 0,
      price: Number(r[9]) || 0, total: Number(r[10]) || 0, name: String(r[11]), phone: String(r[12]), date: _dstr(r[13]),
      serveAt: String(r[14] || ''), place: String(r[15] || ''), note: String(r[16] || ''), lang: String(r[19] || 'th'),
      groups: snap.groups || [], inc: snap.inc || [],
      extra: String(r[23] || ''), allergy: String(r[24] || ''), files: (function () { try { var a = JSON.parse(r[25] || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } })()
    });
    if (out.length >= 100) break;
  }
  return out;
}

/** ลิงก์เว็บแอป (ใช้ทำ QR Code ในหน้าเจ้าของระบบ) */
function av2_webUrl(token) {
  _requireOwner(token);
  var u = av2_wrapCfg_().url || av2_execUrl();   // ลิงก์ที่ส่งลูกค้า: หน้าห่อถ้าตั้งไว้ (ไม่มีแถบฟ้า) ไม่งั้น /exec
  return u ? u + (u.indexOf('?') < 0 ? '?app=menu2' : '&app=menu2') : '';
}
