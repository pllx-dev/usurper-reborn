# Front Page (Broadsheet): Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `/` is a newspaper written from the live world's news, dressed by one setting file, that gets people to play.

**Architecture:** Pure modules turn news text into events, events into stories, and a setting file into words
and colours. `front-page.js` joins them into an "edition", which is put into the page on the server and also
served as JSON. `ssh-proxy.js` gains one import and two routes behind a flag.

**Tech Stack:** Node 22, `node:test`, plain HTML/CSS/JS, Docker Compose. No new packages.

**Spec:** `docs/superpowers/specs/2026-12-31-front-page-design.md`. Look: `docs/superpowers/mockups/2026-12-31-front-page.html` (mockup 1).

## Global Constraints

- `FRONT_PAGE=paper` switches it on. Unset, `/` behaves as upstream's does.
- Every story states only what its news items say. An ambiguous item is never a story.
- News text, names and setting words reach the page as text, never as markup.
- Headlines and bodies never contain a clock time: the server does not know the visitor's time zone.
  Times go in `at` fields (ISO, UTC) and the browser formats them.
- Words and colours come from the setting. No town, place, title or hex colour in `front.css`, `front.js` or `page.html`.
- New files over edits to upstream files. CommonJS, `'use strict'`, two-space indent, like `web/dash-observatory.js`.
- Each new server file `web/front-*.js` is added, in the task that creates it, to `PRIVATE_FILES` in
  `web/ssh-proxy.js`, the regex in `scripts-server/nginx-private.conf` and the copy of it in `web/test/private-files.test.js`.
- Text contrast 4.5:1 or better, focus outline visible, targets 44 px or more, no sideways scroll at 320 px,
  reduced motion respected.
- The repo is public: no host names, addresses or credentials in it.
- Commit per task. Push and deploy only after the final review (Task 6).

## Review Focus

- A gang or player named `A and B` or `X' and now controls the city!`: no story credits the wrong person (Task 1).
- A player named `</script><img src=x onerror=...>`: harmless in the page, the title and the link preview (Task 4).
- One wrong colour or a typo in `mods/setting.json`: that value falls back, and the page still loads (Task 3).
- The game restarts or the database is locked: the page loads with the way in, not an error (Task 4).
- Somebody is reading or has focus on the button when news lands: the focus and scroll position stay (Task 4).

---

### Task 1: Recognise the news

**Files:**
- Create: `web/front-recognise.js`, `web/test/front-recognise.test.js`, `web/test/fixtures/front-news.json`
- Modify: the three private-file lists

**Interfaces:**
- Produces: `createRecogniser(language: object) -> (item) => Event`, and `STORY_KEYS: string[]`.
  `item` is a row of `/api/dash/events`: `{ id, message, category, time: 'YYYY-MM-DD HH:MM:SS' }` (UTC).
  `Event` is `{ id, at: number (ms), type: string | null, text: string, ...slots }`; `text` is the message without its leading symbol.

Types, their language keys, and the slot each `{0}`, `{1}`... fills:

| type | keys and slots |
|---|---|
| `gone` | `worldsim.news_permadeath` victim, killer |
| `killed` | `news.death` victim, killer, place; `street_encounter.news.murdered` killer, victim |
| `oldAge` | `worldsim.news_natural_death` who, age; `news.natural_death` who, race, age |
| `returned` | `worldsim.news_respawned` who |
| `struck` | `worldsim.news_divine_wrath` who |
| `desecrated` | `worldsim.news_desecrated` who |
| `jailed` | `challenge.news_imprisoned` who, days |
| `married` | `npc_behavior.news_wedding` a, b; `dialogue.news_married` a, b; `news.marriage` a, b, place |
| `divorced` | `news.divorce` a, b |
| `newRuler` | `challenge.news_new_monarch` title, who; `challenge.news_heir_claims` heir, title, who; `challenge.news_empty_throne` claimant, title, who |
| `overthrown` | `castle.news_rebel_executed` who |
| `cityTaken` | `city.news_taken_control` gang; `city.news_defeated_control` gang, loser; `worldsim.news_town_control` gang; `anchor_road.news_town_taken` gang |
| `cityChallenge` | `challenge.news_city_challenge` gang |
| `cityDefended` | `city.news_defended` holder, gang |
| `gangWar` | `worldsim.news_team_war` gang, rival, place |
| `gangWon` | `worldsim.news_team_victorious` winner, loser |
| `caught` | `worldsim.news_caught_pickpocket` thief, victim, place, gold |
| `witnessed` | `social.news_witnessed_murder` killer, victim, place |
| `null` | `worldsim.news_gossip` (it quotes other news, so it is tried first), and anything unmatched |

