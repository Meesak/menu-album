/**
 * AlbumV2.gs — Menu Album v2 (เพิ่มเป็นไฟล์ใหม่ในโปรเจกต์ Event ScheduleTH เดิม)
 *
 * ใช้ข้อมูลเดิมทั้งหมด: Menu_List, Menu_Album, Album_Orders, โฟลเดอร์รูป (_albumFolder),
 * ระบบ login เจ้าของระบบเดิม (checkPassword / _requireOwner) และการแจ้งเตือนเดิม (_notifyAlbumOrder)
 * ไม่แก้/ไม่ลบฟังก์ชันเดิมใดๆ — ทุกฟังก์ชันใหม่ขึ้นต้นด้วย av2_
 *
 * เปิดหน้าใหม่ด้วย  <URL เว็บแอป>?app=menu2   (ต้องเพิ่ม 3 บรรทัดใน doGet ตามไฟล์ README_ติดตั้ง.txt)
 */
var AV2_VER_KEY = 'AV2_VER';
var AV2_CFG_KEY = 'AV2_CFG_FILE';
var AV2_CACHE = 'AV2_PUB';
var AV2_EXTRA = ['Phone', 'OrderType', 'Place', 'Guests', 'ServeAt', 'ItemNote', 'LiveStatus', 'UpdatedAt'];
var AV2_STATUS = ['new', 'accepted', 'preparing', 'served', 'cancelled'];
var AV2_COLS = 22; // 14 คอลัมน์เดิม + 8 คอลัมน์ใหม่ (คอลัมน์ O..V)

/* ---------- cache แบบแบ่งก้อน (เกิน 100KB ได้) ---------- */
function av2_cachePut_(key, obj) {
  try {
    var s = JSON.stringify(obj), n = Math.ceil(s.length / 90000), c = CacheService.getScriptCache(), m = {};
    for (var i = 0; i < n; i++) m[key + '_' + i] = s.substr(i * 90000, 90000);
    m[key + '_n'] = String(n);
    c.putAll(m, 30);
  } catch (e) {}
}
function av2_cacheGet_(key) {
  try {
    var c = CacheService.getScriptCache(), n = Number(c.get(key + '_n') || 0);
    if (!n) return null;
    var keys = [];
    for (var i = 0; i < n; i++) keys.push(key + '_' + i);
    var got = c.getAll(keys), s = '';
    for (var j = 0; j < n; j++) { if (got[keys[j]] == null) return null; s += got[keys[j]]; }
    return JSON.parse(s);
  } catch (e) { return null; }
}
function av2_cacheClear_() {
  try { CacheService.getScriptCache().remove(AV2_CACHE + '_n'); } catch (e) {}
}

/* ---------- ไฟล์ config (ธีม/หน้า/เลย์เอาต์/ข้อความที่เจ้าของปรับแต่ง) ---------- */
function av2_cfgFile_() {
  var p = PropertiesService.getScriptProperties(), id = p.getProperty(AV2_CFG_KEY);
  if (id) { try { return DriveApp.getFileById(id); } catch (e) {} }
  var f = _albumFolder().createFile('album_v2_config.json', '', MimeType.PLAIN_TEXT);
  p.setProperty(AV2_CFG_KEY, f.getId());
  return f;
}
function av2_readCfg_() {
  try {
    var t = av2_cfgFile_().getBlob().getDataAsString();
    return t ? JSON.parse(t) : null;
  } catch (e) { return null; }
}

