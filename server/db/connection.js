const fs = require('fs');
const path = require('path');
// Node's built-in SQLite: nothing to compile, nothing extra to install
const { DatabaseSync } = require('node:sqlite');

// wallet.db is created in the project root the first time the server runs
const raw = new DatabaseSync(path.join(__dirname, '..', '..', 'wallet.db'));

raw.exec('PRAGMA journal_mode = WAL');
raw.exec('PRAGMA foreign_keys = ON'); // enforce table links

// Create the tables if they don't exist yet (safe to run every time)
raw.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));

// Small wrapper so the rest of the code uses: db.prepare(...).get/all/run and db.transaction(...)
const db = {
  exec: (sql) => raw.exec(sql),

  prepare(sql) {
    const stmt = raw.prepare(sql);
    return {
      get: (...params) => stmt.get(...params),
      all: (...params) => stmt.all(...params),
      run: (...params) => {
        const result = stmt.run(...params);
        return { changes: Number(result.changes), lastInsertRowid: Number(result.lastInsertRowid) };
      },
    };
  },

  // All-or-nothing: if anything inside throws, every change is rolled back
  transaction(fn) {
    const run = (...args) => {
      raw.exec('BEGIN IMMEDIATE'); // take the write lock first so two requests can't interleave
      try {
        const result = fn(...args);
        raw.exec('COMMIT');
        return result;
      } catch (err) {
        try { raw.exec('ROLLBACK'); } catch { /* already rolled back */ }
        throw err;
      }
    };
    run.immediate = run;
    return run;
  },
};

module.exports = db;
