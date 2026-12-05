const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

// wallet.db is created in the project root the first time the server runs
const db = new Database(path.join(__dirname, '..', '..', 'wallet.db'));

db.pragma('foreign_keys = ON'); // enforce table links on every connection
db.pragma('journal_mode = WAL');

// Create the tables if they don't exist yet (safe to run every time)
db.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));

module.exports = db;
