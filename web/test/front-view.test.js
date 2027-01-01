'use strict';
// The front page in the browser (front/front.js): draws the edition as text, and follows the live news without
// moving the reader, taking the focus away or asking too often.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createFrontPage } = require('../front-page');
const { DEFAULT_SETTING } = require('../front-setting');
const { HOSTILE, FakeDocument, parseHtml, elements } = require('./harness');

const FRONT = path.join(__dirname, '..', 'front');
const template = fs.readFileSync(path.join(FRONT, 'page.html'), 'utf8');
const script = fs.readFileSync(path.join(FRONT, 'front.js'), 'utf8');
const AT = '2026-12-31T22:57:21.000Z';
const story = (n, lines = []) => ({ kind: 'gone', art: 'grave', at: AT, headline: `Headline ${n}`, body: `Body ${n}`, lines });
const edition = (over = {}) => ({
  state: 'live', generatedAt: '2026-12-31T23:50:00.000Z', lead: story('L', [{ at: AT, text: 'Line L' }]), stories: [story(1), story(2), story(3)],
  justIn: [{ at: AT, text: 'Just 1' }, { at: AT, text: 'Just 2' }], bar: { town: 'Town', ruler: 'Queen Ann, one day on it', alive: '122 alive' },
  day: { title: 'The last 24 hours', deaths: 543, weddings: 21, births: 1, note: 'Nobody was playing.' }, ad: { title: 'Ad title', text: 'Ad text', button: 'Ad button', note: 'Ad note' }, ...over,
});

async function open(first, next) {
  const html = createFrontPage({ getEvents: () => [], getRealm: () => ({}), getHistory: () => [], setting: DEFAULT_SETTING, language: {}, template, siteUrl: '', now: () => 0, log() {} }).html();
  const doc = new FakeDocument(html.slice(html.search(/<body/i)));
  doc.hidden = false;
  const block = doc.getElementById('edition');
  block.textContent = JSON.stringify({ edition: first, art: DEFAULT_SETTING.art });
  doc.createElementNS = (ns, tag) => doc.createElement(tag);
  const t = { now: 1000000, timers: [], intervals: [], fetched: [], sources: [] };
  const ctx = {
    document: doc, console, Intl, JSON, Date: class extends Date { static now() { return t.now; } },
    fetch: async (url) => { t.fetched.push(url); const r = next ? next(t.fetched.length) : first; if (r instanceof Error) throw r; return r.status ? r : { ok: true, json: async () => JSON.parse(JSON.stringify(r)) }; },
    EventSource: class { constructor(u) { this.url = u; this.on = {}; t.sources.push(this); } addEventListener(k, f) { this.on[k] = f; } },
    setTimeout: (fn, ms) => { t.timers.push({ fn, at: t.now + ms }); return t.timers.length; }, clearTimeout: () => {},
    setInterval: (fn, ms) => { t.intervals.push({ fn, ms }); return 1; },
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(script, ctx, { filename: 'front.js' });
  const settle = async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setImmediate(r)); };
  return { doc, t, settle, el: (id) => doc.getElementById(id), text: () => doc.querySelector('.paper').textContent,   // what is seen, without the data block
    news: async () => { t.sources[0].on.news({ data: '{}' }); await settle(); },
    pass: async (ms) => { t.now += ms; const due = t.timers.filter((x) => x.at <= t.now); t.timers = t.timers.filter((x) => x.at > t.now); due.forEach((x) => x.fn()); await settle(); },
    show: async (v) => { doc.hidden = !v; doc.dispatch(doc.documentElement, 'visibilitychange'); await settle(); } };
}
// built nodes in the fake DOM keep no markup: list their tags and attribute names
const outline = (n) => (n.children || []).flatMap((c) => [c.tagName + '[' + c.attributeNames.join(',') + ']', ...outline(c)]);

test('a full edition is all there', async () => {
  const p = await open(edition());
  for (const s of ['Headline L', 'Body L', 'Line L', 'Headline 1', 'Headline 3', 'Just 2', 'Town', 'Queen Ann, one day on it', '122 alive', 'Ad title', 'Ad text', 'Ad button', 'Ad note', '543', '21', 'Nobody was playing.']) assert.ok(p.text().includes(s), s);
  assert.equal(p.el('stories').children.length, 3);
  assert.equal(p.el('ad-button').getAttribute('href'), '/play/');
  assert.ok(p.el('lead-art').children.length > 0, 'the picture');
});

test('one wedding and one birth read as one', async () => {
  const p = await open(edition({ day: { title: 'The last hour', deaths: 1, weddings: 1, births: 1, note: '' } }));
  assert.match(p.el('day').textContent, /1 death, 1 wedding, 1 birth\./);
  assert.equal(p.el('day-title').textContent, 'The last hour');
  const two = await open(edition({ day: { title: 'T', deaths: 2, weddings: 0, births: 2, note: '' } }));
  assert.match(two.el('day').textContent, /2 deaths, 0 weddings, 2 births\./);
});

test('fewer stories, no day, no ruler: no empty boxes', async () => {
  const p = await open(edition({ stories: [story(1)], day: null, justIn: [], bar: { town: 'Town', ruler: '', alive: '' } }));
  assert.equal(p.el('stories').children.length, 1);
  assert.deepEqual([p.el('day-box').hidden, p.el('just-in-box').hidden, p.el('bar-ruler').hidden, p.el('bar-alive').hidden], [true, true, true, true]);
  const none = await open(edition({ stories: [] }));
  assert.equal(none.el('stories').hidden, true);
});

