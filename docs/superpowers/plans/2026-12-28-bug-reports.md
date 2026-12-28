# Bug Reports on Our Server: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `!` reports are saved on our server's data volume and read in `/admin`; nothing goes upstream.

**Architecture:** A small `BugReportStore` decides where a report goes and writes it. The web
container already mounts the same volume, so a small Node module lists the files for a new
admin route and tab.

**Tech Stack:** C# / .NET 8, xUnit + FluentAssertions; Node 22, `node:test`; Docker Compose.

**Spec:** `docs/superpowers/specs/2026-12-28-bug-reports-design.md`

## Global Constraints

- `USURPER_BUG_REPORT_DIR` set: save there, send nothing upstream. Unset or blank: upstream's behaviour.
- Deployed value, in both containers: `/var/usurper/bug_reports`.
- The admin side is read-only. Report text is untrusted and shown as plain text.
- New files over edits to upstream files. No new packages and no new localization strings.
- The repo is public: no host names, addresses or credentials in it.

## Review Focus

- A player name with `/`, `..` or non-Latin letters: the file stays inside the folder (Task 1).
- The folder cannot be written: the player sees the existing failure message, and nothing goes upstream (Task 1).
- No report yet, so no folder: the tab says "No bug reports", not an error (Task 2).
- A symlink or stray file in the folder: not listed and not read (Task 2).
- The 30-second refresh while a report is open: it stays open (Task 2).

---

### Task 1: The game saves to the configured folder

**Files:**
- Create: `Scripts/Systems/BugReportStore.cs`, `Tests/BugReportStoreTests.cs`
- Modify: `Scripts/Systems/BugReportSystem.cs` (`ReportBug`, `SaveReportLocally`, class comment)

**Interfaces:**
- Produces: files named `bug_yyyy-MM-dd_HH-mm-ss_<name>_<8 hex>.txt`, UTF-8, which Task 2 lists.

```csharp
internal readonly record struct BugReportResult(string? Path, bool Sent, bool ServerSide);

internal static class BugReportStore
{
    internal const string DirVariable = "USURPER_BUG_REPORT_DIR";
    internal static string? ServerDir(string? value);   // trimmed; null when unset or blank
    internal static string FileName(string? playerName, DateTime now);
    internal static string? Save(string dir, string? playerName, string text, DateTime now); // null on failure, logged
    internal static Task<BugReportResult> Deliver(string? serverDir, string defaultDir,
        string? playerName, string text, DateTime now, Func<Task<bool>> postUpstream);
}
```

- [ ] **Step 1: Write the failing tests**

| Test | Asserts |
|---|---|
| `ServerDir_IsNull_WhenUnsetOrBlank` | `null`, `""`, `"  "` give null; `" /a "` gives `/a` |
| `FileName_KeepsOnlySafeCharacters` | `"../../etc/x y"`, `"Ödön"`, `"龍"`, `""`, `null` and a 300-character name all match `^bug_2026-12-28_10-11-12_[A-Za-z0-9_-]{1,40}_[0-9a-f]{8}\.txt$`; `null` and `""` use `unknown` |
| `Save_TwoReportsInTheSameSecond_KeepsBoth` | two files, each with its own text |
| `Save_CreatesTheFolder_AndLeavesOnlyTheReport` | a missing nested folder is created; it holds one `.txt` and no temporary file |
| `Deliver_ServerDirSet_NeverPostsUpstream` | the callback is not called; `Sent` and `ServerSide` are true; the file is in the server folder, none in the default one |
| `Deliver_ServerDirUnwritable_ReportsFailure_AndNeverPosts` | the folder's parent is a regular file: `Path` null, `Sent` false, callback not called |
| `Deliver_NoServerDir_SavesInDefault_AndPosts` | the file is in the default folder; `Sent` equals the callback's result, for true and for false |

- [ ] **Step 2: Run them and see them fail**

Run: `dotnet test Tests/Tests.csproj --filter BugReportStore`
Expected: build error, `BugReportStore` does not exist.

- [ ] **Step 3: Implement `BugReportStore`**

Each character outside `[A-Za-z0-9_-]` becomes `_`; cut to 40. Write to a `.tmp` name in the
same folder, then `File.Move`, so the admin page never reads half a report.

- [ ] **Step 4: Use it from `BugReportSystem`**

Turn `SaveReportLocally` into `BuildReportText(string description, DiagnosticInfo info)`, same
text, and call `Deliver` with `PostToDiscord` as the callback. In `ReportBug`, the "saved to
bug_reports/" and "saved locally, the SysOp can forward it" lines show only when `ServerSide`
is false. `Sent` picks between the existing `sent_success` and `send_failed`.

- [ ] **Step 5: Run the whole game suite**

Run: `dotnet build usurper-reloaded.csproj && dotnet test Tests/Tests.csproj`
Expected: zero errors, all tests pass.