/* ---------- เมนูเดิมจาก Menu_List + Menu_Album ---------- */
function av2_baseMenus_() {
  var album = _albumMap(), out = [];
  _menuListRows().forEach(function (m) {
    var v = (album[m.code] || {}).v || [];
    var promo = (_truthy(v[7]) && Number(v[9]) > 0) ? Number(v[9]) : 0;
    out.push({
      code: m.code, name: m.name, cat: m.cat || 'อื่นๆ', sub: m.sub,
      price: promo || m.price, img: String(v[3] || '').trim(), desc: String(v[10] || '').trim(),
      sort: Number(v[11]) || 999999, gone: (!m.active || _truthy(v[13])), _i: m.idx
    });
  });
  out.sort(function (a, b) {
    return _catRank(a.cat) - _catRank(b.cat) || String(a.cat).localeCompare(String(b.cat), 'th') || a.sort - b.sort || a._i - b._i;
  });
  out.forEach(function (x) { delete x._i; delete x.sort; });
  return out;
}
function av2_sum_(s) {
  var h = 0;
  for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return String(h >>> 0);
}
function av2_build_(owner) {
  var menus = av2_baseMenus_(), cfg = av2_readCfg_();
  if (!owner) {
    menus = menus.filter(function (m) { return !m.gone; }).map(function (m) { delete m.price; delete m.sub; return m; });
    if (cfg) (cfg.pages || []).forEach(function (p) {
      (p.items || []).forEach(function (it) { delete it.price; });
      // เซ็ตเมนู: ถ้าเจ้าของตั้ง "ไม่แสดงราคา" ให้ตัดราคาออกจากข้อมูลที่ส่งให้ลูกค้าด้วย (ไม่ใช่แค่ซ่อนบนหน้าจอ)
      if (p.type === 'set') (p.formats || []).forEach(function (f) { if (f.showPrice === false) delete f.price; });
    });
  }
  // โหมด "ลิงก์ครั้งเดียว" (หลังกดรีเซ็ตระบบเมนู): คนทั่วไปที่ไม่มีลิงก์ของตัวเองไม่ได้รับรายการเมนู/หน้าใดๆ จากฟังก์ชันสาธารณะนี้
  if (!owner && cfg && cfg.linkOnly) { menus = []; cfg = { linkOnly: true, style: cfg.style || null, pages: [] }; }
  var ver = (PropertiesService.getScriptProperties().getProperty(AV2_VER_KEY) || '0') + '-' + av2_sum_(JSON.stringify(menus));
  return { ver: ver, cfg: cfg, menus: menus };
}

/* ---------- API: สถานะ/เมนู (ลูกค้าเรียกได้ — ไม่ส่งราคา) ---------- */
function av2_getState(clientVer, token) {
  var owner = false;
  if (token) {
    var s = _sessionInfo(token);
    if (!s || s.level !== 4) return { expired: true };
    owner = true;
  }
  var p = owner ? null : av2_cacheGet_(AV2_CACHE);
  if (!p) { p = av2_build_(owner); if (!owner) av2_cachePut_(AV2_CACHE, p); }
  if (String(clientVer) === p.ver) return { ver: p.ver, same: true };
  return p;
}

/* ---------- API: เจ้าของระบบ ---------- */
function av2_saveConfig(token, json) {
  _requireOwner(token);
  json = String(json || '');
  if (json.length > 900000) throw new Error('ข้อมูลใหญ่เกินไป');
  var o = JSON.parse(json);
  if (!o || !Array.isArray(o.pages)) throw new Error('โครงสร้างข้อมูลไม่ถูกต้อง');
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    av2_cfgFile_().setContent(json);
    PropertiesService.getScriptProperties().setProperty(AV2_VER_KEY, String(Date.now()));
    av2_cacheClear_();
  } finally { lock.releaseLock(); }
  return { ver: av2_build_(true).ver };
}

function av2_upload(token, dataUrl, name, width) {
  _requireOwner(token);
  dataUrl = String(dataUrl || '');
  if (dataUrl.length > 4500000) throw new Error('ไฟล์รูปใหญ่เกินไป');
  var mt = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(dataUrl);
  if (!mt) throw new Error('ข้อมูลรูปไม่ถูกต้อง');
  var ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[mt[1]];
  var blob = Utilities.newBlob(Utilities.base64Decode(mt[2]), mt[1], 'album2_' + String(name || 'img').replace(/[^\w-]/g, '') + '_' + Date.now() + '.' + ext);
  var file = _albumFolder().createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  // width = ความกว้างพิกเซลของรูปที่อัปโหลด (หน้าที่นำเข้าจาก PDF/รูปใช้ ~1654–2339 เพื่อพิมพ์ A4 ได้คม) — ไม่ส่งมา = 1000 เหมือนเดิม
  var w = Math.max(600, Math.min(2400, Math.round(Number(width)) || 1000));
  return { url: 'https://drive.google.com/thumbnail?id=' + file.getId() + '&sz=w' + w };
}

