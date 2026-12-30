import fs from 'node:fs';
import path from 'node:path';
import initSqlJs, { type Database, type SqlValue } from 'sql.js';

/**
 * Clean SQLite Persistence Adapter using sql.js (pure JS/WebAssembly SQLite).
 *
 * Why sql.js?
 * - Zero native C++ compilation needed (works on Windows, Linux, Render, Railway, Node 18–26+).
 * - Stores a real standard SQLite file (`database.sqlite`) on disk.
 * - Easily swappable to `better-sqlite3` or Turso (`@libsql/client`) because
 *   all SQL lives inside this module and `schema.sql`.
 *
 * To migrate to Turso (libSQL) later:
 * Replace `queryAll`, `queryOne`, `execute`, and `transaction` with calls to
 * `createClient({ url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN })`.
 */

const DB_PATH = path.resolve(process.cwd(), process.env.DB_PATH || './database.sqlite');

let dbInstance: Database | null = null;
let inTransaction = false;

function locateSchemaPath(): string {
  const candidates = [
    path.resolve(__dirname, 'schema.sql'),
    path.resolve(process.cwd(), 'src/db/schema.sql'),
    path.resolve(process.cwd(), 'dist/db/schema.sql'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error('Could not locate schema.sql file.');
}

function locateWasmPath(file: string): string {
  // Resolve sql-wasm.wasm reliably in both tsx dev mode and compiled dist mode
  const fromRequire = require.resolve(`sql.js/dist/${file}`);
  return fromRequire;
}

export function getDbPath(): string {
  return DB_PATH;
}

export async function initDatabase(): Promise<{ isNew: boolean; dbPath: string }> {
  if (dbInstance) {
    return { isNew: false, dbPath: DB_PATH };
  }

  const SQL = await initSqlJs({
    locateFile: locateWasmPath,
  });

  const dir = path.dirname(DB_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const fileExists = fs.existsSync(DB_PATH);
  if (fileExists) {
    const fileBuffer = fs.readFileSync(DB_PATH);
    dbInstance = new SQL.Database(fileBuffer);
  } else {
    dbInstance = new SQL.Database();
  }

  // Always enforce foreign keys & initialize schema idempotently
  const schemaSql = fs.readFileSync(locateSchemaPath(), 'utf-8');
  dbInstance.run('PRAGMA foreign_keys = ON;');
  dbInstance.exec(schemaSql);

  // Safe column migrations for existing database.sqlite files
  const userColumns = queryAll<{ name: string }>('PRAGMA table_info(users)').map((c) => c.name);
  const migrations: Array<[string, string]> = [
    ['username', 'ALTER TABLE users ADD COLUMN username TEXT'],
    ['password_hash', 'ALTER TABLE users ADD COLUMN password_hash TEXT'],
    ['height_cm', 'ALTER TABLE users ADD COLUMN height_cm REAL NOT NULL DEFAULT 170.0'],
    ['age', 'ALTER TABLE users ADD COLUMN age INTEGER NOT NULL DEFAULT 26'],
    ['dob', "ALTER TABLE users ADD COLUMN dob TEXT DEFAULT '2000-01-01'"],
    ['gender', "ALTER TABLE users ADD COLUMN gender TEXT NOT NULL DEFAULT 'male'"],
    ['activity_level', "ALTER TABLE users ADD COLUMN activity_level TEXT NOT NULL DEFAULT 'moderate'"],
    ['target_weight_kg', 'ALTER TABLE users ADD COLUMN target_weight_kg REAL NOT NULL DEFAULT 65.0'],
    ['goal_type', "ALTER TABLE users ADD COLUMN goal_type TEXT NOT NULL DEFAULT 'lose'"],
  ];
  for (const [col, sql] of migrations) {
    if (!userColumns.includes(col)) {
      dbInstance.run(sql);
    }
  }

  // Ensure default user (id = 1) and goals exist
  const existingUser = queryOne<{ id: number }>('SELECT id FROM users WHERE id = 1');
  if (!existingUser) {
    dbInstance.run(
      `INSERT INTO users (id, name, email, preferred_unit, weight_kg)
       VALUES (1, 'Morning Athlete', 'athlete@morningstride.local', 'km', 70.0)`
    );
  }

  const existingGoals = queryOne<{ id: number }>('SELECT id FROM daily_goals WHERE user_id = 1');
  if (!existingGoals) {
    dbInstance.run(
      `INSERT INTO daily_goals (user_id, daily_distance_km, daily_duration_mins, daily_calories, weekly_distance_km, monthly_distance_km, monthly_calories, preferred_start_time)
       VALUES (1, 4.0, 40, 280, 25.0, 100.0, 8000, '06:00')`
    );
  }

  // Ensure default starter alarms exist for morning walk & run
  const existingAlarm = queryOne<{ id: number }>('SELECT id FROM alarms WHERE user_id = 1 LIMIT 1');
  if (!existingAlarm) {
    dbInstance.run(
      `INSERT INTO alarms (
         user_id, label, workout_type, time_hhmm, days_json, enabled,
         ring_mode, tone_id, tts_message, tts_lang, volume, vibrate, snooze_mins, loop_ring
       ) VALUES
       (1, 'Morning Walk', 'walk', '06:00', '[1,2,3,4,5]', 1, 'tone', 'sunrise_chime', 'Good morning! Wake up for your refreshing morning walk.', 'en-IN', 0.9, 1, 5, 1),
       (1, 'Weekend Run', 'run', '06:30', '[0,6]', 0, 'tts', 'energetic_pulse', 'Kaalai vanakkam! Time for your weekend morning run!', 'en-IN', 0.95, 1, 10, 1)`
    );
  }

  persistDatabase();
  return { isNew: !fileExists, dbPath: DB_PATH };
}

export function getDb(): Database {
  if (!dbInstance) {
    throw new Error('Database has not been initialized. Call initDatabase() first.');
  }
  return dbInstance;
}

export function persistDatabase(): void {
  if (!dbInstance || inTransaction) return;
  const data = dbInstance.export();
  const buffer = Buffer.from(data);
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, buffer);
  fs.renameSync(tmpPath, DB_PATH);
}

export function queryAll<T>(sql: string, params: SqlValue[] = []): T[] {
  const db = getDb();
  const stmt = db.prepare(sql);
  try {
    stmt.bind(params);
    const rows: T[] = [];
    while (stmt.step()) {
      rows.push(stmt.getAsObject() as unknown as T);
    }
    return rows;
  } finally {
    stmt.free();
  }
}

export function queryOne<T>(sql: string, params: SqlValue[] = []): T | null {
  const rows = queryAll<T>(sql, params);
  return rows.length > 0 ? rows[0] : null;
}

export function execute(
  sql: string,
  params: SqlValue[] = []
): { changes: number; lastInsertRowid: number } {
  const db = getDb();
  db.run(sql, params);
  const meta = db.exec('SELECT changes() AS changes, last_insert_rowid() AS last_id');
  const values = meta[0]?.values?.[0] ?? [0, 0];
  persistDatabase();
  return {
    changes: Number(values[0]),
    lastInsertRowid: Number(values[1]),
  };
}

export function runTransaction<T>(fn: () => T): T {
  const db = getDb();
  inTransaction = true;
  db.run('BEGIN TRANSACTION;');
  try {
    const result = fn();
    db.run('COMMIT;');
    inTransaction = false;
    persistDatabase();
    return result;
  } catch (error) {
    db.run('ROLLBACK;');
    inTransaction = false;
    throw error;
  }
}

export function closeDatabase(): void {
  if (!dbInstance) return;
  persistDatabase();
  dbInstance.close();
  dbInstance = null;
}
