# Parallax deploy overlay

Runs upstream's three-container stack (game, web proxy, nginx) with these changes:

- **Private publishing only.** nginx is published on `127.0.0.1` (for `cloudflared`) and
  `BIND_IP`; the game's raw-TCP port on `BIND_IP` only. Never `0.0.0.0`: Docker-published
  ports bypass ufw.
- **Real client addresses.** [`nginx.conf`](nginx.conf) is upstream's plus
  `real_ip_header CF-Connecting-IP`, trusted only from the Docker bridge. Without it every
  player behind a Cloudflare Tunnel shares one address and the per-IP WebSocket cap (8).
- **Browser play from our own domain.** Upstream's `/ws` accepted only `usurper-reborn.net`
  and `localhost`; [`web/ws-origin.js`](../../web/ws-origin.js) also admits `SITE_URL` and
  `WS_ALLOWED_ORIGINS`.
- **Front page.** `FRONT_PAGE=paper` makes `/` a newspaper written from the live world's news
  ([design](../../docs/superpowers/specs/2026-12-31-front-page-design.md)). Its words, colours and
  typefaces are in [`mods/setting.json`](../../mods/setting.json); mistakes in it are named in the web
  log and fall back to the built-in value. Without the flag `/` is [`index.html`](index.html),
  upstream's Docker page minus the placeholder SSH block.
- **Mods.** `mods/GameData/` is mounted into the game container (see [`mods/`](../../mods/README.md)).
- **Bug reports stay here.** `USURPER_BUG_REPORT_DIR` makes the game save in-game `!` reports to
  `/var/usurper/bug_reports` on the data volume instead of posting them upstream. Read them in
  `/admin`, under "Bug Reports". The volume is in the nightly host backup.
- **Admin password** from `deploy/pllx/secrets/usurper.env` (`BALANCE_PASS=...`, mode 0600,
  gitignored). Unset, the admin dashboard stays locked.

## First deploy

```bash
git clone https://github.com/pllx-dev/usurper-reborn.git && cd usurper-reborn
cp deploy/pllx/.env.example deploy/pllx/.env            # fill in
install -d -m 700 deploy/pllx/secrets
( umask 077; echo "BALANCE_PASS=$(openssl rand -base64 30)" > deploy/pllx/secrets/usurper.env )
deploy/pllx/compose.sh up -d --build
```

Then route the public hostname to `http://127.0.0.1:$HTTP_PORT` in your Cloudflare Tunnel.

## Day to day

```bash
deploy/pllx/compose.sh ps
deploy/pllx/compose.sh logs -f usurper-game
git pull && deploy/pllx/compose.sh up -d --build        # ship code changes
deploy/pllx/compose.sh restart usurper-game             # ship mods/GameData changes only
deploy/pllx/compose.sh restart usurper-web              # ship mods/setting.json changes only
```

**Automatic backup.** `usurper-web` carries the label `vpsc.backup.dump`; Meridian's nightly
`vpsc-backup` runs [`sqlite-backup.js`](sqlite-backup.js) through it, which takes SQLite's online
backup (consistent while the game writes, integrity-checked) and keeps it as
`usurper-usurper-web-1.dump.gz` in the host's restic snapshot. Restore: gunzip it to
`usurper_online.db`, stop the stack, copy it into the volume, delete any `-wal`/`-shm` beside it,
start the stack.

Manual copy (the game image has no sqlite3):

```bash
deploy/pllx/compose.sh exec usurper-game cp /var/usurper/usurper_online.db /var/usurper/backup.db
deploy/pllx/compose.sh cp usurper-game:/var/usurper/backup.db ./usurper-backup.db
```

`compose.sh down -v` deletes the world.