Rules: the whole message must match. Patterns are tried with the most literal characters first, after gossip.
`age`, `days` and `gold` must be digits. If a message can be split into names in more than one way, `type` is `null`.
Match by walking the literal parts, as `templatePattern` in `web/dashboard.html` does, not with a regular
expression; messages over 600 characters are not matched. A key missing from the language is skipped.

- [ ] **Step 1: Fixture.** Save 60 real items covering every type seen live, from `https://usurper.pllx.group/api/dash/events`, as `front-news.json` (that feed is public).

- [ ] **Step 2: Write the failing tests**

```js
const language = JSON.parse(fs.readFileSync(path.join(ROOT, 'Localization', 'en.json'), 'utf8'));
const read = createRecogniser(language);
const ev = (message) => read({ id: 1, message, category: 'npc', time: '2026-12-31 22:57:21' });

test('the language file still has every key the stories use', () => {
  for (const k of STORY_KEYS) assert.equal(typeof language[k], 'string', k);
});
test('a permanent death gives victim, killer and time', () => {
  const e = ev('☠ Ondine Ashwick has been slain by Liesel Bramblewood and will not return. The realm mourns.');
  assert.deepEqual([e.type, e.victim, e.killer, e.at], ['gone', 'Ondine Ashwick', 'Liesel Bramblewood', Date.UTC(2026, 11, 31, 22, 57, 21)]);
  assert.ok(e.text.startsWith('Ondine'));
});
test('every type is recognised from its own template', () => { /* for each row of the table: fill {0}.. with 'Ann Ash', 'Bo Birch', 'Inn', '7' by slot, expect type and slots */ });
test('a reworded setting still matches', () => {
  const r = createRecogniser({ ...language, 'worldsim.news_permadeath': '{1} spaced {0} for good.' });
  const e = r({ id: 1, message: 'Lena Brandt spaced Ines Okafor for good.', category: 'npc', time: '2026-12-31 22:57:21' });
  assert.deepEqual([e.type, e.victim, e.killer], ['gone', 'Ines Okafor', 'Lena Brandt']);
});
test('a name that can be read two ways is never a story', () => assert.equal(ev('Salt and Pepper and Falk Ravenswood have divorced!').type, null));
test('gossip that quotes a death is not a death', () => assert.equal(ev('Viper is telling anyone who\'ll listen: "Ann was slain by Bo at Inn!"').type, null));
test('unknown, empty, overlong and non-string messages are kept as text or ignored, never thrown', () => { /* null, 42, '', 'x'.repeat(5000), 'Hello' all give type null and a string text */ });
test('real news: the types counted in the fixture', () => { /* exact count per type, written down from the fixture by hand */ });
```

- [ ] **Step 3: Run** `cd web && node --test test/front-recognise.test.js`. Expected: FAIL, cannot find module `../front-recognise`.
- [ ] **Step 4: Implement** `web/front-recognise.js`, and add it to the three private-file lists.
- [ ] **Step 5: Run** `node --test test/front-recognise.test.js test/private-files.test.js`. Expected: PASS.
- [ ] **Step 6: Commit** `feat(web): recognise world news from the game's language file`

---

### Task 2: Turn events into stories

**Files:**
- Create: `web/front-stories.js`, `web/test/front-stories.test.js`
- Modify: the three private-file lists

