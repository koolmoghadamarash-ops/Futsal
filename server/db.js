import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { mkdirSync } from 'node:fs';
import Database from 'better-sqlite3';

const __dirname = dirname(fileURLToPath(import.meta.url));

// The database lives in a gitignored data directory. It is ephemeral runtime
// state that is (re)created and seeded on every boot, so it must never be
// committed or baked into an image snapshot.
const DEFAULT_DB_PATH = join(__dirname, '..', 'data', 'futsal.db');

const SEED_COURTS = [
  { name: 'Center Court', surface: 'Indoor hardwood', price_per_hour: 40 },
  { name: 'Arena A', surface: 'Indoor turf', price_per_hour: 35 },
  { name: 'Rooftop Pitch', surface: 'Outdoor turf', price_per_hour: 30 },
  { name: 'Community Cage', surface: 'Outdoor concrete', price_per_hour: 20 }
];

export function createDb(dbPath = DEFAULT_DB_PATH) {
  if (dbPath !== ':memory:') {
    mkdirSync(dirname(dbPath), { recursive: true });
  }

  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS courts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      surface TEXT NOT NULL,
      price_per_hour REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      court_id INTEGER NOT NULL REFERENCES courts(id) ON DELETE CASCADE,
      player_name TEXT NOT NULL,
      date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      duration_hours REAL NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_bookings_court_date
      ON bookings (court_id, date);
  `);

  // Idempotent seed: only insert the starter courts when the table is empty.
  const count = db.prepare('SELECT COUNT(*) AS n FROM courts').get().n;
  if (count === 0) {
    const insert = db.prepare(
      'INSERT INTO courts (name, surface, price_per_hour) VALUES (@name, @surface, @price_per_hour)'
    );
    const seed = db.transaction((rows) => {
      for (const row of rows) insert.run(row);
    });
    seed(SEED_COURTS);
  }

  return db;
}
