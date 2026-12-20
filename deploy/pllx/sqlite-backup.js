'use strict';
// Writes a consistent copy of the live game database to stdout, for the host backup.
// Run inside usurper-web (vpsc.backup.dump label). Uses SQLite's online backup, which reads
// through the write-ahead log, so the copy is whole even while the game is writing.
const fs = require('fs');
const Database = require('/opt/usurper/web/node_modules/better-sqlite3');

const source = process.env.DB_PATH || '/var/usurper/usurper_online.db';
const tmp = `/tmp/vpsc-backup-${process.pid}.db`;

new Database(source, { readonly: true, fileMustExist: true })
  .backup(tmp)
  .then(() => {
    const check = new Database(tmp, { readonly: true }).pragma('integrity_check', { simple: true });
    if (check !== 'ok') throw new Error(`integrity_check: ${check}`);
    process.stdout.write(fs.readFileSync(tmp));
  })
  .catch((err) => { console.error(`sqlite-backup: ${err.message}`); process.exitCode = 1; })
  .finally(() => fs.rmSync(tmp, { force: true }));