**Interfaces:**
- Consumes: `Event` from Task 1.
- Produces: `buildStories(events: Event[], words: object, lines: object, now: number) -> { lead: Story | null, stories: Story[] (0 to 3), justIn: { at: ISO, text }[] (0 to 6) }`
  and `DEFAULT_LINES`.
  `Story` is `{ kind, art, at: ISO, headline, body, lines: { at: ISO, text }[], people: string[] }`. `people` holds person and gang names.
- `words` used here: `town`, `throne`, `crowd`, `coin`, `mourn`, `noArticle: string[]` (Task 3 defines them).

`DEFAULT_LINES`, exact copy; the setting can replace any of them:

```js
{
  gone: ['{victim} is dead and will not return', '{killer} killed {victim}{place}{witnesses}. {mourn}'],
  killed: ['{killer} kills {victim}{place}', '{seen}'],
  oldAge: ['{who} dies at {age}', 'It was old age, and it was peaceful.'],
  newRuler: ['{title} {who} takes the {throne}', 'A new reign begins.'],
  overthrown: ['{who} overthrown and executed', 'The rebellion won.'],
  cityTaken: ['{gang} take {town}', ''], cityTakenFrom: ['{gang} take {town}', 'They beat {loser} for it.'],
  gangWar: ['{gang} and {rival} fight{place}', ''], gangWon: ['{winner} beat {loser}{place}', ''],
  married: ['{a} and {b} are married', ''],
  badDay: ['A bad day for {who}', ''],
  shortMarriage: ['{a} and {b} divorce after {duration}', ''],
  siege: ['{gang} attack {times} in {duration}', ''], siegeHeld: ['{gang} attack {times} in {duration}', '{holder} threw them back every time.'],
  thief: ['{thief} caught robbing {victim} {times}', '{gold} {coin} went missing in all.'],
  line: { killed: 'Killed by {killer}', gone: 'Killed by {killer}, for good', returned: 'Back from the dead', struck: 'Struck by divine wrath',
    desecrated: 'Desecrates an altar', jailed: 'Jailed for {days} days', married: 'Married', divorced: 'Divorced',
    cityChallenge: '{gang} attack', cityDefended: '{holder} hold on', caught: 'Caught with {gold} {coin}' },
}
```

- `{place}` is ` at the Inn`, or ` at Main Street` when the place is in `noArticle`, or nothing when unknown.
- `{witnesses}` is ` while several {crowd} looked on` and `{seen}` is `Several {crowd} saw it happen.`; both are empty
  unless a `witnessed` event has the same killer and victim within 2 minutes. That event also supplies a missing place.
- `{duration}`: `moments` under a minute, then `one minute`, `nine minutes`, `one hour`, `two hours` (rounded down; words to twelve, digits above).
- `{times}`: `twice`, `three times`, and so on, with the same number words.
- `gangWar` and `gangWon` for the same two gangs within 2 minutes are one story, worded as `gangWon`.

Weights: `newRuler` and `overthrown` 100, `cityTaken` 80, `gone` 70, threads 50, `oldAge` and `gangWar`/`gangWon` 40, `married` 30, `killed` 20.
Score is the weight minus 1 for every 3 minutes since the story's latest event. Highest score leads, ties go to the newer.
Then up to three more in score order, skipping any that shares a name in `people` with a story already chosen.

Threads (they replace the single events they are made of):
`badDay`: one person is the victim or subject in 3 or more of `killed`, `returned`, `struck`, `jailed`, `desecrated`, `gone`; latest 5 as `lines`.
`shortMarriage`: same pair in either order, divorced after marrying; 2 `lines`.
`siege`: same gang, 2 or more `cityChallenge`; `siegeHeld` only if each challenge has a `cityDefended` against that gang within 2 minutes.
`thief`: same thief and victim caught 2 or more times; gold is added up.

`art`: `grave` for deaths, `ring` for marriages, `swords` for gangs and city, `crown` for rulers, `purse` for thieves, `bolt` for `badDay`.
`justIn`: newest first, recognised events by their headline (`line` wording is for `lines` only; `divorced`, `returned`, `struck`, `jailed`,
`caught`, `cityChallenge`, `cityDefended`, `desecrated` use their own news `text`), leaving out `witnessed`; filled up with unrecognised `text` if fewer than 6.