/* ---------- ออเดอร์ (ใช้ชีต Album_Orders เดิม + คอลัมน์รายละเอียดเพิ่ม + สถานะเรียลไทม์) ---------- */
function av2_orderSheet_() {
  var sh = _orderSheet();
  if (sh.getMaxColumns() < AV2_COLS) sh.insertColumnsAfter(sh.getMaxColumns(), AV2_COLS - sh.getMaxColumns());
  if (String(sh.getRange(1, 15).getValue() || '').trim() !== AV2_EXTRA[0]) {
    sh.getRange(1, 15, 1, AV2_EXTRA.length).setValues([AV2_EXTRA]).setFontWeight('bold').setFontColor('#ffffff').setBackground('#6B5B95');
    sh.getRange(2, 15, Math.max(1, sh.getMaxRows() - 1), 1).setNumberFormat('@');
  }
  return sh;
}

/** แผนที่ รหัสเมนู -> {name,cat,sub,price} โดยใช้ราคาที่เจ้าของปรับในอัลบั้มก่อน แล้วค่อยใช้ราคาจาก Menu_List */
function av2_priceMap_() {
  var map = {};
  av2_baseMenus_().forEach(function (m) { map[m.code] = { name: m.name, cat: m.cat, sub: m.sub, price: m.price, bad: m.gone }; });
  var cfg = av2_readCfg_();
  if (cfg) (cfg.pages || []).forEach(function (p) {
    if (p.type !== 'menu') return;
    (p.items || []).forEach(function (it) {
      var ov = it.ov || {}, b = map[it.id];
      if (!it.src) { map[it.id] = { name: String(it.name || ''), cat: p.title, sub: '', price: Number(it.price) || 0, bad: !!(it.off || it.del) }; return; }
      if (!b) return;
      if (ov.price && it.price != null) b.price = Number(it.price) || 0;
      if (ov.name && it.name) b.name = String(it.name);
      if (it.off || it.del) b.bad = true;
    });
  });
  return map;
}

function av2_submitOrder(o) {
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    o = o || {};
    if (av2_linkOnly_() && !av2_ownerToken_(o.token)) return { success: false, error: 'ระบบรับออเดอร์ผ่าน QR/ลิงก์ที่ทีมงานส่งให้เท่านั้น กรุณาติดต่อทีมงาน' };
    var name = _safe(o.name, 80);
    if (name.length < 3) return { success: false, error: 'กรุณากรอกชื่อลูกค้า / ชื่องาน อย่างน้อย 3 ตัวอักษร' };
    var phone = _safe(o.phone, 30);
    if (phone.replace(/\D/g, '').length < 9) return { success: false, error: 'กรุณากรอกเบอร์โทรให้ถูกต้อง' };
    var date = String(o.date || '').trim();
    if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return { success: false, error: 'รูปแบบวันที่ไม่ถูกต้อง' };
    var req = (o.items || []).slice(0, 60);
    if (!req.length) return { success: false, error: 'ยังไม่ได้เลือกเมนู' };
    var cache = CacheService.getScriptCache();
    var rk = 'AO_RATE_' + Utilities.formatDate(new Date(), TZ, 'yyyyMMddHHmm'), cnt = Number(cache.get(rk) || 0);
    if (cnt >= 10) return { success: false, error: 'ส่งออเดอร์ถี่เกินไป กรุณารอสักครู่' };
    cache.put(rk, String(cnt + 1), 120);

    var map = av2_priceMap_(), now = new Date();
    var id = 'AO' + Utilities.formatDate(now, TZ, 'yyMMddHHmmss') + (Math.floor(Math.random() * 90) + 10);
    var note = _safe(o.note, 300), type = _safe(o.type, 40), place = _safe(o.place, 60);
    var guests = _safe(o.guests, 10), serveAt = _safe(o.serveAt, 30);
    var rows = [], items = [], total = 0;
    req.forEach(function (it) {
      var m = map[String(it.id || '').trim()], qty = Math.floor(Number(it.qty) || 0);
      if (!m || m.bad || qty < 1 || qty > 9999) return;
      total += m.price * qty;
      rows.push([id, now, name, _custKey(name), date, String(it.id).trim(), m.name, m.cat, m.sub || '', qty, m.price, note, 'รอนำเข้า', '',
        phone, type, place, guests, serveAt, _safe(it.note, 200), 'new', now]);
      items.push({ name: m.name, qty: qty });
    });
    if (!rows.length) return { success: false, error: 'เมนูที่เลือกไม่ถูกต้อง หรือปิดขายแล้ว' };
    var sh = av2_orderSheet_();
    sh.getRange(sh.getLastRow() + 1, 1, rows.length, AV2_COLS).setValues(rows);
    SpreadsheetApp.flush();
    _notifyAlbumOrder({ id: id, name: name, date: date, items: items, total: total, note: [place, 'โทร ' + phone, note].filter(String).join(' | ') });
    return { success: true, id: id, count: rows.length };
  } catch (e) { return { success: false, error: e.message }; }
  finally { lock.releaseLock(); }
}

