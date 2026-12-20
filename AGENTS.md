# Usurper Reborn — Parallax fork

Fork of [binary-knight/usurper-reborn](https://github.com/binary-knight/usurper-reborn)
(GPL-2.0) for Parallax's server at `https://usurper.pllx.group`. We mod it here.

## Branches and upstream

- `main` = upstream plus our changes. Commit and push straight to `main`; no PRs.
- `upstream` remote = binary-knight. Take updates with `git fetch upstream && git merge upstream/main`
  (merge, not rebase: `main` is public and deployed). Resolve conflicts in favour of keeping our
  mods working, then rebuild and play-test.
- Keep our changes easy to merge: prefer `mods/GameData/*.json` over code, new files over
  edits to upstream files, and small, well-named commits.
- Anything worth giving back goes upstream as a PR from a topic branch, per their
  `CONTRIBUTING.md`.

## Layout (ours)

- `mods/` — JSON data mods, mounted into the game at runtime ([`mods/README.md`](mods/README.md))
- `deploy/pllx/` — Compose overlay, nginx config, `compose.sh` wrapper ([`README`](deploy/pllx/README.md))
- `DECISIONS.md` — our decisions. `.claude/HANDOFF.md` — session state, gitignored
- Everything else is upstream's; `README.md`, `DOCS/MODDING.md` and `CONTRIBUTING.md` describe it

## Build and test

```bash
dotnet build usurper-reloaded.csproj        # zero errors
dotnet test Tests/Tests.csproj              # must pass
cd web && npm test                          # if web/ changed
```

## Deploy

Runs on ceu-srv from a clone of this repo, through `deploy/pllx/compose.sh`. Host access,
the tunnel route and where the admin password lives are documented in the private
Meridian-VPS repo (`deploy/ceu-srv/usurper/`), not here: this repo is public.
Never commit `deploy/pllx/.env`, `deploy/pllx/secrets/` or a database file.

GitHub Actions are disabled on this fork: upstream's workflows publish releases and Steam
builds with secrets we don't have.
