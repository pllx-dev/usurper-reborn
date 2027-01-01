'use strict';
// Parallax front page: a newspaper written by the live world (docs/superpowers/specs/2026-12-31-front-page-design.md).
// On with FRONT_PAGE=paper; otherwise openFrontPage returns null and "/" is upstream's page. It answers
// GET / (the page, filled in here so that link previews carry the current headline) and GET /api/front (the
// same edition as JSON). Whatever it reads may fail: the page still loads, with the way into the game.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { createRecogniser } = require('./front-recognise');
const { buildStories, DEFAULT_LINES, numberWord, plural, fill } = require('./front-stories');
const { loadSetting, themeCss, fontUrl } = require('./front-setting');
const { escapeHtml } = require('./escape');

const CACHE_MS = 10000;
const DAY_ROWS = 24;
const HOUR = 3600000;
const STALE_MS = 60000;
const FOLDER = path.join(__dirname, 'front');

// 'html', 'json', or null for a request that is not the front page's
function frontRoute(method, url) {
  if (method !== 'GET' || typeof url !== 'string') return null;
  const p = url.split('?')[0];
  if (p === '/' || p === '/index.html') return 'html';
  return p === '/api/front' ? 'json' : null;
}

// The crown of the setting as the tab icon.
function icon({ art, colors }) {
  const { rows, colors: roles } = art.crown;
  const pixels = rows.flatMap((row, y) => [...row].map((c, x) => (c === '.' ? '' : `<rect x='${x}' y='${y}' width='1' height='1' fill='${colors[roles[c - 1]]}'/>`)));
  return 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'><rect width='16' height='16' fill='${colors.bg}'/>${pixels.join('')}</svg>`);
}