- [ ] **Step 6: Commit**: `feat: USURPER_BUG_REPORT_DIR keeps in-game bug reports on the server`

---

### Task 2: The admin tab

**Files:**
- Create: `web/bug-reports.js`, `web/test/bug-reports.test.js`
- Modify: `web/ssh-proxy.js` (require; route after `/api/admin/activity`; `PRIVATE_FILES`),
  `web/admin.html` (activity tabs, `refreshAll`), `web/test/admin.test.js`,
  `scripts-server/nginx-private.conf`, `web/test/private-files.test.js` (`DENY`, the rule
  text, `PRIVATE_URLS`)

**Interfaces:**
- Consumes: Task 1's file names.
- Produces: `listBugReports(dir, fsx, limit = 100)` returning
  `{ total: number, reports: [{ file: string, savedAt: string, text: string }] }`
- Produces: `GET /api/admin/bug-reports`, answering with that object. The folder is
  `process.env.USURPER_BUG_REPORT_DIR || '/var/usurper/bug_reports'`.

- [ ] **Step 1: Write the failing tests**

`bug-reports.test.js`, on a temporary folder:

| Test | Asserts |
|---|---|
| missing folder | `{ total: 0, reports: [] }` |
| order and limit | three files, limit 2: `total` 3, the two newest by file name, newest first |
| only reports | `.tmp`, `notes.txt`, a sub-folder and a symlink, the last two with report-style names, are left out |
| large file | text is cut to 65,536 bytes |
| unreadable folder | an error other than `ENOENT` is thrown |
| route | cut from `ssh-proxy.js` as `admin-pw-reset134.test.js` does: 200 with the list; 500 `{ error: 'Bug reports could not be read' }` when listing throws |
| route order | in the source, the route comes after `verifyBalanceToken(token)` and `isDefaultCredentialActive()` in `handleAdminRequest` |

`admin.test.js`:

| Test | Asserts |
|---|---|
| hostile report | with `HOSTILE` as `file`, `savedAt` and `text`, `check(h, b, 'bugs-body', ...)` passes and the text is shown |
| empty list | `bugs-body` contains `No bug reports` |
| refresh | rendering the same list twice leaves `bugs-body` untouched; when a new report arrives, one that was open is still open |
| failed load | `bugs-body` shows `Failed to load bug reports`; the other sections still render |

- [ ] **Step 2: Run them and see them fail**: `cd web && npm test`

- [ ] **Step 3: Implement the module, route and private-file entries**

Use `readdirSync(dir, { withFileTypes: true })`, `isFile()` and `/^bug_[\w-]+\.txt$/`; `savedAt`
is the file's mtime in ISO form.

- [ ] **Step 4: Implement the tab**

Third tab, `data-tab="bugs"`, label "Bug Reports", body `bugs-body`. `renderBugReports(data)`
draws one `<details data-file>` per report: time and file name in the `<summary>`, text in a
wrapping `<pre>`, all through `escapeHtml`. Above the list: "Showing N of TOTAL" when some are
left out. `refreshBugReports()` runs from `refreshAll` unawaited, like `refreshBotStats()`.
The three tabs in this group become `<button type="button" class="tab">` so the keyboard
reaches them; the `.tab` style gets the button resets that keep the current look.

- [ ] **Step 5: Run the web suite**: `cd web && npm test`. Expected: all pass.

- [ ] **Step 6: Commit**: `feat(web): bug reports tab in the admin page`

---

### Task 3: Turn it on and ship

**Files:**
- Modify: `deploy/pllx/compose.override.yml` (`USURPER_BUG_REPORT_DIR=/var/usurper/bug_reports`
  under `environment` of `usurper-game` and `usurper-web`), `deploy/pllx/README.md`,
  `DECISIONS.md`, `PUNCHLIST.md`

- [ ] **Step 1: Configure and document.** README: where reports are, the admin tab, and that
  the volume is in the nightly backup. DECISIONS: saved on the volume, not through the web route.
- [ ] **Step 2: Check the merged config.** Run `docker compose -f docker-compose.yml -f
  deploy/pllx/compose.override.yml config` with placeholder values for the required variables
  and an empty temporary `secrets/usurper.env` if none exists (remove it afterwards).
  Expected: the variable appears in both services.
- [ ] **Step 3: Commit and push**: `feat(deploy): keep in-game bug reports on the data volume`
- [ ] **Step 4: Deploy.** Check that no player is online, since recreating the game container
  drops sessions. On the host: `git pull --ff-only`, then `deploy/pllx/compose.sh up -d --build`.
- [ ] **Step 5: Verify live.** Containers healthy; `/api/admin/bug-reports` without a token
  answers 401; `/bug-reports.js` answers 404. The owner sends one `!` report in game: it
  appears in the tab, and the file is in `/var/usurper/bug_reports`.
- [ ] **Step 6: Tick the item in `PUNCHLIST.md`**, commit and push.
