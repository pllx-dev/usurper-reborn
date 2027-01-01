'use strict';
// The front page on the server (front-page.js): the edition it puts together, the page it fills, and which
// requests it answers. Whatever breaks behind it, the page still loads with the way into the game.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createFrontPage, openFrontPage, frontRoute } = require('../front-page');
const { loadSetting, DEFAULT_SETTING } = require('../front-setting');
const { HOSTILE, elements, textOf, shape } = require('./harness');

const WEB = path.join(__dirname, '..');
const NOW = Date.UTC(2026, 11, 31, 23, 50);
const language = JSON.parse(fs.readFileSync(path.join(WEB, '..', 'Localization', 'en.json'), 'utf8'));
const template = fs.readFileSync(path.join(WEB, 'front', 'page.html'), 'utf8');
const station = loadSetting(path.join(__dirname, 'fixtures', 'setting-station.json'), fs, assert.fail);
const row = (message, minutesAgo = 5) => ({ id: 1, message, category: 'npc', time: new Date(NOW - minutesAgo * 60000).toISOString().slice(0, 19).replace('T', ' ') });
const death = (victim = 'Ondine Ashwick', killer = 'Liesel Bramblewood') => row(`☠ ${victim} has been slain by ${killer} and will not return. The realm mourns.`);
const hour = (players = 0, ago = 0) => ({ taken_at: new Date(Date.UTC(2026, 11, 31, 23) - ago * 3600000).toISOString(), npcs_alive: 122, deaths: 10, births: 1, marriages: 2, players_online: players });
const day = (n = 24, players = () => 0) => Array.from({ length: n }, (_, i) => hour(players(i), n - 1 - i));
const fail = () => { throw new Error('database is locked'); };

function page(over = {}) {
  const logs = [];
  const p = createFrontPage({
    getEvents: () => [death()], getRealm: () => ({ ruler: { title: 'Queen', name: 'Hilda Everhart', reignDays: 1 } }),
    getHistory: () => day(), setting: DEFAULT_SETTING, language, template, siteUrl: 'https://example.test',
    now: () => NOW, log: (m) => logs.push(m), ...over,
  });
  return Object.assign(p, { logs });
}

test('which requests it answers', () => {
  for (const u of ['/', '/?from=discord', '/index.html', '/index.html?x=1']) assert.equal(frontRoute('GET', u), 'html', u);
  for (const u of ['/api/front', '/api/front?t=1']) assert.equal(frontRoute('GET', u), 'json', u);
  for (const u of ['/play/', '/dashboard', '/front/front.js', '/api/stats', '/api/frontier', '//', undefined]) assert.equal(frontRoute('GET', u), null, String(u));
  assert.equal(frontRoute('POST', '/'), null);
});

test('without the flag nothing is opened, so upstream\'s page is served', () => {
  const touched = [];
  const fsx = { readFileSync: (f) => { touched.push(f); return ''; } };
  for (const v of [undefined, '', 'on', 'PAPER']) assert.equal(openFrontPage({ FRONT_PAGE: v }, {}, { fsx, log: assert.fail }), null);
  assert.deepEqual(touched, []);
});

test('a live edition', () => {
  const e = page().edition();
  assert.equal(e.state, 'live');
  assert.equal(e.generatedAt, new Date(NOW).toISOString());
  assert.equal(e.lead.headline, 'Ondine Ashwick is dead and will not return');
  assert.equal('people' in e.lead, false, 'the working list of names is not sent');
  assert.deepEqual(e.bar, { town: 'Dorashire', ruler: 'Queen Hilda Everhart, one day on the throne', alive: '122 townsfolk alive' });
  assert.deepEqual(e.day, { title: 'The last 24 hours', deaths: 240, weddings: 48, births: 24, note: 'No players at any hourly count. This town runs itself.' });
  assert.deepEqual(e.ad, { title: 'Wanted: one usurper', text: 'Queen Hilda Everhart has held the throne for one day. No experience needed.', button: 'Apply in person', note: 'Plays free in your browser' });
});

test('no players is claimed only for 24 hourly counts of zero', () => {
  const note = (rows) => page({ getHistory: () => rows }).edition().day?.note;
  assert.equal(note(day(23)), '');
  assert.equal(note(day(24, (i) => (i === 7 ? 1 : 0))), '');
  assert.equal(note(day(24, () => null)), '');
  assert.equal(page({ getHistory: () => [] }).edition().day, null);
});

test('the day says how many hours it covers', () => {
  const title = (rows) => page({ getHistory: () => rows }).edition().day?.title;
  assert.equal(title(day(5)), 'The last five hours');
  assert.equal(title(day(1)), 'The last hour');
  assert.equal(title(day(24).filter((_, i) => i !== 9)), 'The last 24 hours', 'a missed hour is counted in the next one');
  assert.equal(title([{ ...hour(), taken_at: 'soon' }]), undefined);
});

