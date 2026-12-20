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
