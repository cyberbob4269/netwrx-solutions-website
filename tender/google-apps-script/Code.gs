/**
 * Netwrx Solutions — tender starter pack signup (Google Apps Script).
 * Deploy as web app: Execute as Me, Who has access: Anyone.
 */

var SITE_ORIGINS = [
  'https://www.netwrxsolutions.com',
  'https://netwrxsolutions.com',
  'http://localhost:8080',
  'http://127.0.0.1:8080'
];
var MAX_EMAIL_LEN = 254;
var MAX_NAME_GREETING_LEN = 40;
var MAX_NAME_STORE_LEN = 80;
var MAX_SECTOR_LEN = 120;
var DAILY_SEND_CAP = 300;
var PER_EMAIL_COOLDOWN_HOURS = 24;
var SHEET_NAME = 'Signups';
var LOCK_WAIT_MS = 25000;

var MARKETING_CONSENT_WORDING =
  'I agree to receive occasional tender tips and updates by email from Netwrx Solutions. I can unsubscribe at any time.';

var EMAIL_SUBJECT = 'Your free tender starter pack — Netwrx Solutions';
var PROMPT_URL = 'https://www.netwrxsolutions.com/tender/prompt-plain.txt';
var GUIDE_URL = 'https://www.netwrxsolutions.com/tender/guide.html';
var COACH_URL = 'https://www.netwrxsolutions.com/tender/';
var FROM_NAME = 'Netwrx Solutions';

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.action === 'unsubscribe' && p.token) {
    return handleUnsubscribePage_(String(p.token).trim(), p.confirm === '1');
  }
  return HtmlService.createHtmlOutput('<p>Tender signup service.</p>');
}

function doPost(e) {
  var params = parseRequest_(e);
  var origin = String(params.origin || '').trim();

  if (!isAllowedOrigin_(origin)) {
    return jsonResponse_({ ok: false, message: 'Request not accepted.' });
  }

  if (params.company_url && String(params.company_url).trim()) {
    return jsonResponse_({ ok: true, message: 'Thank you.' });
  }

  var email = normalizeEmail_(params.email);
  if (!email) {
    return jsonResponse_({ ok: false, message: 'Enter a valid email address.' });
  }

  var firstNameStored = storeFirstName_(params.first_name);
  var firstNameGreeting = greetingFirstName_(firstNameStored);
  var sector = sanitizeSector_(params.sector);
  var marketing = String(params.marketing_consent || '').toLowerCase() === 'yes';
  var consentWording = marketing ? MARKETING_CONSENT_WORDING : '';

  var lock = LockService.getScriptLock();
  var acquired = false;
  try {
    acquired = lock.tryLock(LOCK_WAIT_MS);
    if (!acquired) {
      return jsonResponse_({ ok: false, message: 'Please try again in a moment.' });
    }

    if (!checkSendAllowed_()) {
      return jsonResponse_({
        ok: false,
        message: "We have reached today's signup limit. Try again tomorrow or email scott@netwrxsolutions.com."
      });
    }

    if (recentlySent_(email)) {
      return jsonResponse_({
        ok: false,
        message: 'We already sent a starter pack to this address recently. Check your inbox or try again tomorrow.'
      });
    }

    var token = Utilities.getUuid();
    sendStarterPackEmail_(email, firstNameGreeting, token, marketing);

    var row = [
      new Date(),
      safeCell_(email),
      safeCell_(firstNameStored),
      safeCell_(sector),
      marketing ? 'yes' : 'no',
      safeCell_(consentWording),
      token,
      'no',
      ''
    ];
    appendRow_(row);
    incrementDailyCount_();

    return jsonResponse_({
      ok: true,
      message: 'Check your inbox for the starter pack (and your spam folder just in case).'
    });
  } catch (err) {
    Logger.log(err);
    return jsonResponse_({
      ok: false,
      message: 'Could not send email. Try again later or contact scott@netwrxsolutions.com.'
    });
  } finally {
    if (acquired) {
      try {
        SpreadsheetApp.flush();
      } catch (flushErr) {
        Logger.log(flushErr);
      }
      lock.releaseLock();
    }
  }
}

