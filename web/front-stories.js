'use strict';
// Parallax front page: turns what happened (events from front-recognise.js) into the paper's stories.
// No files, network or database here. Every sentence is a template filled from the events it is about, so
// a story can only say what the news said. Headlines and bodies hold no clock times: the server does not
// know the reader's time zone, so times travel in `at` fields.

const MINUTE = 60000;
const TOGETHER = 2 * MINUTE;      // two items about one event are written within this time
const RECENT = 360 * MINUTE;      // older news is not a story
const MAX_STORIES = 3;
const MAX_JUST_IN = 6;
const MAX_LINES = 5;

// [headline, body]. A setting can replace any of them (mods/setting.json, "lines").
const DEFAULT_LINES = Object.freeze({
  gone: ['{victim} is dead and will not return', '{killer} killed {victim}{place}{witnesses}. {mourn}'],
  killed: ['{killer} kills {victim}{place}', ''],
  oldAge: ['{who} dies at {age}', 'It was old age, and it was peaceful.'],
  newRuler: ['{title} {who} takes the {throne}', 'A new reign begins.'],
  overthrown: ['{who} overthrown and executed', 'The rebellion won.'],
  cityTaken: ['{gang} take {town}', ''],
  cityTakenFrom: ['{gang} take {town}', 'They beat {loser} for it.'],
  gangWar: ['{gang} and {rival} fight{place}', ''],
  gangWon: ['{winner} beat {loser}{place}', ''],
  married: ['{a} and {b} are married', ''],
  badDay: ['A bad day for {who}', ''],
  shortMarriage: ['{a} and {b} divorce after {duration}', ''],
  siege: ['{gang} attack {times} in {duration}', ''],
  siegeHeld: ['{gang} attack {times} in {duration}', '{holder} threw them back every time.'],
  thief: ['{thief} caught robbing {victim} {times}', '{gold} {coin} went missing in all.'],
  line: Object.freeze({
    killed: 'Killed by {killer}', gone: 'Killed by {killer}, for good', returned: 'Back from the dead', struck: 'Struck by divine wrath',
    desecrated: 'Desecrates an altar', jailed: 'Jailed for {days} days', married: 'Married', divorced: 'Divorced',
    cityChallenge: '{gang} attack', cityDefended: '{holder} hold on', caught: 'Caught with {gold} {coin}',
  }),
});

const WEIGHT = { newRuler: 100, overthrown: 100, cityTaken: 80, gone: 70, badDay: 50, shortMarriage: 50, siege: 50, thief: 50,
  oldAge: 40, gangWar: 40, married: 30, killed: 20 };
const ART = { newRuler: 'crown', overthrown: 'crown', cityTaken: 'swords', gone: 'grave', badDay: 'bolt', shortMarriage: 'ring', siege: 'swords',
  thief: 'purse', oldAge: 'grave', gangWar: 'swords', married: 'ring', killed: 'grave' };

// ---------------------------------------------------------------- words

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const numberWord = (n) => NUMBERS[n] || String(n);
const plural = (n, unit) => `${numberWord(n)} ${unit}${n === 1 ? '' : 's'}`;
function duration(ms) {
  const minutes = Math.floor(ms / MINUTE);
  if (minutes < 1) return 'moments';
  if (minutes === 60) return 'one hour';
  return minutes < 120 ? plural(minutes, 'minute') : plural(Math.floor(minutes / 60), 'hour');
}
const times = (n) => (n === 2 ? 'twice' : `${numberWord(n)} times`);
const amount = (gold) => Number(String(gold).replace(/,/g, '')) || 0;
// One pass, so a name that looks like a placeholder stays a name.
const fill = (template, values) => String(template).replace(/\{(\w+)\}/g, (m, k) => (values[k] === undefined ? '' : String(values[k]))).trim();

// ---------------------------------------------------------------- finding stories

const near = (a, b) => Math.abs(a.at - b.at) <= TOGETHER;
const pairKey = (...names) => JSON.stringify([...names].sort());

function group(events, keyOf) {
  const map = new Map();
  for (const e of events) {
    const k = keyOf(e);
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(e);
  }
  return [...map.values()];
}

// Each finder returns { kind, line, at, values, people, used, size, lines? }: which template, the facts for it,
// everyone it names, and the events it is made of. Events come oldest first.