function av2_orders(token) {
  _requireOwner(token);
  var sh = av2_orderSheet_(), last = sh.getLastRow();
  if (last < 2) return [];
  var n = Math.min(900, last - 1);
  var rows = sh.getRange(last - n + 1, 1, n, AV2_COLS).getValues();
  var map = {}, list = [];
  rows.forEach(function (r) {
    var id = String(r[0] || '');
    if (!id) return;
    var o = map[id];
    if (!o) {
      var live = String(r[20] || '').trim();
      if (!live) live = String(r[12]).trim() === 'นำเข้าแล้ว' ? 'accepted' : 'new';
      o = map[id] = {
        no: id, ts: r[1] instanceof Date ? r[1].toISOString() : String(r[1] || ''), status: live,
        name: String(r[2] || ''), date: _dstr(r[4]), note: String(r[11] || ''), phone: String(r[14] || ''), type: String(r[15] || ''),
        place: String(r[16] || ''), guests: String(r[17] || ''), serveAt: String(r[18] || ''), items: [], total: 0
      };
      list.push(o);
    }
    var qty = Number(r[9]) || 1, unit = Number(r[10]) || 0;
    o.items.push({ id: String(r[5] || ''), name: String(r[6] || ''), cat: String(r[7] || ''), qty: qty, price: unit, line: unit * qty, note: String(r[19] || '') });
    o.total += unit * qty;
  });
  list.sort(function (a, b) { return b.ts.localeCompare(a.ts); });
  return list.slice(0, 120);
}

function av2_setStatus(token, id, status) {
  _requireOwner(token);
  status = String(status || '');
  if (AV2_STATUS.indexOf(status) < 0) throw new Error('สถานะไม่ถูกต้อง');
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    var sh = av2_orderSheet_(), last = sh.getLastRow();
    if (last < 2) throw new Error('ไม่พบออเดอร์');
    var ids = sh.getRange(2, 1, last - 1, 1).getValues(), hit = 0, now = new Date();
    for (var i = 0; i < ids.length; i++) {
      if (String(ids[i][0]) === String(id)) { sh.getRange(i + 2, 21, 1, 2).setValues([[status, now]]); hit++; }
    }
    if (!hit) throw new Error('ไม่พบออเดอร์ ' + id);
    // ถ้าเป็นใบสั่งเซ็ตเมนู ให้อัปเดตสถานะในชีต Album_SetOrders ด้วย (ฟังก์ชันอยู่ในไฟล์ AlbumV2_Set.gs)
    if (typeof av2_syncSetStatus_ === 'function') { try { av2_syncSetStatus_(id, status); } catch (e) {} }
    return true;
  } finally { lock.releaseLock(); }
}

/** ลูกค้าติดตามสถานะออเดอร์ของตัวเอง (ไม่ต้อง login) */
function av2_orderStatus(id) {
  id = String(id || '').trim();
  if (!/^AO[A-Za-z0-9]+$/.test(id)) return '';
  var sh = av2_orderSheet_(), last = sh.getLastRow();
  if (last < 2) return '';
  var ids = sh.getRange(2, 1, last - 1, 1).getValues();
  for (var i = ids.length - 1; i >= 0; i--) {
    if (String(ids[i][0]) === id) {
      var v = String(sh.getRange(i + 2, 21).getValue() || '').trim();
      return v || 'new';
    }
  }
  return '';
}

