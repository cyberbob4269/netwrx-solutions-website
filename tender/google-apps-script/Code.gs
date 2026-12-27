/**
 * Netwrx Solutions — tender starter pack signup (Google Apps Script).
 * Bound to a Google Sheet; deploy as web app (execute as: Me, access: Anyone).
 * No secrets in this file — configure SITE_ORIGIN and limits below after copy-paste.
 */

var SITE_ORIGIN = 'https://www.netwrxsolutions.com';
var LOCAL_ORIGINS = ['http://localhost:8080', 'http://127.0.0.1:8080'];
var MAX_EMAIL_LEN = 254;
var MAX_NAME_LEN = 80;
var MAX_SECTOR_LEN = 120;
var DAILY_SEND_CAP = 80;
var PER_EMAIL_COOLDOWN_HOURS = 24;
var SHEET_NAME = 'Signups';

var EMAIL_SUBJECT = 'Your free tender starter pack — Netwrx Solutions';
var PROMPT_URL = 'https://www.netwrxsolutions.com/tender/prompt-plain.txt';
var GUIDE_URL = 'https://www.netwrxsolutions.com/tender/guide.html';
var COACH_URL = 'https://www.netwrxsolutions.com/tender/';
var FROM_NAME = 'Netwrx Solutions';

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.action === 'unsubscribe' && p.token) {
    return handleUnsubscribe_(String(p.token).trim());
  }
  return HtmlService.createHtmlOutput('<p>Tender signup service.</p>');
}

function doPost(e) {
  var params = (e && e.parameter) || {};
  var origin = String(params.origin || '').trim();
  if (!isAllowedOrigin_(origin)) {
    return postMessageHtml_(origin, false, 'Request not accepted.');
  }

  if (params.company_url && String(params.company_url).trim()) {
    return postMessageHtml_(origin, true, 'Thank you.');
  }

  var email = normalizeEmail_(params.email);
  if (!email) {
    return postMessageHtml_(origin, false, 'Enter a valid email address.');
  }

  var firstName = sanitizeName_(params.first_name);
  var sector = sanitizeSector_(params.sector);
  var marketing = String(params.marketing_consent || '').toLowerCase() === 'yes';
  var consentWording = String(params.consent_wording || '').slice(0, 500);

  if (!checkDailyCap_()) {
    return postMessageHtml_(origin, false, 'We have reached today\'s signup limit. Try again tomorrow or email scott@netwrxsolutions.com.');
  }

  if (recentlySent_(email)) {
    return postMessageHtml_(origin, false, 'We already sent a starter pack to this address recently. Check your inbox or try again tomorrow.');
  }

  var token = Utilities.getUuid();
  var row = [
    new Date(),
    safeCell_(email),
    safeCell_(firstName),
    safeCell_(sector),
    marketing ? 'yes' : 'no',
    safeCell_(consentWording),
    token,
    'no'
  ];

  try {
    appendRow_(row);
    sendStarterPackEmail_(email, firstName, token, marketing);
    incrementDailyCount_();
  } catch (err) {
    Logger.log(err);
    return postMessageHtml_(origin, false, 'Could not send email. Try again later or contact scott@netwrxsolutions.com.');
  }

  return postMessageHtml_(origin, true, 'Check your inbox for the starter pack (and your spam folder just in case).');
}

function handleUnsubscribe_(token) {
  if (!token || token.length < 20 || token.length > 80) {
    return HtmlService.createHtmlOutput('<p>Invalid link.</p>');
  }
  var sheet = getSheet_();
  var data = sheet.getDataRange().getValues();
  var found = false;
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][6]) === token) {
      sheet.getRange(i + 1, 8).setValue('yes');
      sheet.getRange(i + 1, 9).setValue(new Date());
      found = true;
      break;
    }
  }
  var msg = found
    ? '<p>You are unsubscribed from tender tips and updates from Netwrx Solutions.</p><p>You can still use the free guide at <a href="' +
      GUIDE_URL +
      '">' +
      GUIDE_URL +
      '</a>.</p>'
  : '<p>This unsubscribe link is not valid or was already used.</p>';
  return HtmlService.createHtmlOutput(msg).setTitle('Unsubscribe');
}