- [ ] **Step 1: Write the failing tests** (helper `E(type, minutesAgo, slots)`; `words` from the neon values in Task 3)

```js
test('a witnessed permanent death leads, with place and witnesses', () => {
  const { lead } = build([E('gone', 10, { victim: 'Ondine', killer: 'Liesel' }), E('witnessed', 10, { victim: 'Ondine', killer: 'Liesel', place: 'Inn' })]);
  assert.equal(lead.headline, 'Ondine is dead and will not return');
  assert.equal(lead.body, 'Liesel killed Ondine at the Inn while several townsfolk looked on. The realm mourns.');
});
test('no witness item, no witnesses and no place claimed', () => { /* body === 'Liesel killed Ondine. The realm mourns.' */ });
test('Main Street takes no article', () => { /* killed at 'Main Street' -> 'Bo kills Ann at Main Street' */ });
test('married then divorced nine minutes later', () => { /* headline 'Malakai and Mother Superior divorce after nine minutes', 2 lines, no separate wedding story */ });
test('divorced then married again is not a short marriage', () => {});
test('three attacks, all defended', () => { /* 'The Siren Circle attack three times in eighteen minutes' + 'The Storm Depths threw them back every time.' */ });
test('three attacks, one not defended: no claim about holding', () => { /* body === '' */ });
test('a bad day needs three events and lists them oldest first', () => {});
test('the same thief and victim twice: gold added up', () => { /* 'Dagger Dee caught robbing Ysolde twice', '18 gold went missing in all.' */ });
test('a new ruler beats an older death; after enough time the newer story wins', () => {});
test('nobody and no gang is in two stories', () => {});
test('no events: lead null, stories and justIn empty', () => {});
test('no story mentions a name that is not in its events', () => { /* run on the Task 1 fixture; every capitalised name in headline, body and lines is in people or the setting words */ });
test('no headline or body holds a clock time', () => { /* fixture; no /\d\d:\d\d/ */ });
test('a setting can replace one line and keep the rest', () => {});
```

- [ ] **Step 2: Run** `node --test test/front-stories.test.js`. Expected: FAIL, cannot find module.
- [ ] **Step 3: Implement** `web/front-stories.js`; no file, network or database access in it. Add it to the three private-file lists.
- [ ] **Step 4: Run** `node --test test/front-stories.test.js test/front-recognise.test.js test/private-files.test.js`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): turn world news into front page stories`

---

### Task 3: The setting file

**Files:**
- Create: `web/front-setting.js`, `mods/setting.json`, `web/test/front-setting.test.js`, `web/test/fixtures/setting-station.json`
- Modify: `mods/README.md` (one row in the table, one short section), the three private-file lists

**Interfaces:**
- Produces: `loadSetting(file: string, fsx, log) -> Setting` (never throws), `themeCss(setting) -> string`, `fontUrl(setting) -> string`, `DEFAULT_SETTING`.
  `Setting` is `{ words, colors, fonts, glow: boolean, scanlines: boolean, lines, art }`.

`mods/setting.json` and `DEFAULT_SETTING` hold the same values:

```json
{
  "words": {
    "paper": "The Usurper", "strap": "All the news of a town that never sleeps, as it happens",
    "town": "Dorashire", "titles": { "King": "King", "Queen": "Queen" }, "throne": "throne",
    "crowd": "townsfolk", "coin": "gold", "mourn": "The realm mourns.", "noArticle": ["Main Street"],
    "adTitle": "Wanted: one usurper",
    "adText": "{title} {ruler} has held the {throne} for {reign}. No experience needed.",
    "adTextEmpty": "The {throne} is empty. No experience needed.",
    "adButton": "Apply in person", "adNote": "Plays free in your browser", "play": "Play",
    "quiet": "All quiet in {town}", "quietText": "Nobody has died, married or seized the {throne} lately.",
    "delayed": "News is delayed", "delayedText": "The presses have stopped. The town hasn’t.",
    "nobody": "Nobody was playing. They did this on their own."
  },
  "colors": {
    "bg": "#0a0a0f", "panel": "#12121a", "line": "#33334a", "text": "#e6e6ec", "dim": "#a0a0b4",
    "one": "#00e5ff", "two": "#ffaa00", "onOne": "#061015", "grass": "#00ff88"
  },
  "fonts": {
    "display": { "name": "Press Start 2P", "weights": [400], "scale": 1, "leading": 1.45 },
    "body": { "name": "Inter", "weights": [400, 600, 700] },
    "mono": { "name": "JetBrains Mono", "weights": [400, 700] }
  },
  "glow": true, "scanlines": true
}
```

`setting-station.json`: the mockup's space station, same shape (`Saira Condensed` 700 and 800, scale 1.75, leading 1.04; `Saira` 400 and 600;
glow and scan lines off; colours from the mockup's `[data-pack="station"]`; titles King to "Commander" and Queen to "Commander").

Checks, each falling back to the built-in value and logging `[front-page] setting.json: <key> ignored: <reason>`: words are strings of 1 to 200
characters; colours match `/^#[0-9a-f]{6}$/i`; font names match `/^[A-Za-z0-9 ]{1,40}$/`, weights are 100 to 900 in hundreds,
scale 0.5 to 3, leading 0.9 to 2; `lines` only replaces known keys; `art` is 16 strings of 16 characters from `.123`. Unknown keys are logged and ignored.
The six built-in pictures are the mockup's: `kill` is `grave`, `love` is `ring`, `fight` is `swords`, `crown`, `crime` is `purse`, `fate` is `bolt`.

