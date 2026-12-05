/**
 * theTechMentor — website backend (Google Apps Script web app)
 *
 * 1. Leads & sales: every form on youronementor.com POSTs here; rows go to the
 *    "Leads" / "Sales" tabs of the leads sheet and an alert email is sent.
 * 2. Admin login for youronementor.com/admin: set / reset password with a
 *    6-digit code emailed ONLY to OWNER_EMAIL, password login, 12-hour sessions.
 * 3. Dashboard data: Google Analytics 4 reports (via the Analytics Data API
 *    advanced service, using the owner's own Google access) + recent leads.
 *
 * Deploy: Deploy → New deployment → Web app → Execute as: Me, Who has access: Anyone.
 * Settings live in Project Settings → Script properties (optional overrides):
 *   OWNER_EMAIL, NOTIFY_EMAIL, SHEET_ID, GA4_PROPERTY_ID
 */

var DEFAULTS = {
  OWNER_EMAIL: "",            // where login codes go (set in Script properties)
  NOTIFY_EMAIL: "",           // where lead alerts go (defaults to OWNER_EMAIL)
  SHEET_ID: "",               // leads spreadsheet id (blank = the sheet this script is bound to)
  GA4_PROPERTY_ID: "",        // numeric GA4 property id
};

var COLUMNS = [
  "received_at", "type", "name", "email", "phone", "role", "timeline", "budget",
  "status", "program", "amount", "payment_id",
  "utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "fbclid", "page"
];

var SESSION_HOURS = 12;
var CODE_MINUTES = 10;

/* ---------------- helpers ---------------- */
function props() { return PropertiesService.getScriptProperties(); }
function cfg(key) { return props().getProperty(key) || DEFAULTS[key] || ""; }
function json(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }
function sheet() {
  var id = cfg("SHEET_ID");
  return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
}
function sha(text) {
  var out = text;
  for (var i = 0; i < 500; i++) {
    out = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, out, Utilities.Charset.UTF_8));
  }
  return out;
}
function now() { return Date.now(); }
function countRecent(key, windowMs) {
  var p = props(), list = JSON.parse(p.getProperty(key) || "[]"), t = now();
  list = list.filter(function (x) { return t - x < windowMs; });
  return { list: list, save: function () { list.push(t); p.setProperty(key, JSON.stringify(list)); } };
}

function doGet() { return json({ ok: true, service: "theTechMentor backend" }); }

function doPost(e) {
  var data = {};
  try { data = JSON.parse(e.postData.contents); } catch (err) { return json({ ok: false, error: "bad request" }); }
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    switch (data.action) {
      case "auth_status": return json({ ok: true, hasPassword: !!props().getProperty("PW_HASH"), email: maskEmail(cfg("OWNER_EMAIL")) });
      case "send_code": return json(sendCode(data));
      case "set_password": return json(setPassword(data));
      case "login": return json(login(data));
      case "logout": props().deleteProperty("SESS_" + String(data.token || "")); return json({ ok: true });
      case "data": return json(dashboardData(data));
      default: return saveLead(data);
    }
  } finally {
    try { lock.releaseLock(); } catch (e2) {}
  }
}

function maskEmail(email) {
  if (!email) return "";
  var parts = email.split("@");
  return parts[0].slice(0, 3) + "•••@" + parts[1];
}

/* ---------------- leads & sales ---------------- */
function saveLead(data) {
  if (data.company_website) return json({ ok: true }); // spam trap
  var type = data.type === "sale" ? "sale" : "lead";
  var sh = sheet().getSheetByName(type === "sale" ? "Sales" : "Leads") || sheet().insertSheet(type === "sale" ? "Sales" : "Leads");
  if (sh.getLastRow() === 0) { sh.appendRow(COLUMNS); sh.setFrozenRows(1); }
  data.received_at = new Date();
  data.type = type;
  sh.appendRow(COLUMNS.map(function (c) {
    var v = data[c] === undefined ? "" : data[c];
    if (typeof v === "string" && /^[=+\-@]/.test(v)) v = "'" + v; // no formula injection
    return v;
  }));
  var to = cfg("NOTIFY_EMAIL") || cfg("OWNER_EMAIL");
  if (to) {
    var subject = type === "sale"
      ? "💰 New payment: ₹" + (data.amount || "?") + " — " + (data.program || "") + " — " + (data.name || "")
      : "New lead: " + (data.name || data.email || "") + " (" + (data.phone || "") + ") — " + (data.program || "");
    var lines = COLUMNS.filter(function (c) { return data[c]; }).map(function (c) { return c + ": " + data[c]; });
    if (data.phone) {
      var digits = String(data.phone).replace(/\D/g, "");
      if (digits.length === 10) digits = "91" + digits;
      lines.push("", "WhatsApp them: https://wa.me/" + digits);
    }
    MailApp.sendEmail(to, subject, lines.join("\n"));
  }
  return json({ ok: true });
}

