# Decisions

## 2026-12-20 — Fork, not a deploy-only repo

We mod the game, so the project is a fork of upstream in `pllx-dev` with our overlay inside it
(`deploy/pllx/`, `mods/`). The server builds from the fork; upstream updates arrive by merge.
GPL-2.0 requires modified source we distribute to stay available, and a public fork does that.

## 2026-12-20 — Data mods mounted, not baked in

`mods/GameData/` is bind-mounted read-only at `/opt/usurper/GameData`, so balance and content
tweaks ship with a game restart instead of a rebuild. Code changes still rebuild.

## 2026-12-20 — Private publishing, public site through Cloudflare Tunnel

nginx binds loopback and the host's private address; `cloudflared` serves the public hostname.
Raw-TCP MUD access stays private. nginx trusts `CF-Connecting-IP` only from the Docker bridge.

## 2026-12-20 — Actions disabled on the fork

Upstream's workflows release builds and push to Steam on every push to `main`. Off until we
write our own CI.

## 2026-12-20 — Browser-play origin from configuration

Upstream hard-codes the `/ws` origin allowlist to its own site, so browser play failed on ours
with "Origin not allowed". The list moved to `web/ws-origin.js` and also admits `SITE_URL` and
`WS_ALLOWED_ORIGINS`. Small and general: a candidate to offer upstream.

## 2026-12-28 — Bug reports saved on the data volume

`!` in game posted to upstream's Discord. With `USURPER_BUG_REPORT_DIR` set, the game saves the
full report on its data volume and posts nothing; `/admin` lists the files. Chosen over the web
proxy's `/api/bug-report` route (public, and carries a shortened report) and a database table
(changes upstream's schema). Unset, the game behaves as upstream's does.

## 2026-12-31 — Three front pages, one job each

The broadsheet is the front page, the newsroom wire opens the dashboard, and the town crier is the door
into the game, built in that order. The owner chose this over putting all three on one page or letting
each setting pick one; those options and the mockups are kept in
`docs/superpowers/specs/2026-12-31-front-page-design.md` and `docs/superpowers/mockups/`.

The site must work for any setting the engine runs. Words and look come from one setting
file, and news is recognised from the game's own language file.

Stage 1 went live on 2026-12-31 (`FRONT_PAGE=paper`). The page states only what the news items and counters can back up,
so it never calls the throne empty and never says nobody played: the data cannot tell.
