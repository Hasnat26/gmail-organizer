/**
 * Gmail Organizer
 * Analyse your own mailbox, get label suggestions that fit the mail you
 * actually receive, and turn them into Gmail labels and filters from a
 * Google Sheet.
 *
 * https://github.com/Hasnat26/gmail-organizer
 * MIT License
 *
 * Runs inside your own Google account. Reads email headers (sender, subject,
 * date, Gmail category, List-Unsubscribe), never email bodies.
 * Nothing in your mailbox changes until you run "4. Apply rules" and confirm.
 */

var GO_VERSION = '0.2.0';

var SHEET = {
  SUGGESTIONS: 'Suggestions',
  RULES: 'Rules',
  CATEGORIES: 'Categories',
  SENDERS: 'Senders',
  UNSUB: 'Unsubscribe',
  PREVIEW: 'Preview',
  SETTINGS: 'Settings',
  LOG: 'Log',
  DATA: '_AnalysisData'
};

var DEFAULT_SETTINGS = {
  'Analysis window (months)': 12,
  'Sender sub-label threshold (mails)': 10,
  'People label threshold (mails both ways)': 5,
  'People window (months)': 3,
  'Keep-in-inbox subject words': 'OTP, "verification code", "security code", "one-time", "login code", "sign-in", "password reset"',
  'Use AI for unsorted senders (TRUE/FALSE)': false,
  'AI model': 'gemini-3.5-flash-lite',
  'Audit search': 'newer_than:180d -in:sent -in:chats',
  'Max threads to scan': 1000,
  'Senders to check for unsubscribe links': 50,
  'Max threads to update per rule': 2000
};

var RULE_HEADERS = [
  'Enabled', 'Rule name', 'Gmail search', 'Label',
  'Skip inbox', 'Mark as read', 'Apply to existing mail'
];

// Generic starter rules. All start disabled. Every rule that skips the inbox
// also applies to existing mail, so old mail leaves the inbox too.
var EXAMPLE_RULES = [
  [false, 'Receipts', 'subject:(receipt OR invoice OR "order confirmation")', 'Receipts & Orders', true, false, true],
  [false, 'Deliveries', 'subject:(shipped OR "out for delivery" OR delivered OR tracking)', 'Deliveries', true, false, true],
  [false, 'Promotions', 'category:promotions', 'Promotions', true, true, true],
  [false, 'Social notifications', 'category:social', 'Social', true, false, true],
  [false, 'Job alerts', 'subject:("job alert" OR "jobs for you" OR "new jobs")', 'Jobs', true, false, true],
  [false, 'Travel', 'subject:(itinerary OR "boarding pass" OR "booking confirmation")', 'Travel', true, false, true],
  [false, 'Security codes (stay in inbox)', 'subject:(OTP OR "verification code" OR "security code")', 'Security & OTP', false, false, true],
  [false, 'Newsletters', 'from:(newsletter@example.com)', 'Newsletters', true, false, true]
];

/* Category keys, default label names and default inbox behaviour.
   Users rename or switch off categories on the Categories sheet. */
var CATEGORY_DEFAULTS = [
  ['finance', 'Finance', false],
  ['receipts', 'Receipts & Orders', false],
  ['deliveries', 'Deliveries', false],
  ['security', 'Security & OTP', true],
  ['travel', 'Travel', false],
  ['jobs', 'Jobs', false],
  ['newsletters', 'Newsletters', false],
  ['promotions', 'Promotions', false],
  ['social', 'Social', false],
  ['notifications', 'Notifications', false],
  ['bills', 'Bills & Utilities', false],
  ['people', 'People', true]
];

/* Subject keywords per category, checked in this order. Whole-word match,
   case-insensitive. Generic English terms only. */
var KEYWORDS = [
  ['security', ['verification code', 'verify your', 'one-time password', 'one time password', 'otp', 'security code',
                'login code', 'sign-in', 'sign in attempt', 'new login', 'password reset', 'reset your password',
                '2-step', 'two-factor', 'security alert', 'confirm your email']],
  ['deliveries', ['shipped', 'shipment', 'out for delivery', 'delivered', 'tracking', 'dispatched', 'parcel', 'package']],
  ['receipts', ['receipt', 'order confirmation', 'your order', 'order #', 'order number', 'invoice', 'purchase',
                'thanks for your order', 'thank you for your order']],
  ['bills', ['bill', 'payment due', 'due date', 'utility', 'electricity', 'water bill', 'gas bill', 'internet bill',
             'mobile bill', 'renewal', 'subscription renew']],
  ['finance', ['statement', 'transaction', 'account summary', 'credit card', 'debit', 'deposit', 'transfer',
               'balance', 'payment received', 'e-statement', 'loan', 'dividend']],
  ['travel', ['itinerary', 'boarding pass', 'booking confirmation', 'e-ticket', 'flight', 'check-in',
              'hotel reservation', 'reservation confirmed', 'your trip', 'your stay']],
  ['jobs', ['job alert', 'jobs for you', 'new jobs', 'your application', 'application received', 'interview',
            'recruiter', 'hiring', 'vacancy', 'job opportunity', 'jobs matching']],
  ['social', ['commented', 'mentioned you', 'tagged you', 'friend request', 'followed you', 'new follower',
              'connection request', 'liked your', 'replied to your', 'invited you to connect']],
  ['newsletters', ['newsletter', 'weekly digest', 'daily digest', 'digest', 'issue #', 'edition', 'this week in']],
  ['promotions', ['% off', 'sale', 'discount', 'deal', 'deals', 'offer', 'coupon', 'limited time',
                  'free shipping', 'black friday', 'promo']]
];

/* Well-known international sender domains per category. Generic list, no
   personal data. Contributions welcome (see CONTRIBUTING.md). */
var KNOWN_DOMAINS = {
  finance: ['paypal.com', 'wise.com', 'revolut.com', 'stripe.com', 'payoneer.com', 'skrill.com', 'americanexpress.com',
            'aexp.com', 'chase.com', 'citi.com', 'hsbc.com', 'barclays.co.uk', 'wellsfargo.com', 'bankofamerica.com',
            'capitalone.com', 'robinhood.com', 'coinbase.com', 'binance.com', 'westernunion.com', 'remitly.com'],
  receipts: ['amazon.com', 'amazon.co.uk', 'amazon.de', 'amazon.in', 'ebay.com', 'aliexpress.com', 'temu.com',
             'etsy.com', 'walmart.com', 'target.com', 'bestbuy.com', 'apple.com', 'steampowered.com', 'shein.com',
             'daraz.com', 'noon.com', 'flipkart.com'],
  deliveries: ['ups.com', 'fedex.com', 'dhl.com', 'usps.com', 'aramex.com', 'royalmail.com', 'dpd.com', 'gls-group.eu',
               'canadapost.ca', 'auspost.com.au', 'shipt.com'],
  travel: ['booking.com', 'airbnb.com', 'expedia.com', 'agoda.com', 'trip.com', 'kayak.com', 'skyscanner.net',
           'emirates.com', 'qatarairways.com', 'etihad.com', 'lufthansa.com', 'britishairways.com', 'united.com',
           'delta.com', 'aa.com', 'ryanair.com', 'easyjet.com', 'uber.com', 'lyft.com', 'hotels.com', 'tripadvisor.com'],
  jobs: ['indeed.com', 'glassdoor.com', 'monster.com', 'ziprecruiter.com', 'naukri.com', 'workable.com',
         'greenhouse.io', 'lever.co', 'smartrecruiters.com', 'myworkday.com', 'wellfound.com'],
  newsletters: ['substack.com', 'beehiiv.com', 'medium.com', 'convertkit.com', 'buttondown.email', 'mailchimp.com',
                'mcsv.net', 'ghost.io'],
  social: ['facebookmail.com', 'facebook.com', 'instagram.com', 'x.com', 'twitter.com', 'linkedin.com', 'tiktok.com',
           'reddit.com', 'redditmail.com', 'quora.com', 'pinterest.com', 'discord.com', 'meetup.com', 'snapchat.com'],
  notifications: ['github.com', 'gitlab.com', 'atlassian.com', 'atlassian.net', 'slack.com', 'notion.so', 'trello.com',
                  'asana.com', 'zoom.us', 'dropbox.com', 'figma.com', 'calendly.com', 'docusign.net', 'canva.com'],
  security: ['accounts.google.com'],
  bills: []
};

