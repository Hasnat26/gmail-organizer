/**
 * Gmail Organizer
 * Audit who floods your inbox, find unsubscribe links, and turn simple
 * Google Sheet rules into Gmail labels and filters.
 *
 * https://github.com/Hasnat26/gmail-organizer
 * MIT License
 *
 * Runs entirely inside your own Google account. No server, no tracking.
 * Nothing in your mailbox changes until you run "4. Apply rules" and confirm.
 */

var GO_VERSION = '0.1.0';

var SHEET = {
  RULES: 'Rules',
  SENDERS: 'Senders',
  UNSUB: 'Unsubscribe',
  PREVIEW: 'Preview',
  SETTINGS: 'Settings',
  LOG: 'Log'
};

var DEFAULT_SETTINGS = {
  'Audit search': 'newer_than:180d -in:sent -in:chats',
  'Max threads to scan': 1000,
  'Senders to check for unsubscribe links': 50,
  'Max threads to update per rule': 500
};

var RULE_HEADERS = [
  'Enabled', 'Rule name', 'Gmail search', 'Label',
  'Skip inbox', 'Mark as read', 'Apply to existing mail'
];

// Generic example rules. All start disabled so nothing happens by accident.
var EXAMPLE_RULES = [
  [false, 'Receipts', 'subject:(receipt OR invoice OR "order confirmation")', 'Receipts', false, false, true],
  [false, 'Statements', 'subject:statement has:attachment', 'Finance/Statements', false, false, true],
  [false, 'Promotions', 'category:promotions', 'Promotions', true, true, false],
  [false, 'Social notifications', 'category:social', 'Social', true, false, false],
  [false, 'Job alerts', 'subject:("job alert" OR "jobs for you" OR "new jobs")', 'Job alerts', true, false, true],
  [false, 'Travel', 'subject:(itinerary OR "boarding pass" OR "booking confirmation")', 'Travel', false, false, true],
  [false, 'Calendar invites', 'filename:invite.ics', 'Calendar', false, false, false],
  [false, 'Newsletters to read later', 'from:(newsletter@example.com)', 'To read', true, false, true]
];

var RESERVED_LABELS = [
  'INBOX', 'SPAM', 'TRASH', 'UNREAD', 'STARRED', 'IMPORTANT', 'SENT',
  'DRAFT', 'DRAFTS', 'CHAT', 'CHATS', 'ALL MAIL', 'SNOOZED', 'SCHEDULED'
];

var TIME_BUDGET_MS = 5 * 60 * 1000; // stay under the 6-minute Apps Script limit
var SEARCH_PAGE = 100;

/* ------------------------------------------------------------------ */
/* Menu                                                                */
/* ------------------------------------------------------------------ */

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Gmail Organizer')
    .addItem('0. Set up sheets', 'setupSheets')
    .addSeparator()
    .addItem('1. Audit senders', 'auditSenders')
    .addItem('2. Find unsubscribe links', 'findUnsubscribeLinks')
    .addItem('Add selected senders to Rules', 'addSelectedSendersToRules')
    .addSeparator()
    .addItem('3. Preview rules (dry run)', 'previewRules')
    .addItem('4. Apply rules', 'applyRules')
    .addSeparator()
    .addItem('Export rules as Gmail filters XML', 'exportFiltersXml')
    .addItem('About', 'showAbout')
    .addToUi();
}

/* ------------------------------------------------------------------ */
/* 0. Setup                                                            */
/* ------------------------------------------------------------------ */

