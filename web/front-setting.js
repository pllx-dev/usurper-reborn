'use strict';

const fs = require('node:fs');

const DEFAULT_SETTING = {
  words: {
    paper: "The Usurper",
    strap: "All the news of a town that never sleeps, as it happens",
    town: "Dorashire",
    titles: {
      King: "King",
      Queen: "Queen"
    },
    throne: "throne",
    crowd: "townsfolk",
    coin: "gold",
    mourn: "The realm mourns.",
    noArticle: [
      "Main Street"
    ],
    adTitle: "Wanted: one usurper",
    adText: "{title} {ruler} has held the {throne} for {reign}. No experience needed.",
    adTextPlain: "No experience needed.",
    adTextEmpty: "The {throne} is empty. No experience needed.",
    adButton: "Apply in person",
    adNote: "Plays free in your browser",
    play: "Play",
    quiet: "All quiet in {town}",
    quietText: "Nobody has died, married or seized the {throne} lately.",
    delayed: "News is delayed",
    delayedText: "The presses have stopped. The town hasn’t.",
    nobody: "Nobody was playing. They did this on their own."
  },
  colors: {
    bg: "#0a0a0f",
    panel: "#12121a",
    line: "#33334a",
    text: "#e6e6ec",
    dim: "#a0a0b4",
    one: "#00e5ff",
    two: "#ffaa00",
    onOne: "#061015",
    grass: "#00ff88"
  },
  fonts: {
    display: {
      name: "Press Start 2P",
      weights: [
        400
      ],
      scale: 1,
      leading: 1.45
    },
    body: {
      name: "Inter",
      weights: [
        400,
        600,
        700
      ]
    },
    mono: {
      name: "JetBrains Mono",
      weights: [
        400,
        700
      ]
    }
  },
  glow: true,
  scanlines: true,
  lines: {},
  art: {
    grave: {
      rows: [
        '................', '.....111111.....', '....11111111....', '...1111221111...',
        '...1111221111...', '...1122222211...', '...1122222211...', '...1111221111...',
        '...1111221111...', '...1111221111...', '...1111221111...', '...1111111111...',
        '...1111111111...', '..333333333333..', '.33.3333333.333.', '................',
      ],
      colors: ['dim', 'bg', 'grass'],
    },
    ring: {
      rows: [
        '................', '......2222......', '.....222222.....', '......2222......',
        '.......22.......', '.....111111.....', '....11....11....', '...11......11...',
        '...11......11...', '...11......11...', '...11......11...', '....11....11....',
        '.....111111.....', '................', '................', '................',
      ],
      colors: ['two', 'one', 'dim'],
    },
    swords: {
      rows: [
        '................', '.11..........11.', '.111........111.', '..111......111..',
        '...111....111...', '....111..111....', '.....111111.....', '......1111......',
        '......1111......', '.....111111.....', '..2.111..111.2..', '..2211....1122..',
        '...22......22...', '..2222....2222..', '.22..2....2..22.', '................',
      ],
      colors: ['text', 'two', 'dim'],
    },
    crown: {
      rows: [
        '................', '................', '.1.....11.....1.', '.1....1111....1.',
        '.11...1111...11.', '.11..111111..11.', '.111.111111.111.', '.11111111111111.',
        '.11111111111111.', '.11211122111211.', '.11111111111111.', '.11111111111111.',
        '................', '.33333333333333.', '................', '................',
      ],
      colors: ['two', 'bg', 'dim'],
    },
    purse: {
      rows: [
        '................', '......2222......', '.....2....2.....', '......2222......',
        '.....111111.....', '....11111111....', '...1111221111...', '..111122221111..',
        '..111122111111..', '..111112221111..', '..111111122111..', '..111122221111..',
        '..111111221111..', '...1111111111...', '....11111111....', '................',
      ],
      colors: ['two', 'bg', 'dim'],
    },
    bolt: {
      rows: [
        '................', '.........222....', '........222.....', '.......222......',
        '......222.......', '.....222........', '....22222222....', '........222.....',
        '.......222......', '......222.......', '.....222........', '.....22.........',
        '.....2..........', '..3.33333.33....', '.3333.3333333...', '................',
      ],
      colors: ['one', 'two', 'dim'],
    },
  },
};

const headlineKeys = ['gone', 'killed', 'oldAge', 'newRuler', 'overthrown', 'cityTaken', 'cityTakenFrom',
  'gangWar', 'gangWon', 'married', 'badDay', 'shortMarriage', 'siege', 'siegeHeld', 'thief'];
const eventLineKeys = ['killed', 'gone', 'returned', 'struck', 'desecrated', 'jailed', 'married', 'divorced',
  'cityChallenge', 'cityDefended', 'caught'];

function fields(keys, rule) {
  return Object.fromEntries(keys.map((key) => [key, rule]));
}