var FREE_MAIL_DOMAINS = ['gmail.com', 'googlemail.com', 'outlook.com', 'hotmail.com', 'live.com', 'msn.com',
  'yahoo.com', 'yahoo.co.uk', 'ymail.com', 'icloud.com', 'me.com', 'mac.com', 'aol.com', 'proton.me',
  'protonmail.com', 'pm.me', 'gmx.com', 'gmx.de', 'web.de', 'zoho.com', 'yandex.com', 'mail.com', 'qq.com',
  '163.com', 'tutanota.com', 'fastmail.com'];

var AUTOMATED_LOCAL = /^(no-?reply|do-?not-?reply|donotreply|notifications?|notify|alerts?|updates?|news|newsletters?|info|mailer|mailer-daemon|marketing|promo(tions)?|offers?|deals|hello|team|support|service|billing|invoices?|receipts?|orders?|shipping|account|accounts|security|verify|auto|automated|system|digest|jobs?|careers?|messages?|feedback|reply|admin|postmaster)$/;

var RESERVED_LABELS = [
  'INBOX', 'SPAM', 'TRASH', 'UNREAD', 'STARRED', 'IMPORTANT', 'SENT',
  'DRAFT', 'DRAFTS', 'CHAT', 'CHATS', 'ALL MAIL', 'SNOOZED', 'SCHEDULED'
];

var TIME_BUDGET_MS = 5 * 60 * 1000; // stay under the 6-minute Apps Script limit
var SEARCH_PAGE = 100;
var SEARCH_MAX = 500;                // GmailApp.search returns at most 500 threads per call
var MAX_FROM_PER_RULE = 15;          // keep filter searches short
var STATE_KEY = 'GO_ANALYSIS_STATE';
var AI_KEY_PROP = 'GO_GEMINI_API_KEY';

/* ------------------------------------------------------------------ */
/* Menu                                                                */
/* ------------------------------------------------------------------ */

function onOpen() {
  var ui = SpreadsheetApp.getUi();
  ui.createMenu('Gmail Organizer')
    .addItem('0. Set up sheets', 'setupSheets')
    .addSeparator()
    .addItem('1. Analyse my mailbox (run again to continue)', 'analyseMailbox')
    .addItem('2. Add ticked suggestions to Rules', 'addSuggestionsToRules')
    .addItem('3. Preview rules (dry run)', 'previewRules')
    .addItem('4. Apply rules', 'applyRules')
    .addSeparator()
    .addSubMenu(ui.createMenu('More tools')
      .addItem('Audit senders (quick)', 'auditSenders')
      .addItem('Find unsubscribe links', 'findUnsubscribeLinks')
      .addItem('Add selected senders to Rules', 'addSelectedSendersToRules')
      .addItem('Export rules as Gmail filters XML', 'exportFiltersXml')
      .addItem('Restart analysis from scratch', 'restartAnalysis'))
    .addSubMenu(ui.createMenu('Optional AI (Gemini)')
      .addItem('Add or replace Gemini API key', 'setGeminiKey')
      .addItem('Remove Gemini API key', 'removeGeminiKey'))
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
    rules = ss.insertSheet(SHEET.RULES);
    rules.getRange(1, 1, 1, RULE_HEADERS.length).setValues([RULE_HEADERS]);
    rules.getRange(2, 1, EXAMPLE_RULES.length, RULE_HEADERS.length).setValues(EXAMPLE_RULES);
    formatRulesSheet_(rules);
  }

  var cats = ss.getSheetByName(SHEET.CATEGORIES);
  if (!cats) {
    cats = ss.insertSheet(SHEET.CATEGORIES);
    var rows = [['Use', 'Category', 'Label name', 'Keep in inbox']];
    CATEGORY_DEFAULTS.forEach(function (c) { rows.push([true, c[0], c[1], c[2]]); });
    cats.getRange(1, 1, rows.length, 4).setValues(rows);
    var cb = SpreadsheetApp.newDataValidation().requireCheckbox().build();
    cats.getRange(2, 1, rows.length - 1, 1).setDataValidation(cb);
    cats.getRange(2, 4, rows.length - 1, 1).setDataValidation(cb);
    styleHeader_(cats, 4);
    cats.setColumnWidth(3, 200);
  }

  var settings = ss.getSheetByName(SHEET.SETTINGS);
  if (!settings) {
    settings = ss.insertSheet(SHEET.SETTINGS);
    var srows = [['Setting', 'Value']];
    Object.keys(DEFAULT_SETTINGS).forEach(function (k) { srows.push([k, DEFAULT_SETTINGS[k]]); });
    settings.getRange(1, 1, srows.length, 2).setValues(srows);
    styleHeader_(settings, 2);
    settings.setColumnWidth(1, 320);
    settings.setColumnWidth(2, 420);
  } else {
    // Add settings introduced in newer versions without touching existing values.
    var existing = settings.getRange(1, 1, Math.max(settings.getLastRow(), 1), 1).getValues()
      .map(function (r) { return String(r[0]).trim(); });
    Object.keys(DEFAULT_SETTINGS).forEach(function (k) {
      if (existing.indexOf(k) === -1) settings.appendRow([k, DEFAULT_SETTINGS[k]]);
    });
  }

  [SHEET.SUGGESTIONS, SHEET.SENDERS, SHEET.UNSUB, SHEET.PREVIEW, SHEET.LOG].forEach(function (name) {
    if (!ss.getSheetByName(name)) ss.insertSheet(name);
  });

  var blank = ss.getSheetByName('Sheet1');
  if (blank && blank.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(blank);

  ss.setActiveSheet(ss.getSheetByName(SHEET.SUGGESTIONS));
  toast_('Sheets are ready. Next: Gmail Organizer > 1. Analyse my mailbox.');
}

