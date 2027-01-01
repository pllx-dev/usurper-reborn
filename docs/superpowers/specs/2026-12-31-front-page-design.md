# Front page: a newspaper written by the world

Status: approved by the owner on 2026-12-31. Mockups:
[`../mockups/2026-12-31-front-page.html`](../mockups/2026-12-31-front-page.html) (open it in a browser).

## Why

The owner's words: the world should be "represented and alive", it "has to be able to work for whatever
theme or setting that the usurper engine is running", "make people see that's happening", and "get people
to play".

The world already does this with nobody watching. On 31 December, in about 90 minutes and with no players
online, a couple married and divorced nine minutes apart, one gang attacked the city three times, and one
man died twice. The page's job is to show that, and then let the visitor in.

## The whole picture

The owner liked all three mockups and chose to give each one a job:

| Stage | Piece | Job |
|---|---|---|
| 1 | Setting file and **Broadsheet** front page | Hook: make a stranger care about these people |
| 2 | Dashboard in the same look: **Newsroom wire** on top, network map, charts, NPC comparison | Watch the world live |
| 3 | **Town crier** door in front of the game | Walk in |

Each stage goes live by itself and gets its own design. **This document covers stage 1.** What is already
settled for stages 2 and 3 is at the end.

## Approaches

How the three pages fit together (the owner picked A and asked to keep the others on record):

- **A. One job each. Chosen.** Most to build, but it ships in stages and makes a path: read, watch, join.
- **B. All on one page.** Broadsheet on top, wire in the middle, crier at the bottom. Quickest to build,
  but a long page where three ideas compete.
- **C. Each setting picks one layout.** Most flexible, but three front pages to maintain, and a visitor
  only ever sees one.