function parseRequest_(e) {
  if (e && e.postData && e.postData.contents) {
    try {
      var ct = String(e.postData.type || '').toLowerCase();
      if (ct.indexOf('application/json') !== -1 || ct.indexOf('text/plain') !== -1) {
        return JSON.parse(e.postData.contents);
      }
    } catch (ignored) {}
  }
  return (e && e.parameter) || {};
}

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function handleUnsubscribePage_(token, confirmed) {
  if (!token || token.length < 20 || token.length > 80) {
    return pageHtml_('<p>Invalid link.</p>', 'Unsubscribe');
  }

  var email = emailForToken_(token);
  if (!email) {
    return pageHtml_('<p>This unsubscribe link is not valid.</p>', 'Unsubscribe');
  }

  if (!confirmed) {
    var confirmUrl =
      ScriptApp.getService().getUrl() +
      '?action=unsubscribe&token=' +
      encodeURIComponent(token) +
      '&confirm=1';
    var body =
      '<p>Unsubscribe <strong>' +
      escapeHtml_(email) +
      '</strong> from occasional tender tips and updates from Netwrx Solutions?</p>' +
      '<p><a class="btn" href="' +
      escapeHtml_(confirmUrl) +
      '" target="_top">Yes, unsubscribe</a></p>' +
      '<p class="muted">You will still be able to use the free guide on our website.</p>';
    return pageHtml_(body, 'Confirm unsubscribe');
  }

  markAllUnsubscribedForEmail_(email);
  var body =
    '<p>You are unsubscribed from tender tips and updates from Netwrx Solutions.</p>' +
    '<p>You can still use the free guide at <a href="' +
    escapeHtml_(GUIDE_URL) +
    '" target="_top">' +
    escapeHtml_(GUIDE_URL) +
    '</a>.</p>';
  return pageHtml_(body, 'Unsubscribed');
}

function emailForToken_(token) {
  var data = getSheet_().getDataRange().getValues();
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][6]) === token) {
      return String(data[i][1]).toLowerCase();
    }
  }
  return '';
}

function markAllUnsubscribedForEmail_(email) {
  var sheet = getSheet_();
  var data = sheet.getDataRange().getValues();
  var now = new Date();
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][1]).toLowerCase() === email) {
      sheet.getRange(i + 1, 8).setValue('yes');
      sheet.getRange(i + 1, 9).setValue(now);
    }
  }
}

function pageHtml_(bodyInner, title) {
  var html =
    '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>' +
    escapeHtml_(title) +
    '</title>' +
    '<style>body{font-family:system-ui,sans-serif;max-width:32rem;margin:2rem auto;padding:0 1rem;line-height:1.5}' +
    'a{color:#0366d6}a.btn{display:inline-block;padding:.6rem 1.2rem;background:#111;color:#fff;text-decoration:none;border-radius:8px}' +
    '.muted{color:#555;font-size:.95rem}</style></head><body>' +
    bodyInner +
    '</body></html>';
  return HtmlService.createHtmlOutput(html).setTitle(title);
}

function escapeHtml_(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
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
    'To unsubscribe from future tips and updates, open this link in your browser and confirm:\n' +
    unsubUrl +
    '\n\n' +
    'Questions? Reply to this email or write to scott@netwrxsolutions.com.\n\n' +
    'NETWRXSOLUTIONS LIMITED\n';

  GmailApp.sendEmail(email, EMAIL_SUBJECT, body, {
    name: FROM_NAME,
    replyTo: 'scott@netwrxsolutions.com'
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
  if (e.indexOf(',') !== -1 || e.indexOf(';') !== -1 || e.indexOf(' ') !== -1) return '';
  if ((e.match(/@/g) || []).length !== 1) return '';
  if (!/^[a-z0-9._%+'-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(e)) return '';
  return e;
}

function storeFirstName_(raw) {
  var s = String(raw || '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim();
  if (s.length > MAX_NAME_STORE_LEN) {
    s = s.slice(0, MAX_NAME_STORE_LEN);
  }
  return s;
}

function greetingFirstName_(stored) {
  var s = String(stored || '')
    .trim()
    .replace(/\s+/g, ' ');
  if (!s || s.length > MAX_NAME_GREETING_LEN) {
    return '';
  }
  if (!/^[\p{L}'’\- ]+$/u.test(s)) {
    return '';
  }
  if (/\s{2,}/.test(s)) {
    return '';
  }
  if (/^['’\-\s]/.test(s) || /['’\-\s]$/.test(s)) {
    return '';
  }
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
    'Other'
  ];
  var s = String(raw || '').trim();
  if (allowed.indexOf(s) === -1) s = 'Other';
  return s.slice(0, MAX_SECTOR_LEN);
}

function isAllowedOrigin_(origin) {
  return SITE_ORIGINS.indexOf(origin) !== -1;
}

function checkSendAllowed_() {
  var remaining = 0;
  try {
    remaining = MailApp.getRemainingDailyQuota();
  } catch (err) {
    Logger.log('getRemainingDailyQuota: ' + err);
    remaining = DAILY_SEND_CAP;
  }
  if (remaining < 1) {
    return false;
  }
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