- [ ] **Step 1: Write the failing tests**

```js
test('no file: the built-in setting, and no error logged', () => {});
test('broken JSON: the built-in setting, and one line logged', () => {});
test('one bad colour falls back alone', () => { /* colors.one 'cyan' -> '#00e5ff'; words.town 'Halcyon Ring' kept */ });
test('a font name or colour cannot carry CSS or a URL', () => { /* 'Inter;}body{display:none' and '#fff;}' fall back */ });
test('the live setting is the built-in one', () => assert.deepEqual(loadSetting(LIVE, fs, fail), DEFAULT_SETTING));
for (const file of [LIVE, STATION]) test(`${path.basename(file)} loads clean and is readable`, () => {
  // nothing logged; contrast >= 4.5 for text, dim, one, two on bg; text, dim on panel; onOne on one; bg on two
});
test('the font link asks only for the weights given', () => { /* Press+Start+2P with no wght list beyond 400; ends &display=swap */ });
```

- [ ] **Step 2: Run** `node --test test/front-setting.test.js`. Expected: FAIL, cannot find module.
- [ ] **Step 3: Implement** the module, both JSON files, the README text and the private-file lists. If a station colour fails the contrast test, darken that colour.
- [ ] **Step 4: Run** `node --test test/front-setting.test.js test/private-files.test.js`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: one setting file for the front page's words and look`

---

### Task 4: The page and its routes

**Files:**
- Create: `web/front-page.js`, `web/front/page.html`, `web/front/front.css`, `web/front/front.js`, `web/test/front-page.test.js`, `web/test/front-view.test.js`
- Modify: `web/ssh-proxy.js` (one `require`, one `createFrontPage` call, routes before the static-file branch), the three private-file lists

**Interfaces:**
- Consumes: `createRecogniser`, `buildStories`, `DEFAULT_LINES`, `loadSetting`, `themeCss`, `fontUrl`; from `ssh-proxy.js`: `getDashEvents()`, `dashObservatory.realm()`, `dashHistory.rows(24)`.
- Produces: `createFrontPage({ isUp, getEvents, getRealm, getHistory, setting, language, template, siteUrl, now, log }) -> { edition(): Edition, html(): string }`, and
  `frontRoute(method, url, flag) -> 'html' | 'json' | null`.