function formatRulesSheet_(sheet) {
  styleHeader_(sheet, RULE_HEADERS.length);
  var last = Math.max(sheet.getMaxRows(), 300);
  var checkbox = SpreadsheetApp.newDataValidation().requireCheckbox().build();
  [1, 5, 6, 7].forEach(function (col) {
    sheet.getRange(2, col, last - 1, 1).setDataValidation(checkbox);
  });
  sheet.setColumnWidth(2, 220);
  sheet.setColumnWidth(3, 420);
  sheet.setColumnWidth(4, 220);
}

/* ------------------------------------------------------------------ */
/* 1. Analyse mailbox (resumable)                                      */
/* ------------------------------------------------------------------ */

function analyseMailbox() {
  var settings = getSettings_();
  var props = PropertiesService.getDocumentProperties();
  var state = JSON.parse(props.getProperty(STATE_KEY) || 'null');
  var started = Date.now();

  if (!state || state.phase === 'done') {
    state = newAnalysisState_(settings, new Date());
    clearAnalysisData_();
    log_('Analyse', 'Started a new analysis of the last ' + settings.windowMonths + ' months');
  }

  var stats = loadAnalysisData_();
  var me = myAddresses_();

  try {
    if (state.phase === 'scan') runScanPasses_(state, stats, me, started);
    if (state.phase === 'headers') runHeaderPass_(state, stats, started);
    if (state.phase === 'ai') runAiPass_(state, stats, settings, started);
  } finally {
    saveAnalysisData_(stats);
    props.setProperty(STATE_KEY, JSON.stringify(state));
  }

  if (state.phase === 'suggest') {
    var suggestions = buildSuggestions_(objectValues_(stats), {
      subLabelThreshold: settings.subLabelThreshold,
      peopleThreshold: settings.peopleThreshold,
      inboxWords: settings.inboxWords,
      categories: getCategories_()
    });
    writeSuggestions_(suggestions);
    state.phase = 'done';
    props.setProperty(STATE_KEY, JSON.stringify(state));
    var moving = suggestions.filter(function (s) { return !s.keepInbox; }).length;
    log_('Analyse', 'Finished: ' + Object.keys(stats).length + ' senders, ' + suggestions.length +
         ' suggested rules (' + moving + ' move mail out of the inbox)');
    toast_('Analysis finished. Review the Suggestions sheet, untick what you do not want, then run 2.');
    return;
  }

  var msg = 'Analysis paused at step "' + state.phase + '" because of Google\'s 6-minute limit. ' +
            'Run "1. Analyse my mailbox" again to continue where it stopped.';
  log_('Analyse', msg + ' Senders so far: ' + Object.keys(stats).length);
  toast_(msg);
}

function restartAnalysis() {
  PropertiesService.getDocumentProperties().deleteProperty(STATE_KEY);
  clearAnalysisData_();
  toast_('Analysis reset. Run "1. Analyse my mailbox" to start again.');
}

function newAnalysisState_(settings, now) {
  var windowStart = addMonths_(now, -settings.windowMonths);
  var base = 'after:' + formatGmailDate_(windowStart) + ' -in:chats -in:spam -in:trash';
  var passes = [
    ['promotions', 'category:promotions'],
    ['social', 'category:social'],
    ['updates', 'category:updates'],
    ['forums', 'category:forums'],
    ['primary', 'category:primary'],
    ['sent', 'in:sent']
  ].map(function (p) { return { cat: p[0], query: p[1] + ' ' + base, offset: 0, done: false }; });
  return {
    version: GO_VERSION,
    phase: 'scan',
    windowStart: windowStart.getTime(),
    peopleStart: addMonths_(now, -settings.peopleMonths).getTime(),
    passes: passes,
    headerIndex: 0
  };
}

function runScanPasses_(state, stats, me, started) {
  for (var p = 0; p < state.passes.length; p++) {
    var pass = state.passes[p];
    while (!pass.done) {
      if (timeUp_(started)) return;
      var threads = GmailApp.search(pass.query, pass.offset, SEARCH_PAGE);
      if (!threads.length) { pass.done = true; break; }
      var byThread = GmailApp.getMessagesForThreads(threads);
      for (var t = 0; t < byThread.length; t++) {
        for (var m = 0; m < byThread[t].length; m++) {
          var msg = byThread[t][m];
          var when = msg.getDate().getTime();
          if (when < state.windowStart) continue;
          var from = parseFrom_(msg.getFrom());
          if (me[from.email]) {
            if (pass.cat === 'sent') {
              parseAddressList_(msg.getTo() + ',' + msg.getCc()).forEach(function (r) {
                if (!me[r.email]) recordSent_(stats, r, when, state.peopleStart);
              });
            }
          } else if (pass.cat !== 'sent') {
            recordInbound_(stats, from, msg.getSubject(), pass.cat, when, msg.getId(), state.peopleStart);
          }
        }
      }
      pass.offset += threads.length;
      if (threads.length < SEARCH_PAGE) pass.done = true;
    }
  }
  state.phase = 'headers';
}

function runHeaderPass_(state, stats, started) {
  var keys = Object.keys(stats).sort();
  for (; state.headerIndex < keys.length; state.headerIndex++) {
    if (timeUp_(started)) return;
    var s = stats[keys[state.headerIndex]];
    if (!s.sampleId || s.unsubChecked) continue;
    if (s.sentTotal > 0) { s.unsubChecked = true; continue; } // people the user writes to
    try {
      s.hasUnsub = !!(GmailApp.getMessageById(s.sampleId).getHeader('List-Unsubscribe') || '');
    } catch (e) {
      s.hasUnsub = false;
    }
    s.unsubChecked = true;
  }
  state.phase = 'ai';
}

function runAiPass_(state, stats, settings, started) {
  var key = PropertiesService.getUserProperties().getProperty(AI_KEY_PROP);
  if (!settings.useAi || !key) { state.phase = 'suggest'; return; }

  var cats = getCategories_();
  var pending = objectValues_(stats).filter(function (s) {
    return s.count > 0 && !s.aiCategory && classifySender_(s).category === 'unsorted';
  });
  var allowed = CATEGORY_DEFAULTS.map(function (c) { return c[0]; })
    .filter(function (k) { return k !== 'people' && cats[k] && cats[k].use; });

  for (var i = 0; i < pending.length; i += 40) {
    if (timeUp_(started)) return;
    var batch = pending.slice(i, i + 40);
    try {
      var map = parseAiResponse_(callGemini_(key, settings.aiModel, buildAiPrompt_(batch, allowed)), allowed);
      batch.forEach(function (s, idx) { s.aiCategory = map[idx] || 'none'; });
    } catch (e) {
      log_('AI', 'Gemini request failed, continuing without AI: ' + e.message);
      break;
    }
  }
  state.phase = 'suggest';
}

