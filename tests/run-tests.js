// Unit tests for the pure helpers in src/Code.gs.
// Run with: node tests/run-tests.js   (no dependencies needed)
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const code = fs.readFileSync(path.join(__dirname, '..', 'src', 'Code.gs'), 'utf8');
const ctx = {};
vm.createContext(ctx);
vm.runInContext(code, ctx, { filename: 'Code.gs' });

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok   ' + name); }
  catch (e) { console.error('FAIL ' + name + '\n     ' + e.message); process.exitCode = 1; }
}
const eq = (a, b) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), b);

test('parseFrom_ with display name', () => {
  eq(ctx.parseFrom_('"Jane Doe" <Jane@Example.com>'), { name: 'Jane Doe', email: 'jane@example.com', domain: 'example.com' });
});
test('parseFrom_ bare address', () => {
  eq(ctx.parseFrom_('alerts@shop.example.org'), { name: '', email: 'alerts@shop.example.org', domain: 'shop.example.org' });
});
test('parseFrom_ empty', () => {
  eq(ctx.parseFrom_(''), { name: '', email: '', domain: '' });
});
test('parseListUnsubscribe_ both targets', () => {
  eq(ctx.parseListUnsubscribe_('<mailto:unsub@example.com?subject=stop>, <https://example.com/u?id=1>'),
     { https: 'https://example.com/u?id=1', mailto: 'mailto:unsub@example.com?subject=stop' });
});
test('parseListUnsubscribe_ ignores http and junk', () => {
  eq(ctx.parseListUnsubscribe_('<http://insecure.example.com/u>'), { https: null, mailto: null });
  eq(ctx.parseListUnsubscribe_(''), { https: null, mailto: null });
});
test('isOneClick_', () => {
  assert.strictEqual(ctx.isOneClick_('List-Unsubscribe=One-Click'), true);
  assert.strictEqual(ctx.isOneClick_(''), false);
});
test('safeText_ blocks formulas', () => {
  assert.strictEqual(ctx.safeText_('=HYPERLINK("x")'), '\'=HYPERLINK("x")');
  assert.strictEqual(ctx.safeText_('+1'), "'+1");
  assert.strictEqual(ctx.safeText_('-x'), "'-x");
  assert.strictEqual(ctx.safeText_('@x'), "'@x");
  assert.strictEqual(ctx.safeText_('normal'), 'normal');
  assert.strictEqual(ctx.safeText_(null), '');
});
test('toBool_', () => {
  assert.strictEqual(ctx.toBool_(true), true);
  assert.strictEqual(ctx.toBool_('TRUE'), true);
  assert.strictEqual(ctx.toBool_('yes'), true);
  assert.strictEqual(ctx.toBool_(false), false);
  assert.strictEqual(ctx.toBool_(''), false);
});
test('validateRule_ accepts a good rule', () => {
  eq(ctx.validateRule_({ name: 'Receipts', query: 'subject:receipt', label: 'Receipts' }), []);
});
test('validateRule_ rejects empty fields and system labels', () => {
  assert.strictEqual(ctx.validateRule_({ name: '', query: '', label: '' }).length, 3);
  assert.ok(ctx.validateRule_({ name: 'x', query: 'y', label: 'inbox' })[0].includes('system label'));
  assert.ok(ctx.validateRule_({ name: 'x', query: 'y', label: 'A//B' }).length === 1);
  assert.ok(ctx.validateRule_({ name: 'x', query: 'in:anywhere', label: 'Z' }).length === 1);
});
test('labelPrefixes_', () => {
  eq(ctx.labelPrefixes_('Finance/Bank/Statements'), ['Finance', 'Finance/Bank', 'Finance/Bank/Statements']);
  eq(ctx.labelPrefixes_('Solo'), ['Solo']);
});
test('planActions_', () => {
  const r = { label: 'Promotions', skipInbox: true, markRead: true, applyExisting: true };
  eq(ctx.planActions_(r, false, false), [
    'Create label "Promotions"',
    'Create filter: label new mail, skip inbox, mark as read',
    'Label existing matching mail and move it out of the inbox'
  ]);
  eq(ctx.planActions_({ label: 'S', skipInbox: false, applyExisting: true }, true, false)[2],
     'Label existing matching mail, keep it in the inbox');
  assert.ok(ctx.planActions_({ label: 'S', skipInbox: true, applyExisting: false }, true, false)[2]
    .startsWith('Existing mail stays in the inbox'));
  eq(ctx.planActions_({ label: 'L', applyExisting: false }, true, true),
     ['Use existing label "L"', 'Filter already exists (skip)']);
});
test('labelFromDomain_', () => {
  assert.strictEqual(ctx.labelFromDomain_('news.example.com'), 'Example');
  assert.strictEqual(ctx.labelFromDomain_('shop.co'), 'Shop');
  assert.strictEqual(ctx.labelFromDomain_(''), 'Other');
});
test('parseSettings_ defaults and clamps', () => {
  const d = ctx.parseSettings_({});
  assert.strictEqual(d.windowMonths, 12);
  assert.strictEqual(d.subLabelThreshold, 10);
  assert.strictEqual(d.peopleThreshold, 5);
  assert.strictEqual(d.peopleMonths, 3);
  assert.strictEqual(d.useAi, false);
  assert.strictEqual(d.aiModel, 'gemini-3.5-flash-lite');
  assert.strictEqual(d.maxPerRule, 2000);
  assert.ok(d.inboxWords.includes('OTP'));
  assert.strictEqual(ctx.parseSettings_({ 'Use AI for unsorted senders (TRUE/FALSE)': 'TRUE' }).useAi, true);
  assert.strictEqual(ctx.parseSettings_({ 'Keep-in-inbox subject words': '' }).inboxWords, '');
  eq(ctx.parseSettings_({ 'Max threads to scan': 999999, 'Audit search': 'in:inbox' }).maxThreads, 10000);
});
test('buildFiltersXml_ escapes and maps actions', () => {
  const xml = ctx.buildFiltersXml_([{ query: 'from:(a@example.com) "x & y"', label: 'News', skipInbox: true, markRead: false }]);
  assert.ok(xml.startsWith("<?xml version='1.0' encoding='UTF-8'?>"));
  assert.ok(xml.includes("name='hasTheWord' value='from:(a@example.com) &quot;x &amp; y&quot;'"));
  assert.ok(xml.includes("name='shouldArchive' value='true'"));
  assert.ok(!xml.includes('shouldMarkAsRead'));
});
test('example rules all start disabled', () => {
  assert.ok(ctx.EXAMPLE_RULES.every(r => r[0] === false));
  assert.ok(ctx.EXAMPLE_RULES.every(r => r.length === ctx.RULE_HEADERS.length));
});

