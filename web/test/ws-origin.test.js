'use strict';
// Parallax: the browser-terminal WebSocket accepted only usurper-reborn.net and localhost, so a
// self-hosted server could not be played from its own domain. The site's own origin (SITE_URL)
// and an optional WS_ALLOWED_ORIGINS list now join the built-in allowlist.
const test = require('node:test');
const assert = require('node:assert');
const { buildAllowedOrigins, isAllowedOrigin } = require('../ws-origin');

test('built-in origins still pass with no environment', () => {
  const list = buildAllowedOrigins({});
  assert.ok(isAllowedOrigin('https://usurper-reborn.net', list));
  assert.ok(isAllowedOrigin('http://localhost:3000', list));
  assert.ok(isAllowedOrigin('file://', list));
  assert.ok(!isAllowedOrigin('https://usurper.pllx.group', list));
});

test('SITE_URL adds its own origin', () => {
  const list = buildAllowedOrigins({ SITE_URL: 'https://usurper.pllx.group' });
  assert.ok(isAllowedOrigin('https://usurper.pllx.group', list));
  assert.ok(!isAllowedOrigin('http://usurper.pllx.group', list), 'scheme must match');
});

test('WS_ALLOWED_ORIGINS adds a comma-separated list, whitespace and case ignored', () => {
  const list = buildAllowedOrigins({ WS_ALLOWED_ORIGINS: ' https://A.example ,http://100.95.156.25:8090 ' });
  assert.ok(isAllowedOrigin('https://a.example', list));
  assert.ok(isAllowedOrigin('http://100.95.156.25:8090', list));
  assert.ok(!isAllowedOrigin('http://100.95.156.25:9999', list), 'a pinned port must match');
});

test('a look-alike host does not pass', () => {
  const list = buildAllowedOrigins({ SITE_URL: 'https://usurper.pllx.group' });
  assert.ok(!isAllowedOrigin('https://usurper.pllx.group.evil.com', list));
  assert.ok(!isAllowedOrigin('https://evil.com', list));
  assert.ok(!isAllowedOrigin('not a url', list));
});

test('malformed or non-http entries are ignored, never widen the list', () => {
  const list = buildAllowedOrigins({ SITE_URL: 'nonsense', WS_ALLOWED_ORIGINS: 'javascript:alert(1),,*' });
  assert.ok(!isAllowedOrigin('https://evil.com', list));
  assert.ok(!isAllowedOrigin('javascript:alert(1)', list));
  assert.deepStrictEqual(list, buildAllowedOrigins({}));
});
