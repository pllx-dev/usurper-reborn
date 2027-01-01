'use strict';
// Events to front page stories (front-stories.js). A story may only say what its news items say, so the
// tests pin the exact wording, and check on real news that no text names anyone outside its own events.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { buildStories, DEFAULT_LINES, duration, times } = require('../front-stories');
const { createRecogniser } = require('../front-recognise');

const NOW = Date.UTC(2026, 11, 31, 23, 50);
const WORDS = { town: 'Dorashire', throne: 'throne', crowd: 'townsfolk', coin: 'gold', mourn: 'The realm mourns.', noArticle: ['Main Street'] };
let id = 0;
const E = (type, minutesAgo, slots = {}) => ({ id: ++id, at: NOW - minutesAgo * 60000, type, text: slots.text || `${type} text`, ...slots });
const build = (events, lines = DEFAULT_LINES, now = NOW) => buildStories(events, WORDS, lines, now);
const all = (r) => [r.lead, ...r.stories].filter(Boolean);
const iso = (minutesAgo) => new Date(NOW - minutesAgo * 60000).toISOString();

const DEATH = { victim: 'Ondine', killer: 'Liesel' };

test('a witnessed permanent death leads, with place and witnesses', () => {
  const { lead } = build([E('gone', 10, DEATH), E('witnessed', 10, { ...DEATH, place: 'Inn' })]);
  assert.equal(lead.headline, 'Ondine is dead and will not return');
  assert.equal(lead.body, 'Liesel killed Ondine at the Inn while several townsfolk looked on. The realm mourns.');
  assert.deepEqual([lead.kind, lead.art, lead.at, lead.people], ['gone', 'grave', iso(10), ['Ondine', 'Liesel']]);
});

test('without a witness item it claims no witnesses and no place', () => {
  assert.equal(build([E('gone', 10, DEATH)]).lead.body, 'Liesel killed Ondine. The realm mourns.');
  const other = [E('gone', 10, DEATH), E('witnessed', 10, { victim: 'Ondine', killer: 'Viper', place: 'Inn' }), E('witnessed', 15, { ...DEATH, place: 'Inn' })];
  assert.equal(build(other).lead.body, 'Liesel killed Ondine. The realm mourns.', 'another killer, or another time, is another event');
});

test('a place with a name of its own takes no article', () => {
  assert.equal(build([E('killed', 5, { ...DEATH, place: 'Main Street' })]).lead.headline, 'Liesel kills Ondine at Main Street');
  assert.equal(build([E('killed', 5, { ...DEATH, place: 'Temple' })]).lead.headline, 'Liesel kills Ondine at the Temple');
  assert.equal(build([E('killed', 5, DEATH)]).lead.headline, 'Liesel kills Ondine');
});

test('married, then divorced nine minutes later, in either order of names', () => {
  const r = build([E('married', 61, { a: 'Malakai', b: 'Mother Superior' }), E('divorced', 52, { a: 'Mother Superior', b: 'Malakai' })]);
  assert.equal(r.lead.headline, 'Mother Superior and Malakai divorce after nine minutes');
  assert.deepEqual(r.lead.lines, [{ at: iso(61), text: 'Married' }, { at: iso(52), text: 'Divorced' }]);
  assert.equal(r.stories.length, 0, 'the wedding is not a second story');
});

test('divorced, then married again, is a wedding and not a short marriage', () => {
  const r = build([E('divorced', 60, { a: 'Ann', b: 'Bo' }), E('married', 50, { a: 'Ann', b: 'Bo' })]);
  assert.equal(r.lead.headline, 'Ann and Bo are married');
});

const attack = (m, held = true) => [E('cityChallenge', m, { gang: 'The Siren Circle' }), ...(held ? [E('cityDefended', m, { holder: 'The Storm Depths', gang: 'The Siren Circle' })] : [])];
test('three attacks, all thrown back', () => {
  const { lead } = build([...attack(27), ...attack(25), ...attack(9)]);
  assert.equal(lead.headline, 'The Siren Circle attack three times in 18 minutes');
  assert.equal(lead.body, 'The Storm Depths threw them back every time.');
  assert.equal(lead.art, 'swords');
});