// ---- v0.2: analysis and suggestions ----

function stat(o) {
  const at = o.email.lastIndexOf('@');
  return Object.assign({ name: '', domain: o.email.slice(at + 1), count: 0, inboundRecent: 0, sentTotal: 0,
    sentRecent: 0, gcat: {}, kw: {}, subjects: [], hasUnsub: false }, o);
}
const OPTS = () => ({ subLabelThreshold: 10, peopleThreshold: 5,
  inboxWords: 'OTP, "verification code"', categories: ctx.parseCategories_([]) });

test('parseAddressList_ handles quoted commas', () => {
  const list = ctx.parseAddressList_('"Doe, Jane" <jane@example.com>, bob@example.org,');
  eq(list.map(a => a.email), ['jane@example.com', 'bob@example.org']);
  assert.strictEqual(list[0].name, 'Doe, Jane');
});
test('orgDomain_', () => {
  assert.strictEqual(ctx.orgDomain_('mail.news.example.com'), 'example.com');
  assert.strictEqual(ctx.orgDomain_('alerts.bank.co.uk'), 'bank.co.uk');
  assert.strictEqual(ctx.orgDomain_('example.org'), 'example.org');
  assert.strictEqual(ctx.orgDomain_(''), '');
});
test('keywordCategory_ uses whole words', () => {
  assert.strictEqual(ctx.keywordCategory_('Your OTP is 123456'), 'security');
  assert.strictEqual(ctx.keywordCategory_('Your order has shipped'), 'deliveries');
  assert.strictEqual(ctx.keywordCategory_('Weekly digest #12'), 'newsletters');
  assert.strictEqual(ctx.keywordCategory_('50% off everything'), 'promotions');
  assert.strictEqual(ctx.keywordCategory_('Notes from the hotpot dinner'), '');   // "otp" inside a word
  assert.strictEqual(ctx.keywordCategory_('Lunch on Friday?'), '');
});
test('isAutomatedLocal_', () => {
  assert.ok(ctx.isAutomatedLocal_('noreply@example.com'));
  assert.ok(ctx.isAutomatedLocal_('no-reply@example.com'));
  assert.ok(ctx.isAutomatedLocal_('shop.notifications@example.com'));
  assert.ok(!ctx.isAutomatedLocal_('jane.doe@example.com'));
});
test('classifySender_ order', () => {
  assert.strictEqual(ctx.classifySender_(stat({ email: 'jane@example.com', sentTotal: 2, count: 3 })).category, 'people');
  assert.strictEqual(ctx.classifySender_(stat({ email: 'service@paypal.com', count: 4 })).category, 'finance');
  assert.strictEqual(ctx.classifySender_(stat({ email: 'news@example.net', count: 4, kw: { receipts: 3 } })).category, 'receipts');
  assert.strictEqual(ctx.classifySender_(stat({ email: 'hi@example.net', count: 4, gcat: { promotions: 4 } })).category, 'promotions');
  assert.strictEqual(ctx.classifySender_(stat({ email: 'x@example.net', count: 4, gcat: { primary: 4 }, hasUnsub: true })).category, 'newsletters');
  assert.strictEqual(ctx.classifySender_(stat({ email: 'x@example.net', count: 4, gcat: { primary: 4 } })).category, 'people');
  assert.strictEqual(ctx.classifySender_(stat({ email: 'noreply@example.net', count: 4 })).category, 'notifications');
  assert.strictEqual(ctx.classifySender_(stat({ email: 'x@example.net', count: 1, gcat: { other: 1 } })).category, 'unsorted');
  assert.strictEqual(ctx.classifySender_(stat({ email: 'x@example.net', count: 1, aiCategory: 'travel' })).category, 'travel');
});
test('inboxExclusion_', () => {
  assert.strictEqual(ctx.inboxExclusion_('OTP, "verification code"'), ' -subject:(OTP OR "verification code")');
  assert.strictEqual(ctx.inboxExclusion_(''), '');
});
test('parseCategories_ renames and switches off', () => {
  const c = ctx.parseCategories_([[true, 'finance', 'Money', false], [false, 'social', 'Social', false]]);
  assert.strictEqual(c.finance.label, 'Money');
  assert.strictEqual(c.social.use, false);
  assert.strictEqual(c.security.keepInbox, true);
  assert.strictEqual(c.unsorted.label, 'Other');
});
test('buildSuggestions_ security rule stays in inbox', () => {
  const s = ctx.buildSuggestions_([stat({ email: 'noreply@example.com', count: 3, kw: { security: 3 } })], OPTS());
  const sec = s.find(x => x.category === 'security');
  assert.ok(sec && sec.keepInbox);
  assert.strictEqual(sec.query, 'subject:(OTP OR "verification code")');
  assert.strictEqual(s[0].category, 'security');
});
test('buildSuggestions_ people label at threshold, kept in inbox', () => {
  const s = ctx.buildSuggestions_([
    stat({ email: 'pat@example.com', name: 'Pat Lee', count: 3, inboundRecent: 3, sentTotal: 2, sentRecent: 2 }),
    stat({ email: 'sam@example.com', name: 'Sam', count: 1, inboundRecent: 1, sentTotal: 1, sentRecent: 1 })
  ], OPTS());
  const people = s.filter(x => x.category === 'people');
  assert.strictEqual(people.length, 1);
  assert.strictEqual(people[0].label, 'People/Pat Lee');
  assert.strictEqual(people[0].query, 'from:(pat@example.com)');
  assert.ok(people[0].keepInbox);
});
test('buildSuggestions_ sub-label for big senders, group for small ones', () => {
  const s = ctx.buildSuggestions_([
    stat({ email: 'orders@shop.example.com', count: 12, kw: { receipts: 12 } }),
    stat({ email: 'orders@tiny.example.org', count: 2, kw: { receipts: 2 } }),
    stat({ email: 'billing@other.example.net', count: 3, kw: { receipts: 3 } })
  ], OPTS());
  const big = s.find(x => x.label === 'Receipts & Orders/Example' && x.query.startsWith('from:(example.com)'));
  assert.ok(big, 'sub-label for example.com');
  assert.ok(!big.keepInbox);
  assert.ok(big.query.endsWith(' -subject:(OTP OR "verification code")'), 'security codes excluded');
  const grouped = s.find(x => x.label === 'Receipts & Orders');
  assert.ok(grouped.query.startsWith('from:(example.net OR example.org)'));
  assert.strictEqual(grouped.mails, 5);
});
test('buildSuggestions_ keeps colleagues at a company domain in the inbox', () => {
  const s = ctx.buildSuggestions_([
    stat({ email: 'news@corp.example.com', count: 20, gcat: { promotions: 20 } }),
    stat({ email: 'alex@corp.example.com', count: 2, sentTotal: 1, sentRecent: 1 })
  ], OPTS());
  const promo = s.find(x => x.category === 'promotions');
  assert.ok(promo.query.includes(' -from:(alex@corp.example.com)'));
});
test('buildSuggestions_ free-mail senders are grouped by address', () => {
  const s = ctx.buildSuggestions_([stat({ email: 'noreply.deals@gmail.com', count: 11, gcat: { promotions: 11 } })], OPTS());
  assert.ok(s.some(x => x.query.startsWith('from:(noreply.deals@gmail.com)')));
});
test('buildSuggestions_ unsorted is left unticked', () => {
  const s = ctx.buildSuggestions_([stat({ email: 'x@example.net', count: 1, gcat: { other: 1 } })], OPTS());
  const other = s.find(x => x.category === 'unsorted');
  assert.strictEqual(other.use, false);
  assert.strictEqual(other.label, 'Other');
});
test('suggestionRowsToRules_ maps inbox choice and apply-to-existing', () => {
  const rows = ctx.suggestionRowsToRules_([
    [true, 'Jobs', 'Jobs', 'from:(example.com)', '', 3, '', 'Move out of inbox', ''],
    [true, 'People', 'People/Pat', 'from:(pat@example.com)', '', 6, '', 'Keep in inbox', ''],
    [false, 'Social', 'Social', 'category:social', '', 9, '', 'Move out of inbox', '']
  ]);
  eq(rows, [[true, 'Jobs', 'from:(example.com)', 'Jobs', true, false, true],
            [true, 'People/Pat', 'from:(pat@example.com)', 'People/Pat', false, false, true]]);
});
test('buildAiPrompt_ sends only address and subjects', () => {
  const p = ctx.buildAiPrompt_([stat({ email: 'a@example.com', subjects: ['One', 'Two', 'Three', 'Four'], sampleId: 'secret-id' })], ['jobs', 'travel']);
  assert.ok(p.includes('"sender":"a@example.com"'));
  assert.ok(p.includes('"Three"') && !p.includes('Four') && !p.includes('secret-id'));
});
test('parseAiResponse_ keeps allowed categories only', () => {
  eq(ctx.parseAiResponse_('```json\n[{"id":0,"category":"Jobs"},{"id":1,"category":"hacking"},{"id":2,"category":"none"}]\n```', ['jobs']), { 0: 'jobs' });
  eq(ctx.parseAiResponse_('not json', ['jobs']), {});
});
test('validateRule_ rejects very long searches', () => {
  assert.strictEqual(ctx.validateRule_({ name: 'x', query: 'a'.repeat(1500), label: 'L' }).length, 1);
});
test('formatGmailDate_ and addMonths_', () => {
  const d = ctx.addMonths_(new Date(2026, 11, 13), -3);
  assert.strictEqual(ctx.formatGmailDate_(d), '2026/09/13');
});
test('example rules that skip the inbox also apply to existing mail', () => {
  assert.ok(ctx.EXAMPLE_RULES.every(r => !r[4] || r[6] === true));
});

console.log('\n' + passed + ' tests passed');
