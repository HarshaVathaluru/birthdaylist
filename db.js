const bcrypt = require('bcryptjs');
const fs = require('fs');
const path = require('path');

const isVercel = !!process.env.VERCEL;
const postgresUrl = (
  process.env.POSTGRES_URL ||
  process.env.DATABASE_URL ||
  process.env.POSTGRES_PRISMA_URL ||
  process.env.POSTGRES_URL_NON_POOLING ||
  process.env.NEON_DATABASE_URL ||
  ''
).trim();

const isPostgres = Boolean(postgresUrl);
const isEphemeral = isVercel && !isPostgres;

const dbDir = isVercel ? '/tmp' : __dirname;
const dbPath = path.join(dbDir, 'database.db');
const uploadsDir = isVercel ? path.join('/tmp', 'uploads') : path.join(__dirname, 'uploads');

if (!isPostgres && !fs.existsSync(uploadsDir)) {
  try {
    fs.mkdirSync(uploadsDir, { recursive: true });
  } catch (e) {
    console.warn('[DB] Could not create uploadsDir:', e.message);
  }
}

function convertPlaceholders(sql) {
  let idx = 0;
  let inSingleQuote = false;
  let out = '';
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'") {
      out += ch;
      if (inSingleQuote && sql[i + 1] === "'") {
        out += sql[i + 1];
        i++;
      } else {
        inSingleQuote = !inSingleQuote;
      }
    } else if (ch === '?' && !inSingleQuote) {
      idx++;
      out += `$${idx}`;
    } else {
      out += ch;
    }
  }
  return out;
}

function normalizeParams(params = []) {
  return params.map((p) => (p === undefined ? null : p));
}

function normalizeSqlArgs(paramsOrFirst, rest) {
  if (Array.isArray(paramsOrFirst)) return paramsOrFirst;
  if (paramsOrFirst === undefined && rest.length === 0) return [];
  return [paramsOrFirst, ...rest];
}

let sqliteDb = null;
let pgPool = null;
let sqliteTxQueue = Promise.resolve();

if (isPostgres) {
  const { Pool } = require('pg');
  const disableSsl =
    postgresUrl.includes('localhost') ||
    postgresUrl.includes('127.0.0.1') ||
    postgresUrl.includes('sslmode=disable');

  pgPool = new Pool({
    connectionString: postgresUrl,
    ssl: disableSsl ? false : { rejectUnauthorized: false },
    max: isVercel ? 5 : 10,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 10000
  });
} else {
  const Database = require('better-sqlite3');

  // If on Vercel and existing database.db exists in repo root, copy to /tmp if not present
  if (isVercel) {
    const rootDbPath = path.join(__dirname, 'database.db');
    if (!fs.existsSync(dbPath) && fs.existsSync(rootDbPath)) {
      try {
        fs.copyFileSync(rootDbPath, dbPath);
      } catch (e) {
        console.warn('[DB] Could not copy database to /tmp:', e.message);
      }
    }
  }

  sqliteDb = new Database(dbPath);
  sqliteDb.pragma('journal_mode = WAL');
  sqliteDb.pragma('foreign_keys = ON');
}

function createPgExecutor(client) {
  return {
    async get(sql, ...args) {
      const params = normalizeParams(normalizeSqlArgs(args[0], args.slice(1)));
      const pgSql = convertPlaceholders(sql);
      const res = await client.query(pgSql, params);
      return res.rows[0];
    },
    async all(sql, ...args) {
      const params = normalizeParams(normalizeSqlArgs(args[0], args.slice(1)));
      const pgSql = convertPlaceholders(sql);
      const res = await client.query(pgSql, params);
      return res.rows;
    },
    async run(sql, ...args) {
      const params = normalizeParams(normalizeSqlArgs(args[0], args.slice(1)));
      let pgSql = convertPlaceholders(sql).trim();
      const isInsert = /^INSERT\b/i.test(pgSql);
      const hasReturning = /\bRETURNING\b/i.test(pgSql);
      const isSettingsTable = /\bINTO\s+settings\b/i.test(pgSql);

      if (isInsert && !hasReturning && !isSettingsTable) {
        pgSql = pgSql.replace(/;+$/, '') + ' RETURNING id';
      }

      const res = await client.query(pgSql, params);
      return {
        changes: res.rowCount || 0,
        lastInsertRowid: res.rows && res.rows[0] && res.rows[0].id !== undefined ? res.rows[0].id : undefined
      };
    },
    async exec(sql) {
      await client.query(sql);
    }
  };
}