function setupSheets() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  var rules = ss.getSheetByName(SHEET.RULES);
  if (!rules) {
    rules = ss.insertSheet(SHEET.RULES, 0);
    rules.getRange(1, 1, 1, RULE_HEADERS.length).setValues([RULE_HEADERS]);
    rules.getRange(2, 1, EXAMPLE_RULES.length, RULE_HEADERS.length).setValues(EXAMPLE_RULES);
    formatRulesSheet_(rules);
  }

  var settings = ss.getSheetByName(SHEET.SETTINGS);
  if (!settings) {
    settings = ss.insertSheet(SHEET.SETTINGS);
    var rows = [['Setting', 'Value']];
    Object.keys(DEFAULT_SETTINGS).forEach(function (k) { rows.push([k, DEFAULT_SETTINGS[k]]); });
    settings.getRange(1, 1, rows.length, 2).setValues(rows);
    styleHeader_(settings, 2);
    settings.setColumnWidth(1, 300);
    settings.setColumnWidth(2, 320);
  }

  [SHEET.SENDERS, SHEET.UNSUB, SHEET.PREVIEW, SHEET.LOG].forEach(function (name) {
    if (!ss.getSheetByName(name)) ss.insertSheet(name);
  });

  // Remove the default empty "Sheet1" if it is still blank.
  var blank = ss.getSheetByName('Sheet1');
  if (blank && blank.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(blank);

  ss.setActiveSheet(rules);
  toast_('Sheets are ready. Next: Gmail Organizer > 1. Audit senders.');
}

function formatRulesSheet_(sheet) {
  styleHeader_(sheet, RULE_HEADERS.length);
  var last = Math.max(sheet.getMaxRows(), 200);
  var checkbox = SpreadsheetApp.newDataValidation().requireCheckbox().build();
  [1, 5, 6, 7].forEach(function (col) {
    sheet.getRange(2, col, last - 1, 1).setDataValidation(checkbox);
  });
  sheet.setColumnWidth(2, 180);
  sheet.setColumnWidth(3, 420);
  sheet.setColumnWidth(4, 180);
}

/* ------------------------------------------------------------------ */
/* 1. Audit senders                                                    */
/* ------------------------------------------------------------------ */

function auditSenders() {
  var settings = getSettings_();
  var started = Date.now();
  var stats = {};
  var scannedThreads = 0;
  var stoppedEarly = false;

  for (var offset = 0; offset < settings.maxThreads; offset += SEARCH_PAGE) {
    if (timeUp_(started)) { stoppedEarly = true; break; }
    var size = Math.min(SEARCH_PAGE, settings.maxThreads - offset);
    var threads = GmailApp.search(settings.auditSearch, offset, size);
    if (!threads.length) break;

    var messagesByThread = GmailApp.getMessagesForThreads(threads);
    for (var t = 0; t < messagesByThread.length; t++) {
      var messages = messagesByThread[t];
      for (var m = 0; m < messages.length; m++) {
        addSenderStat_(stats, messages[m]);
      }
    }
    scannedThreads += threads.length;
    if (threads.length < size) break;
  }

  var rows = senderRows_(stats);
  var sheet = getOrCreateSheet_(SHEET.SENDERS);
  sheet.clear();
  var headers = ['Rank', 'Sender email', 'Name', 'Domain', 'Messages', 'Unread',
                 'Last received', 'Suggested search', 'Sample message ID'];
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  if (rows.length) sheet.getRange(2, 1, rows.length, headers.length).setValues(rows);
  styleHeader_(sheet, headers.length);
  sheet.hideColumns(9);
  sheet.setColumnWidth(2, 260);
  sheet.setColumnWidth(8, 300);

  log_('Audit', 'Scanned ' + scannedThreads + ' threads, found ' + rows.length + ' senders' +
       (stoppedEarly ? ' (stopped early: time limit, run again with a smaller search)' : ''));
  SpreadsheetApp.getActiveSpreadsheet().setActiveSheet(sheet);
  toast_('Found ' + rows.length + ' senders in ' + scannedThreads + ' threads. Next: 2. Find unsubscribe links.');
}

function addSenderStat_(stats, message) {
  var from = parseFrom_(message.getFrom());
  if (!from.email) return;
  var s = stats[from.email];
  var date = message.getDate();
  if (!s) {
    s = stats[from.email] = {
      email: from.email, name: from.name, domain: from.domain,
      count: 0, unread: 0, last: date, sampleId: message.getId()
    };
  }
  s.count++;
  if (message.isUnread()) s.unread++;
  if (date > s.last) { s.last = date; s.sampleId = message.getId(); }
  if (!s.name && from.name) s.name = from.name;
}