test('three attacks, one with no defence reported: nothing is claimed about holding', () => {
  const { lead } = build([...attack(27), ...attack(25, false), ...attack(9)]);
  assert.equal(lead.headline, 'The Siren Circle attack three times in 18 minutes');
  assert.equal(lead.body, '');
});

test('attacks thrown back by two different gangs: nobody gets the credit for all of them', () => {
  const r = build([...attack(20), E('cityChallenge', 9, { gang: 'The Siren Circle' }), E('cityDefended', 9, { holder: 'The Mob', gang: 'The Siren Circle' })]);
  assert.equal(r.lead.body, '');
});

test('a bad day needs three events and lists them oldest first', () => {
  const day = [E('struck', 57, { who: 'Kendrick' }), E('killed', 24, { victim: 'Kendrick', killer: 'Zoltar' }), E('returned', 3, { who: 'Kendrick' }), E('killed', 1, { victim: 'Kendrick', killer: 'Aldric' })];
  const { lead } = build([...day].reverse());
  assert.equal(lead.headline, 'A bad day for Kendrick');
  assert.deepEqual(lead.lines.map((l) => l.text), ['Struck by divine wrath', 'Killed by Zoltar', 'Back from the dead', 'Killed by Aldric']);
  assert.deepEqual(lead.people, ['Kendrick', 'Zoltar', 'Aldric']);
  assert.notEqual(build(day.slice(0, 2)).lead.kind, 'badDay');
});

test('a bad day shows the latest five events', () => {
  const day = [30, 25, 20, 15, 10, 5, 1].map((m, i) => E(i % 2 ? 'returned' : 'killed', m, i % 2 ? { who: 'K' } : { victim: 'K', killer: 'Z' + i }));
  assert.deepEqual(build(day).lead.lines.map((l) => l.at), [20, 15, 10, 5, 1].map(iso));
});

test('a bad day does not open with a return from the dead', () => {
  const day = [E('returned', 50, { who: 'K' }), E('killed', 40, { victim: 'K', killer: 'Z' }), E('returned', 30, { who: 'K' }), E('killed', 20, { victim: 'K', killer: 'Y' })];
  assert.deepEqual(build(day).lead.lines.map((l) => l.text), ['Killed by Z', 'Back from the dead', 'Killed by Y']);
  assert.equal(build(day.slice(0, 3)).lead.kind, 'killed', 'one death with a return either side is no bad day');
});

test('killing three people is not the killer\'s bad day', () => {
  const r = build(['A', 'B', 'C'].map((v, i) => E('killed', i + 1, { victim: v, killer: 'Zoltar' })));
  assert.ok(all(r).every((s) => s.kind === 'killed'));
});

test('the same thief and victim twice: the gold is added up', () => {
  const { lead } = build([E('caught', 8, { thief: 'Dagger Dee', victim: 'Ysolde', gold: '9', place: 'Prison' }), E('caught', 1, { thief: 'Dagger Dee', victim: 'Ysolde', gold: '1,009', place: 'Prison' })]);
  assert.equal(lead.headline, 'Dagger Dee caught robbing Ysolde twice');
  assert.equal(lead.body, '1,018 gold went missing in all.');
  assert.equal(build([E('caught', 8, { thief: 'Dagger Dee', victim: 'Ysolde', gold: '9' })]).lead, null, 'once is not a story');
});

test('rulers, city, gangs, old age: the exact words', () => {
  const head = (...e) => { const { lead } = build(e); return [lead.headline, lead.body, lead.art]; };
  assert.deepEqual(head(E('newRuler', 1, { title: 'Queen', who: 'Hilda' })), ['Queen Hilda takes the throne', 'A new reign begins.', 'crown']);
  assert.deepEqual(head(E('overthrown', 1, { who: 'Gary' })), ['Gary overthrown and executed', 'The rebellion won.', 'crown']);
  assert.deepEqual(head(E('cityTaken', 1, { gang: 'The Crew' })), ['The Crew take Dorashire', '', 'swords']);
  assert.deepEqual(head(E('cityTaken', 1, { gang: 'The Crew', loser: 'The Mob' })), ['The Crew take Dorashire', 'They beat The Mob for it.', 'swords']);
  assert.deepEqual(head(E('oldAge', 1, { who: 'Ulric', age: '50' })), ['Ulric dies at 50', 'It was old age, and it was peaceful.', 'grave']);
  assert.deepEqual(head(E('gangWar', 1, { gang: 'The Crew', rival: 'The Mob', place: 'Inn' })), ['The Crew and The Mob fight at the Inn', '', 'swords']);
});