/** รันครั้งเดียวจากตัวแก้ไข (เลือกฟังก์ชันนี้ แล้วกดเรียกใช้) เพื่อดูค่าที่ต้องใส่ในโปรเจกต์ลูกค้าแยก */
function av2_showIds() {
  Logger.log('SHEET_ID = ' + SS.getId());
  Logger.log('CFG_FILE_ID = ' + av2_cfgFile_().getId());
}

/** URL /exec จริงของเว็บแอป (ไม่ผ่านหน้าห่อ) */
function av2_execUrl() { return ScriptApp.getService().getUrl() || ''; }
/** ลิงก์หน้าห่อ (index.html ที่ฝังเว็บแอปเต็มจอ ไม่ให้แถบฟ้า Google ขึ้น) ที่เจ้าของตั้งในแท็บ QR/ลิงก์ของอัลบั้ม V2 — ว่าง/ผิดรูปแบบ = ไม่ใช้ */
function av2_wrapCfg_() {
  var out = { url: '', owner: false };
  try {
    var c = av2_readCfg_(), u = String((c && c.wrapUrl) || '').trim();
    if (/^https:\/\/[^\s"'<>]+$/.test(u) && u.indexOf('script.google.com/macros') < 0) {
      out.url = u.split('#')[0].split('?')[0];
      out.owner = !!c.wrapOwner;
    }
  } catch (e) {}
  return out;
}
/** URL เว็บแอปที่ใช้เปิดแท็บเจ้าของจากหน้าระบบ: เป็นหน้าห่อเมื่อเจ้าของติ๊ก "เปิดผ่านหน้าห่อด้วย" ไม่งั้นเป็น /exec เหมือนเดิม */
function av2_baseUrl() {
  var w = av2_wrapCfg_();
  return (w.url && w.owner) ? w.url : av2_execUrl();
}
/* =========================================================
   Auto Translate – Google Cloud Translation API
   ต้องมี Script Property ชื่อ TRANSLATE_API_KEY
========================================================= */

function av2_translateTexts(texts, targetLang) {
  if (!texts || !texts.length) return [];
  var key = PropertiesService.getScriptProperties().getProperty('TRANSLATE_API_KEY');
  if (!key) throw new Error('ยังไม่ได้ตั้ง TRANSLATE_API_KEY ใน Script Properties');

  var url = 'https://translation.googleapis.com/language/translate/v2?key=' + key;
  var payload = {
    q: texts,
    source: 'th',
    target: targetLang,
    format: 'text'
  };

  var res = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });

  var code = res.getResponseCode();
  var body = JSON.parse(res.getContentText());
  if (code !== 200) {
    throw new Error((body.error && body.error.message) || 'แปลไม่สำเร็จ (HTTP ' + code + ')');
  }
  return body.data.translations.map(function(t) {
    return t.translatedText;
  });
}

/* =========================================================
   แปลอัลบั้มอัตโนมัติ (ไทย → อังกฤษ + จีน) — คำแปลเก็บใน cfg.tr = { en:{ "ข้อความไทย":"English" }, zh:{ "ข้อความไทย":"中文" } }
   หน้าอัลบั้มหาคำแปลจากข้อความไทยตรงๆ จึงครอบคลุมทุกส่วน และข้อความที่ซ้ำกันแปลครั้งเดียว
========================================================= */

