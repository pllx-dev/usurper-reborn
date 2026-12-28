'use strict';
// Parallax: in-game bug reports, saved as text files by Scripts/Systems/BugReportStore.cs in
// USURPER_BUG_REPORT_DIR. Read-only here. File names start with the date and time, so name
// order is time order. Everything in a report comes from a player: show it as text only.
const path = require('node:path');

const REPORT_FILE = /^bug_[\w-]+\.txt$/;
const MAX_REPORT_BYTES = 65536;

function readStart(file, fsx) {
  const fd = fsx.openSync(file, 'r');
  try {
    const buffer = Buffer.alloc(MAX_REPORT_BYTES);
    const length = fsx.readSync(fd, buffer, 0, MAX_REPORT_BYTES, 0);
    return { text: buffer.toString('utf8', 0, length), savedAt: fsx.fstatSync(fd).mtime.toISOString() };
  } finally { fsx.closeSync(fd); }
}

// The newest reports, up to the limit, and how many there are in all. No folder yet means no reports yet.
function listBugReports(dir, fsx, limit = 100) {
  let entries;
  try {
    entries = fsx.readdirSync(dir, { withFileTypes: true });
  } catch (err) {
    if (err.code === 'ENOENT') return { total: 0, reports: [] };
    throw err;
  }
  const files = entries.filter((e) => e.isFile() && REPORT_FILE.test(e.name)).map((e) => e.name).sort().reverse();
  return { total: files.length, reports: files.slice(0, limit).map((file) => ({ file, ...readStart(path.join(dir, file), fsx) })) };
}

module.exports = { listBugReports };