function senderRows_(stats) {
  var list = Object.keys(stats).map(function (k) { return stats[k]; });
  list.sort(function (a, b) { return b.count - a.count || (b.last - a.last); });
  return list.map(function (s, i) {
    return [i + 1, safeText_(s.email), safeText_(s.name), safeText_(s.domain), s.count,
            s.unread, s.last, safeText_('from:(' + s.email + ')'), s.sampleId];
  });
}

/* ------------------------------------------------------------------ */
/* 2. Unsubscribe links                                                */
/* ------------------------------------------------------------------ */

function findUnsubscribeLinks() {
  var settings = getSettings_();
  var senders = getOrCreateSheet_(SHEET.SENDERS);
  if (senders.getLastRow() < 2) {
    alert_('Run "1. Audit senders" first.');
    return;
  }
  var n = Math.min(settings.unsubTop, senders.getLastRow() - 1);
  var data = senders.getRange(2, 1, n, 9).getValues();
  var started = Date.now();
  var rows = [];

  for (var i = 0; i < data.length; i++) {
    if (timeUp_(started)) break;
    var email = String(data[i][1]).replace(/^'/, '');
    var count = data[i][4];
    var id = data[i][8];
    var header = '', post = '';
    try {
      var msg = GmailApp.getMessageById(id);
      header = msg.getHeader('List-Unsubscribe') || '';
      post = msg.getHeader('List-Unsubscribe-Post') || '';
    } catch (e) {
      // Message may have been deleted since the audit. Skip it.
    }
    var parsed = parseListUnsubscribe_(header);
    if (!parsed.https && !parsed.mailto) continue;
    rows.push([false, safeText_(email), count, safeText_(parsed.https || ''),
               safeText_(parsed.mailto || ''), isOneClick_(post) ? 'Yes' : 'No']);
  }

  var sheet = getOrCreateSheet_(SHEET.UNSUB);
  sheet.clear();
  var headers = ['Done', 'Sender email', 'Messages', 'Unsubscribe link', 'Unsubscribe by email', 'One-click'];
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  if (rows.length) {
    sheet.getRange(2, 1, rows.length, headers.length).setValues(rows);
    sheet.getRange(2, 1, rows.length, 1)
      .setDataValidation(SpreadsheetApp.newDataValidation().requireCheckbox().build());
  }
  styleHeader_(sheet, headers.length);
  sheet.setColumnWidth(2, 260);
  sheet.setColumnWidth(4, 420);

  log_('Unsubscribe', 'Checked ' + data.length + ' senders, ' + rows.length + ' offer an unsubscribe link');
  SpreadsheetApp.getActiveSpreadsheet().setActiveSheet(sheet);
  toast_(rows.length + ' senders offer an unsubscribe link. Open each link yourself, then tick Done.');
}

/* ------------------------------------------------------------------ */
/* Senders -> Rules                                                    */
/* ------------------------------------------------------------------ */

function addSelectedSendersToRules() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getActiveSheet();
  if (sheet.getName() !== SHEET.SENDERS) {
    alert_('Open the Senders sheet, select one or more sender rows, then run this again.');
    return;
  }
  var range = sheet.getActiveRange();
  var first = Math.max(range.getRow(), 2);
  var last = range.getLastRow();
  if (last < first) { alert_('Select at least one sender row (not the header).'); return; }

  var values = sheet.getRange(first, 1, last - first + 1, 4).getValues();
  var newRules = values
    .filter(function (r) { return r[1]; })
    .map(function (r) {
      var email = String(r[1]).replace(/^'/, '');
      return [false, 'From ' + email, 'from:(' + email + ')', labelFromDomain_(String(r[3])), false, false, true];
    });

  var rules = getOrCreateSheet_(SHEET.RULES);
  if (rules.getLastRow() === 0) {
    rules.getRange(1, 1, 1, RULE_HEADERS.length).setValues([RULE_HEADERS]);
    formatRulesSheet_(rules);
  }
  rules.getRange(rules.getLastRow() + 1, 1, newRules.length, RULE_HEADERS.length).setValues(newRules);
  ss.setActiveSheet(rules);
  toast_('Added ' + newRules.length + ' disabled rules. Review the labels, tick Enabled, then run 3. Preview.');
}

/* ------------------------------------------------------------------ */
/* 3. Preview (dry run)                                                */
/* ------------------------------------------------------------------ */

function previewRules() {
  var plan = buildPlan_();
  writePreview_(plan);
  var ok = plan.filter(function (p) { return p.valid; }).length;
  toast_('Preview ready: ' + ok + ' rules can be applied. Nothing was changed.');
  return plan;
}

function buildPlan_() {
  var settings = getSettings_();
  var rules = readRules_();
  var existingFilters = listFilters_();
  var labelIds = labelIdMap_();

  return rules.map(function (rule) {
    var p = { rule: rule, valid: false, problems: [], matches: '', labelExists: false,
              filterExists: false, actions: [] };
    p.problems = validateRule_(rule);
    if (!rule.enabled) { p.problems = ['Disabled']; return p; }
    if (p.problems.length) return p;

    try {
      var found = GmailApp.search(rule.query, 0, settings.maxPerRule).length;
      p.matches = found >= settings.maxPerRule ? found + '+' : String(found);
    } catch (e) {
      p.problems.push('Gmail could not run this search: ' + e.message);
      return p;
    }

    var labelId = labelIds[rule.label.toLowerCase()];
    p.labelExists = !!labelId;
    p.filterExists = !!labelId && hasFilter_(existingFilters, rule.query, labelId);
    p.actions = planActions_(rule, p.labelExists, p.filterExists);
    p.valid = true;
    return p;
  });
}

function writePreview_(plan) {
  var sheet = getOrCreateSheet_(SHEET.PREVIEW);
  sheet.clear();
  var headers = ['Rule name', 'Gmail search', 'Label', 'Matching threads', 'Planned actions', 'Status'];
  var rows = plan.map(function (p) {
    return [safeText_(p.rule.name), safeText_(p.rule.query), safeText_(p.rule.label), p.matches,
            p.actions.join('\n'), p.valid ? 'Ready' : p.problems.join('; ')];
  });
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  if (rows.length) sheet.getRange(2, 1, rows.length, headers.length).setValues(rows);
  styleHeader_(sheet, headers.length);
  sheet.setColumnWidth(2, 360);
  sheet.setColumnWidth(5, 380);
  sheet.setColumnWidth(6, 260);
  SpreadsheetApp.getActiveSpreadsheet().setActiveSheet(sheet);
}

/* ------------------------------------------------------------------ */
/* 4. Apply                                                            */
/* ------------------------------------------------------------------ */

function applyRules() {
  var ui = SpreadsheetApp.getUi();
  var plan = buildPlan_();
  writePreview_(plan);
  var ready = plan.filter(function (p) { return p.valid; });
  if (!ready.length) {
    alert_('No enabled, valid rules to apply. Tick "Enabled" on a rule in the Rules sheet and check the Preview sheet.');
    return;
  }

  var summary = ready.map(function (p) {
    return '- ' + p.rule.name + ': ' + p.actions.join(', ');
  }).join('\n');
  var answer = ui.alert('Apply ' + ready.length + ' rules to your Gmail?',
    summary + '\n\nThe Preview sheet shows the details. Continue?', ui.ButtonSet.YES_NO);
  if (answer !== ui.Button.YES) { toast_('Cancelled. Nothing was changed.'); return; }

  var settings = getSettings_();
  var started = Date.now();
  var done = 0;

  for (var i = 0; i < ready.length; i++) {
    if (timeUp_(started)) {
      log_('Apply', 'Stopped early (time limit). Run "4. Apply rules" again to continue.');
      break;
    }
    var rule = ready[i].rule;
    try {
      var labelId = ensureLabel_(rule.label);
      if (!ready[i].filterExists) createFilter_(rule, labelId);
      var updated = rule.applyExisting ? applyToExisting_(rule, settings.maxPerRule, started) : 0;
      log_('Apply', rule.name + ': label and filter ready' +
           (rule.applyExisting ? ', updated ' + updated + ' existing threads' : ''));
      done++;
    } catch (e) {
      log_('Error', rule.name + ': ' + e.message);
    }
  }

  previewRules();
  toast_('Applied ' + done + ' of ' + ready.length + ' rules. See the Log sheet for details.');
}

function ensureLabel_(name) {
  var map = labelIdMap_();
  var parts = labelPrefixes_(name);
  var id = null;
  for (var i = 0; i < parts.length; i++) {
    id = map[parts[i].toLowerCase()];
    if (!id) {
      id = Gmail.Users.Labels.create({
        name: parts[i],
        labelListVisibility: 'labelShow',
        messageListVisibility: 'show'
      }, 'me').id;
      map[parts[i].toLowerCase()] = id;
    }
  }
  return id;
}

function createFilter_(rule, labelId) {
  var remove = [];
  if (rule.skipInbox) remove.push('INBOX');
  if (rule.markRead) remove.push('UNREAD');
  var action = { addLabelIds: [labelId] };
  if (remove.length) action.removeLabelIds = remove;
  return Gmail.Users.Settings.Filters.create({ criteria: { query: rule.query }, action: action }, 'me');
}

function applyToExisting_(rule, max, started) {
  var label = GmailApp.getUserLabelByName(rule.label);
  var total = 0;
  // Re-run the search each time from offset 0 when we archive, because
  // archived threads drop out of an "in:inbox" search.
  var query = rule.skipInbox ? '(' + rule.query + ') in:inbox' : rule.query;
  var offset = 0;
  while (total < max && !timeUp_(started)) {
    var threads = GmailApp.search(query, rule.skipInbox ? 0 : offset, Math.min(SEARCH_PAGE, max - total));
    if (!threads.length) break;
    label.addToThreads(threads);
    if (rule.markRead) GmailApp.markThreadsRead(threads);
    if (rule.skipInbox) GmailApp.moveThreadsToArchive(threads);
    total += threads.length;
    offset += threads.length;
    if (threads.length < SEARCH_PAGE) break;
  }
  return total;
}

/* ------------------------------------------------------------------ */
/* Export                                                              */
/* ------------------------------------------------------------------ */

function exportFiltersXml() {
  var rules = readRules_().filter(function (r) { return r.enabled && !validateRule_(r).length; });
  if (!rules.length) { alert_('No enabled, valid rules to export.'); return; }
  var xml = buildFiltersXml_(rules);
  var html = HtmlService.createHtmlOutput(
    '<p style="font-family:sans-serif">Copy this into a file named <b>mailFilters.xml</b>, then in Gmail open ' +
    'Settings &gt; Filters and Blocked Addresses &gt; Import filters.</p>' +
    '<textarea style="width:100%;height:340px;font-family:monospace" readonly>' +
    escapeXml_(xml) + '</textarea>').setWidth(640).setHeight(440);
  SpreadsheetApp.getUi().showModalDialog(html, 'Gmail filters XML');
}

function showAbout() {
  alert_('Gmail Organizer ' + GO_VERSION + '\n\n' +
         'Open source (MIT). Runs only inside your Google account.\n' +
         'https://github.com/Hasnat26/gmail-organizer\n\n' +
         'If it helped you, a star on GitHub helps other people find it.');
}

/* ------------------------------------------------------------------ */
/* Gmail API helpers (Advanced Gmail service)                          */
/* ------------------------------------------------------------------ */

function requireGmailService_() {
  if (typeof Gmail === 'undefined') {
    throw new Error('The Gmail API service is not turned on. In the Apps Script editor, ' +
                    'click Services (+), choose Gmail API, then click Add.');
  }
}

function listFilters_() {
  requireGmailService_();
  var res = Gmail.Users.Settings.Filters.list('me');
  return (res && res.filter) || [];
}

function labelIdMap_() {
  requireGmailService_();
  var res = Gmail.Users.Labels.list('me');
  var map = {};
  ((res && res.labels) || []).forEach(function (l) { map[l.name.toLowerCase()] = l.id; });
  return map;
}

function hasFilter_(filters, query, labelId) {
  return filters.some(function (f) {
    var q = f.criteria && f.criteria.query;
    var add = (f.action && f.action.addLabelIds) || [];
    return q === query && add.indexOf(labelId) !== -1;
  });
}

/* ------------------------------------------------------------------ */
/* Sheet helpers                                                       */
/* ------------------------------------------------------------------ */

function readRules_() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET.RULES);
  if (!sheet || sheet.getLastRow() < 2) {
    throw new Error('No Rules sheet found. Run "0. Set up sheets" first.');
  }
  var values = sheet.getRange(2, 1, sheet.getLastRow() - 1, RULE_HEADERS.length).getValues();
  return values
    .filter(function (r) { return String(r[1]).trim() || String(r[2]).trim(); })
    .map(rowToRule_);
}