const BAD = new Set(['killed', 'gone', 'struck', 'jailed']);
function badDays(events) {
  const mine = events.filter((e) => BAD.has(e.type) || e.type === 'returned' || e.type === 'desecrated');
  return group(mine, (e) => e.victim || e.who)
    // a return from a death nobody saw here is no beginning
    .map((list) => { const start = list.findIndex((e) => e.type !== 'returned'); return start < 0 ? [] : list.slice(start); })
    .filter((list) => list.length >= 3 && list.some((e) => BAD.has(e.type)))
    .map((list) => {
      const shown = list.slice(-MAX_LINES);
      const who = list[0].victim || list[0].who;
      return { kind: 'badDay', line: 'badDay', values: { who }, people: [who, ...shown.map((e) => e.killer)], used: list, shown };
    });
}

function shortMarriages(events) {
  const found = [];
  for (const list of group(events.filter((e) => e.type === 'married' || e.type === 'divorced'), (e) => pairKey(e.a, e.b))) {
    for (let i = list.length - 1; i > 0; i--) {
      if (list[i].type !== 'divorced' || list[i - 1].type !== 'married') continue;
      const [wedding, end] = [list[i - 1], list[i]];
      found.push({ kind: 'shortMarriage', line: 'shortMarriage', values: { a: end.a, b: end.b, duration: duration(end.at - wedding.at) },
        people: [end.a, end.b], used: [wedding, end], shown: [wedding, end] });
      break;
    }
  }
  return found;
}

function sieges(events) {
  const defences = events.filter((e) => e.type === 'cityDefended');
  return group(events.filter((e) => e.type === 'cityChallenge'), (e) => e.gang).filter((list) => list.length >= 2).map((list) => {
    const free = defences.filter((d) => d.gang === list[0].gang);
    const answers = list.map((c) => {
      const i = free.findIndex((d) => near(c, d));
      return i < 0 ? null : free.splice(i, 1)[0];
    });
    const holder = answers[0] && answers.every((d) => d && d.holder === answers[0].holder) ? answers[0].holder : '';
    return { kind: 'siege', line: holder ? 'siegeHeld' : 'siege',
      values: { gang: list[0].gang, holder, times: times(list.length), duration: duration(list[list.length - 1].at - list[0].at) },
      people: [list[0].gang, holder], used: [...list, ...answers] };
  });
}

function thieves(events) {
  return group(events.filter((e) => e.type === 'caught'), (e) => JSON.stringify([e.thief, e.victim])).filter((list) => list.length >= 2).map((list) => ({
    kind: 'thief', line: 'thief', people: [list[0].thief, list[0].victim], used: list,
    values: { thief: list[0].thief, victim: list[0].victim, times: times(list.length),
      gold: list.reduce((sum, e) => sum + amount(e.gold), 0).toLocaleString('en-US') },
  }));
}

// Each gang fight with its result. The game writes the fight and then how it ended, so a fight takes the first
// result after it that no earlier fight has taken.
function fightResults(events) {
  const results = new Map();
  const taken = new Set();
  events.forEach((e, i) => {
    if (e.type !== 'gangWar') return;
    const end = events.slice(i + 1).find((w) => w.type === 'gangWon' && !taken.has(w) && near(w, e) && pairKey(w.winner, w.loser) === pairKey(e.gang, e.rival));
    if (end) { taken.add(end); results.set(e, end); }
  });
  return results;
}

// One event, told by itself. Returns null for types that are not a story alone.
function single(e, events, results) {
  const story = (line, people, values = {}, used = [e]) => ({ kind: e.type, line, values: { ...e, ...values }, people, used });
  switch (e.type) {
    case 'gone':
    case 'killed': {
      const seen = events.find((w) => w.type === 'witnessed' && w.killer === e.killer && w.victim === e.victim && near(w, e));
      return story(e.type, [e.victim, e.killer], { place: e.place || (seen && seen.place), seen: Boolean(seen) });
    }
    case 'gangWar': {
      const end = results.get(e);
      return end ? story('gangWon', [e.gang, e.rival], { winner: end.winner, loser: end.loser }, [e, end]) : story('gangWar', [e.gang, e.rival]);
    }
    case 'cityTaken': return story(e.loser ? 'cityTakenFrom' : 'cityTaken', [e.gang, e.loser]);
    case 'married': return story('married', [e.a, e.b]);
    case 'oldAge': case 'newRuler': case 'overthrown': return story(e.type, [e.who]);
    default: return null;
  }
}