test('news that could not be read again for a minute is delayed, not live', () => {
  let t = NOW;
  const p = page({ now: () => t, newsReadAt: () => NOW });
  assert.equal(p.edition().state, 'live');
  t += 59000; assert.equal(p.edition().state, 'live');
  t += 12000;
  const e = p.edition();
  assert.deepEqual([e.state, e.justIn.length, e.day, e.bar.alive], ['delayed', 0, null, '']);
});

test('the throne: a new reign, an empty throne, and a throne nobody can tell us about', () => {
  const ad = (ruler) => page({ getRealm: () => ({ ruler }) }).edition();
  assert.equal(ad({ title: 'King', name: 'Gary', reignDays: 0 }).ad.text, 'King Gary has held the throne for less than a day. No experience needed.');
  assert.equal(ad({ title: 'King', name: 'Gary', reignDays: 40 }).bar.ruler, 'King Gary, 40 days on the throne');
  assert.equal(ad({ title: '', name: '', reignDays: 0 }).bar.ruler, '');
  // the realm looks the same for an empty throne, a court that could not be read and (but for the title) a ruler
  // whose name is not shown, so none of them is called an empty throne
  for (const r of [{ title: '', name: '', reignDays: 0 }, { title: 'King', name: '', reignDays: 3 }]) assert.equal(ad(r).ad.text, 'No experience needed.');
  assert.equal(page({ getRealm: fail }).edition().ad.text, 'No experience needed.');
  assert.equal(page({ getEvents: () => [] }).edition().ad.text, 'No experience needed.');
});

test('news but no story is a quiet day', () => {
  const e = page({ getEvents: () => [row('Tensions are rising between Ann and Bo at the Inn.')] }).edition();
  assert.deepEqual([e.state, e.lead.headline, e.justIn.length], ['quiet', 'A slow news day in Dorashire', 1]);
  // an unclear wedding is no story, but it did happen: the lead must not deny what Just in reports
  const w = page({ getEvents: () => [row('Wedding Bells! Salt and Pepper and Bo have gotten married!')] }).edition();
  assert.equal(w.justIn.length, 1);
  assert.equal(w.lead.body, 'Nothing has made the front page lately.');
});

test('no news at all, or sources that fail: news is delayed, and the way in is still there', () => {
  for (const over of [{ getEvents: () => [] }, { getEvents: fail }, { getEvents: () => null }, { getEvents: fail, getRealm: fail, getHistory: fail }]) {
    const p = page(over);
    const e = p.edition();
    assert.deepEqual([e.state, e.lead.headline, e.stories.length, e.justIn.length], ['delayed', 'News is delayed', 0, 0]);
    assert.equal(e.ad.button, 'Apply in person');
    assert.match(p.html(), /href="\/play\/"/);
  }
  assert.ok(page({ getEvents: fail }).edition());
});

test('no language file: no stories, but the page runs', () => {
  const e = page({ language: {} }).edition();
  assert.equal(e.state, 'quiet');
  assert.equal(e.justIn.length, 1);
});

test('the edition is put together at most every 10 seconds', () => {
  let t = NOW;
  let calls = 0;
  const p = page({ now: () => t, getEvents: () => { calls += 1; return [death()]; } });
  p.edition(); p.html(); p.edition();
  assert.equal(calls, 1);
  t += 9999; p.edition(); assert.equal(calls, 1);
  t += 1; p.edition(); assert.equal(calls, 2);
});

// ---- the page

const meta = (html, name) => elements(html).filter((e) => e.tag === 'meta' && (e.attrs.property === name || e.attrs.name === name)).map((e) => e.attrs.content);
const data = (html) => JSON.parse(textOf(elements(html).find((e) => e.attrs.id === 'edition')));

