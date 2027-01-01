'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadSetting, themeCss, fontUrl, DEFAULT_SETTING } = require('../front-setting');

const LIVE = path.join(__dirname, '../../mods/setting.json');
const STATION = path.join(__dirname, 'fixtures/setting-station.json');

function load(readFileSync) {
  const messages = [];
  const setting = loadSetting(LIVE, { readFileSync }, (message) => messages.push(message));
  return { setting, messages };
}

function override(values) {
  return load(() => JSON.stringify(values));
}

test('a missing file gives the built-in setting quietly', () => {
  assert.deepEqual(load(() => { throw Object.assign(new Error(), { code: 'ENOENT' }); }),
    { setting: DEFAULT_SETTING, messages: [] });
});

test('broken JSON, unreadable files and invalid roots log one diagnostic', () => {
  for (const read of [() => '{', () => { throw new Error('unreadable'); }, () => 'null', () => '[]']) {
    const { setting, messages } = load(read);
    assert.deepEqual(setting, DEFAULT_SETTING);
    assert.equal(messages.length, 1);
    assert.match(messages[0], /^\[front-page\] setting\.json: .+ ignored: .+/);
  }
});

test('one invalid colour falls back alone', () => {
  const { setting, messages } = override({ colors: { one: 'cyan' }, words: { town: 'Halcyon Ring' } });
  assert.equal(setting.colors.one, '#00e5ff');
  assert.equal(setting.words.town, 'Halcyon Ring');
  assert.match(messages[0], /colors\.one ignored:/);
});

test('font and colour fields reject CSS and URLs', () => {
  const { setting, messages } = override({
    colors: { two: '#fff;}' }, fonts: { body: { name: 'Inter;}body{display:none' }, mono: { name: 'url(x)' } },
  });
  assert.deepEqual(setting, DEFAULT_SETTING);
  assert.equal(messages.length, 3);
});

test('invalid leaves and unknown keys each fall back with their path', () => {
  const values = {
    words: { paper: '', strap: 's'.repeat(201), titles: { King: 'Captain', Queen: 3 }, noArticle: ['Dock', 0] },
    fonts: { display: { scale: 3.1, leading: 0.89, weights: [400, 450] }, mono: { weights: [] } },
    glow: 0, scanlines: 'false', colors: [], typo: true,
  };
  const { setting, messages } = override(values);
  const expected = JSON.parse(JSON.stringify(DEFAULT_SETTING));
  expected.words.titles.King = 'Captain';
  assert.deepEqual(setting, expected);
  const keys = ['words.paper', 'words.strap', 'words.titles.Queen', 'words.noArticle', 'fonts.display.scale',
    'fonts.display.leading', 'fonts.display.weights', 'fonts.mono.weights', 'glow', 'scanlines', 'colors', 'typo'];
  assert.deepEqual(messages.map((m) => /^\[front-page\] setting\.json: (.+) ignored: .+/.exec(m)[1]).sort(), keys.sort());
});

test('only known line overrides of the right shape survive', () => {
  const { setting, messages } = override({ lines: { killed: ['{killer} wins', ''], gone: ['short'],
    thief: ['one', 2], fake: ['x', 'y'], line: { returned: 'Back!', cityDefended: 2, typo: 'x' } } });
  assert.deepEqual(DEFAULT_SETTING.lines, {});
  assert.deepEqual(setting.lines, { killed: ['{killer} wins', ''], line: { returned: 'Back!' } });
  assert.equal(messages.length, 5);
});

test('pictures accept valid replacement rows and retain their palette', () => {
  const rows = Array(16).fill('.123'.repeat(4));
  const { setting, messages } = override({ art: { grave: { rows, colors: [] }, ring: { rows: ['123'] },
    purse: { rows: Array(16).fill('x'.repeat(16)) }, unknown: { rows } } });
  const palettes = { grave: ['dim', 'bg', 'grass'], ring: ['two', 'one', 'dim'], swords: ['text', 'two', 'dim'],
    crown: ['two', 'bg', 'dim'], purse: ['two', 'bg', 'dim'], bolt: ['one', 'two', 'dim'] };
  for (const [name, colors] of Object.entries(palettes)) {
    const picture = DEFAULT_SETTING.art[name];
    assert.deepEqual(picture.colors, colors);
    assert.equal(picture.rows.length, 16);
    assert.ok(picture.rows.every((row) => /^[.123]{16}$/.test(row)));
  }
  assert.deepEqual(setting.art, { ...DEFAULT_SETTING.art, grave: { rows, colors: palettes.grave } });
  assert.notDeepEqual(DEFAULT_SETTING.art.grave.rows, rows);
  assert.equal(messages.length, 4);
});

test('the live file loads cleanly as the built-in setting', () => {
  assert.deepEqual(loadSetting(LIVE, fs, assert.fail), DEFAULT_SETTING);
});

function luminance(hex) {
  const [r, g, b] = hex.slice(1).match(/../g).map((pair) => {
    const channel = parseInt(pair, 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

for (const file of [LIVE, STATION]) test(path.basename(file) + ' meets text contrast of 4.5:1', () => {
  const { colors } = loadSetting(file, fs, assert.fail);
  for (const [background, foregrounds] of Object.entries({ bg: ['text', 'dim', 'one', 'two'],
    panel: ['text', 'dim'], one: ['onOne'], two: ['bg'] })) {
    for (const foreground of foregrounds) {
      const values = [luminance(colors[background]), luminance(colors[foreground])];
      assert.ok((Math.max(...values) + 0.05) / (Math.min(...values) + 0.05) >= 4.5, foreground + ' on ' + background);
    }
  }
});

test('theme CSS exposes the palette, stacks, display metrics and effects', () => {
  const station = loadSetting(STATION, fs, assert.fail);
  const css = themeCss(station);
  assert.match(css, /^:root\{[^{}]*\}$/);
  const props = Object.fromEntries([...css.matchAll(/--([\w-]+):\s*([^;}]+)/g)].map((m) => [m[1], m[2].trim()]));
  for (const [name, color] of Object.entries(station.colors)) {
    assert.equal(props[name === 'onOne' ? 'on-one' : name], color);
  }
  assert.match(props.display, /Saira Condensed['"],\s*sans-serif$/);
  assert.match(props.body, /Saira['"],\s*sans-serif$/);
  assert.match(props.mono, /JetBrains Mono['"],\s*monospace$/);
  assert.deepEqual(['d-scale', 'd-leading', 'd-weight', 'glow-one', 'glow-two', 'scan'].map((k) => props[k]),
    ['1.75', '1.04', '800', 'none', 'none', 'none']);
  assert.match(themeCss(DEFAULT_SETTING), /repeating-linear-gradient\(/);
  assert.doesNotMatch(themeCss(DEFAULT_SETTING), /:\s*none/);
});

test('the Google Fonts URL requests only the configured weights', () => {
  const url = new URL(fontUrl(DEFAULT_SETTING));
  assert.equal(url.origin + url.pathname, 'https://fonts.googleapis.com/css2');
  const families = url.searchParams.getAll('family').sort();
  assert.equal(families.length, 3);
  assert.deepEqual(families.slice(0, 2), ['Inter:wght@400;600;700', 'JetBrains Mono:wght@400;700']);
  assert.match(families[2], /^Press Start 2P(:wght@400)?$/);
  assert.match(url.href, /Press\+Start\+2P/);
  assert.ok(url.href.endsWith('&display=swap'));
});