test('a gang fight and its result are one story', () => {
  const r = build([E('gangWar', 5, { gang: 'The Crew', rival: 'The Mob', place: 'Main Street' }), E('gangWon', 5, { winner: 'The Mob', loser: 'The Crew' })]);
  assert.equal(r.lead.headline, 'The Mob beat The Crew at Main Street');
  assert.equal(r.stories.length, 0);
  assert.deepEqual(r.justIn.map((j) => j.text), ['The Mob beat The Crew at Main Street']);
});

test('two fights between the same gangs at once: each keeps its own winner and place', () => {
  const r = build([E('gangWar', 5, { gang: 'A', rival: 'B', place: 'Inn' }), E('gangWon', 5, { winner: 'A', loser: 'B' }),
    E('gangWar', 5, { gang: 'B', rival: 'A', place: 'Prison' }), E('gangWon', 5, { winner: 'B', loser: 'A' })]);
  assert.deepEqual(r.justIn.map((j) => j.text), ['B beat A at the Prison', 'A beat B at the Inn']);
});

test('a result with no fight before it is not given to a later fight', () => {
  const r = build([E('gangWon', 5, { winner: 'A', loser: 'B', text: 'A won.' }), E('gangWar', 5, { gang: 'B', rival: 'A', place: 'Prison' })]);
  assert.equal(r.lead.headline, 'B and A fight at the Prison');
});

test('two coronations in the same second: the later one leads', () => {
  const r = build([E('newRuler', 5, { title: 'King', who: 'Max' }), E('newRuler', 5, { title: 'Queen', who: 'Ann' })]);
  assert.equal(r.lead.headline, 'Queen Ann takes the throne');
});

test('a story uses the setting\'s own title for the ruler', () => {
  const words = { ...WORDS, throne: 'command chair', titles: { King: 'Commander', Queen: 'Commander' } };
  assert.equal(buildStories([E('newRuler', 1, { title: 'King', who: 'Max' })], words, DEFAULT_LINES, NOW).lead.headline, 'Commander Max takes the command chair');
});

test('a new ruler beats an older death; with enough time the newer story wins', () => {
  const death = E('gone', 2, DEATH);
  assert.equal(build([E('newRuler', 30, { title: 'Queen', who: 'Hilda' }), death]).lead.kind, 'newRuler');
  assert.equal(build([E('newRuler', 120, { title: 'Queen', who: 'Hilda' }), death]).lead.kind, 'gone');
});

test('news older than six hours is not a story', () => {
  const r = build([E('newRuler', 361, { title: 'Queen', who: 'Hilda' })]);
  assert.equal(r.lead, null);
});

test('at most three smaller stories, and nobody and no gang is in two', () => {
  const crowd = [];
  for (let i = 0; i < 12; i++) crowd.push(E('killed', i + 1, { victim: 'V' + (i % 4), killer: 'K' + (i % 5) }), E('married', i + 1, { a: 'V' + (i % 4), b: 'M' + i }));
  const r = build([...crowd, ...attack(5), E('gangWar', 4, { gang: 'The Siren Circle', rival: 'The Mob' })]);
  const names = all(r).flatMap((s) => s.people);
  assert.equal(new Set(names).size, names.length);
  assert.ok(r.stories.length <= 3);
});

test('different kinds of story come first; the same kind again only fills a gap', () => {
  const day = (who, m) => [E('killed', m + 2, { victim: who, killer: who + 1 }), E('returned', m + 1, { who }), E('killed', m, { victim: who, killer: who + 2 })];
  const r = build([...day('A', 1), ...day('B', 2), ...day('C', 3), E('married', 30, { a: 'Ann', b: 'Bo' }), E('oldAge', 40, { who: 'Ulric', age: '70' })]);
  assert.deepEqual(all(r).map((s) => s.kind), ['badDay', 'oldAge', 'married', 'badDay']);
});

