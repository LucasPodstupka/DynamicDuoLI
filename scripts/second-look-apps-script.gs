/**
 * Google Apps Script for the /second-look page (Dynamic Duo LI).
 *
 * Setup (about 2 minutes, in the Google Sheet Nick owns):
 *   1. Extensions > Apps Script. Paste this whole file in place of Code.gs. Save.
 *   2. Run setup() once from the editor and approve the permissions. It creates the tabs
 *      CODES, OPENS, SUBMISSIONS and SUMMARY with headers (existing tabs are left alone).
 *   3. Optional: Project Settings > Script properties:
 *        SECRET        any long random string (then set the same value in Vercel as
 *                      SECOND_LOOK_SHEET_SECRET). Requests without it are refused.
 *        NOTIFY_EMAIL  an address to email the first time each code is opened.
 *   4. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
 *      Copy the /exec URL into Vercel as SECOND_LOOK_SHEET_WEBHOOK_URL and redeploy.
 *
 * CODES tab columns: code | address | first_name | town | created
 *   Codes are 4 characters from 23456789ABCDEFGHJKMNPQRSTUVWXYZ (no 0, O, 1, I, L).
 *
 * The website never sends IP addresses, and only looks up one code at a time.
 */

var TABS = {
  CODES: ['code', 'address', 'first_name', 'town', 'created'],
  OPENS: ['code', 'timestamp', 'event', 'user_agent_class', 'bot', 'time (sortable)'],
  SUBMISSIONS: ['timestamp', 'code', 'address', 'name', 'phone', 'best_time', 'notes', 'bot', 'checked'],
  SUMMARY: ['code', 'address', 'first opened', 'last opened', 'total opens', 'tapped call', 'submitted form']
};

function setup() {
  var ss = SpreadsheetApp.getActive();
  ss.setSpreadsheetTimeZone('America/New_York');
  Object.keys(TABS).forEach(function (name) {
    var sh = ss.getSheetByName(name) || ss.insertSheet(name);
    if (sh.getLastRow() === 0) sh.appendRow(TABS[name]);
    sh.setFrozenRows(1);
  });
  writeSummaryFormulas_();
}