/* ---------------- admin auth ---------------- */
function sendCode(data) {
  var owner = cfg("OWNER_EMAIL");
  if (!owner) return { ok: false, error: "Owner email is not set in the script." };
  var rate = countRecent("CODE_SENDS", 60 * 60 * 1000);
  if (rate.list.length >= 5) return { ok: false, error: "Too many codes requested. Try again in an hour." };
  var purpose = data.purpose === "reset" ? "reset" : "set";
  var code = String(Math.floor(100000 + Math.random() * 900000));
  props().setProperty("CODE", JSON.stringify({ h: sha("code:" + code), exp: now() + CODE_MINUTES * 60000, tries: 0 }));
  rate.save();
  MailApp.sendEmail(owner, "theTechMentor admin: your verification code " + code,
    "Your verification code to " + (purpose === "reset" ? "reset" : "set") + " the youronementor.com admin password is:\n\n" +
    code + "\n\nIt expires in " + CODE_MINUTES + " minutes. If you didn't ask for this, ignore this email — your password stays the same.");
  return { ok: true, sentTo: maskEmail(owner) };
}

function setPassword(data) {
  var rec = JSON.parse(props().getProperty("CODE") || "null");
  if (!rec || now() > rec.exp) return { ok: false, error: "The code has expired. Request a new one." };
  if (rec.tries >= 5) { props().deleteProperty("CODE"); return { ok: false, error: "Too many wrong codes. Request a new one." }; }
  if (sha("code:" + String(data.code || "").trim()) !== rec.h) {
    rec.tries++; props().setProperty("CODE", JSON.stringify(rec));
    return { ok: false, error: "That code is not correct." };
  }
  var pw = String(data.password || "");
  if (pw.length < 8) return { ok: false, error: "Use at least 8 characters." };
  var salt = Utilities.getUuid();
  props().setProperty("PW_SALT", salt);
  props().setProperty("PW_HASH", sha(salt + ":" + pw));
  props().deleteProperty("CODE");
  clearSessions();
  return newSession();
}

function login(data) {
  var lockUntil = Number(props().getProperty("LOCK_UNTIL") || 0);
  if (now() < lockUntil) return { ok: false, error: "Too many attempts. Try again in 15 minutes or reset your password." };
  var hash = props().getProperty("PW_HASH");
  if (!hash) return { ok: false, error: "No password set yet.", needsSetup: true };
  if (sha(props().getProperty("PW_SALT") + ":" + String(data.password || "")) !== hash) {
    var fails = countRecent("LOGIN_FAILS", 15 * 60 * 1000);
    fails.save();
    if (fails.list.length + 1 >= 8) props().setProperty("LOCK_UNTIL", String(now() + 15 * 60000));
    return { ok: false, error: "Wrong password." };
  }
  props().deleteProperty("LOGIN_FAILS");
  return newSession();
}

function newSession() {
  var token = Utilities.getUuid() + Utilities.getUuid().replace(/-/g, "");
  props().setProperty("SESS_" + token, String(now() + SESSION_HOURS * 3600000));
  return { ok: true, token: token, expiresInHours: SESSION_HOURS };
}

function validSession(token) {
  if (!token) return false;
  var exp = Number(props().getProperty("SESS_" + token) || 0);
  if (exp && now() < exp) return true;
  if (exp) props().deleteProperty("SESS_" + token);
  return false;
}

function clearSessions() {
  var all = props().getProperties();
  Object.keys(all).forEach(function (k) { if (k.indexOf("SESS_") === 0) props().deleteProperty(k); });
}

/* ---------------- dashboard data ---------------- */
function dashboardData(data) {
  if (!validSession(data.token)) return { ok: false, error: "Session expired. Please log in again.", auth: false };
  var days = Math.max(7, Math.min(90, Number(data.days) || 28));
  var out = { ok: true, days: days, generatedAt: new Date().toISOString() };
  try { out.ga = gaReports(days); } catch (err) { out.gaError = String(err && err.message || err); }
  try { out.leads = leadSummary(days); } catch (err) { out.leadsError = String(err && err.message || err); }
  return out;
}

function runReport(body) {
  var id = cfg("GA4_PROPERTY_ID");
  if (!id) throw new Error("GA4 property id is not set in the script.");
  var res = AnalyticsData.Properties.runReport(body, "properties/" + id);
  return (res.rows || []).map(function (r) {
    return {
      d: (r.dimensionValues || []).map(function (v) { return v.value; }),
      m: (r.metricValues || []).map(function (v) { return Number(v.value); }),
    };
  });
}

