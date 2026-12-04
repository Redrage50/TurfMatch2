import fs from "node:fs";
import path from "node:path";
import initSqlJs from "sql.js";
import pg from "pg";
import { config } from "./config.js";

// SQLite compiled to WebAssembly (sql.js): a real SQL database with no native build step,
// so `npm install` works on any machine without a C++ compiler. It runs in memory and is
// saved after every change to ONE of two places:
//   - DATABASE_URL set  -> a hosted Postgres (durable across restarts, redeploys and sleeps)
//   - otherwise         -> a local file, backend/data/turfmatch.db
const SQL = await initSqlJs();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let pool = null;
if (config.databaseUrl) {
  pool = new pg.Pool({
    connectionString: config.databaseUrl,
    ssl: /localhost|127\.0\.0\.1/.test(config.databaseUrl) ? false : { rejectUnauthorized: false },
    max: 2,
    connectionTimeoutMillis: 20000, // a sleeping hosted database can take a few seconds to wake
  });
  pool.on("error", (e) => console.error("Postgres connection error:", e.message));
}
export const storageMode = pool ? "postgres" : "file";

async function loadSnapshot() {
  if (pool) {
    await pool.query(`CREATE TABLE IF NOT EXISTS app_snapshot (
      id INT PRIMARY KEY, data BYTEA NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
    const r = await pool.query("SELECT data FROM app_snapshot WHERE id = 1");
    return r.rows[0] ? new Uint8Array(r.rows[0].data) : null;
  }
  fs.mkdirSync(path.dirname(config.dbFile), { recursive: true });
  return fs.existsSync(config.dbFile) ? fs.readFileSync(config.dbFile) : null;
}

let bytes;
try {
  bytes = await loadSnapshot();
} catch (e) {
  // Never start with an empty database if the real one couldn't be read: the next save
  // would overwrite the real data with an empty copy.
  console.error("Could not load the database:", e.message);
  throw e;
}
const raw = bytes ? new SQL.Database(bytes) : new SQL.Database();
console.log(`Storage: ${storageMode}${bytes ? " (existing data loaded)" : " (new database)"}`);

let depth = 0;
let dirty = false;
let timer = null;
let saving = null;

async function saveToPostgres() {
  while (dirty) {
    dirty = false;
    const buf = Buffer.from(raw.export());
    try {
      await pool.query(
        `INSERT INTO app_snapshot (id, data, updated_at) VALUES (1, $1, now())
         ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
        [buf]
      );
    } catch (e) {
      console.error("Saving to Postgres failed, will retry:", e.message);
      dirty = true;
      await sleep(2000);
    }
  }
}

function startSave() {
  timer = null;
  if (!saving) saving = saveToPostgres().finally(() => { saving = null; });
  return saving;
}

function persist() {
  if (depth > 0) return; // inside a transaction: save once at the end
  if (!pool) {
    const tmp = config.dbFile + ".tmp";
    fs.writeFileSync(tmp, Buffer.from(raw.export()));
    fs.renameSync(tmp, config.dbFile);
    return;
  }
  dirty = true; // batch bursts of writes into one upload
  if (!timer && !saving) timer = setTimeout(startSave, 250);
}

// Call before the process exits so the last changes are not lost.
export async function flush() {
  if (!pool) return;
  if (timer) { clearTimeout(timer); timer = null; }
  if (dirty || saving) await Promise.race([startSave(), sleep(8000)]);
}

// Small adapter that gives sql.js the same prepare().get/all/run and transaction() API
// the routes use, including named (@name) parameters.
function bind(args) {
  if (args.length === 1 && args[0] && typeof args[0] === "object" && !Array.isArray(args[0])) {
    return Object.fromEntries(Object.entries(args[0]).map(([k, v]) => ["@" + k, v === undefined ? null : v]));
  }
  return args.map((v) => (v === undefined ? null : v));
}
function wrapError(e) {
  if (/constraint failed/i.test(String(e.message))) e.code = "SQLITE_CONSTRAINT";
  return e;
}

export const db = {
  exec(sql) {
    raw.exec(sql);
    persist();
  },
  prepare(sql) {
    return {
      all: (...args) => {
        const stmt = raw.prepare(sql);
        try {
          stmt.bind(bind(args));
          const rows = [];
          while (stmt.step()) rows.push(stmt.getAsObject());
          return rows;
        } catch (e) { throw wrapError(e); } finally { stmt.free(); }
      },
      get(...args) {
        return this.all(...args)[0];
      },
      run: (...args) => {
        const stmt = raw.prepare(sql);
        try {
          stmt.bind(bind(args));
          stmt.step();
        } catch (e) { throw wrapError(e); } finally { stmt.free(); }
        const changes = raw.getRowsModified();
        persist();
        return { changes };
      },
    };
  },
  transaction(fn) {
    return (...args) => {
      raw.exec("BEGIN");
      depth++;
      try {
        const result = fn(...args);
        depth--;
        raw.exec("COMMIT");
        persist();
        return result;
      } catch (e) {
        depth--;
        raw.exec("ROLLBACK");
        throw e;
      }
    };
  },
};

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('player','captain','admin')),
  profile_id TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS turfs (id TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS players (id TEXT PRIMARY KEY, user_id TEXT, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS teams (id TEXT PRIMARY KEY, owner_id TEXT, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS bookings (
  id TEXT PRIMARY KEY,
  turf_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  date TEXT NOT NULL,
  slot TEXT NOT NULL,
  status TEXT NOT NULL,
  data TEXT NOT NULL
);
-- The database itself refuses a second active booking for the same turf/date/slot.
CREATE UNIQUE INDEX IF NOT EXISTS uniq_active_booking
  ON bookings (turf_id, date, slot) WHERE status != 'cancelled';
CREATE TABLE IF NOT EXISTS ratings (
  id TEXT PRIMARY KEY,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  by_user_id TEXT NOT NULL,
  data TEXT NOT NULL,
  UNIQUE (target_type, target_id, by_user_id)
);
CREATE TABLE IF NOT EXISTS connections (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  by_user_id TEXT NOT NULL,
  target_id TEXT NOT NULL,
  team_id TEXT,
  status TEXT NOT NULL,
  data TEXT NOT NULL
);
`);

export const parse = (row) => (row ? { ...JSON.parse(row.data), id: row.id } : null);
export const parseAll = (rows) => rows.map(parse);

export function uid(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function publicUser(u) {
  return u && { id: u.id, name: u.name, email: u.email, role: u.role, profileId: u.profile_id, createdAt: u.created_at };
}