// getEvents: news rows, newest first; newsReadAt: when they were last read from the database (the reader keeps
// serving old rows when the database does not answer, and old rows are not live news). getRealm: the Observatory's realm. getHistory: the last 24 hourly rows.
function createFrontPage({ getEvents, newsReadAt, getRealm, getHistory, setting, language, template, version = '', siteUrl = '', now = Date.now, log = () => {} }) {
  const { words } = setting;
  const recognise = createRecogniser(language);
  const lines = { ...DEFAULT_LINES, ...setting.lines, line: { ...DEFAULT_LINES.line, ...setting.lines.line } };
  const sum = (rows, field) => rows.reduce((total, r) => total + (Number(r[field]) || 0), 0);

  function read(what, fn, fallback) {
    try { return fn() || fallback; } catch (err) { log(`[front-page] ${what}: ${err.message}`); return fallback; }
  }

  // What can be said about the throne. No ruler here can mean an empty throne, a court that could not be read or
  // a name that is not shown, so the page then says nothing about it.
  function court(known) {
    const ruler = known ? read('realm', getRealm, {}).ruler : null;
    if (!ruler || !ruler.name) return { bar: '', ad: words.adTextPlain };
    const title = words.titles[ruler.title] || ruler.title;
    const reign = ruler.reignDays > 0 ? plural(ruler.reignDays, 'day') : 'less than a day';
    return { bar: `${title} ${ruler.name}, ${reign} on the ${words.throne}`, ad: fill(words.adText, { ...words, title, ruler: ruler.name, reign }) };
  }

  // The hourly counts. Each row holds what happened since the row before, so a missed hour is in the next one;
  // players are only counted once an hour, which is all the note may say.
  function lastDay(rows, t) {
    const from = rows.length ? Date.parse(rows[0].taken_at) : NaN;
    if (!Number.isFinite(from)) return null;
    const hours = Math.min(DAY_ROWS, Math.max(1, Math.floor((t - from) / HOUR) + 1));
    const title = hours === 1 ? 'The last hour' : `The last ${numberWord(hours)} hours`;
    const nobody = rows.length >= DAY_ROWS && rows.every((r) => r.players_online === 0);
    return { title, deaths: sum(rows, 'deaths'), weddings: sum(rows, 'marriages'), births: sum(rows, 'births'), note: nobody ? words.nobody : '' };
  }

  function build() {
    const t = now();
    // A running world always has news, so none at all means it could not be read.
    const rowsRead = read('news', getEvents, []);
    const news = newsReadAt && t - newsReadAt() > STALE_MS ? [] : rowsRead;
    const state = news.length ? 'live' : 'delayed';
    const { lead, stories, justIn } = buildStories(news.map(recognise), words, lines, t);
    const send = ({ people, ...story }) => story;
    const notice = (title, text) => ({ kind: '', art: '', at: '', headline: fill(title, words), body: fill(text, words), lines: [] });
    const rows = news.length ? read('history', getHistory, []) : [];
    const throne = court(news.length > 0);
    const alive = rows.length ? Number(rows[rows.length - 1].npcs_alive) || 0 : 0;
    return {
      state: lead || state === 'delayed' ? state : 'quiet',
      generatedAt: new Date(t).toISOString(),
      lead: lead ? send(lead) : state === 'delayed' ? notice(words.delayed, words.delayedText) : notice(words.quiet, words.quietText),
      stories: stories.map(send),
      justIn,
      bar: { town: words.town, ruler: throne.bar, alive: alive ? `${alive.toLocaleString('en-US')} ${words.crowd} alive` : '' },
      day: lastDay(rows, t),
      ad: { title: words.adTitle, text: throne.ad, button: words.adButton, note: words.adNote },
    };
  }

  let cached = null;
  let cachedAt = 0;
  function edition() {
    const t = now();
    if (!cached || t - cachedAt >= CACHE_MS || t < cachedAt) { cached = build(); cachedAt = t; }
    return cached;
  }

  const fixed = { paper: escapeHtml(words.paper), strap: escapeHtml(words.strap), play: escapeHtml(words.play), fonts: escapeHtml(fontUrl(setting)),
    theme: themeCss(setting), icon: escapeHtml(icon(setting)), background: setting.colors.bg, version, url: escapeHtml(siteUrl ? siteUrl.replace(/\/*$/, '/') : '/') };

  function html() {
    const e = edition();
    const slots = { ...fixed, headline: escapeHtml(e.lead.headline), about: escapeHtml([e.lead.body, e.ad.text].filter(Boolean).join(' ')),
      // as JSON in a script block: no "<", so no name can close the block
      data: JSON.stringify({ edition: e, art: setting.art }).replace(/</g, '\\u003c') };
    return template.replace(/\{\{(\w+)\}\}/g, (m, name) => (Object.hasOwn(slots, name) ? slots[name] : ''));
  }

  function handle(req, res) {
    const route = frontRoute(req.method, req.url);
    if (!route) return false;
    const body = route === 'html' ? html() : JSON.stringify(edition());
    res.setHeader('Content-Type', route === 'html' ? 'text/html; charset=utf-8' : 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.writeHead(200);
    res.end(body);
    return true;
  }

  return { edition, html, handle };
}

function openFrontPage(env, sources, { fsx = fs, log = console.error, now = Date.now } = {}) {
  if (env.FRONT_PAGE !== 'paper') return null;
  let language = {};
  try {
    language = JSON.parse(fsx.readFileSync(env.LANGUAGE_FILE || '/opt/usurper/Localization/en.json', 'utf8'));
  } catch (err) {
    log(`[front-page] language file not read, so there are no stories: ${err.message}`);
  }
  const file = (name) => fsx.readFileSync(path.join(FOLDER, name), 'utf8');
  const version = crypto.createHash('sha256').update(file('front.css') + file('front.js')).digest('hex').slice(0, 8);
  return createFrontPage({ ...sources, language, version, template: file('page.html'), siteUrl: env.SITE_URL || '',
    setting: loadSetting(env.SETTING_FILE || '/opt/usurper/mods/setting.json', fsx, log), now, log });
}

module.exports = { createFrontPage, openFrontPage, frontRoute };
