'use strict';
// Parallax front page: what happened, read from the news the world writes. The game fills templates from its
// language file (Localization/en.json) with names; this matches a message against the same templates, so a
// setting that rewords them needs no change here. A message must match a template whole and in one way only:
// players choose names, and a name such as "Ann and Bo" must not put words in someone's mouth. Anything else
// has type null and is only ever shown as plain text.

// type, language key, the slot each placeholder {0}, {1}, ... fills, and the symbol the game writes before it, if any
const TEMPLATES = [
  ['gone', 'worldsim.news_permadeath', ['victim', 'killer'], '☠'],
  ['killed', 'news.death', ['victim', 'killer', 'place'], '†'],
  ['killed', 'street_encounter.news.murdered', ['killer', 'victim'], '☠'],
  ['oldAge', 'worldsim.news_natural_death', ['who', 'age'], '⚱'],
  ['oldAge', 'news.natural_death', ['who', 'race', 'age'], '⚱'],
  ['returned', 'worldsim.news_respawned', ['who']],
  ['struck', 'worldsim.news_divine_wrath', ['who']],
  ['desecrated', 'worldsim.news_desecrated', ['who']],
  ['jailed', 'challenge.news_imprisoned', ['who', 'days']],
  ['married', 'npc_behavior.news_wedding', ['a', 'b']],
  ['married', 'dialogue.news_married', ['a', 'b']],
  ['married', 'news.marriage', ['a', 'b', 'place'], '♥'],
  ['divorced', 'news.divorce', ['a', 'b'], '✗'],
  ['newRuler', 'challenge.news_new_monarch', ['title', 'who']],
  ['newRuler', 'challenge.news_heir_claims', ['heir', 'title', 'who']],
  ['newRuler', 'challenge.news_empty_throne', ['claimant', 'title', 'who']],
  ['overthrown', 'castle.news_rebel_executed', ['who']],
  ['cityTaken', 'city.news_taken_control', ['gang']],
  ['cityTaken', 'city.news_defeated_control', ['gang', 'loser']],
  ['cityTaken', 'worldsim.news_town_control', ['gang']],
  ['cityTaken', 'anchor_road.news_town_taken', ['gang']],
  ['cityChallenge', 'challenge.news_city_challenge', ['gang']],
  ['cityDefended', 'city.news_defended', ['holder', 'gang']],
  ['gangWar', 'worldsim.news_team_war', ['gang', 'rival', 'place']],
  ['gangWon', 'worldsim.news_team_victorious', ['winner', 'loser']],
  ['caught', 'worldsim.news_caught_pickpocket', ['thief', 'victim', 'place', 'gold']],
  ['witnessed', 'social.news_witnessed_murder', ['killer', 'victim', 'place']],
];
// Gossip quotes other news, so a message holding its fixed words is never anything else.
const GOSSIP_KEY = 'worldsim.news_gossip';
const TITLE_KEYS = ['castle.king', 'castle.queen'];
const STORY_KEYS = Object.freeze([...TEMPLATES.map((t) => t[1]), GOSSIP_KEY, ...TITLE_KEYS]);

const MAX_LENGTH = 600;
const DIGITS = /^\d[\d,]*$/;
const SLOT_RULE = {
  age: (v) => DIGITS.test(v), days: (v) => DIGITS.test(v), gold: (v) => DIGITS.test(v),
};

// A template as a function from message to slot values; null when it does not fit, or fits in two ways.
// A walk along the fixed words, not a regular expression, so a message cannot make it run away.
function compile(template, slots, rules) {
  const parts = template.split(/\{(\d)(?:[:,][^{}]*)?\}/);
  const literals = parts.filter((p, i) => i % 2 === 0);
  const names = parts.filter((p, i) => i % 2 === 1).map((n) => slots[Number(n)]);
  const weight = literals.join('').length;
  // names with nothing between them cannot be told apart (and would leave the walk below nothing to look for)
  if (!names.length || names.some((n) => !n) || weight < 4 || literals.slice(1, -1).includes('')) return null;

  function match(message) {
    if (!message.startsWith(literals[0])) return null;
    const last = literals[literals.length - 1];
    if (!message.endsWith(last)) return null;
    const stop = message.length - last.length;
    const values = new Map();
    let found = null;
    let ways = 0;
    const walk = (i, pos) => {
      const name = names[i];
      const final = i === names.length - 1;
      const next = literals[i + 1];
      // where this name can end: at the end for the last one, else at each place the next fixed words appear
      for (let end = final ? stop : message.indexOf(next, pos + 1); end > pos && end <= stop && ways < 2;
        end = final ? -1 : message.indexOf(next, end + 1)) {
        const value = message.slice(pos, end);
        const before = values.get(name);
        const fits = value === value.trim() && (before === undefined || before === value) && (!rules[name] || rules[name](value));
        if (!fits) continue;
        values.set(name, value);
        if (final) { ways += 1; found = Object.fromEntries(values); } else walk(i + 1, end + next.length);
        if (before === undefined) values.delete(name);
      }
    };
    walk(0, literals[0].length);
    return ways === 1 ? { slots: found } : ways > 1 ? { slots: null } : null;
  }
  return { match, weight };
}

// language: the parsed language file. Returns a function from a news row ({ id, message, time }) to
// { id, at, type, text, ...slots }.
function createRecogniser(language) {
  const text = (key) => (language && typeof language[key] === 'string' ? language[key] : '');
  // the two titles King.TitleLabel() can give, so "Queen Hilda Everhart" splits in one way only
  const titles = TITLE_KEYS.map(text).filter(Boolean);
  const rules = { ...SLOT_RULE, title: (v) => titles.includes(v) };
  const patterns = TEMPLATES
    .map(([type, key, slots, symbol]) => ({ type, symbol: symbol ? symbol + ' ' : '', pattern: compile(text(key), slots, rules) }))
    .filter((t) => t.pattern)
    .sort((a, b) => b.pattern.weight - a.pattern.weight);
  const gossip = text(GOSSIP_KEY).split(/\{\d\}/).sort((a, b) => b.length - a.length)[0] || '';

  return function recognise(item) {
    const row = item && typeof item === 'object' ? item : {};
    const message = (typeof row.message === 'string' ? row.message : '').trim();
    const at = typeof row.time === 'string' ? Date.parse(row.time.replace(' ', 'T') + 'Z') : NaN;
    const event = { id: row.id, at, type: null, text: message };
    if (!message || message.length > MAX_LENGTH || (gossip && message.includes(gossip))) return event;
    for (const { type, symbol, pattern } of patterns) {
      // only the symbol this very line is written with comes off: anything else is part of a name
      const plain = symbol && message.startsWith(symbol) ? message.slice(symbol.length) : message;
      const hit = pattern.match(plain);
      if (hit) return hit.slots ? { ...hit.slots, ...event, type, text: plain } : event;
    }
    return event;
  };
}

module.exports = { createRecogniser, STORY_KEYS };