// One row per code, computed live from CODES and OPENS (bot rows excluded).
function writeSummaryFormulas_() {
  var sh = SpreadsheetApp.getActive().getSheetByName('SUMMARY');
  sh.getRange('A1:G1').setValues([TABS.SUMMARY]);
  sh.getRange('A2').setFormula('=FILTER(CODES!A2:A, CODES!A2:A<>"")');
  sh.getRange('B2').setFormula('=ARRAYFORMULA(IF(A2:A="",,IFERROR(VLOOKUP(A2:A, CODES!A:B, 2, FALSE))))');
  sh.getRange('C2').setFormula('=ARRAYFORMULA(IF(A2:A="",,IFERROR(1/(1/MINIFS(OPENS!F:F, OPENS!A:A, A2:A, OPENS!C:C, "open", OPENS!E:E, FALSE)))))');
  sh.getRange('D2').setFormula('=ARRAYFORMULA(IF(A2:A="",,IFERROR(1/(1/MAXIFS(OPENS!F:F, OPENS!A:A, A2:A, OPENS!C:C, "open", OPENS!E:E, FALSE)))))');
  sh.getRange('E2').setFormula('=ARRAYFORMULA(IF(A2:A="",,COUNTIFS(OPENS!A:A, A2:A, OPENS!C:C, "open", OPENS!E:E, FALSE)))');
  sh.getRange('F2').setFormula('=ARRAYFORMULA(IF(A2:A="",,IF(COUNTIFS(OPENS!A:A, A2:A, OPENS!C:C, "call_tap", OPENS!E:E, FALSE)>0, "yes", "")))');
  sh.getRange('G2').setFormula('=ARRAYFORMULA(IF(A2:A="",,IF(COUNTIFS(OPENS!A:A, A2:A, OPENS!C:C, "form_submitted")>0, "yes", "")))');
  sh.getRange('C2:D').setNumberFormat('yyyy-mm-dd h:mm am/pm');
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function authorized_(key) {
  var secret = PropertiesService.getScriptProperties().getProperty('SECRET');
  return !secret || key === secret;
}

function normCode_(c) {
  c = String(c || '').trim().toUpperCase();
  return /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{4}$/.test(c) ? c : '';
}

// GET ?action=lookup&code=K7Q2[&key=SECRET]  ->  {found, address, first_name, town}
function doGet(e) {
  var p = (e && e.parameter) || {};
  if (!authorized_(p.key)) return json_({ found: false });
  var code = normCode_(p.code);
  if (p.action !== 'lookup' || !code) return json_({ found: false });
  var sh = SpreadsheetApp.getActive().getSheetByName('CODES');
  if (!sh || sh.getLastRow() < 2) return json_({ found: false });
  var rows = sh.getRange(2, 1, sh.getLastRow() - 1, 4).getDisplayValues();
  for (var i = 0; i < rows.length; i++) {
    if (normCode_(rows[i][0]) === code && rows[i][1]) {
      return json_({ found: true, address: rows[i][1], first_name: rows[i][2] || '', town: rows[i][3] || '' });
    }
  }
  return json_({ found: false });
}

// POST body (JSON):
//   {type:"event", event, code, timestamp, user_agent_class, bot}  -> OPENS
//   {type:"submission", timestamp, code, address, name, phone, best_time, notes, bot} -> SUBMISSIONS
function doPost(e) {
  var body = {};
  try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { return json_({ ok: false }); }
  if (!authorized_(body.key)) return json_({ ok: false });
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = SpreadsheetApp.getActive();
    if (body.type === 'event') {
      var opens = ss.getSheetByName('OPENS');
      var code = normCode_(body.code);
      var bot = body.bot === true;
      var firstOpen = body.event === 'open' && code && !bot && !hasRealOpen_(opens, code);
      var when = body.timestamp ? new Date(body.timestamp) : new Date();
      if (isNaN(when.getTime())) when = new Date();
      opens.appendRow([code, body.timestamp || '', String(body.event || ''), body.user_agent_class || '', bot, when]);
      if (firstOpen) notifyFirstOpen_(code, body.timestamp);
    } else if (body.type === 'submission') {
      ss.getSheetByName('SUBMISSIONS').appendRow([
        body.timestamp || '', normCode_(body.code), body.address || '', body.name || '',
        body.phone || '', body.best_time || '', body.notes || '', body.bot === true, body.checked || ''
      ]);
    }
  } finally {
    lock.releaseLock();
  }
  return json_({ ok: true });
}

function hasRealOpen_(sh, code) {
  if (sh.getLastRow() < 2) return false;
  var rows = sh.getRange(2, 1, sh.getLastRow() - 1, 5).getValues();
  for (var i = 0; i < rows.length; i++) {
    if (rows[i][0] === code && rows[i][2] === 'open' && rows[i][4] !== true) return true;
  }
  return false;
}

// Optional: email NOTIFY_EMAIL the first time a code is opened (not counting link-preview bots).
function notifyFirstOpen_(code, ts) {
  var to = PropertiesService.getScriptProperties().getProperty('NOTIFY_EMAIL');
  if (!to) return;
  var row = null;
  var codes = SpreadsheetApp.getActive().getSheetByName('CODES');
  if (codes && codes.getLastRow() > 1) {
    var rows = codes.getRange(2, 1, codes.getLastRow() - 1, 3).getDisplayValues();
    for (var i = 0; i < rows.length; i++) if (normCode_(rows[i][0]) === code) { row = rows[i]; break; }
  }
  var who = row ? (row[1] + (row[2] ? ' (' + row[2] + ')' : '')) : 'unknown code';
  MailApp.sendEmail(to, 'Second Look opened: ' + code, 'Code ' + code + ' (' + who + ') opened the /second-look page for the first time at ' + (ts || new Date()) + '.');
}