function rowToRule_(r) {
  return {
    enabled: toBool_(r[0]),
    name: String(r[1]).trim(),
    query: String(r[2]).trim(),
    label: String(r[3]).trim(),
    skipInbox: toBool_(r[4]),
    markRead: toBool_(r[5]),
    applyExisting: toBool_(r[6])
  };
}

function getSettings_() {
  var values = {};
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET.SETTINGS);
  if (sheet && sheet.getLastRow() > 1) {
    sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues().forEach(function (r) {
      if (r[0] !== '') values[String(r[0]).trim()] = r[1];
    });
  }
  return parseSettings_(values);
}

function parseSettings_(values) {
  function num(key, min, max) {
    var n = parseInt(values[key], 10);
    if (isNaN(n)) n = DEFAULT_SETTINGS[key];
    return Math.max(min, Math.min(max, n));
  }
  var search = String(values['Audit search'] || '').trim() || DEFAULT_SETTINGS['Audit search'];
  return {
    auditSearch: search,
    maxThreads: num('Max threads to scan', 1, 10000),
    unsubTop: num('Senders to check for unsubscribe links', 1, 500),
    maxPerRule: num('Max threads to update per rule', 1, 5000)
  };
}

function getOrCreateSheet_(name) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  return ss.getSheetByName(name) || ss.insertSheet(name);
}

