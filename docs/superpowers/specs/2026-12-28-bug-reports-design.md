# In-game bug reports stay on our server

**Approved by the owner 2026-12-28.** Size: small change.

## Intent

`!` in game posts to upstream's Discord. Reports about our server should reach us.

## Today

`BugReportSystem` already writes a full report to `bug_reports/` beside the executable. In
Docker that is inside the container, so a rebuild deletes it. It then posts a shortened copy
to `usurper-reborn.net`. The report's "recent debug log" part is empty on our server: we run
with `--log-stdout`, which bypasses the log file it reads.

## Design

1. **Game.** `USURPER_BUG_REPORT_DIR` sets where reports are saved. Set: save there, send
   nothing upstream. Unset: upstream's behaviour, unchanged. File names are safe and unique,
   so two reports in the same second do not overwrite each other.
2. **Deploy.** `USURPER_BUG_REPORT_DIR=/var/usurper/bug_reports`, on the game's data volume,
   which the nightly backup covers.
3. **Admin.** A read-only "Bug Reports" tab in `/admin`, newest first, behind the existing
   admin login. Report text is untrusted player input and is shown as plain text.
4. **Player message.** The existing "Report sent to the developer!" once the file is saved.

## Approaches

| Approach | Trade-off |
|---|---|
| **Save to the data volume (chosen)** | Full report, no network, small change |
| Save through the web proxy's route | Shortened report over HTTP through a public route |
| Database table | Changes upstream's schema for a handful of text files |

## Not included

Email or Discord alerts; marking reports as resolved; a per-player limit (upstream's web route
allows 20 an hour; the local save has never had one); adding log lines to the report.
