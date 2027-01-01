'use strict';
// The front page reads the world's news with the game's own language file (front-recognise.js): each
// message is matched whole against the templates the game wrote it from, so a setting that rewords the
// news still works. Anything unclear stays plain text and never becomes a story.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createRecogniser, STORY_KEYS } = require('../front-recognise');

const language = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'Localization', 'en.json'), 'utf8'));
const news = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'front-news.json'), 'utf8'));
const item = (message) => ({ id: 1, message, category: 'npc', time: '2026-12-31 22:57:21' });
const read = createRecogniser(language);
const ev = (message) => read(item(message));

test('the language file still has every key the stories use', () => {
  assert.ok(STORY_KEYS.length >= 28, 'keys listed');
  for (const k of STORY_KEYS) assert.equal(typeof language[k], 'string', k);
});

test('a permanent death gives victim, killer and time, without the symbol', () => {
  const e = ev('☠ Ondine Ashwick has been slain by Liesel Bramblewood and will not return. The realm mourns.');
  assert.deepEqual([e.type, e.victim, e.killer, e.at], ['gone', 'Ondine Ashwick', 'Liesel Bramblewood', Date.UTC(2026, 11, 31, 22, 57, 21)]);
  assert.equal(e.text, 'Ondine Ashwick has been slain by Liesel Bramblewood and will not return. The realm mourns.');
});

// key, type, and what {0}, {1}, ... must come back as
const TABLE = [
  ['worldsim.news_permadeath', 'gone', { victim: 'Ann Ash', killer: 'Bo Birch' }],
  ['news.death', 'killed', { victim: 'Ann Ash', killer: 'Bo Birch', place: 'Inn' }],
  ['street_encounter.news.murdered', 'killed', { killer: 'Ann Ash', victim: 'Bo Birch' }],
  ['worldsim.news_natural_death', 'oldAge', { who: 'Ann Ash', age: '70' }],
  ['news.natural_death', 'oldAge', { who: 'Ann Ash', race: 'Gnome', age: '70' }],
  ['worldsim.news_respawned', 'returned', { who: 'Ann Ash' }],
  ['worldsim.news_divine_wrath', 'struck', { who: 'Ann Ash' }],
  ['worldsim.news_desecrated', 'desecrated', { who: 'Ann Ash' }],
  ['challenge.news_imprisoned', 'jailed', { who: 'Ann Ash', days: '3' }],
  ['npc_behavior.news_wedding', 'married', { a: 'Ann Ash', b: 'Bo Birch' }],
  ['dialogue.news_married', 'married', { a: 'Ann Ash', b: 'Bo Birch' }],
  ['news.marriage', 'married', { a: 'Ann Ash', b: 'Bo Birch', place: 'Castle' }],
  ['news.divorce', 'divorced', { a: 'Ann Ash', b: 'Bo Birch' }],
  ['challenge.news_new_monarch', 'newRuler', { title: 'Queen', who: 'Hilda Everhart' }],
  ['challenge.news_heir_claims', 'newRuler', { heir: 'Hilda Everhart', title: 'Queen', who: 'Hilda Everhart' }],
  ['challenge.news_empty_throne', 'newRuler', { claimant: 'Hilda Everhart', title: 'Queen', who: 'Hilda Everhart' }],
  ['castle.news_rebel_executed', 'overthrown', { who: 'Ann Ash' }],
  ['city.news_taken_control', 'cityTaken', { gang: 'The Crew' }],
  ['city.news_defeated_control', 'cityTaken', { gang: 'The Crew', loser: 'The Mob' }],
  ['worldsim.news_town_control', 'cityTaken', { gang: 'The Crew' }],
  ['anchor_road.news_town_taken', 'cityTaken', { gang: 'The Crew' }],
  ['challenge.news_city_challenge', 'cityChallenge', { gang: 'The Crew' }],
  ['city.news_defended', 'cityDefended', { holder: 'The Crew', gang: 'The Mob' }],
  ['worldsim.news_team_war', 'gangWar', { gang: 'The Crew', rival: 'The Mob', place: 'Inn' }],
  ['worldsim.news_team_victorious', 'gangWon', { winner: 'The Crew', loser: 'The Mob' }],
  ['worldsim.news_caught_pickpocket', 'caught', { thief: 'Ann Ash', victim: 'Bo Birch', place: 'Inn', gold: '1,200' }],
  ['social.news_witnessed_murder', 'witnessed', { killer: 'Ann Ash', victim: 'Bo Birch', place: 'Inn' }],
];
for (const [key, type, slots] of TABLE) {
  test(`${key} is read as ${type}`, () => {
    const values = Object.values(slots);
    const e = ev(language[key].replace(/\{(\d)\}/g, (m, i) => values[i]));
    assert.equal(e.type, type);
    for (const [k, v] of Object.entries(slots)) assert.equal(e[k], v, k);
  });
}