function recordInbound_(stats, from, subject, cat, when, id, peopleStart) {
  if (!from.email) return;
  var s = stats[from.email] || (stats[from.email] = newSenderStat_(from));
  if (!s.name && from.name) s.name = from.name;
  s.count++;
  if (when >= peopleStart) s.inboundRecent++;
  s.gcat[cat] = (s.gcat[cat] || 0) + 1;
  var kw = keywordCategory_(subject);
  if (kw) s.kw[kw] = (s.kw[kw] || 0) + 1;
  subject = String(subject || '').trim();
  if (subject && s.subjects.length < 3 && s.subjects.indexOf(subject) === -1) s.subjects.push(subject.slice(0, 120));
  if (when > s.last) { s.last = when; s.sampleId = id; }
}

function recordSent_(stats, to, when, peopleStart) {
  if (!to.email) return;
  var s = stats[to.email] || (stats[to.email] = newSenderStat_(to));
  if (!s.name && to.name) s.name = to.name;
  s.sentTotal++;
  if (when >= peopleStart) s.sentRecent++;
}

function newSenderStat_(addr) {
  return {
    email: addr.email, name: addr.name || '', domain: addr.domain,
    count: 0, inboundRecent: 0, sentTotal: 0, sentRecent: 0,
    gcat: {}, kw: {}, subjects: [], last: 0, sampleId: '', hasUnsub: false
  };
}

function myAddresses_() {
  var me = {};
  try { me[Session.getEffectiveUser().getEmail().toLowerCase()] = true; } catch (e) { /* ignore */ }
  try { GmailApp.getAliases().forEach(function (a) { me[a.toLowerCase()] = true; }); } catch (e) { /* ignore */ }
  return me;
}

function clearAnalysisData_() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET.DATA);
  if (sheet) sheet.clear();
}

function loadAnalysisData_() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET.DATA);
  var stats = {};
  if (!sheet || sheet.getLastRow() < 1) return stats;
  sheet.getRange(1, 1, sheet.getLastRow(), 1).getValues().forEach(function (r) {
    if (!r[0]) return;
    var s = JSON.parse(r[0]);
    stats[s.email] = s;
  });
  return stats;
}

function saveAnalysisData_(stats) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET.DATA);
  if (!sheet) { sheet = ss.insertSheet(SHEET.DATA); sheet.hideSheet(); }
  sheet.clear();
  var rows = objectValues_(stats).map(function (s) { return [JSON.stringify(s)]; });
  if (rows.length) sheet.getRange(1, 1, rows.length, 1).setValues(rows);
}

/* ------------------------------------------------------------------ */
/* Suggestions sheet                                                   */
/* ------------------------------------------------------------------ */

var SUGGESTION_HEADERS = ['Use', 'Category', 'Label', 'Gmail search', 'Senders', 'Mails',
                          'Sample subjects', 'Inbox', 'Why'];

function writeSuggestions_(suggestions) {
  var sheet = getOrCreateSheet_(SHEET.SUGGESTIONS);
  sheet.clear();
  sheet.getRange(1, 1, 1, SUGGESTION_HEADERS.length).setValues([SUGGESTION_HEADERS]);
  var rows = suggestions.map(function (s) {
    var senders = s.senders.slice(0, 5).join(', ') + (s.senders.length > 5 ? ' +' + (s.senders.length - 5) + ' more' : '');
    return [s.use, safeText_(s.categoryLabel), safeText_(s.label), safeText_(s.query), safeText_(senders),
            s.mails, safeText_(s.samples.join(' | ')),
            s.keepInbox ? 'Keep in inbox' : 'Move out of inbox', safeText_(s.why)];
  });
  if (rows.length) {
    sheet.getRange(2, 1, rows.length, SUGGESTION_HEADERS.length).setValues(rows);
    sheet.getRange(2, 1, rows.length, 1)
      .setDataValidation(SpreadsheetApp.newDataValidation().requireCheckbox().build());
  }
  styleHeader_(sheet, SUGGESTION_HEADERS.length);
  sheet.setColumnWidth(3, 220);
  sheet.setColumnWidth(4, 360);
  sheet.setColumnWidth(5, 260);
  sheet.setColumnWidth(7, 380);
  sheet.setColumnWidth(9, 260);
  SpreadsheetApp.getActiveSpreadsheet().setActiveSheet(sheet);
}

function addSuggestionsToRules() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET.SUGGESTIONS);
  if (!sheet || sheet.getLastRow() < 2) { alert_('Run "1. Analyse my mailbox" first.'); return; }
  var values = sheet.getRange(2, 1, sheet.getLastRow() - 1, SUGGESTION_HEADERS.length).getValues();
  var rules = getOrCreateSheet_(SHEET.RULES);
  if (rules.getLastRow() === 0) {
    rules.getRange(1, 1, 1, RULE_HEADERS.length).setValues([RULE_HEADERS]);
    formatRulesSheet_(rules);
  }
  var existing = {};
  if (rules.getLastRow() > 1) {
    rules.getRange(2, 1, rules.getLastRow() - 1, 4).getValues().forEach(function (r) {
      existing[String(r[2]) + '\u0000' + String(r[3])] = true;
    });
  }
  var newRules = suggestionRowsToRules_(values).filter(function (r) { return !existing[r[2] + '\u0000' + r[3]]; });
  if (!newRules.length) { toast_('No new ticked suggestions to add.'); return; }
  rules.getRange(rules.getLastRow() + 1, 1, newRules.length, RULE_HEADERS.length).setValues(newRules);
  SpreadsheetApp.getActiveSpreadsheet().setActiveSheet(rules);
  toast_('Added ' + newRules.length + ' rules. Next: 3. Preview rules (dry run).');
}

/* ------------------------------------------------------------------ */
/* Quick audit                                                         */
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
      for (var m = 0; m < messagesByThread[t].length; m++) addAuditStat_(stats, messagesByThread[t][m]);
    }
    scannedThreads += threads.length;
    if (threads.length < size) break;
  }

  var list = objectValues_(stats);
  list.sort(function (a, b) { return b.count - a.count || (b.last - a.last); });
  var rows = list.map(function (s, i) {
    return [i + 1, safeText_(s.email), safeText_(s.name), safeText_(s.domain), s.count,
            s.unread, s.last, safeText_('from:(' + s.email + ')'), s.sampleId];
  });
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
       (stoppedEarly ? ' (stopped early: time limit, use a smaller search)' : ''));
  SpreadsheetApp.getActiveSpreadsheet().setActiveSheet(sheet);
  toast_('Found ' + rows.length + ' senders in ' + scannedThreads + ' threads.');
}

function addAuditStat_(stats, message) {
  var from = parseFrom_(message.getFrom());
  if (!from.email) return;
  var s = stats[from.email];
  var date = message.getDate();
  if (!s) {
    s = stats[from.email] = { email: from.email, name: from.name, domain: from.domain,
                              count: 0, unread: 0, last: date, sampleId: message.getId() };
  }
  s.count++;
  if (message.isUnread()) s.unread++;
  if (date > s.last) { s.last = date; s.sampleId = message.getId(); }
  if (!s.name && from.name) s.name = from.name;
}

/* ------------------------------------------------------------------ */
/* Unsubscribe links                                                   */
/* ------------------------------------------------------------------ */