function av2_nk_(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').replace(/^ | $/g, ''); }

/** เก็บข้อความไทยทุกตัวใน config (ข้ามรูป/รหัส/คำแปลเดิม) */
function av2_collectThai_(node, out) {
  if (node == null) return;
  var t = typeof node;
  if (t === 'string') {
    var s = av2_nk_(node);
    if (s && s.length <= 600 && /[\u0E00-\u0E7F]/.test(s)) out[s] = 1;
    return;
  }
  if (Array.isArray(node)) {
    for (var i = 0; i < node.length; i++) av2_collectThai_(node[i], out);
    return;
  }
  if (t === 'object') {
    var skip = { tr: 1, translations: 1, img: 1, logo: 1, mascot: 1, id: 1, src: 1 };
    Object.keys(node).forEach(function (k) { if (!skip[k]) av2_collectThai_(node[k], out); });
  }
}

/** แปลเป็นก้อนละไม่เกิน 100 ข้อความ (Google Translate รับได้สูงสุด 128 ข้อความ/คำขอ) */
function av2_translateChunked_(texts, lang) {
  var out = [], i = 0;
  while (i < texts.length) {
    var chunk = [], chars = 0;
    while (i < texts.length && chunk.length < 100 && chars + texts[i].length < 15000) {
      chunk.push(texts[i]); chars += texts[i].length; i++;
    }
    if (!chunk.length) { chunk.push(texts[i]); i++; }
    out = out.concat(av2_translateTexts(chunk, lang));
  }
  return out;
}

/**
 * แปลอัลบั้มทั้งหมด (ไทย → อังกฤษ + จีน) เรียกจากปุ่ม "🪄 แปลเมนู" ของเจ้าของระบบ
 * แปลเฉพาะข้อความที่ยังไม่มีคำแปล (force=true จะแปลใหม่ทั้งหมด)
 */
function av2_autoTranslateAlbum(token, force) {
  _requireOwner(token);
  var cfg0 = av2_readCfg_();
  if (!cfg0 || !Array.isArray(cfg0.pages)) throw new Error('ยังไม่มีอัลบั้มที่บันทึกไว้ กรุณากด “บันทึก” ในอัลบั้มก่อน');

  var have = cfg0.tr || {}, haveEn = have.en || {}, haveZh = have.zh || {};
  var found = {};
  av2_collectThai_(cfg0, found);
  // ชื่อ/คำอธิบาย/หมวดจาก Menu_List ที่ยังไม่ได้อยู่ใน config (เมนูที่เพิ่มใหม่ในชีต)
  av2_baseMenus_().forEach(function (m) {
    if (m.gone) return;
    [m.name, m.desc, m.cat, m.sub].forEach(function (x) {
      var s = av2_nk_(x);
      if (s && s.length <= 600 && /[\u0E00-\u0E7F]/.test(s)) found[s] = 1;
    });
  });
  // หัวข้อของลิงก์/QR ที่ส่งลูกค้า (ชื่อรายการที่เจ้าของตั้ง) — ให้ลิงก์ภาษาอังกฤษ/จีนมีหัวข้อแปลด้วย
  try {
    var lsh = SS.getSheetByName(AV2_LINK_SHEET);
    if (lsh && lsh.getLastRow() > 1) {
      var ln = Math.min(200, lsh.getLastRow() - 1);
      lsh.getRange(lsh.getLastRow() - ln + 1, 3, ln, 1).getValues().forEach(function (r) {
        var s = av2_nk_(r[0]);
        if (s && s.length <= 200 && /[\u0E00-\u0E7F]/.test(s)) found[s] = 1;
      });
    }
  } catch (e) {}
  var todo = Object.keys(found).filter(function (s) { return force || !haveEn[s] || !haveZh[s]; });
  if (!todo.length) return { translated: 0, message: 'ไม่มีข้อความใหม่ที่ต้องแปล' };

  // เรียก API นอกล็อก เพื่อไม่ให้ออเดอร์ของลูกค้าต้องรอ
  var en = av2_translateChunked_(todo, 'en');
  var zh = av2_translateChunked_(todo, 'zh-CN');

  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    var cfg = av2_readCfg_() || cfg0;               // อ่านซ้ำ เผื่อเจ้าของบันทึกอัลบั้มระหว่างที่แปลอยู่
    cfg.tr = cfg.tr || {}; cfg.tr.en = cfg.tr.en || {}; cfg.tr.zh = cfg.tr.zh || {};
    todo.forEach(function (s, i) {
      if (en[i]) cfg.tr.en[s] = en[i];
      if (zh[i]) cfg.tr.zh[s] = zh[i];
    });
    var json = JSON.stringify(cfg);
    if (json.length > 900000) throw new Error('ข้อมูลอัลบั้มใหญ่เกินไป');
    av2_cfgFile_().setContent(json);
    PropertiesService.getScriptProperties().setProperty(AV2_VER_KEY, String(Date.now()));
    av2_cacheClear_();
  } finally { lock.releaseLock(); }

  return { translated: todo.length, message: 'แปลสำเร็จ ' + todo.length + ' ข้อความ' };
}

