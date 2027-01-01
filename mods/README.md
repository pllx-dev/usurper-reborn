# Parallax mods

Each change ships with the service that reads it.

| Change | Where | Ships with |
|---|---|---|
| Data: NPCs, monsters, balance constants, equipment, ability and spell numbers, dialogue | `mods/GameData/*.json` | `deploy/pllx/compose.sh restart usurper-game` |
| Front-page words, colours, fonts and illustrations | `mods/setting.json` | `deploy/pllx/compose.sh restart usurper-web` |
| Code: new mechanics, systems, UI | the C# source (`Scripts/`, `Console/`) | `deploy/pllx/compose.sh up -d --build` |

`mods/GameData/` is mounted read-only at `/opt/usurper/GameData` in the game container. The game
reads it only at startup. A missing file falls back to the built-in data, and a malformed one
logs an error and falls back too, so check the game log after a restart.

Start from the built-in data rather than an empty file:

```bash
dotnet run --project usurper-reloaded.csproj -c Release -- --export-data   # writes GameData/*.json
```

Copy the files you mean to change into `mods/GameData/` and keep only those. The file formats
are in [`DOCS/MODDING.md`](../DOCS/MODDING.md).

## Front-page setting

Edit `setting.json` and restart `usurper-web` to apply it. Omitted fields use the neon defaults.
The web log names each invalid field. For a worked example, see the
[space station setting](../web/test/fixtures/setting-station.json).

Under `lines`, a story such as `killed` takes a headline and body, while `line.returned` takes
one string. Under `art`, set `rows` on `grave`, `ring`, `swords`, `crown`, `purse` or `bolt`.
Each picture has 16 rows of 16 pixels. A dot is transparent and digits 1–3 select its palette.