function findUnsubscribeLinks() {
  var settings = getSettings_();
  var senders = getOrCreateSheet_(SHEET.SENDERS);
  if (senders.getLastRow() < 2) { alert_('Run "More tools > Audit senders (quick)" first.'); return; }
  var n = Math.min(settings.unsubTop, senders.getLastRow() - 1);
  var data = senders.getRange(2, 1, n, 9).getValues();
  var started = Date.now();
  var rows = [];

  for (var i = 0; i < data.length; i++) {
    if (timeUp_(started)) break;
    var email = String(data[i][1]).replace(/^'/, '');
    var header = '', post = '';
    try {
      var msg = GmailApp.getMessageById(data[i][8]);
      header = msg.getHeader('List-Unsubscribe') || '';
      post = msg.getHeader('List-Unsubscribe-Post') || '';
    } catch (e) { /* message deleted since the audit */ }
    var parsed = parseListUnsubscribe_(header);
    if (!parsed.https && !parsed.mailto) continue;
    rows.push([false, safeText_(email), data[i][4], safeText_(parsed.https || ''),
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
  var newRules = values.filter(function (r) { return r[1]; }).map(function (r) {
    var email = String(r[1]).replace(/^'/, '');
    return [false, 'From ' + email, 'from:(' + email + ')', labelFromDomain_(String(r[3])), true, false, true];
  });
  var rules = getOrCreateSheet_(SHEET.RULES);
  if (rules.getLastRow() === 0) {
    rules.getRange(1, 1, 1, RULE_HEADERS.length).setValues([RULE_HEADERS]);
    formatRulesSheet_(rules);
  }
  rules.getRange(rules.getLastRow() + 1, 1, newRules.length, RULE_HEADERS.length).setValues(newRules);
  ss.setActiveSheet(rules);
  toast_('Added ' + newRules.length + ' disabled rules. Review them, tick Enabled, then run 3. Preview.');
}

/* ------------------------------------------------------------------ */
/* 3. Preview (dry run)                                                */
/* ------------------------------------------------------------------ */

function previewRules() {
  var plan = buildPlan_();
  writePreview_(plan);
  var ok = plan.filter(function (p) { return p.valid; }).length;
  toast_('Preview ready: ' + ok + ' rules can be applied, about ' + totalLeaving_(plan) +
         ' existing threads would leave the inbox. Nothing was changed.');
  return plan;
}

function countThreads_(query, cap) {
  var total = 0;
  while (total < cap) {
    var n = GmailApp.search(query, total, Math.min(SEARCH_MAX, cap - total)).length;
    total += n;
    if (n < SEARCH_MAX) break;
  }
  return total;
}

function buildPlan_() {
  var settings = getSettings_();
  var rules = readRules_();
  var existingFilters = listFilters_();
  var labelIds = labelIdMap_();

  return rules.map(function (rule) {
    var p = { rule: rule, valid: false, problems: [], matches: '', leaving: 0, leavingText: '',
              labelExists: false, filterExists: false, actions: [] };
    p.problems = validateRule_(rule);
    if (!rule.enabled) { p.problems = ['Disabled']; return p; }
    if (p.problems.length) return p;
    try {
      var found = countThreads_(rule.query, settings.maxPerRule);
      p.matches = found >= settings.maxPerRule ? found + '+' : String(found);
      if (rule.skipInbox && rule.applyExisting) {
        p.leaving = countThreads_('(' + rule.query + ') in:inbox', settings.maxPerRule);
        p.leavingText = p.leaving >= settings.maxPerRule ? p.leaving + '+' : String(p.leaving);
      } else {
        p.leavingText = '0';
      }
    } catch (e) {
      p.problems.push('Gmail could not run this search: ' + e.message);
      return p;
    }
    var labelId = labelIds[rule.label.toLowerCase()];
    p.labelExists = !!labelId;
    p.filterExists = !!labelId && hasFilter_(existingFilters, rule, labelId);
    p.actions = planActions_(rule, p.labelExists, p.filterExists);
    p.valid = true;
    return p;
  });
}

function totalLeaving_(plan) {
  return plan.reduce(function (sum, p) { return sum + (p.valid ? p.leaving : 0); }, 0);
}

function writePreview_(plan) {
  var sheet = getOrCreateSheet_(SHEET.PREVIEW);
  sheet.clear();
  var headers = ['Rule name', 'Gmail search', 'Label', 'Matching threads',
                 'Existing threads leaving inbox', 'Planned actions', 'Status'];
  var rows = plan.map(function (p) {
    return [safeText_(p.rule.name), safeText_(p.rule.query), safeText_(p.rule.label), p.matches,
            p.leavingText, p.actions.join('\n'), p.valid ? 'Ready' : p.problems.join('; ')];
  });
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  if (rows.length) sheet.getRange(2, 1, rows.length, headers.length).setValues(rows);
  styleHeader_(sheet, headers.length);
  sheet.setColumnWidth(2, 360);
  sheet.setColumnWidth(6, 380);
  sheet.setColumnWidth(7, 240);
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
  var answer = ui.alert('Apply ' + ready.length + ' rules to your Gmail?',
    'This creates labels and Gmail filters for new mail, labels matching existing mail, and moves about ' +
    totalLeaving_(plan) + ' existing threads out of the inbox (they stay in All Mail and under their label). ' +
    'Nothing is deleted.\n\nThe Preview sheet shows every rule. Continue?', ui.ButtonSet.YES_NO);
  if (answer !== ui.Button.YES) { toast_('Cancelled. Nothing was changed.'); return; }

  var settings = getSettings_();
  var started = Date.now();
  var done = 0;
  for (var i = 0; i < ready.length; i++) {
    if (timeUp_(started)) break;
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
  if (timeUp_(started)) {
    log_('Apply', 'Stopped early because of the 6-minute limit. Run "4. Apply rules" again to finish; ' +
         'finished rules are skipped or simply re-checked.');
  }
  toast_('Applied ' + done + ' of ' + ready.length + ' rules. See the Log sheet. If it says it stopped early, run 4 again.');
}

function ensureLabel_(name) {
  var map = labelIdMap_();
  var parts = labelPrefixes_(name);
  var id = null;
  for (var i = 0; i < parts.length; i++) {
    id = map[parts[i].toLowerCase()];
    if (!id) {
      id = Gmail.Users.Labels.create({
        name: parts[i], labelListVisibility: 'labelShow', messageListVisibility: 'show'
      }, 'me').id;
      map[parts[i].toLowerCase()] = id;
    }
  }
  return id;
}

function createFilter_(rule, labelId) {
  return Gmail.Users.Settings.Filters.create(
    { criteria: { query: rule.query }, action: filterAction_(rule, labelId) }, 'me');
}

function filterAction_(rule, labelId) {
  var remove = [];
  if (rule.skipInbox) remove.push('INBOX');
  if (rule.markRead) remove.push('UNREAD');
  var action = { addLabelIds: [labelId] };
  if (remove.length) action.removeLabelIds = remove;
  return action;
}

function applyToExisting_(rule, max, started) {
  var label = GmailApp.getUserLabelByName(rule.label);
  var total = 0, offset = 0;
  // Archived threads drop out of an "in:inbox" search, so that search always restarts at 0.
  var query = rule.skipInbox ? '(' + rule.query + ') in:inbox' : rule.query;
  while (total < max && !timeUp_(started)) {
    var threads = GmailApp.search(query, rule.skipInbox ? 0 : offset, Math.min(SEARCH_PAGE, max - total));
    if (!threads.length) break;
    label.addToThreads(threads);
    if (rule.markRead) GmailApp.markThreadsRead(threads);
    if (rule.skipInbox) GmailApp.moveThreadsToArchive(threads);
    total += threads.length;
    offset += threads.length;
    if (!rule.skipInbox && threads.length < SEARCH_PAGE) break;
  }
  return total;
}

/* ------------------------------------------------------------------ */
/* Optional AI (Gemini)                                                */
/* ------------------------------------------------------------------ */

function setGeminiKey() {
  var ui = SpreadsheetApp.getUi();
  var res = ui.prompt('Gemini API key',
    'Paste your key from Google AI Studio. It is saved in this script\'s private user properties, ' +
    'not in the sheet, so people you share the sheet with cannot see it. Only senders the built-in rules ' +
    'could not sort are sent: the sender address and up to 3 subject lines, never email bodies. ' +
    'On Google\'s free tier, Google may use what you send to improve its products.', ui.ButtonSet.OK_CANCEL);
  if (res.getSelectedButton() !== ui.Button.OK) return;
  var key = res.getResponseText().trim();
  if (!/^[A-Za-z0-9_\-]{20,}$/.test(key)) { alert_('That does not look like an API key. Nothing was saved.'); return; }
  PropertiesService.getUserProperties().setProperty(AI_KEY_PROP, key);
  toast_('Key saved. Set "Use AI for unsorted senders" to TRUE on the Settings sheet to use it.');
}

function removeGeminiKey() {
  PropertiesService.getUserProperties().deleteProperty(AI_KEY_PROP);
  toast_('Gemini API key removed.');
}

function callGemini_(key, model, prompt) {
  var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent';
  var res = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-goog-api-key': key },
    muteHttpExceptions: true,
    payload: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0, responseMimeType: 'application/json' }
    })
  });
  if (res.getResponseCode() !== 200) {
    throw new Error('HTTP ' + res.getResponseCode() + ': ' + res.getContentText().slice(0, 200));
  }
  var body = JSON.parse(res.getContentText());
  var parts = body.candidates && body.candidates[0] && body.candidates[0].content && body.candidates[0].content.parts;
  return parts && parts[0] ? parts[0].text : '';
}

/* ------------------------------------------------------------------ */
/* Export and About                                                    */
/* ------------------------------------------------------------------ */

function exportFiltersXml() {
  var rules = readRules_().filter(function (r) { return r.enabled && !validateRule_(r).length; });
  if (!rules.length) { alert_('No enabled, valid rules to export.'); return; }
  var html = HtmlService.createHtmlOutput(
    '<p style="font-family:sans-serif">Copy this into a file named <b>mailFilters.xml</b>, then in Gmail open ' +
    'Settings &gt; Filters and Blocked Addresses &gt; Import filters.</p>' +
    '<textarea style="width:100%;height:340px;font-family:monospace" readonly>' +
    escapeXml_(buildFiltersXml_(rules)) + '</textarea>').setWidth(640).setHeight(440);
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

/** True when a filter with the same search, label and inbox action already exists. */
function hasFilter_(filters, rule, labelId) {
  var wantRemove = (filterAction_(rule, labelId).removeLabelIds || []).slice().sort().join(',');
  return filters.some(function (f) {
    var q = f.criteria && f.criteria.query;
    var add = (f.action && f.action.addLabelIds) || [];
    var remove = ((f.action && f.action.removeLabelIds) || []).slice().sort().join(',');
    return q === rule.query && add.indexOf(labelId) !== -1 && remove === wantRemove;
  });
}

/* ------------------------------------------------------------------ */
/* Sheet helpers                                                       */
/* ------------------------------------------------------------------ */

function readRules_() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET.RULES);
  if (!sheet || sheet.getLastRow() < 2) throw new Error('No Rules sheet found. Run "0. Set up sheets" first.');
  return sheet.getRange(2, 1, sheet.getLastRow() - 1, RULE_HEADERS.length).getValues()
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

function getCategories_() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET.CATEGORIES);
  var rows = [];
  if (sheet && sheet.getLastRow() > 1) rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 4).getValues();
  return parseCategories_(rows);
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