How the site knows what happened (builder's call, explained to the owner):

- **Recognise news by the game's own language file. Chosen.** The game writes news from `Localization/en.json`
  (`"worldsim.news_permadeath": "{0} has been slain by {1} and will not return..."`). The site reads the same
  file, so a setting that rewords the news keeps working. Tested on live news: 500 of 500 items matched.
- Patterns copied into the page, as the dashboard does now. 4 of its 123 no longer match the language file
  word for word, and a reworded setting would break them all.
- The game writes structured events to the database. Cleanest data, but it changes upstream's schema and
  hundreds of call sites, so every upstream merge gets harder.

## Goals

1. A stranger understands within one screen that this is a live world, and sees how to play.
2. Every story is true: it states only what the news items say.
3. A new setting needs one file and no code.
4. New stories appear while the page is open.
5. The link preview (Discord, chat apps) shows the current headline.

Not in this stage: dashboard changes, the crier, other languages, a story archive, the lore sections of the
old page (gods, classes, endings, roadmap, sponsors, BBS list).

It has failed if it makes things up, reads like a log, or hides the way in.

## What the visitor sees

Same layout as mockup 1, top to bottom:

1. **Name of the paper**, a line under it, then a bar: town, date, ruler and reign, how many are alive, and a
   small **Play** link. That link keeps the way in on the first screen of a phone.
2. **Lead story** with a pixel picture, beside the **"Wanted: one usurper"** advertisement and its button,
   which opens `/play/`. On a phone the advertisement comes straight after the lead's first paragraph.
3. **Up to three smaller stories.**
4. **The last 24 hours** in one sentence (deaths, weddings, births), and **Just in**, the six latest items.
5. **Footer:** link to the dashboard, the source code, and credit to Usurper Reborn and to Jakob Dangarden's
   original game.

Changes from the mockup:
- "The last one didn't last either" goes. The page has no record of earlier rulers to back it up.
- "Nobody was playing" became "No players at any hourly count", shown only for 24 counts of zero: the game counts
  players once an hour, so a short visit in between is not seen.
- The advertisement never says the throne is empty: the data cannot tell that from a court that could not be read.
- "Bad evening" becomes "A bad day for...", and headlines say "after nine minutes" instead of giving clock times:
  the server does not know the reader's time zone, and link previews have none.
- The link reads "Watch the town live" until stage 2 adds the map.

States:
- **Quiet world** (news, but no story in the last 6 hours): "A slow news day in {town}" as the lead, with the advertisement still there.
- **Database unavailable,** or no fresh news for a minute: the page still loads with the paper's name, the advertisement and "News is delayed".
- **Fewer than three stories:** the row shrinks. No filler.

Times show in the visitor's own time zone.

## How stories are made

Input: the last 500 news items, which is 90 minutes to 3 hours of events. The game keeps no more than that.
The world writes its news in English, so that is the language matched.

1. **Recognise.** Drop the leading symbol, match against the language file, and get an event: type, names,
   place, time. Anything unrecognised can still appear in Just in as the game wrote it, but never as a story.
2. **Find threads**, strongest first:

   | Thread | Rule | Mockup example |
   |---|---|---|
   | Someone's bad evening | one NPC in 3 or more of: killed, returned, struck down, jailed, desecrated | Kendrick Amberlyn |
   | Short marriage | the same pair married, then divorced | 22:49 to 22:58 |
   | Siege | the same gang challenges for the city 2 or more times | Three attacks |
   | Repeat thief | the same thief caught with the same victim 2 or more times | Nine gold, twice |

3. **Pick the lead** by weight: a new ruler 100, city changes hands 80, permanent death 70, ruler overthrown
   100, a thread 50, old-age death 40, gang war 40, wedding 30, ordinary death 20. Take off 1 point for every 3 minutes of age.
   The highest score leads; a tie goes to the newer one.
4. **Fill the smaller stories** the same way, one of each kind first, with no person or gang appearing in two stories.
5. **Write them** from short templates filled with the event's names, places and times. A wedding, murder or
   fight also gets the "witnessed by" detail when a matching news item exists.

Players appear the same way they do in the public news today. Names of people, gangs and places always come
from the news item itself, so they follow the setting without any list in the setting file. All of it is
shown as text, never as markup, because players choose names.

## The setting file

`mods/setting.json`, next to the other mods and mounted read-only. It holds only what the game's news does
not already say:

- **Words:** paper name, line under it, town, ruler titles, "throne", "townsfolk", the advertisement's title,
  text and button, and the quiet-day line.
- **Look:** the colours, the heading, body and number fonts, glow on or off, scan lines on or off.
- **Optional:** replacement headline templates, and replacement pixel pictures (16 rows of 16 characters).

A missing file gives the built-in neon setting. A broken value falls back to the built-in one for that value
and is logged, as the game does with its own mod files. Changing the file needs a restart of the web container.

Two setting files ship: the neon one in use, and the space station from the mockup as a test sample. A test
checks that every shipped setting keeps text contrast at 4.5:1 or better.

## Parts

| File | Job |
|---|---|
| `web/front-recognise.js` | language file to matcher; news item to event |
| `web/front-stories.js` | events to lead, stories and Just in; no file or database access |
| `web/front-setting.js` | load and check the setting file |
| `web/front/page.html`, `web/front/front.css`, `web/front/front.js` | the page |
| `web/front-page.js` | puts it together for `ssh-proxy.js`, with a 10-second cache |
| `mods/setting.json` | the live setting |

- `GET /` is filled in on the server: title, link preview, colours and the current edition. The page shows
  news at once, and link previews get the real headline.
- `GET /api/front` returns the same edition as JSON. The page asks for it again when the existing live news
  feed (`/api/dash/feed`) reports something, at most every 15 seconds.
- It is switched on by `FRONT_PAGE=paper` in our Compose file. Unset, `/` behaves as upstream's does.
- `ssh-proxy.js` gets one import and two routes. The four server files (`web/front-*.js`) are added to
  the private list, the nginx rule and their test; that list only covers files directly in `web/`.
- `Localization/en.json` and `mods/setting.json` are mounted into the web container from our Compose file,
  so upstream's Dockerfile stays untouched.

## Accessibility and limits

Keyboard reachable with a visible focus outline, headings in order, pictures hidden from screen readers,
targets of 44 px or more, no sideways scrolling at 320 px. A new lead fades in; with reduced motion it just
changes. The page does not move the reader's place when news arrives.

## Tests

- Recognise: each event type; names containing template text, quotes or markup; unknown text.
- **Language file guard:** every type the stories use still exists in `en.json`. This fails loudly if an
  upstream merge renames one.
- Stories: each thread, lead choice and ageing, nobody in two stories, quiet world, and no fact in a story
  that is missing from its events.
- Setting: missing, broken and partly broken files; contrast.
- Page: hostile names in every slot, including the title and link preview; each state; flag on and off.
- By eye: both settings, desktop and phone, with live news.

The web suite is quick and runs here. Nothing in this stage touches the game's code, so the game suite is
not needed.

## Going live

1. Put the page live at `/`.
2. Take down `/preview` and `/classic`. Keep both files in `docs/superpowers/mockups/` for reference.
3. Rolling back means unsetting `FRONT_PAGE`; the current simple page stays in place behind it.

## Settled for the later stages

- **Dashboard:** the same setting file and recogniser. Network map shows marriages, teams and each person's
  strongest ties, and everything for one person when picked; all ties over the old cutoff would be 1,145 lines
  between 95 people. Hourly births, deaths and marriages replace events per hour, which only ever has about
  3 hours of data. Class, race, faction and level charts and the NPC comparison come back.
- **Crier:** open question: can a name typed at the door carry into the game's login?

## Left to the builder

Exact template wording, fade timing, cache details, and the pixel pictures.