const string = (value) => typeof value === 'string';
const word = (value) => string(value) && value.length > 0 && [...value].length <= 200;
const boolean = (value) => typeof value === 'boolean';
const fontFields = {
  name: [v => string(v) && /^[A-Za-z0-9 ]{1,40}$/.test(v), 'expected a font name of 1 to 40 letters, digits or spaces'],
  weights: [v => Array.isArray(v) && v.length > 0 && v.every(w => Number.isInteger(w) && w >= 100 && w <= 900 && w % 100 === 0),
    'expected weights from 100 to 900 in hundreds'],
};
const wordRule = [word, 'expected a string of 1 to 200 characters'];
const booleanRule = [boolean, 'expected true or false'];
const schema = {
  words: {
    ...fields(Object.keys(DEFAULT_SETTING.words), wordRule),
    titles: fields(['King', 'Queen'], wordRule),
    noArticle: [v => Array.isArray(v) && v.every(word), 'expected a list of place names'],
  },
  colors: fields(Object.keys(DEFAULT_SETTING.colors), [v => string(v) && /^#[0-9a-f]{6}$/i.test(v), 'expected #rrggbb']),
  fonts: {
    display: {
      ...fontFields,
      scale: [v => Number.isFinite(v) && v >= 0.5 && v <= 3, 'expected a number from 0.5 to 3'],
      leading: [v => Number.isFinite(v) && v >= 0.9 && v <= 2, 'expected a number from 0.9 to 2'],
    },
    body: fontFields,
    mono: fontFields,
  },
  glow: booleanRule,
  scanlines: booleanRule,
  lines: {
    ...fields(headlineKeys, [v => Array.isArray(v) && v.length === 2 && v.every(string), 'expected [headline, body] strings']),
    line: fields(eventLineKeys, [string, 'expected a string']),
  },
  art: fields(Object.keys(DEFAULT_SETTING.art), {
    rows: [v => Array.isArray(v) && v.length === 16 && v.every(row => string(row) && /^[.123]{16}$/.test(row)),
      'expected 16 rows of 16 pixels using .123'],
  }),
};

function applyFields(target, source, rules, prefix, ignored) {
  for (const [key, value] of Object.entries(source)) {
    const path = prefix ? prefix + '.' + key : key;
    if (!Object.hasOwn(rules, key)) {
      ignored(path, 'unknown key');
      continue;
    }
    const rule = rules[key];
    if (Array.isArray(rule)) {
      const [valid, reason] = rule;
      if (valid(value)) target[key] = value;
      else ignored(path, reason);
    } else if (!value || typeof value !== 'object' || Array.isArray(value)) {
      ignored(path, 'expected an object');
    } else {
      const child = target[key] || {};
      applyFields(child, value, rule, path, ignored);
      if (Object.keys(child).length) target[key] = child;
    }
  }
}

function loadSetting(file, fsx = fs, log = console.warn) {
  const setting = JSON.parse(JSON.stringify(DEFAULT_SETTING));
  const ignored = (path, reason) => log('[front-page] setting.json: ' + path + ' ignored: ' + reason);
  let source;
  try {
    source = JSON.parse(fsx.readFileSync(file, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') ignored('file', error instanceof SyntaxError ? 'invalid JSON' : 'could not read file');
    return setting;
  }
  if (!source || typeof source !== 'object' || Array.isArray(source)) {
    ignored('file', 'expected an object');
    return setting;
  }
  applyFields(setting, source, schema, '', ignored);
  return setting;
}

function themeCss({ colors, fonts, glow, scanlines }) {
  const properties = Object.entries(colors).map(([key, value]) => [key === 'onOne' ? 'on-one' : key, value]);
  for (const [role, font] of Object.entries(fonts)) {
    const fallback = role === 'mono' || (role === 'display' && font.name === 'Press Start 2P') ? 'monospace' : 'sans-serif';
    properties.push([role, "'" + font.name + "', " + fallback]);
  }
  properties.push(
    ['d-scale', fonts.display.scale], ['d-leading', fonts.display.leading], ['d-weight', Math.max(...new Set(fonts.display.weights))],
    ['glow-one', glow ? '0 0 18px ' + colors.one + '73' : 'none'],
    ['glow-two', glow ? '0 0 18px ' + colors.two + '66' : 'none'],
    ['scan', scanlines ? 'repeating-linear-gradient(0deg, transparent 0 2px, rgba(0,0,0,.09) 2px 4px)' : 'none'],
  );
  return ':root{' + properties.map(([key, value]) => '--' + key + ':' + value + ';').join('') + '}';
}

function fontUrl({ fonts }) {
  const families = new Map();
  for (const { name, weights } of Object.values(fonts)) {
    if (!families.has(name)) families.set(name, new Set());
    for (const weight of weights) families.get(name).add(weight);
  }
  const query = Array.from(families, ([name, weights]) => {
    const sorted = [...weights].sort((a, b) => a - b);
    return 'family=' + name.replace(/ /g, '+') + ':wght@' + sorted.join(';');
  });
  return 'https://fonts.googleapis.com/css2?' + query.join('&') + '&display=swap';
}

module.exports = { DEFAULT_SETTING, loadSetting, themeCss, fontUrl };