function styleHeader_(sheet, cols) {
  sheet.getRange(1, 1, 1, cols).setFontWeight('bold').setBackground('#e8f0fe');
  sheet.setFrozenRows(1);
}

function log_(type, message) {
  var sheet = getOrCreateSheet_(SHEET.LOG);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, 3).setValues([['Time', 'Type', 'Message']]);
    styleHeader_(sheet, 3);
  }
  sheet.appendRow([new Date(), type, safeText_(message)]);
}

function toast_(message) {
  SpreadsheetApp.getActiveSpreadsheet().toast(message, 'Gmail Organizer', 8);
}

function alert_(message) {
  SpreadsheetApp.getUi().alert(message);
}

function timeUp_(started) {
  return Date.now() - started > TIME_BUDGET_MS;
}

/* ------------------------------------------------------------------ */
/* Pure helpers (covered by tests/run-tests.js)                        */
/* ------------------------------------------------------------------ */

/** "Jane Doe <jane@example.com>" -> {name, email, domain} */
function parseFrom_(raw) {
  raw = String(raw || '').trim();
  var email = '', name = '';
  var angle = raw.match(/<([^<>\s]+@[^<>\s]+)>/);
  if (angle) {
    email = angle[1];
    name = raw.slice(0, angle.index).trim().replace(/^"(.*)"$/, '$1').trim();
  } else {
    var bare = raw.match(/[^\s<>"]+@[^\s<>"]+/);
    if (bare) email = bare[0];
  }
  email = email.toLowerCase();
  var at = email.lastIndexOf('@');
  return { name: name, email: email, domain: at > -1 ? email.slice(at + 1) : '' };
}