function toast_(message) { SpreadsheetApp.getActiveSpreadsheet().toast(message, 'Gmail Organizer', 10); }
function alert_(message) { SpreadsheetApp.getUi().alert(message); }
function timeUp_(started) { return Date.now() - started > TIME_BUDGET_MS; }

/* ------------------------------------------------------------------ */
/* Pure helpers (covered by tests/run-tests.js)                        */
/* ------------------------------------------------------------------ */

function objectValues_(obj) { return Object.keys(obj).map(function (k) { return obj[k]; }); }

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

/** Splits a To/Cc header into addresses, respecting quoted names with commas. */
function parseAddressList_(raw) {
  var out = [], cur = '', quoted = false, depth = 0;
  String(raw || '').split('').forEach(function (ch) {
    if (ch === '"') quoted = !quoted;
    if (!quoted && ch === '<') depth++;
    if (!quoted && ch === '>') depth = Math.max(0, depth - 1);
    if (ch === ',' && !quoted && depth === 0) { out.push(cur); cur = ''; } else { cur += ch; }
  });
  out.push(cur);
  return out.map(parseFrom_).filter(function (a) { return a.email; });
}

/** "mail.bank.co.uk" -> "bank.co.uk", "news.example.com" -> "example.com" */
function orgDomain_(domain) {
  var parts = String(domain || '').toLowerCase().split('.').filter(Boolean);
  if (parts.length <= 2) return parts.join('.');
  var sld = parts[parts.length - 2];
  var tld = parts[parts.length - 1];
  var take = (tld.length === 2 && /^(co|com|net|org|gov|ac|edu|ltd|plc|or|ne|go)$/.test(sld)) ? 3 : 2;
  return parts.slice(-take).join('.');
}

function isAutomatedLocal_(email) {
  var local = String(email || '').split('@')[0].toLowerCase();
  return AUTOMATED_LOCAL.test(local) ||
         /(^|[._+-])(no-?reply|noreply|notifications?|alerts?|bounces?)([._+-]|$)/.test(local);
}

function isFreeMail_(domain) { return FREE_MAIL_DOMAINS.indexOf(String(domain || '').toLowerCase()) !== -1; }

function knownCategory_(domain) {
  domain = String(domain || '').toLowerCase();
  var org = orgDomain_(domain);
  for (var cat in KNOWN_DOMAINS) {
    var list = KNOWN_DOMAINS[cat];
    for (var i = 0; i < list.length; i++) {
      if (domain === list[i] || org === list[i]) return cat;
    }
  }
  return '';
}

/** First category whose keywords appear in the subject, or ''. */
function keywordCategory_(subject) {
  var s = ' ' + String(subject || '').toLowerCase() + ' ';
  for (var i = 0; i < KEYWORDS.length; i++) {
    var words = KEYWORDS[i][1];
    for (var j = 0; j < words.length; j++) {
      if (keywordMatch_(s, words[j])) return KEYWORDS[i][0];
    }
  }
  return '';
}