```
Edition = { state: 'live' | 'quiet' | 'delayed', generatedAt: ISO,
  lead: Story, stories: Story[], justIn: [{ at, text }],      // no `people` in what is sent
  ruler: { title, name, reign } | null, alive: number | null,
  day: { killed, married, born, nobody: boolean } | null,
  ad: { title, text, button, note } }
```

- `edition()` is cached for 10 seconds. `isUp()` false, or a getter that throws, gives `delayed` with the advertisement; nothing throws.
- No story found gives `quiet`, and its lead uses `quiet` and `quietText`.
- `alive` is the newest history row's `npcs_alive`. `day` adds up the 24 hourly rows; `null` with no rows. `nobody` only with 24 rows, all with `players_online` 0.
- `reign` is `less than a day`, `one day`, `three days`, using Task 2's number words. No ruler name gives `adTextEmpty`.
- `frontRoute`: with flag `paper`, GET `/`, `/?...` and `/index.html` are `html`, GET `/api/front` is `json`. Any other flag value gives `null` for everything.
- `html()` fills marked slots in `page.html`: title `<headline> | <paper>`, description, `og:title`, `og:description`, `og:site_name`, `og:url`, font link, theme CSS,
  and the edition plus words and art as JSON in `<script type="application/json" id="edition">` with `<` written as `\u003c`. Attribute and title text is escaped with `web/escape.js`'s rules.
- Both routes answer with `Cache-Control: no-cache`. Settings in `ssh-proxy.js`: `FRONT_PAGE`, `SETTING_FILE` (default `/opt/usurper/mods/setting.json`),
  `LANGUAGE_FILE` (default `/opt/usurper/Localization/en.json`), `SITE_URL`. Files are read only when the flag is set. A missing language file logs one line and the page runs without stories.

Page (`front.js` builds everything with `createElement` and `textContent`; layout and sizes from mockup 1):
- Order in the document: skip link, masthead, bar with a Play link, lead headline and first paragraph, advertisement, rest of the lead, stories, 24 hours, Just in, footer.
- The button and the Play link are plain links to `/play/`. Footer: `/dashboard` ("Watch the town live"), `https://github.com/pllx-dev/usurper-reborn` ("Source code"),
  "Built on Usurper Reborn" linked to `https://github.com/binary-knight/usurper-reborn`, and "after Jakob Dangarden's Usurper (1993)".
- A `<noscript>` line links to `/play/`.
- Live: `EventSource('/api/dash/feed')`, event `news`, then fetch `/api/front`, at most every 15 seconds, plus once a minute as a fallback, and not while the tab is hidden.
  Only regions whose data changed are redrawn; the advertisement changes its text in place. A failed fetch leaves the page as it is.
- A new lead fades in over 400 ms; with reduced motion it just changes.

- [ ] **Step 1: Write the failing server tests** (`front-page.test.js`)

```js
test('the flag decides: off means upstream, on means our page', () => {
  assert.equal(frontRoute('GET', '/', undefined), null);
  assert.equal(frontRoute('GET', '/api/front', ''), null);
  assert.equal(frontRoute('GET', '/?from=discord', 'paper'), 'html');
  assert.equal(frontRoute('GET', '/index.html', 'paper'), 'html');
  assert.equal(frontRoute('GET', '/api/front', 'paper'), 'json');
  assert.equal(frontRoute('POST', '/', 'paper'), null);
  assert.equal(frontRoute('GET', '/play/', 'paper'), null);
});
test('database down, a getter that throws, and a missing language file each still give a page with the way in', () => {});
test('quiet world', () => {});
test('nobody playing is claimed only with 24 hours of zeroes', () => { /* 24 zero rows true; 23 rows false; one row with 1 player false */ });
test('no ruler: the empty-throne advertisement', () => {});
test('a hostile name cannot leave the title, the preview tags or the data block', () => { /* HOSTILE from harness.js as the victim's name: same element shape as a plain name; JSON.parse of #edition gives it back exactly */ });
test('the edition is rebuilt at most every 10 seconds', () => {});
test('the other setting changes words and colours and leaves no neon words behind', () => { /* station html has no 'Dorashire', 'townsfolk', '#00e5ff' */ });
test('the page files name no place, title or colour of their own', () => { /* front.css, front.js, page.html: no hex colours, none of the default words */ });
```