test('title and link preview carry today\'s story', () => {
  const html = page().html();
  assert.equal(textOf(elements(html).find((e) => e.tag === 'title')), 'Ondine Ashwick is dead and will not return | The Usurper');
  assert.deepEqual(meta(html, 'og:title'), ['Ondine Ashwick is dead and will not return']);
  const about = 'Liesel Bramblewood killed Ondine Ashwick. The realm mourns. Queen Hilda Everhart has held the throne for one day. No experience needed.';
  assert.deepEqual([meta(html, 'og:description'), meta(html, 'description')], [[about], [about]]);
  assert.deepEqual([meta(html, 'og:site_name'), meta(html, 'og:url')], [['The Usurper'], ['https://example.test/']]);
  assert.doesNotMatch(html, /\{\{/);
});

test('the data block is the edition, the pictures and nothing else', () => {
  const p = page();
  const d = data(p.html());
  assert.deepEqual(Object.keys(d).sort(), ['art', 'edition']);
  assert.deepEqual(d.edition, JSON.parse(JSON.stringify(p.edition())));
  assert.deepEqual(Object.keys(d.art).sort(), ['bolt', 'crown', 'grave', 'purse', 'ring', 'swords']);
});

test('a hostile name cannot leave the title, the preview tags or the data block', () => {
  for (const name of [HOSTILE, '</script><img src=x onerror=alert(1)>', '<!--<script>', '{{data}}', "$& $' $`", 'a\u2028"b']) {
    const html = page({ getEvents: () => [death(name)] }).html();
    assert.deepEqual(shape(html), shape(page().html()), name);
    assert.equal(data(html).edition.lead.headline, `${name.trim()} is dead and will not return`);
    assert.deepEqual(meta(html, 'og:title'), [`${name.trim()} is dead and will not return`]);
  }
});

test('another setting changes the words and the look, and leaves nothing of this one behind', () => {
  const html = page({ setting: station }).html();
  for (const gone of ['Dorashire', 'townsfolk', 'The Usurper', 'Press Start', ...Object.values(DEFAULT_SETTING.colors)]) assert.ok(!html.includes(gone), gone);
  assert.ok(html.includes('Halcyon Ring Bulletin'));
  assert.match(html, /--bg:#d5e2e0/);
  assert.equal(data(html).edition.bar.ruler, 'Commander Hilda Everhart, one day on the command chair');
});

test('a setting\'s own headline is used', () => {
  const setting = { ...DEFAULT_SETTING, lines: { gone: ['{victim} was spaced', ''] } };
  assert.equal(page({ setting }).edition().lead.headline, 'Ondine Ashwick was spaced');
});

test('the page files name no colour, place or title of their own', () => {
  for (const f of ['page.html', 'front.css', 'front.js']) {
    const text = fs.readFileSync(path.join(WEB, 'front', f), 'utf8');
    assert.doesNotMatch(text, /#[0-9a-f]{3,8}\b(?![^<]*<\/a>)/i, `${f}: a colour`);
    for (const w of ['Dorashire', 'townsfolk', 'throne', 'realm', 'Queen', 'King', 'gold']) assert.ok(!text.includes(w), `${f}: ${w}`);
  }
});

// ---- opening it from the environment, and answering

const ENV = { FRONT_PAGE: 'paper', SETTING_FILE: path.join(WEB, '..', 'mods', 'setting.json'), LANGUAGE_FILE: path.join(WEB, '..', 'Localization', 'en.json'), SITE_URL: 'https://example.test/' };
const SOURCES = { getEvents: () => [death()], getRealm: () => ({ ruler: { title: '', name: '', reignDays: 0 } }), getHistory: () => [], newsReadAt: () => NOW };
function ask(front, method, url) {
  const res = { headers: {}, setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, writeHead(s) { this.status = s; }, end(b) { this.body = b; } };
  return { handled: front.handle({ method, url }, res), res };
}

test('opened from the environment it answers its own two addresses only', () => {
  const front = openFrontPage(ENV, SOURCES, { log: assert.fail, now: () => NOW });
  const html = ask(front, 'GET', '/');
  assert.deepEqual([html.handled, html.res.status, html.res.headers['content-type'], html.res.headers['cache-control']], [true, 200, 'text/html; charset=utf-8', 'no-cache']);
  assert.match(html.res.body, /^<!DOCTYPE html>/);
  const json = ask(front, 'GET', '/api/front');
  assert.deepEqual([json.res.status, json.res.headers['content-type'], json.res.headers['cache-control']], [200, 'application/json; charset=utf-8', 'no-cache']);
  assert.equal(JSON.parse(json.res.body).state, 'live');
  const other = ask(front, 'GET', '/dashboard');
  assert.deepEqual([other.handled, other.res.status], [false, undefined]);
});

test('a missing language or setting file is logged once and the page still answers', () => {
  const logs = [];
  const front = openFrontPage({ ...ENV, LANGUAGE_FILE: '/nowhere/en.json', SETTING_FILE: '/nowhere/setting.json' }, SOURCES, { log: (m) => logs.push(m), now: () => NOW });
  assert.equal(ask(front, 'GET', '/').res.status, 200);
  assert.equal(ask(front, 'GET', '/').res.status, 200);
  assert.equal(logs.length, 1);
  assert.match(logs[0], /^\[front-page\] language file/);
});

test('style and script addresses change when the files do', () => {
  const html = openFrontPage(ENV, SOURCES, { log: assert.fail, now: () => NOW }).html();
  assert.match(html, /href="\/front\/front\.css\?v=[0-9a-f]{8}"/);
  assert.match(html, /src="\/front\/front\.js\?v=[0-9a-f]{8}"/);
});

test('ssh-proxy.js asks the front page before anything else answers', () => {
  const src = fs.readFileSync(path.join(WEB, 'ssh-proxy.js'), 'utf8');
  const handler = src.slice(src.indexOf('function handleHttpRequest(req, res) {'));
  const at = handler.indexOf('if (frontPage && frontPage.handle(req, res)) return;');
  assert.ok(at > 0 && at < handler.indexOf('staticFilePath('), 'the call comes before the static files');
  assert.match(src, /newsReadAt: \(\) => dashEventsCacheTime,/);
});