// ---------------------------------------------------------------- writing them

// events: from front-recognise.js, in any order. words: the setting's words. lines: DEFAULT_LINES with the
// setting's replacements. now: milliseconds. Returns { lead, stories, justIn }.
function buildStories(events, words, lines, now) {
  const recent = events.filter((e) => e && Number.isFinite(e.at) && now - e.at <= RECENT).sort((a, b) => a.at - b.at || a.id - b.id);
  const plain = new Set((words.noArticle || []).map((p) => String(p).toLowerCase()));
  const where = (place) => (place ? ` at ${plain.has(place.toLowerCase()) ? '' : 'the '}${place}` : '');

  const titles = words.titles || {};

  const valuesOf = (found) => ({ ...words, ...found.values, title: titles[found.values.title] || found.values.title, place: where(found.values.place),
    witnesses: found.values.seen ? ` while several ${words.crowd} looked on` : '' });
  const headline = (found) => fill(lines[found.line][0], valuesOf(found));
  const write = (found) => ({
    kind: found.kind,
    art: ART[found.kind],
    at: new Date(found.at).toISOString(),
    headline: headline(found),
    body: fill(lines[found.line][1], valuesOf(found)),
    lines: (found.shown || []).map((e) => ({ at: new Date(e.at).toISOString(), text: fill(lines.line[e.type], { ...words, ...e }) })),
    people: [...new Set(found.people.filter(Boolean))],
  });

  const threads = [...badDays(recent), ...shortMarriages(recent), ...sieges(recent), ...thieves(recent)];
  // a thread replaces the events it is made of, but a permanent death is always news by itself
  const told = new Set(threads.flatMap((t) => t.used).filter((e) => e && e.type !== 'gone'));
  const results = fightResults(recent);
  const singles = recent.map((e) => single(e, recent, results)).filter(Boolean);
  const candidates = [...threads, ...singles.filter((s) => !told.has(s.used[0]))];
  for (const c of candidates) {
    const end = c.used.filter(Boolean).reduce((a, b) => (b.at > a.at || (b.at === a.at && b.id > a.id) ? b : a));
    c.at = end.at;
    c.id = end.id;
    c.score = WEIGHT[c.kind] - Math.max(0, now - c.at) / (3 * MINUTE);
  }
  // best first; between equals the newer one
  candidates.sort((a, b) => b.score - a.score || b.at - a.at || b.id - a.id);

  // one of each kind first, so a busy day for graves is not the whole paper; then whatever is left fills the gaps
  const chosen = [];
  const named = new Set();
  const take = (onlyNewKinds) => {
    for (const c of candidates) {
      if (chosen.length > MAX_STORIES) return;
      if (onlyNewKinds && chosen.some((x) => x.kind === c.kind)) continue;
      const people = c.people.filter(Boolean);
      if (chosen.includes(c) || people.some((p) => named.has(p))) continue;
      people.forEach((p) => named.add(p));
      chosen.push(c);
    }
  };
  take(true);
  take(false);

  // Just in: told as a headline where there is one, else in the game's own words; chatter only fills up
  const byEvent = new Map(singles.map((s) => [s.used[0], s]));
  const merged = new Set(singles.flatMap((s) => s.used.slice(1)));
  const latest = [...recent].reverse().filter((e) => e.text && e.type !== 'witnessed' && !merged.has(e));
  const picked = latest.filter((e) => e.type).slice(0, MAX_JUST_IN);
  picked.push(...latest.filter((e) => !e.type).slice(0, MAX_JUST_IN - picked.length));
  const justIn = picked.sort((a, b) => b.at - a.at || b.id - a.id)
    .map((e) => ({ at: new Date(e.at).toISOString(), text: byEvent.has(e) ? headline(byEvent.get(e)) : e.text }));

  const stories = chosen.map(write);
  return { lead: stories[0] || null, stories: stories.slice(1), justIn };
}

module.exports = { buildStories, DEFAULT_LINES, duration, times, numberWord, plural, fill };
