'use strict';
// Parallax: in-game bug reports are files on the data volume (Scripts/Systems/BugReportStore.cs writes them).
// The admin page lists them through GET /api/admin/bug-reports, read-only.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { slice, proxySource } = require('./balance-api-harness');
const { listBugReports } = require('../bug-reports');

const EARLY = 'bug_2026-12-26_09-00-00_Rook_00000001.txt';
const MIDDLE = 'bug_2026-12-27_09-00-00_Alice_00000002.txt';
const LATE = 'bug_2026-12-28_09-00-00_unknown_00000003.txt';

function withFolder(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bug-reports-'));
  try { return fn(dir); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

test('a missing folder is an empty list: nobody has reported anything yet', () => withFolder((dir) => {
  assert.deepEqual(listBugReports(path.join(dir, 'none'), fs), { total: 0, reports: [] });
}));

test('newest first by file name, cut to the limit, with the full count', () => withFolder((dir) => {
  for (const f of [MIDDLE, LATE, EARLY]) fs.writeFileSync(path.join(dir, f), 'text of ' + f);
  const { total, reports } = listBugReports(dir, fs, 2);
  assert.equal(total, 3);
  assert.deepEqual(reports.map((r) => [r.file, r.text]), [[LATE, 'text of ' + LATE], [MIDDLE, 'text of ' + MIDDLE]]);
  assert.equal(reports[0].savedAt, fs.statSync(path.join(dir, LATE)).mtime.toISOString());
}));

test('only report files are listed: no partial file, other file, folder or symlink', () => withFolder((dir) => {
  fs.writeFileSync(path.join(dir, EARLY), 'real');
  fs.writeFileSync(path.join(dir, MIDDLE + '.tmp'), 'half');
  fs.writeFileSync(path.join(dir, 'notes.txt'), 'notes');
  fs.mkdirSync(path.join(dir, MIDDLE));
  fs.symlinkSync('/etc/hostname', path.join(dir, LATE));
  const { total, reports } = listBugReports(dir, fs);
  assert.equal(total, 1);
  assert.deepEqual(reports.map((r) => r.file), [EARLY]);
}));

test('a large report is cut to 64 KB', () => withFolder((dir) => {
  fs.writeFileSync(path.join(dir, EARLY), 'x'.repeat(70000));
  assert.equal(listBugReports(dir, fs).reports[0].text.length, 65536);
}));

test('a folder that cannot be read is an error, not an empty list', () => withFolder((dir) => {
  const file = path.join(dir, 'file');
  fs.writeFileSync(file, '');
  assert.throws(() => listBugReports(file, fs), { code: 'ENOTDIR' });
}));

const ROUTE = '  // GET /api/admin/bug-reports';

function runRoute(list) {
  const code = 'async function route(method, url, res) {\n' + slice(proxySource(), ROUTE, '  // GET /api/admin/version') + '\n return false;\n}\nroute;';
  const res = {};
  const ctx = {
    listBugReports: list, fs, BUG_REPORT_DIR: '/reports',
    sendJson(r, status, data) { r.status = status; r.data = data; },
    console: { error() {} },
  };
  vm.createContext(ctx);
  return vm.runInContext(code, ctx)('GET', '/api/admin/bug-reports', res).then((handled) => ({ handled, ...res }));
}

test('the route answers with the list from the configured folder', async () => {
  const seen = [];
  const r = await runRoute((dir) => { seen.push(dir); return { total: 0, reports: [] }; });
  assert.deepEqual([r.handled, r.status, r.data, seen], [true, 200, { total: 0, reports: [] }, ['/reports']]);
});

test('the route answers 500 with a fixed message when the folder cannot be read', async () => {
  const r = await runRoute(() => { throw new Error('EACCES /reports'); });
  assert.deepEqual([r.handled, r.status], [true, 500]);
  assert.equal(JSON.stringify(r.data), '{"error":"Bug reports could not be read"}');
});

test('the route sits behind the admin login and the default-password lock', () => {
  const admin = slice(proxySource(), 'async function handleAdminRequest(req, res) {', '\n}\n');
  const at = admin.indexOf(ROUTE);
  assert.ok(at > 0, 'the route is in handleAdminRequest');
  assert.ok(admin.indexOf('verifyBalanceToken(token)') < at);
  assert.ok(admin.indexOf('isDefaultCredentialActive()') < at);
});