- [ ] **Step 2: Write the failing view tests** (`front-view.test.js`, fake DOM from `harness.js`): a full, a quiet and a delayed edition; fewer than three stories leaves no empty boxes;
  hostile names in every slot via `assertSafe`; a news event leads to one fetch even when five arrive together; the advertisement's link is the same node after an update; a failed fetch changes nothing; hidden tab, no fetch.
- [ ] **Step 3: Run** `node --test test/front-page.test.js test/front-view.test.js`. Expected: FAIL, modules and files missing.
- [ ] **Step 4: Implement** the files and the `ssh-proxy.js` lines.
- [ ] **Step 5: Run** the same two files. Expected: PASS. Then the whole web suite, `npm test`: 592 earlier tests plus the new ones, 0 failures.
- [ ] **Step 6: Look at it.** Run `createFrontPage` behind a throwaway local server on `127.0.0.1` in the session scratchpad, fed with the live public endpoints.
  Screenshot (over CDP, after a 5 s wait) both settings at 1300 and 390 px wide, and neon at 320 px; also the quiet and delayed states.
  Expected: matches mockup 1, no sideways scroll, no console errors, focus outline visible on the button. Fix what is off.
- [ ] **Step 7: Commit** `feat(web): the broadsheet front page`

---

### Task 5: Deployment files

**Files:**
- Modify: `deploy/pllx/compose.override.yml`, `deploy/pllx/README.md`, `PUNCHLIST.md`, `DECISIONS.md`
- Move: `deploy/pllx/classic.html` to `docs/superpowers/mockups/old-site-classic.html`, `deploy/pllx/preview.html` to `docs/superpowers/mockups/old-site-preview.html`

- [ ] **Step 1:** In `usurper-web`: add `FRONT_PAGE=paper`; mount `./mods:/opt/usurper/mods:ro` and `./Localization:/opt/usurper/Localization:ro`
  (folders, so an update from `git pull` is seen after a restart; both sit outside the served `web/` folder); remove the `preview.html` and `classic.html` mounts.
  Keep the `index.html` mount: it is what shows if the flag is taken out.
- [ ] **Step 2:** README: the landing page entry, how to change the setting (`compose.sh restart usurper-web`), how to switch the page off. `DECISIONS.md`: add the go-live date.
- [ ] **Step 3:** Check: the override file parses as YAML, both mounted folders exist, and `grep -rn "preview.html\|classic.html" deploy` finds nothing.
- [ ] **Step 4: Commit** `feat(deploy): switch on the broadsheet front page`

---

### Task 6: Review, push, go live

- [ ] **Step 1:** Final review of all commits by one fresh reviewer, then one fix pass for anything critical or important. `npm test` again: 0 failures.
- [ ] **Step 2:** Push `main`. On the host: `git pull`, then `deploy/pllx/compose.sh config` shows the flag and both mounts.
- [ ] **Step 3:** `deploy/pllx/compose.sh up -d --build usurper-web`, once. Only the web container is replaced, so the game keeps running, but anyone playing in the browser
  is disconnected: check that nobody is online first, and ask the owner if somebody is.
- [ ] **Step 4:** Check live: `/` shows a current headline and its preview tags; `/api/front` gives `state: live`; `/play/`, `/dashboard`, `/admin`, `/api/stats` answer 200;
  `/preview` and `/classic` answer 404; the four `front-*.js` files are refused; web log has no `[front-page]` errors. Screenshot desktop and phone.
- [ ] **Step 5:** Rollback, if needed: remove `FRONT_PAGE`, `compose.sh up -d usurper-web`.
- [ ] **Step 6:** Tick stage 1 in `PUNCHLIST.md`, update the handoff, stop the mockup server, delete this session's scratch files, commit and push.