function keywordMatch_(text, word) {
  var idx = text.indexOf(word);
  while (idx !== -1) {
    var before = text.charAt(idx - 1);
    var after = text.charAt(idx + word.length);
    var startOk = !/[a-z0-9]/.test(word.charAt(0)) || !/[a-z0-9]/.test(before);
    var endOk = !/[a-z0-9]/.test(word.charAt(word.length - 1)) || !/[a-z0-9]/.test(after);
    if (startOk && endOk) return true;
    idx = text.indexOf(word, idx + 1);
  }
  return false;
}

function topKey_(counts) {
  var best = '', n = 0;
  Object.keys(counts || {}).forEach(function (k) { if (counts[k] > n) { best = k; n = counts[k]; } });
  return { key: best, count: n };
}

/** Is this sender a person the user corresponds with? */
function isPerson_(s) {
  if (s.sentTotal > 0) return true;
  if (s.hasUnsub || isAutomatedLocal_(s.email) || knownCategory_(s.domain)) return false;
  return topKey_(s.gcat).key === 'primary';
}

/**
 * Decides one category for a sender without AI.
 * Order: person, known domain, subject keywords (half or more of its mail),
 * Gmail category, List-Unsubscribe, automated address, Gemini answer, else unsorted.
 */
function classifySender_(s) {
  if (isPerson_(s)) {
    return { category: 'people', reason: s.sentTotal > 0 ? 'You have written to them' : 'Personal mail in Primary' };
  }
  var known = knownCategory_(s.domain);
  if (known) return { category: known, reason: 'Well-known ' + known + ' sender' };
  var kw = topKey_(s.kw);
  if (kw.key && kw.count * 2 >= Math.max(s.count, 1)) return { category: kw.key, reason: 'Subjects look like ' + kw.key };
  var gc = topKey_(s.gcat);
  var map = { promotions: 'promotions', social: 'social', forums: 'newsletters', updates: 'notifications' };
  if (map[gc.key]) return { category: map[gc.key], reason: 'Gmail files it under ' + gc.key };
  if (s.hasUnsub) return { category: 'newsletters', reason: 'Mailing list (has an unsubscribe link)' };
  if (isAutomatedLocal_(s.email)) return { category: 'notifications', reason: 'Automated address' };
  if (s.aiCategory && s.aiCategory !== 'none') return { category: s.aiCategory, reason: 'Sorted by Gemini' };
  return { category: 'unsorted', reason: 'Could not tell' };
}

