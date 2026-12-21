# Punch list — pllx Usurper Reborn

Open work on our fork, in rough priority order. Tick items off in the commit that
does them. Live at https://usurper.pllx.group (ceu-srv, `deploy/pllx/`).

## Now

- [ ] **Bug reports go to upstream.** `!` in game posts to
  `https://usurper-reborn.net/api/bug-report` (`Scripts/Systems/BugReportSystem.cs:27`),
  which forwards to upstream's Discord. Our own `web/ssh-proxy.js` already serves
  `/api/bug-report`, so point the game at our site (SITE_URL) instead. **Owner to
  decide** where reports end up: a pllx Discord webhook, GitHub issues on
  `pllx-dev/usurper-reborn`, or kept on the server.
- [ ] **Create the `Oculus` character** (in-game admin) before anyone else takes the name.

## On hold (owner said hold)

- [ ] **Landing page.** Preview of upstream's full page, Steam/Discord removed, at
  `/preview` (`deploy/pllx/preview.html`). Before it replaces the main page:
  - drop or reword the SSH/telnet block (`play.usurper-reborn.net -p 4000`, upstream's server)
  - Wiki nav link 404s here
  - GitHub / Sponsor / Download links point at binary-knight
  - BBS list is upstream's third-party hosts
- [ ] **Re-theme: Daimyo territory.** Kyoreido flavour, separate game (no Meguri
  names). Proposal: rename-only mechanics, Daimyo/tenshu/samurai, jōkamachi town,
  renamed classes and races, yōkai, kami, Kawaraban news, world reset. Awaiting
  owner's corrections, then design doc.

## Bring back the old look (investigate)

Upstream redesigned the player site on 2026-10-30/31; our backend is the
same version as theirs, so the old pages are gone from it too.

- [ ] **Old landing page** (before `d2a12b8c`, 2026-10-30 "Promote the woodcut and
  iron landing page"): dark with neon accents (cyan `#00e5ff`, gold, red, pink),
  Inter + JetBrains Mono + Press Start 2P — the same family as the admin and
  balance panels. Restorable from `d2a12b8c^:web/index.html`.
- [ ] **Old dashboard with the relationship network** (before `83fc61aa`,
  2026-10-31 "Replace the dashboard with the new Observatory page"): "NPC
  Analytics", Chart.js charts plus a D3 force-directed **Relationship Network**
  (SVG). It read `/api/dash/npcs` and `/api/dash/summary`, which that commit
  **deleted** from `web/ssh-proxy.js` (~240 lines). Restoring it means reviving
  those two routes as well as the page. Option: serve it beside the new
  Observatory (e.g. `/network`) rather than replacing it.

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
- [ ] `web/index.html` (19) — only matters if we switch to the full page (see On hold).

## Housekeeping

- [ ] GitHub Actions are **disabled** on the fork (upstream workflows publish
  releases/Steam). Write our own CI (build + `dotnet test` + `web npm test`), then re-enable.
- [ ] Offer the ws-origin fix (`1a87246c`) back to upstream.