test('every key in the list is covered by the table, or is the gossip rule or a ruler title', () => {
  assert.deepEqual([...STORY_KEYS].sort(), [...TABLE.map((r) => r[0]), 'worldsim.news_gossip', 'castle.king', 'castle.queen'].sort());
});

test('a reworded setting still matches, in whatever order it puts the names', () => {
  const r = createRecogniser({ ...language, 'worldsim.news_permadeath': '{1} spaced {0} for good.' });
  const e = r(item('Lena Brandt spaced Ines Okafor for good.'));
  assert.deepEqual([e.type, e.victim, e.killer], ['gone', 'Ines Okafor', 'Lena Brandt']);
});

test('a template that uses a name twice only matches when both are the same', () => {
  const r = createRecogniser({ ...language, 'news.divorce': '{0} left {1}. Poor {1}!' });
  assert.equal(r(item('Ann left Bo. Poor Bo!')).type, 'divorced');
  assert.equal(r(item('Ann left Bo. Poor Cy!')).type, null);
});

test('a message that can be read two ways is never a story', () => {
  assert.equal(ev('Salt and Pepper and Falk Ravenswood have divorced!').type, null);
  assert.equal(ev("'X' defeated 'Y' defeated 'Z' and now controls the city!").type, null);
});

test('a setting may use ruler titles of more than one word', () => {
  const r = createRecogniser({ ...language, 'castle.queen': 'High Commander' });
  const e = r(item('ALL HAIL High Commander Hana Everett! A new monarch sits upon the throne!'));
  assert.deepEqual([e.type, e.title, e.who], ['newRuler', 'High Commander', 'Hana Everett']);
});

test('a number slot takes digits only', () => {
  assert.equal(ev('Ann Ash was thrown in prison for many days!').type, null);
});

test('gossip that quotes other news is not that news', () => {
  assert.equal(ev('Viper is telling anyone who\'ll listen: "Ann was slain by Bo at Inn!"').type, null);
  assert.equal(ev('Viper is telling anyone who\'ll listen: "x" and Bo have divorced!').type, null);
});

test('unknown, empty, overlong and broken items are kept as text and never throw', () => {
  for (const m of ['Hello', '', null, undefined, 42, {}, 'x'.repeat(5000)]) {
    const e = ev(m);
    assert.equal(e.type, null);
    assert.equal(typeof e.text, 'string');
  }
  for (const bad of [null, undefined, 7, {}]) assert.equal(read(bad).type, null);
  assert.ok(Number.isNaN(read({ id: 1, message: 'Hello', time: 'soon' }).at));
});

test('a language file with missing keys, or none at all, recognises less and never throws', () => {
  for (const l of [{}, null, undefined, { 'news.divorce': 7 }]) assert.equal(createRecogniser(l)(item('Ann and Bo have divorced!')).type, null);
});

test('a template with two names and nothing between them is skipped, and cannot hang the server', () => {
  const r = createRecogniser({ ...language, 'news.marriage': 'Wedding: {0}{1}' });
  assert.equal(r(item('Wedding: Ab')).type, null);
  assert.equal(r(item('Ann and Bo have divorced!')).type, 'divorced', 'the others still work');
});

test('only the symbol the game itself writes is taken off, so a gang keeps its whole name', () => {
  assert.equal(ev('!!! Reds has taken control of the town!').gang, '!!! Reds');
  assert.equal(ev('† Reds has taken control of the town!').gang, '† Reds');
  assert.equal(ev('† † Bob was slain by Ann at Inn!').victim, '† Bob');
  assert.equal(ev('🎂 Ann the Elf celebrates their 25th birthday!').text, '🎂 Ann the Elf celebrates their 25th birthday!');
});

test('names with special characters are only names', () => {
  const e = ev('† $& (.*) [x] was slain by __proto__ at Inn!');
  assert.deepEqual([e.type, e.victim, e.killer], ['killed', '$& (.*) [x]', '__proto__']);
});

test('real news: the number of each type in the fixture', () => {
  const count = {};
  const events = news.map(read);
  for (const e of events) {
    for (const [k, v] of Object.entries(e)) if (!['id', 'at', 'type', 'text'].includes(k)) assert.match(v, /^[\p{L}\p{N}']/u, k);
  }
  events.forEach((e) => { count[e.type] = (count[e.type] || 0) + 1; });
  assert.deepEqual(count, { gone: 2, killed: 6, oldAge: 1, returned: 5, struck: 2, desecrated: 3, jailed: 3, married: 4, divorced: 2,
    cityChallenge: 5, cityDefended: 5, gangWar: 2, gangWon: 2, caught: 4, witnessed: 2, null: 14 });
});

test('500 long hostile messages are read quickly', () => {
  const nasty = "'".repeat(200) + ' and '.repeat(70);
  const t = process.hrtime.bigint();
  for (let i = 0; i < 500; i++) ev(nasty);
  assert.ok(Number(process.hrtime.bigint() - t) / 1e6 < 2000);
});