function displayLabelPart_(text) {
  return String(text || '').replace(/["\\/]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
}

function orgLabelName_(org) {
  var core = String(org || '').split('.')[0];
  return core ? core.charAt(0).toUpperCase() + core.slice(1) : 'Other';
}

function chunk_(list, size) {
  var out = [];
  for (var i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

/** Turns the "Keep-in-inbox subject words" setting into " -subject:(a OR b)". */
function inboxExclusion_(words) {
  var terms = String(words || '').split(',').map(function (w) { return w.trim(); }).filter(Boolean);
  return terms.length ? ' -subject:(' + terms.join(' OR ') + ')' : '';
}

function parseCategories_(rows) {
  var cats = {};
  CATEGORY_DEFAULTS.forEach(function (c) { cats[c[0]] = { use: true, label: c[1], keepInbox: c[2] }; });
  (rows || []).forEach(function (r) {
    var key = String(r[1]).trim().toLowerCase();
    if (!cats[key]) return;
    cats[key] = { use: toBool_(r[0]), label: displayLabelPart_(r[2]) || cats[key].label, keepInbox: toBool_(r[3]) };
  });
  cats.unsorted = { use: true, label: 'Other', keepInbox: false };
  return cats;
}

/**
 * Builds label suggestions from analysed sender statistics.
 * opts: { subLabelThreshold, peopleThreshold, inboxWords, categories }
 *
 * - Security codes: one subject rule, kept in the inbox.
 * - People: People/Name when mails both ways in the people window >= threshold, kept in the inbox.
 *   Their addresses are excluded from organisation rules, so personal mail never leaves the inbox.
 * - Organisations (grouped by domain; free-mail senders by address): own sub-label at or above
 *   the threshold, otherwise grouped under the category label.
 * - Rules that move mail out of the inbox exclude security-code subjects.
 */
function buildSuggestions_(senders, opts) {
  var cats = opts.categories || parseCategories_([]);
  var exclusion = inboxExclusion_(opts.inboxWords);
  var out = [];
  var groups = {}, people = [], personsByOrg = {};

  senders.forEach(function (s) {
    if (!s.count) return;
    var c = classifySender_(s);
    if (c.category === 'people') {
      if (!isFreeMail_(s.domain)) {
        var org = orgDomain_(s.domain);
        (personsByOrg[org] || (personsByOrg[org] = [])).push(s.email);
      }
      var recent = (s.inboundRecent || 0) + (s.sentRecent || 0);
      if (recent >= opts.peopleThreshold) people.push({ s: s, recent: recent });
      return; // other people get no rule, so their mail stays in the inbox
    }
    var free = isFreeMail_(s.domain);
    var key = free ? s.email : orgDomain_(s.domain);
    var g = groups[key] || (groups[key] = { key: key, isAddress: free, senders: [], mails: 0,
                                            byCat: {}, samples: [], reasons: {} });
    g.senders.push(s.email);
    g.mails += s.count;
    g.byCat[c.category] = (g.byCat[c.category] || 0) + s.count;
    g.reasons[c.category] = c.reason;
    (s.subjects || []).forEach(function (sub) { if (g.samples.length < 3) g.samples.push(sub); });
  });

  var secCount = senders.reduce(function (n, s) { return n + ((s.kw && s.kw.security) || 0); }, 0);
  if (cats.security.use && secCount > 0 && exclusion) {
    out.push({ use: true, category: 'security', categoryLabel: cats.security.label, label: cats.security.label,
      query: exclusion.replace(/^ -/, ''), senders: ['(any sender)'], mails: secCount, samples: [],
      keepInbox: true, why: 'Codes and sign-in alerts need to be seen at once' });
  }

  if (cats.people.use) {
    var used = {};
    people.sort(function (a, b) { return b.recent - a.recent; }).forEach(function (p) {
      var name = displayLabelPart_(p.s.name) || p.s.email.split('@')[0];
      if (used[name.toLowerCase()]) name += ' (' + p.s.domain + ')';
      used[name.toLowerCase()] = true;
      out.push({ use: true, category: 'people', categoryLabel: cats.people.label,
        label: cats.people.label + '/' + name, query: 'from:(' + p.s.email + ')', senders: [p.s.email],
        mails: p.s.count, samples: (p.s.subjects || []).slice(0, 3), keepInbox: true,
        why: p.recent + ' mails both ways recently; stays in the inbox so you still get notified' });
    });
  }

  function personExclusion(keys) {
    var list = [];
    keys.forEach(function (k) { (personsByOrg[k] || []).forEach(function (e) { list.push(e); }); });
    return list.length ? ' -from:(' + list.join(' OR ') + ')' : '';
  }

  var small = {};
  objectValues_(groups).sort(function (a, b) { return b.mails - a.mails; }).forEach(function (g) {
    var top = topKey_(g.byCat).key;
    var conf = cats[top];
    if (!conf || !conf.use) return;
    if (top !== 'unsorted' && g.mails >= opts.subLabelThreshold) {
      var sub = g.isAddress ? displayLabelPart_(g.key.split('@')[0]) : orgLabelName_(g.key);
      out.push({ use: true, category: top, categoryLabel: conf.label, label: conf.label + '/' + sub,
        query: 'from:(' + g.key + ')' + personExclusion([g.key]) + (conf.keepInbox ? '' : exclusion),
        senders: g.senders, mails: g.mails, samples: g.samples, keepInbox: conf.keepInbox,
        why: g.reasons[top] + '; ' + g.mails + ' mails' });
    } else {
      (small[top] || (small[top] = [])).push(g);
    }
  });

  Object.keys(small).forEach(function (cat) {
    var conf = cats[cat];
    chunk_(small[cat], MAX_FROM_PER_RULE).forEach(function (part) {
      var keys = part.map(function (g) { return g.key; });
      var senderList = [], samples = [], mails = 0;
      part.forEach(function (g) {
        mails += g.mails;
        senderList = senderList.concat(g.senders);
        g.samples.forEach(function (x) { if (samples.length < 3) samples.push(x); });
      });
      out.push({ use: cat !== 'unsorted', category: cat, categoryLabel: conf.label, label: conf.label,
        query: 'from:(' + keys.join(' OR ') + ')' + personExclusion(keys) + (conf.keepInbox ? '' : exclusion),
        senders: senderList, mails: mails, samples: samples, keepInbox: conf.keepInbox,
        why: cat === 'unsorted' ? 'Not sure what these are: check before ticking' :
             part.length + ' smaller senders grouped together' });
    });
  });

  var order = CATEGORY_DEFAULTS.map(function (c) { return c[0]; }).concat(['unsorted']);
  order.splice(order.indexOf('security'), 1);
  order.unshift('security');
  out.sort(function (a, b) { return order.indexOf(a.category) - order.indexOf(b.category) || b.mails - a.mails; });
  return out;
}

/** Suggestion sheet rows -> Rules rows (ticked rows only). */
function suggestionRowsToRules_(values) {
  var out = [];
  values.forEach(function (r) {
    if (!toBool_(r[0])) return;
    var label = String(r[2]).replace(/^'/, '');
    var query = String(r[3]).replace(/^'/, '');
    if (!label || !query) return;
    var keep = String(r[7]) === 'Keep in inbox';
    out.push([true, label, query, label, !keep, false, true]);
  });
  return out;
}

/** Prompt for Gemini: sender address and up to 3 subjects per sender, nothing else. */
function buildAiPrompt_(senders, allowed) {
  var lines = senders.map(function (s, i) {
    return JSON.stringify({ id: i, sender: s.email, subjects: (s.subjects || []).slice(0, 3) });
  });
  return 'You sort email senders into folders. Allowed categories: ' + allowed.join(', ') + ', none.\n' +
    'Use "none" when unsure. Reply with only a JSON array of objects {"id": number, "category": string}.\n' +
    'Senders:\n' + lines.join('\n');
}

/** Parses Gemini's JSON answer into {index: category}, keeping only allowed categories. */
function parseAiResponse_(text, allowed) {
  var out = {}, data;
  try { data = JSON.parse(String(text || '').replace(/^\s*```(json)?/, '').replace(/```\s*$/, '').trim()); }
  catch (e) { return out; }
  if (!Array.isArray(data)) return out;
  data.forEach(function (d) {
    if (!d || typeof d.id !== 'number') return;
    var c = String(d.category || '').toLowerCase().trim();
    if (allowed.indexOf(c) !== -1) out[d.id] = c;
  });
  return out;
}

/** RFC 2369 List-Unsubscribe header -> first https and mailto targets. */
function parseListUnsubscribe_(header) {
  var out = { https: null, mailto: null };
  var re = /<([^>]+)>/g, m;
  while ((m = re.exec(String(header || ''))) !== null) {
    var target = m[1].trim();
    if (!out.https && /^https:\/\//i.test(target)) out.https = target;
    if (!out.mailto && /^mailto:/i.test(target)) out.mailto = target;
  }
  return out;
}

/** RFC 8058 one-click unsubscribe support. */
function isOneClick_(postHeader) { return /list-unsubscribe\s*=\s*one-click/i.test(String(postHeader || '')); }

/** Stops text from an email header being read as a spreadsheet formula. */
function safeText_(value) {
  var s = String(value === null || value === undefined ? '' : value);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function toBool_(v) {
  if (v === true) return true;
  return /^(true|yes|y|1|x)$/i.test(String(v).trim());
}

function parseSettings_(values) {
  function num(key, min, max) {
    var n = parseInt(values[key], 10);
    if (isNaN(n)) n = DEFAULT_SETTINGS[key];
    return Math.max(min, Math.min(max, n));
  }
  function str(key) {
    var v = values[key];
    return (v === undefined || v === null || String(v).trim() === '') ? String(DEFAULT_SETTINGS[key]) : String(v).trim();
  }
  var words = values['Keep-in-inbox subject words'];
  return {
    windowMonths: num('Analysis window (months)', 1, 60),
    subLabelThreshold: num('Sender sub-label threshold (mails)', 2, 10000),
    peopleThreshold: num('People label threshold (mails both ways)', 1, 10000),
    peopleMonths: num('People window (months)', 1, 60),
    inboxWords: words === undefined ? DEFAULT_SETTINGS['Keep-in-inbox subject words'] : String(words),
    useAi: toBool_(values['Use AI for unsorted senders (TRUE/FALSE)']),
    aiModel: str('AI model'),
    auditSearch: str('Audit search'),
    maxThreads: num('Max threads to scan', 1, 10000),
    unsubTop: num('Senders to check for unsubscribe links', 1, 500),
    maxPerRule: num('Max threads to update per rule', 1, 10000)
  };
}

function addMonths_(date, months) {
  var d = new Date(date.getTime());
  d.setMonth(d.getMonth() + months);
  return d;
}

function formatGmailDate_(d) {
  return d.getFullYear() + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + ('0' + d.getDate()).slice(-2);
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
  if (rule.query && /^(in:anywhere|\*)$/i.test(rule.query)) problems.push('Search matches all mail, make it more specific');
  if (rule.query && rule.query.length > 1400) problems.push('Gmail search is too long for a filter, split it');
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
    actions.push('Label existing matching mail' + (rule.skipInbox ? ' and move it out of the inbox' : ', keep it in the inbox'));
  } else if (rule.skipInbox) {
    actions.push('Existing mail stays in the inbox (tick "Apply to existing mail" to move it)');
  }
  return actions;
}

function labelFromDomain_(domain) { return orgLabelName_(orgDomain_(domain)); }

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