function sendStarterPackEmail_(email, firstName, token, marketing) {
  var unsubUrl = ScriptApp.getService().getUrl() + '?action=unsubscribe&token=' + encodeURIComponent(token);
  var greeting = firstName ? 'Hi ' + firstName + ',' : 'Hello,';

  var body =
    greeting +
    '\n\nHere is your free tender starter pack from Netwrx Solutions.\n\n' +
    '1) AI tender coach (copy into ChatGPT, Gemini, Claude or Grok):\n' +
    PROMPT_URL +
    '\n\n' +
    '2) Step-by-step bidding guide (read or print):\n' +
    GUIDE_URL +
    '\n\n' +
    '3) Workshop page:\n' +
    COACH_URL +
    '\n\n' +
    'Do not paste confidential tender documents into public AI tools.\n\n' +
    (marketing
      ? 'You asked to receive occasional tender tips and updates. '
      : 'You did not sign up for marketing emails. ') +
    'To unsubscribe from future tips and updates:\n' +
    unsubUrl +
    '\n\n' +
    'Questions? Reply to this email or write to scott@netwrxsolutions.com.\n\n' +
    'NETWRXSOLUTIONS LIMITED\n';

  GmailApp.sendEmail(email, EMAIL_SUBJECT, body, {
    name: FROM_NAME,
    from: Session.getActiveUser().getEmail()
  });
}

function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.appendRow([
      'Timestamp',
      'Email',
      'First name',
      'Sector',
      'Marketing consent',
      'Consent wording',
      'Unsubscribe token',
      'Unsubscribed',
      'Unsubscribed at'
    ]);
  }
  return sheet;
}

function appendRow_(row) {
  getSheet_().appendRow(row);
}

function safeCell_(value) {
  var s = value == null ? '' : String(value);
  if (/^[=+\-@]/.test(s)) {
    return "'" + s;
  }
  return s;
}

function normalizeEmail_(raw) {
  var e = String(raw || '')
    .trim()
    .toLowerCase();
  if (!e || e.length > MAX_EMAIL_LEN) return '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return '';
  return e;
}

function sanitizeName_(raw) {
  var s = String(raw || '')
    .replace(/[\r\n<>]/g, ' ')
    .trim();
  if (s.length > MAX_NAME_LEN) s = s.slice(0, MAX_NAME_LEN);
  return s;
}

function sanitizeSector_(raw) {
  var allowed = [
    '',
    'Construction and trades',
    'Professional services',
    'IT and digital',
    'Health and social care',
    'Catering and hospitality',
    'Creative and marketing',
    'Other',
    'Prefer not to say'
  ];
  var s = String(raw || '').trim();
  if (allowed.indexOf(s) === -1) s = 'Other';
  return s.slice(0, MAX_SECTOR_LEN);
}

function isAllowedOrigin_(origin) {
  if (!origin) return false;
  if (origin === SITE_ORIGIN) return true;
  return LOCAL_ORIGINS.indexOf(origin) !== -1;
}

function postMessageHtml_(origin, ok, message) {
  var target = origin && isAllowedOrigin_(origin) ? origin : SITE_ORIGIN;
  var payload = JSON.stringify({ type: 'tender-signup', ok: ok, message: message });
  var html =
    '<!DOCTYPE html><html><body><script>' +
    'try{parent.postMessage(' +
    payload +
    ',"' +
    target +
    '");}catch(e){}' +
    '</script></body></html>';
  return HtmlService.createHtmlOutput(html).setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function checkDailyCap_() {
  var props = PropertiesService.getScriptProperties();
  var today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  var storedDate = props.getProperty('send_date') || '';
  var count = parseInt(props.getProperty('send_count') || '0', 10);
  if (storedDate !== today) {
    props.setProperty('send_date', today);
    props.setProperty('send_count', '0');
    count = 0;
  }
  return count < DAILY_SEND_CAP;
}

function incrementDailyCount_() {
  var props = PropertiesService.getScriptProperties();
  var count = parseInt(props.getProperty('send_count') || '0', 10) + 1;
  props.setProperty('send_count', String(count));
}

function recentlySent_(email) {
  var sheet = getSheet_();
  var data = sheet.getDataRange().getValues();
  var cutoff = new Date().getTime() - PER_EMAIL_COOLDOWN_HOURS * 60 * 60 * 1000;
  for (var i = data.length - 1; i >= 1; i--) {
    if (String(data[i][1]).toLowerCase() === email) {
      var ts = data[i][0];
      if (ts instanceof Date && ts.getTime() > cutoff) {
        return true;
      }
    }
  }
  return false;
}