test('quiet and delayed editions have a lead without a picture or time, and the way in', async () => {
  for (const state of ['quiet', 'delayed']) {
    const p = await open(edition({ state, lead: { kind: '', art: '', at: '', headline: 'Nothing', body: 'Much', lines: [] }, stories: [], justIn: [] }));
    assert.ok(p.text().includes('Nothing'));
    assert.deepEqual([p.el('lead-art').hidden, p.el('lead-time').hidden, p.el('lead-lines').hidden], [true, true, true]);
    assert.equal(p.el('ad-button').textContent, 'Ad button');
  }
});

test('hostile names are only text, in every slot', async () => {
  const swap = (v) => JSON.parse(JSON.stringify(edition()), (k, x) => (typeof x === 'string' && !['at', 'art', 'kind', 'state', 'generatedAt'].includes(k) ? v : x));
  const [bad, good] = [await open(swap(HOSTILE)), await open(swap('Bob'))];
  assert.deepEqual(outline(bad.doc.documentElement), outline(good.doc.documentElement));
  assert.equal(bad.el('lead-headline').textContent, HOSTILE);
  assert.doesNotMatch(script, /innerHTML|insertAdjacentHTML|document\.write|outerHTML/);
});

test('five news items at once ask for one new edition, and the next ask waits 15 seconds', async () => {
  const p = await open(edition(), () => edition({ lead: story('NEW') }));
  await p.pass(20000);
  for (let i = 0; i < 5; i++) await p.news();
  assert.deepEqual(p.t.fetched, ['/api/front']);
  assert.ok(p.text().includes('Headline NEW') && !p.text().includes('Headline L'));
  await p.pass(14000); assert.equal(p.t.fetched.length, 1);
  await p.pass(1001); assert.equal(p.t.fetched.length, 2, 'the items that came meanwhile are asked for once');
  await p.pass(60000); assert.equal(p.t.fetched.length, 2);
});

test('it also looks once a minute, in case the live feed is gone', async () => {
  const p = await open(edition());
  assert.equal(p.t.intervals[0].ms, 60000);
  await p.pass(60000); p.t.intervals[0].fn(); await p.settle();
  assert.equal(p.t.fetched.length, 1);
});

test('a hidden tab asks for nothing, and catches up when it is shown', async () => {
  const p = await open(edition());
  await p.pass(60000); await p.show(false); await p.news(); p.t.intervals[0].fn(); await p.settle();
  assert.equal(p.t.fetched.length, 0);
  await p.show(true);
  assert.equal(p.t.fetched.length, 1);
});

test('an update redraws only what changed, and the button keeps the focus', async () => {
  const p = await open(edition(), () => edition({ ad: { title: 'Ad title', text: 'New ruler', button: 'Ad button', note: 'Ad note' } }));
  const button = p.el('ad-button');
  const first = p.el('stories').children[0];
  const lead = p.el('lead').className;
  button.focus();
  await p.pass(20000); await p.news();
  assert.ok(p.text().includes('New ruler'));
  assert.equal(p.el('ad-button'), button);
  assert.equal(p.doc.activeElement, button);
  assert.equal(p.el('stories').children[0], first, 'stories were not rebuilt');
  assert.equal(p.el('lead').className, lead, 'the lead did not fade in again');
});

test('a new lead fades in; the first one does not', async () => {
  const p = await open(edition(), () => edition({ lead: story('NEW') }));
  assert.ok(!p.el('lead').classList.contains('fresh'));
  await p.pass(20000); await p.news();
  assert.ok(p.el('lead').classList.contains('fresh'));
});

test('an answer that arrives after a newer one is ignored', async () => {
  const slow = [];
  const p = await open(edition(), (n) => ({ status: 200, ok: true, json: () => new Promise((done) => { slow[n] = () => done(edition({ lead: story('ANSWER' + n) })); }) }));
  await p.pass(20000); await p.news();
  await p.pass(16000); await p.news();
  assert.equal(p.t.fetched.length, 2);
  slow[2](); await p.settle();
  slow[1](); await p.settle();
  assert.ok(p.text().includes('Headline ANSWER2'));
});

test('a failed or broken answer leaves the page as it is', async () => {
  const answers = [new Error('offline'), { status: 502, ok: false, json: async () => ({}) }, { status: 200, ok: true, json: async () => { throw new Error('not JSON'); } }, { status: 200, ok: true, json: async () => null }];
  const p = await open(edition(), (n) => answers[n - 1]);
  const before = p.text();
  for (let i = 0; i < answers.length; i++) { await p.pass(20000); await p.news(); }
  assert.equal(p.t.fetched.length, answers.length);
  assert.equal(p.text(), before);
});

test('the page works for a keyboard and a screen reader', () => {
  const els = elements(parseHtml(template));
  assert.equal(els.filter((e) => e.tag === 'h1').length, 1);
  assert.equal(els.find((e) => e.tag === 'html').attrs.lang, 'en');
  const first = els.find((e) => e.tag === 'a');
  assert.equal(first.attrs.href, '#main', 'the skip link comes first');
  assert.ok(els.some((e) => e.tag === 'main' && e.attrs.id === 'main'));
  const css = fs.readFileSync(path.join(FRONT, 'front.css'), 'utf8');
  assert.match(css, /:focus-visible\s*\{[^}]*outline:/);
  assert.match(css, /prefers-reduced-motion: reduce/);
});
