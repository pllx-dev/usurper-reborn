# Punch list — pllx Usurper Reborn

Open work on our fork, in rough priority order. Tick items off in the commit that
does them. Live at https://usurper.pllx.group (ceu-srv, `deploy/pllx/`).

## Now

- [ ] **Bug reports stay on our server.** Live since 2026-12-28: saved on the data volume, read in
  `/admin` under "Bug Reports" ([design](docs/superpowers/specs/2026-12-28-bug-reports-design.md)).
  Left to do: the owner sends one `!` report in game and sees it in the tab. Small follow-ups:
  - a failed load closes the report you had open (`web/admin.html`, `refreshBugReports`)
  - one unreadable file hides the whole list (`web/bug-reports.js`)
  - a failed write can leave a `.tmp` file behind (`BugReportStore.Save`)
  - no test pins `ReportBug` to `BugReportStore`: check it after each upstream merge
- [x] **Create the `Oculus` character** (in-game admin). The account exists as of
  2026-12-27; owner has not yet confirmed they made it.
- [ ] **Merge upstream 1.3.22** (14 commits behind on 2026-12-28; a trial merge had no
  conflicts). Build, run both test suites, then deploy.

## On hold (owner said hold)

- [ ] **Re-theme: Daimyo territory.** Kyoreido flavour, separate game (no Meguri
  names). Proposal: rename-only mechanics, Daimyo/tenshu/samurai, jōkamachi town,
  renamed classes and races, yōkai, kami, Kawaraban news, world reset. Awaiting
  owner's corrections, then design doc.

## Front page and dashboard (stage 1 design approved 2026-12-31)

- [ ] **Stage 1: setting file and broadsheet front page** ([design](docs/superpowers/specs/2026-12-31-front-page-design.md),
  [plan](docs/superpowers/plans/2026-12-31-front-page.md)).
  Replaces "Old theme on the landing page" below.
- [ ] **Stage 2: dashboard** in the same look: newsroom wire, network map, charts, NPC comparison.
- [ ] **Stage 3: town crier** door into the game.

### Background and details

Upstream redesigned the player site on 2026-10-30/31. The owner prefers the old look and
suggested keeping the newer dashboard and its features but putting the old theme on it.

- [ ] **Old theme on the landing page.** Compare `/classic` (old page, unchanged, from
  `d2a12b8c^:web/index.html`) with `/preview` (current full page, no Steam/Discord). Both
  have the same 18 sections. Before either replaces the main page:
  - remove or reword the SSH/telnet block (`play.usurper-reborn.net -p 4000`, upstream's server)
  - Wiki nav link 404s here
  - GitHub / Sponsor / Download links and the BBS list are upstream's
- [ ] **Old theme on the dashboard.** `web/dashboard.html` has 16 CSS variables (125 uses);
  about 19 raw hex colours in it and `dash-observatory.js` need handling by hand. Old look:
  near-black, cyan `#00e5ff`, amber `#ffaa00`, green `#00ff88`, glow; Press Start 2P,
  JetBrains Mono, Inter.
- [ ] **Relationship Network as a new tab.** Old code: `83fc61aa^:web/dashboard.html`, line
  2018 on (D3 force layout, 2D SVG). It links marriages, teams, and allies/rivals (strength
  over 30). `/api/dash/people` still gives names, levels, factions and teams; a feed for all
  marriages and ally/rival links is missing (`/api/dash/ties` is top 10 only). The old
  routes `/api/dash/npcs` and `/api/dash/summary` were deleted in `83fc61aa`.
- [ ] **Other features the new dashboard dropped. Owner decided 2026-12-28:** bring back the
  class/race/faction/level, population and events-per-hour charts, and the NPC comparison.
  Not coming back: treasury and tax, city controller, children of the realm.
- [ ] Remove `/preview` and `/classic` once the new pages are live.

## Upstream references to replace (with the re-theme or a branding pass)

Functional — calls upstream:
- [ ] Update checker → binary-knight GitHub releases (`Scripts/Systems/VersionChecker.cs:22-27`,
  `web/ssh-proxy.js:5100`). Point at `pllx-dev/usurper-reborn` or disable.
- [ ] Combat telemetry → `usurper-reborn.net` (`TelemetryUploader.cs:38`). Off by
  default; keep off, or repoint and reword `telemetry.prompt_body_*` in `Localization/en.json`.
- [ ] Admin SSL check probes `usurper-reborn.net` (`web/ssh-proxy.js:3075-3178`): noise only.
- [ ] Discord bot text names `play.usurper-reborn.net -p 4000` (`web/ssh-proxy.js:5458`).
- [ ] Wiki bot origin defaults to upstream (`WIKI_SITE_ORIGIN`, `web/ssh-proxy.js:5556`).

Text players see:
- [ ] In game: Discord invite (`GameConfig.cs:27`, `engine.credits_discord`), sponsor
  and repo links (`GameEngine.cs:8516-8671`), SysOp release links
  (`SysOpConsoleManager.cs:2046`, `SysOpLocation.cs:1009`), online server default
  `play.usurper-reborn.net` (`GameConfig.cs:389`, `SysOpConfigSystem.cs:155,246`,
  `OnlineHostKeys.cs:21`).
- [ ] `/play/` Discord link (`web/play/index.html:193`).
- [ ] `web/steam.html` (12 upstream links) — remove or hide.
- [ ] `web/index.html` (19) — matters if we switch to the full page (see Old look).

## Housekeeping

- [ ] GitHub Actions are **disabled** on the fork (upstream workflows publish
  releases/Steam). Write our own CI (build + `dotnet test` + `web npm test`), then re-enable.
- [ ] Offer the ws-origin fix (`1a87246c`) back to upstream.