/** ฟังก์ชันทดสอบ API Key (กด Run ได้เลย) */
function testTranslateAPI() {
  var key = PropertiesService.getScriptProperties().getProperty('TRANSLATE_API_KEY');
  if (!key) {
    Logger.log('❌ ยังไม่มี TRANSLATE_API_KEY');
    return;
  }
  Logger.log('API Key ขึ้นต้นด้วย: ' + key.substring(0, 8) + '...');

  var url = 'https://translation.googleapis.com/language/translate/v2?key=' + key;
  var res = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify({
      q: 'สวัสดีครับ',
      source: 'th',
      target: 'en',
      format: 'text'
    }),
    muteHttpExceptions: true
  });

  Logger.log('HTTP Status: ' + res.getResponseCode());
  Logger.log(res.getContentText());
}

/* =========================================================
   ดึงรูปในอัลบั้มให้หน้าเว็บ (ใช้ตอนสร้างไฟล์ PDF / JPG / PNG ขนาด A4)
   หน้าเว็บจะลองโหลดรูปเองก่อน ถ้าเบราว์เซอร์อ่านรูปข้ามโดเมนไม่ได้ (ไม่มี CORS) จึงเรียกฟังก์ชันนี้แทน
   ปลอดภัย: รับเฉพาะ URL ที่มีอยู่ในอัลบั้ม/ชีตเมนูจริงเท่านั้น (ไม่ใช่พร็อกซีเปิดกว้าง) และเฉพาะ https
========================================================= */
function av2_imgAllowed_() {
  var set = {};
  function walk(n) {
    if (n == null) return;
    if (typeof n === 'string') { if (/^https:\/\//i.test(n)) { set[n.trim()] = 1; set[n.trim().replace(/([?&]sz=)w\d+/, '$1w0')] = 1; } return; }
    if (Array.isArray(n)) { for (var i = 0; i < n.length; i++) walk(n[i]); return; }
    if (typeof n === 'object') Object.keys(n).forEach(function (k) { walk(n[k]); });
  }
  av2_baseMenus_().forEach(function (m) { if (m.img) set[String(m.img).trim()] = 1; });
  walk(av2_readCfg_());
  return set;
}

/** urls = อาร์เรย์ URL (ครั้งละไม่เกิน 4) → คืนอ็อบเจ็กต์ { url: 'data:image/...;base64,...' } เฉพาะรูปที่ดึงสำเร็จ */
function av2_imgData(urls) {
  if (!Array.isArray(urls)) urls = [urls];
  urls = urls.slice(0, 4).map(function (u) { return String(u || '').trim(); })
    .filter(function (u) { return /^https:\/\//i.test(u) && u.length < 2000; });
  var out = {};
  if (!urls.length) return out;
  var allowed = av2_imgAllowed_();
  urls.forEach(function (u) {
    if (!allowed[u] && !allowed[u.replace(/([?&]sz=)w\d+/, '$1w0')]) return;
    try {
      var blob = null;
      try {
        var res = UrlFetchApp.fetch(u, { muteHttpExceptions: true, followRedirects: true });
        if (res.getResponseCode() === 200) blob = res.getBlob();
      } catch (e) {}
      if (!blob || !/^image\//.test(blob.getContentType() || '')) {   // ลิงก์ Drive ที่ไม่ได้แชร์สาธารณะ → อ่านด้วยสิทธิ์เจ้าของสคริปต์
        var m = /(?:[?&]id=|\/d\/)([\w-]{20,})/.exec(u);
        blob = m ? DriveApp.getFileById(m[1]).getBlob() : null;
      }
      if (!blob || !/^image\//.test(blob.getContentType() || '')) return;
      var bytes = blob.getBytes();
      if (bytes.length > 4500000) return;                              // ข้ามรูปใหญ่เกิน ~4.5 MB
      out[u] = 'data:' + blob.getContentType() + ';base64,' + Utilities.base64Encode(bytes);
    } catch (e) {}
  });
  return out;
}