test('just in: the six latest, newest first, witnesses left out, chatter only to fill up', () => {
  const r = build([E('gone', 3, DEATH), E('witnessed', 3, { ...DEATH, place: 'Inn' }), E('returned', 2, { who: 'K', text: 'K is back!' }), E(null, 1, { text: 'Tensions are rising.' })]);
  assert.deepEqual(r.justIn, [{ at: iso(2), text: 'K is back!' }, { at: iso(3), text: 'Ondine is dead and will not return' }, { at: iso(1), text: 'Tensions are rising.' }].sort((a, b) => b.at.localeCompare(a.at)));
  const many = Array.from({ length: 9 }, (_, i) => E('returned', i, { who: 'K' + i, text: 'K' + i }));
  assert.deepEqual(build([...many, E(null, 0, { text: 'chatter' })]).justIn.map((j) => j.text), ['K0', 'K1', 'K2', 'K3', 'K4', 'K5']);
});

test('no events, or only broken ones: no lead, no stories, nothing thrown', () => {
  assert.deepEqual(build([]), { lead: null, stories: [], justIn: [] });
  assert.deepEqual(build([{ id: 1, at: NaN, type: 'gone', text: 'x', victim: 'A', killer: 'B' }, { id: 2, at: NOW, type: null, text: '' }]), { lead: null, stories: [], justIn: [] });
});

test('a setting can replace one line and keep the rest', () => {
  const lines = { ...DEFAULT_LINES, gone: ['{victim} was spaced', '{killer} pulled the lever{place}.'], line: { ...DEFAULT_LINES.line, returned: 'Out of the clone bay' } };
  assert.equal(build([E('gone', 1, DEATH)], lines).lead.headline, 'Ondine was spaced');
  assert.equal(build([E('gone', 1, DEATH)], lines).lead.body, 'Liesel pulled the lever.');
  assert.equal(build([E('married', 1, { a: 'Ann', b: 'Bo' })], lines).lead.headline, 'Ann and Bo are married');
});

test('a name that looks like a placeholder stays a name', () => {
  assert.equal(build([E('gone', 1, { victim: '{killer}', killer: '$&' })]).lead.body, '$& killed {killer}. The realm mourns.');
});

test('durations and counts in words', () => {
  const m = 60000;
  assert.deepEqual([0, 59000, m, 9 * m, 12.9 * m, 13 * m, 60 * m, 119 * m, 120 * m, 151 * m, 13 * 60 * m].map(duration),
    ['moments', 'moments', 'one minute', 'nine minutes', 'twelve minutes', '13 minutes', 'one hour', '119 minutes', 'two hours', 'two hours', '13 hours']);
  assert.deepEqual([2, 3, 12, 13].map(times), ['twice', 'three times', 'twelve times', '13 times']);
});

// ---- real news
const language = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'Localization', 'en.json'), 'utf8'));
const real = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'front-news.json'), 'utf8')).map(createRecogniser(language));
const NAME_SLOTS = ['victim', 'killer', 'who', 'a', 'b', 'gang', 'rival', 'holder', 'winner', 'loser', 'thief'];
const everyName = new Set(real.flatMap((e) => NAME_SLOTS.map((k) => e[k]).filter(Boolean)));

test('real news at several moments: every name in a story is one of its people, and no clock times', () => {
  let seen = 0;
  for (let t = Date.UTC(2026, 11, 31, 22, 46); t <= Date.UTC(2027, 0, 1, 0, 20); t += 7 * 60000) {
    const r = buildStories(real.filter((e) => e.at <= t), WORDS, DEFAULT_LINES, t);
    for (const s of all(r)) {
      seen += 1;
      const text = [s.headline, s.body, ...s.lines.map((l) => l.text)].join(' ');
      for (const n of everyName) if (text.includes(n)) assert.ok(s.people.includes(n), `${n} in "${text}"`);
      assert.doesNotMatch(s.headline + s.body, /\d\d:\d\d|\{|\}|undefined| {2}/);
      assert.ok(s.headline && s.art);
    }
  }
  assert.ok(seen > 20);
});
