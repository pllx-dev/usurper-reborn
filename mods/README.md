# Parallax mods

Two kinds of change, two ways to ship them.

| Change | Where | Ships with |
|---|---|---|
| Data: NPCs, monsters, balance constants, equipment, ability and spell numbers, dialogue | `mods/GameData/*.json` | `deploy/pllx/compose.sh restart usurper-game` |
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
