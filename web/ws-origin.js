'use strict';
// Origins allowed to open the browser-terminal WebSocket (/ws).
// Built-in: the upstream site, localhost and the Electron client. Parallax adds the site's own
// origin (SITE_URL) and an optional comma-separated WS_ALLOWED_ORIGINS, so a self-hosted server
// can be played from its own domain.

const BUILTIN_ORIGINS = [
  'https://usurper-reborn.net',
  'https://www.usurper-reborn.net',
  'http://usurper-reborn.net',
  'http://www.usurper-reborn.net',
  'http://localhost',
  'file://',            // Electron desktop client
  'app://',             // Electron custom protocol
];

// An http(s) origin in canonical form ("https://host[:port]"), or null.
function toHttpOrigin(value) {
  if (typeof value !== 'string' || value.trim() === '') return null;
  let u;
  try { u = new URL(value.trim()); } catch { return null; }
  if ((u.protocol !== 'http:' && u.protocol !== 'https:') || !u.hostname) return null;
  return u.origin;
}

function buildAllowedOrigins(env) {
  const list = BUILTIN_ORIGINS.slice();
  const extra = [env.SITE_URL, ...String(env.WS_ALLOWED_ORIGINS || '').split(',')];
  for (const value of extra) {
    const origin = toHttpOrigin(value);
    if (origin && !list.includes(origin)) list.push(origin);
  }
  return list;
}

// Exact scheme+host origin match. Browsers send an absolute Origin; it is parsed and compared
// against the list parsed the same way, so "https://usurper-reborn.net.evil.com" does not pass.
// The non-http schemes (file://, app://) carry no host and are matched on the scheme alone,
// which is what Electron sends. A listed port must match; localhost is listed without one.
function isAllowedOrigin(origin, allowedOrigins) {
  let parsed;
  try { parsed = new URL(origin); } catch { return false; }
  for (const allowed of allowedOrigins) {
    if (allowed.endsWith('://')) {
      if (parsed.protocol === allowed.slice(0, -2)) return true; // 'file://' -> 'file:'
      continue;
    }
    let a;
    try { a = new URL(allowed); } catch { continue; }
    if (parsed.protocol === a.protocol && parsed.hostname === a.hostname) {
      if (a.port && parsed.port !== a.port) continue;
      return true;
    }
  }
  return false;
}

module.exports = { BUILTIN_ORIGINS, buildAllowedOrigins, isAllowedOrigin };