function createSqliteExecutor(database) {
  return {
    async get(sql, ...args) {
      const params = normalizeParams(normalizeSqlArgs(args[0], args.slice(1)));
      return database.prepare(sql).get(...params);
    },
    async all(sql, ...args) {
      const params = normalizeParams(normalizeSqlArgs(args[0], args.slice(1)));
      return database.prepare(sql).all(...params);
    },
    async run(sql, ...args) {
      const params = normalizeParams(normalizeSqlArgs(args[0], args.slice(1)));
      const info = database.prepare(sql).run(...params);
      return {
        changes: info.changes,
        lastInsertRowid: info.lastInsertRowid
      };
    },
    async exec(sql) {
      database.exec(sql);
    }
  };
}

const rawExecutor = isPostgres ? createPgExecutor(pgPool) : createSqliteExecutor(sqliteDb);

let initPromise = null;

async function initSchemaAndDefaults() {
  if (isPostgres) {
    await rawExecutor.exec(`
      CREATE TABLE IF NOT EXISTS birthdays (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT,
        date TEXT NOT NULL,
        remind_days_before INTEGER DEFAULT 2,
        photo TEXT,
        notes TEXT,
        reminder_enabled INTEGER DEFAULT 1,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS recipients (
        id SERIAL PRIMARY KEY,
        birthday_id INTEGER REFERENCES birthdays(id) ON DELETE CASCADE,
        email TEXT NOT NULL,
        name TEXT
      );

      CREATE TABLE IF NOT EXISTS circle_members (
        id SERIAL PRIMARY KEY,
        name TEXT,
        email TEXT NOT NULL UNIQUE,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT
      );

      CREATE TABLE IF NOT EXISTS admin (
        id SERIAL PRIMARY KEY,
        username TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS messages (
        id SERIAL PRIMARY KEY,
        sender_name TEXT NOT NULL,
        message_text TEXT NOT NULL,
        reply_to_id INTEGER,
        reply_to_name TEXT,
        reply_to_text TEXT,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS memories (
        id SERIAL PRIMARY KEY,
        title TEXT NOT NULL,
        category TEXT DEFAULT 'celebrations',
        caption TEXT,
        author_name TEXT,
        date_str TEXT,
        photo_data TEXT,
        badge_tag TEXT,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await rawExecutor.exec(`ALTER TABLE birthdays ADD COLUMN IF NOT EXISTS email TEXT;`).catch(() => {});
    await rawExecutor.exec(`ALTER TABLE birthdays ADD COLUMN IF NOT EXISTS remind_days_before INTEGER DEFAULT 2;`).catch(() => {});
    await rawExecutor.exec(`ALTER TABLE messages ADD COLUMN IF NOT EXISTS reply_to_id INTEGER;`).catch(() => {});
    await rawExecutor.exec(`ALTER TABLE messages ADD COLUMN IF NOT EXISTS reply_to_name TEXT;`).catch(() => {});
    await rawExecutor.exec(`ALTER TABLE messages ADD COLUMN IF NOT EXISTS reply_to_text TEXT;`).catch(() => {});
  } else {
    await rawExecutor.exec(`
      CREATE TABLE IF NOT EXISTS birthdays (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT,
        date TEXT NOT NULL,
        photo TEXT,
        notes TEXT,
        reminder_enabled INTEGER DEFAULT 1,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS recipients (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        birthday_id INTEGER,
        email TEXT NOT NULL,
        name TEXT,
        FOREIGN KEY (birthday_id) REFERENCES birthdays(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS circle_members (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT,
        email TEXT NOT NULL UNIQUE,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT
      );

      CREATE TABLE IF NOT EXISTS admin (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        sender_name TEXT NOT NULL,
        message_text TEXT NOT NULL,
        reply_to_id INTEGER,
        reply_to_name TEXT,
        reply_to_text TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS memories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        category TEXT DEFAULT 'celebrations',
        caption TEXT,
        author_name TEXT,
        date_str TEXT,
        photo_data TEXT,
        badge_tag TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Migrations for reply support
    try { await rawExecutor.exec("ALTER TABLE messages ADD COLUMN reply_to_id INTEGER;"); } catch (e) {}
    try { await rawExecutor.exec("ALTER TABLE messages ADD COLUMN reply_to_name TEXT;"); } catch (e) {}
    try { await rawExecutor.exec("ALTER TABLE messages ADD COLUMN reply_to_text TEXT;"); } catch (e) {}

    // Migration: Ensure birthdays table has email and remind_days_before columns
    try { await rawExecutor.exec("ALTER TABLE birthdays ADD COLUMN email TEXT;"); } catch (e) {}
    try { await rawExecutor.exec("ALTER TABLE birthdays ADD COLUMN remind_days_before INTEGER DEFAULT 2;"); } catch (e) {}
  }

  await initAdminAccount();
  await initDefaultSettings();
  initSampleData();
}

// Automatic admin provisioning (Ensures online deployments have working admin credentials)
async function initAdminAccount() {
  try {
    const defaultUsername = process.env.ADMIN_USERNAME || 'admin';
    const defaultPassword = process.env.ADMIN_PASSWORD || 'admin123';
    const existing = await rawExecutor.get('SELECT * FROM admin WHERE username = ?', defaultUsername);

    if (!existing) {
      const passwordHash = bcrypt.hashSync(defaultPassword, 10);
      await rawExecutor.run('INSERT INTO admin (username, password_hash) VALUES (?, ?)', defaultUsername, passwordHash);
      console.log(`[Database] Initialized default admin credentials: ${defaultUsername}`);
    } else if (process.env.ADMIN_PASSWORD) {
      const passwordHash = bcrypt.hashSync(process.env.ADMIN_PASSWORD, 10);
      await rawExecutor.run('UPDATE admin SET password_hash = ? WHERE username = ?', passwordHash, defaultUsername);
    }
  } catch (err) {
    console.error('[Database] Error provisioning admin credentials:', err.message);
  }
}

// Initial default settings initialization (Brevo / Resend API key + sender email)
async function initDefaultSettings() {
  try {
    const upsertSql = 'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value';
    const defaultKey = process.env.BREVO_API_KEY || process.env.RESEND_API_KEY || '';
    if (defaultKey) {
      await rawExecutor.run(upsertSql, 'resend_api_key', defaultKey);
      await rawExecutor.run(upsertSql, 'brevo_api_key', defaultKey);
    }
    await rawExecutor.run(upsertSql, 'app_url', process.env.APP_URL || 'https://birthdaylist-one.vercel.app');
    await rawExecutor.run(upsertSql, 'from_email', process.env.FROM_EMAIL || 'zenitudecelebrations@gmail.com');
    await rawExecutor.run(upsertSql, 'from_name', process.env.FROM_NAME || 'Zenitude Celebrations');
    await rawExecutor.run(upsertSql, 'smtp_host', process.env.SMTP_HOST || 'smtp.gmail.com');
    await rawExecutor.run(upsertSql, 'smtp_port', process.env.SMTP_PORT || '465');
    await rawExecutor.run(upsertSql, 'smtp_user', process.env.SMTP_USER || 'zenitudecelebrations@gmail.com');
    if (process.env.SMTP_PASS) {
      await rawExecutor.run(upsertSql, 'smtp_pass', process.env.SMTP_PASS);
    }
  } catch (err) {
    console.error('[Database] Error provisioning default settings:', err.message);
  }
}

// Initial sample data seeding disabled (strictly user-driven, no automated chats/memories)
function initSampleData() {
  // Never add chats, memories, or fake birthdays automatically.
}

function ready() {
  if (!initPromise) {
    initPromise = initSchemaAndDefaults().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

// Kick off initialization immediately on load (still awaited before any query)
ready().catch((err) => {
  console.error('[Database Init Error]:', err.message);
});

const db = {
  isPostgres,
  isVercel,
  isEphemeral,
  uploadsDir,
  dbPath,
  storageMode: isPostgres ? 'postgres' : (isVercel ? 'ephemeral-sqlite' : 'local-sqlite'),
  ready,
  async get(sql, ...args) {
    await ready();
    return rawExecutor.get(sql, ...args);
  },
  async all(sql, ...args) {
    await ready();
    return rawExecutor.all(sql, ...args);
  },
  async run(sql, ...args) {
    await ready();
    return rawExecutor.run(sql, ...args);
  },
  async exec(sql) {
    await ready();
    return rawExecutor.exec(sql);
  },
  async transaction(fn) {
    await ready();
    if (isPostgres) {
      const client = await pgPool.connect();
      const tx = createPgExecutor(client);
      try {
        await client.query('BEGIN');
        const result = await fn(tx);
        await client.query('COMMIT');
        return result;
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    } else {
      const runTx = async () => {
        const tx = createSqliteExecutor(sqliteDb);
        sqliteDb.exec('BEGIN IMMEDIATE');
        try {
          const result = await fn(tx);
          sqliteDb.exec('COMMIT');
          return result;
        } catch (err) {
          try {
            sqliteDb.exec('ROLLBACK');
          } catch (_) {}
          throw err;
        }
      };
      const next = sqliteTxQueue.then(runTx, runTx);
      sqliteTxQueue = next.catch(() => {});
      return next;
    }
  }
};

module.exports = db;