/** Parses a List-Unsubscribe header into its first https and mailto targets. */
function parseListUnsubscribe_(header) {
  var out = { https: null, mailto: null };
  var re = /<([^>]+)>/g;
  var m;
  while ((m = re.exec(String(header || ''))) !== null) {
    var target = m[1].trim();
    if (!out.https && /^https:\/\//i.test(target)) out.https = target;
    if (!out.mailto && /^mailto:/i.test(target)) out.mailto = target;
  }
  return out;
}

/** RFC 8058 one-click unsubscribe support. */
function isOneClick_(postHeader) {
  return /list-unsubscribe\s*=\s*one-click/i.test(String(postHeader || ''));
}

/** Stops text from an email header being read as a spreadsheet formula. */
function safeText_(value) {
  var s = String(value === null || value === undefined ? '' : value);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function toBool_(v) {
  if (v === true) return true;
  return /^(true|yes|y|1|x)$/i.test(String(v).trim());
}

function validateRule_(rule) {
  var problems = [];
  if (!rule.name) problems.push('Rule name is empty');
  if (!rule.query) problems.push('Gmail search is empty');
  if (!rule.label) {
    problems.push('Label is empty');
  } else {
    if (RESERVED_LABELS.indexOf(rule.label.toUpperCase()) !== -1) {
      problems.push('"' + rule.label + '" is a Gmail system label, choose another name');
    }
    if (/^\/|\/$|\/\//.test(rule.label)) problems.push('Label has an empty part around "/"');
    if (rule.label.length > 225) problems.push('Label is too long');
  }
  if (rule.query && /^(in:anywhere|\*)$/i.test(rule.query)) {
    problems.push('Search matches all mail, make it more specific');
  }
  return problems;
}

/** "A/B/C" -> ["A", "A/B", "A/B/C"] so parent labels exist first. */
function labelPrefixes_(name) {
  var parts = String(name).split('/');
  var out = [];
  for (var i = 1; i <= parts.length; i++) out.push(parts.slice(0, i).join('/'));
  return out;
}

function planActions_(rule, labelExists, filterExists) {
  var actions = [];
  actions.push(labelExists ? 'Use existing label "' + rule.label + '"' : 'Create label "' + rule.label + '"');
  if (filterExists) {
    actions.push('Filter already exists (skip)');
  } else {
    var what = 'Create filter: label new mail';
    if (rule.skipInbox) what += ', skip inbox';
    if (rule.markRead) what += ', mark as read';
    actions.push(what);
  }
  if (rule.applyExisting) {
    actions.push('Apply to existing matching mail' + (rule.skipInbox ? ' (archive from inbox)' : ''));
  }
  return actions;
}

function labelFromDomain_(domain) {
  domain = String(domain || '').toLowerCase().replace(/^(mail|email|e|news|newsletter|info|noreply|no-reply)\./, '');
  var parts = domain.split('.');
  var core = parts.length > 1 ? parts[parts.length - 2] : parts[0];
  if (!core) return 'Other';
  return core.charAt(0).toUpperCase() + core.slice(1);
}

function escapeXml_(s) {
  return String(s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

/** Builds a file Gmail can import under Settings > Filters and Blocked Addresses. */
function buildFiltersXml_(rules) {
  var lines = [
    "<?xml version='1.0' encoding='UTF-8'?>",
    "<feed xmlns='http://www.w3.org/2005/Atom' xmlns:apps='http://schemas.google.com/apps/2006'>",
    '  <title>Mail Filters</title>'
  ];
  rules.forEach(function (r) {
    lines.push('  <entry>');
    lines.push("    <category term='filter'></category>");
    lines.push('    <title>Mail Filter</title>');
    lines.push('    <content></content>');
    lines.push("    <apps:property name='hasTheWord' value='" + escapeXml_(r.query) + "'/>");
    lines.push("    <apps:property name='label' value='" + escapeXml_(r.label) + "'/>");
    if (r.skipInbox) lines.push("    <apps:property name='shouldArchive' value='true'/>");
    if (r.markRead) lines.push("    <apps:property name='shouldMarkAsRead' value='true'/>");
    lines.push('  </entry>');
  });
  lines.push('</feed>');
  return lines.join('\n');
}