function gaReports(days) {
  var cur = { startDate: (days - 1) + "daysAgo", endDate: "today" };
  var prev = { startDate: (days * 2 - 1) + "daysAgo", endDate: days + "daysAgo" };
  var M = function (names) { return names.map(function (n) { return { name: n }; }); };
  var totals = runReport({ dateRanges: [cur, prev], metrics: M(["activeUsers", "newUsers", "sessions", "screenPageViews", "engagementRate", "averageSessionDuration"]) });
  var pick = function (range) { var r = totals.filter(function (x) { return x.d[0] === range; })[0]; return r ? r.m : [0, 0, 0, 0, 0, 0]; };
  var daily = runReport({ dateRanges: [cur], dimensions: [{ name: "date" }], metrics: M(["activeUsers", "sessions", "screenPageViews"]), orderBys: [{ dimension: { dimensionName: "date" } }], limit: 100 });
  var sources = runReport({ dateRanges: [cur], dimensions: [{ name: "sessionSourceMedium" }], metrics: M(["sessions", "activeUsers"]), orderBys: [{ metric: { metricName: "sessions" }, desc: true }], limit: 12 });
  var pages = runReport({ dateRanges: [cur], dimensions: [{ name: "pagePath" }], metrics: M(["screenPageViews", "activeUsers"]), orderBys: [{ metric: { metricName: "screenPageViews" }, desc: true }], limit: 25 });
  var events = runReport({ dateRanges: [cur, prev], dimensions: [{ name: "eventName" }], metrics: M(["eventCount", "totalUsers"]),
    dimensionFilter: { filter: { fieldName: "eventName", inListFilter: { values: ["lead", "whatsapp_batch_click", "free_document_open", "batch_page_view", "product_page_view", "share_click", "begin_checkout", "purchase", "contact"] } } } });
  var devices = runReport({ dateRanges: [cur], dimensions: [{ name: "deviceCategory" }], metrics: M(["activeUsers"]) });
  var cities = runReport({ dateRanges: [cur], dimensions: [{ name: "city" }], metrics: M(["activeUsers"]), orderBys: [{ metric: { metricName: "activeUsers" }, desc: true }], limit: 10 });
  var ev = {};
  events.forEach(function (r) { var k = r.d[0], range = r.d[1]; ev[k] = ev[k] || { count: 0, users: 0, prev: 0 }; if (range === "date_range_0") { ev[k].count = r.m[0]; ev[k].users = r.m[1]; } else ev[k].prev = r.m[0]; });
  return {
    totals: { users: pick("date_range_0")[0], newUsers: pick("date_range_0")[1], sessions: pick("date_range_0")[2], views: pick("date_range_0")[3], engagement: pick("date_range_0")[4], avgSession: pick("date_range_0")[5] },
    prev: { users: pick("date_range_1")[0], sessions: pick("date_range_1")[2], views: pick("date_range_1")[3] },
    daily: daily.map(function (r) { return { date: r.d[0], users: r.m[0], sessions: r.m[1], views: r.m[2] }; }),
    sources: sources.map(function (r) { return { name: r.d[0], sessions: r.m[0], users: r.m[1] }; }),
    pages: pages.map(function (r) { return { path: r.d[0], views: r.m[0], users: r.m[1] }; }),
    events: ev,
    devices: devices.map(function (r) { return { name: r.d[0], users: r.m[0] }; }),
    cities: cities.map(function (r) { return { name: r.d[0], users: r.m[0] }; }),
  };
}

function leadSummary(days) {
  var out = { total: 0, inRange: 0, recent: [], sales: 0, revenue: 0 };
  var since = now() - days * 86400000;
  var sh = sheet().getSheetByName("Leads");
  if (sh && sh.getLastRow() > 1) {
    var rows = sh.getRange(2, 1, sh.getLastRow() - 1, COLUMNS.length).getValues();
    out.total = rows.length;
    rows.forEach(function (r) { var t = new Date(r[0]).getTime(); if (t >= since) out.inRange++; });
    out.recent = rows.slice(-50).reverse().map(function (r) {
      return { at: new Date(r[0]).toISOString(), name: r[2], email: r[3], phone: r[4], status: r[8], program: r[9], source: r[12] };
    });
  }
  var ss = sheet().getSheetByName("Sales");
  if (ss && ss.getLastRow() > 1) {
    ss.getRange(2, 1, ss.getLastRow() - 1, COLUMNS.length).getValues().forEach(function (r) {
      if (new Date(r[0]).getTime() >= since) { out.sales++; out.revenue += Number(r[10]) || 0; }
    });
  }
  return out;
}
