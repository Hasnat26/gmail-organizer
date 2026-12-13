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
    'Apply to existing matching mail (archive from inbox)'
  ]);
  eq(ctx.planActions_({ label: 'L', applyExisting: false }, true, true),
     ['Use existing label "L"', 'Filter already exists (skip)']);
});
test('labelFromDomain_', () => {
  assert.strictEqual(ctx.labelFromDomain_('news.example.com'), 'Example');
  assert.strictEqual(ctx.labelFromDomain_('shop.co'), 'Shop');
  assert.strictEqual(ctx.labelFromDomain_(''), 'Other');
});
test('parseSettings_ defaults and clamps', () => {
  eq(ctx.parseSettings_({}), { auditSearch: 'newer_than:180d -in:sent -in:chats', maxThreads: 1000, unsubTop: 50, maxPerRule: 500 });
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

console.log('\n' + passed + ' tests passed');
