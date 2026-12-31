import path from 'node:path';
import { DATA_DIR, COVERS_DIR } from './paths.js';

// Dois modos, um código só:
//
// - local (padrão — exe standalone, testes e dev): arquivo SQLite via
//   node:sqlite dentro de DATA_DIR. Zero dependências nativas, funciona
//   offline — é o modo do Estante.exe.
// - remote (TURSO_URL definido): Turso (libSQL) pela rede. É o modo da
//   versão hospedada (Render), onde o disco do container é efêmero: o banco
//   (e as capas) precisam morar fora dele.
//
// A API pública é assíncrona nos dois modos, então as rotas são idênticas
// em qualquer modo. Toda operação espera `ready` (conexão + schema), o que
// permite iniciar o servidor antes do banco terminar de subir.
export const remote = Boolean(process.env.TURSO_URL);
export const coversDir = COVERS_DIR;

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS books (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     title TEXT NOT NULL,
     author TEXT NOT NULL DEFAULT '',
     total_pages INTEGER NOT NULL,
     current_page INTEGER NOT NULL DEFAULT 0,
     status TEXT NOT NULL DEFAULT 'want_to_read',
     position INTEGER NOT NULL DEFAULT 0,
     favorite INTEGER NOT NULL DEFAULT 0,
     rating INTEGER,
     notes TEXT NOT NULL DEFAULT '',
     cover INTEGER NOT NULL DEFAULT -1,
     started_at TEXT,
     finished_at TEXT,
     created_at TEXT NOT NULL,
     updated_at TEXT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS sessions (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
     pages INTEGER NOT NULL,
     day TEXT NOT NULL,
     created_at TEXT NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_day ON sessions (day)`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_book ON sessions (book_id)`,
  `CREATE INDEX IF NOT EXISTS idx_books_status ON books (status)`,
  `CREATE TABLE IF NOT EXISTS collections (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     name TEXT NOT NULL,
     color TEXT NOT NULL DEFAULT 'green',
     created_at TEXT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS book_collections (
     book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
     collection_id INTEGER NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
     PRIMARY KEY (book_id, collection_id)
   )`,
  `CREATE TABLE IF NOT EXISTS settings (
     key TEXT PRIMARY KEY,
     value TEXT NOT NULL
   )`,
  // Capas no modo remote (disco efêmero): o binário guarda base64.
  // No modo local as capas continuam como arquivos em COVERS_DIR.
  `CREATE TABLE IF NOT EXISTS covers (
     name TEXT PRIMARY KEY,
     mime TEXT NOT NULL,
     data TEXT NOT NULL,
     created_at TEXT NOT NULL
   )`,
];

let raw = null; // node:sqlite (modo local)
let client = null; // @libsql/client (modo remote)

const ready = (async () => {
  if (remote) {
    const { createClient } = await import('@libsql/client');
    client = createClient({
      url: process.env.TURSO_URL,
      authToken: process.env.TURSO_AUTH_TOKEN || undefined,
    });
  } else {
    const { DatabaseSync } = await import('node:sqlite');
    raw = new DatabaseSync(path.join(DATA_DIR, 'estante.db'), {
      enableForeignKeyConstraints: true,
    });
    raw.exec('PRAGMA journal_mode = WAL');
    raw.exec('PRAGMA foreign_keys = ON');
  }
  for (const sql of SCHEMA) {
    if (client) await client.execute(sql);
    else raw.exec(sql);
  }
  // Migração leve: colunas adicionadas depois do lançamento (bancos antigos).
  for (const ddl of [
    'ALTER TABLE books ADD COLUMN cover_url TEXT',
    'ALTER TABLE books ADD COLUMN rating INTEGER',
  ]) {
    try {
      if (client) await client.execute(ddl);
      else raw.exec(ddl);
    } catch {
      /* coluna já existe */
    }
  }
})();

export const db = {
  ready,

  get: async (sql, ...args) => {
    await ready;
    if (client) {
      const r = await client.execute({ sql, args });
      return r.rows[0];
    }
    return raw.prepare(sql).get(...args);
  },

  all: async (sql, ...args) => {
    await ready;
    if (client) {
      const r = await client.execute({ sql, args });
      return r.rows;
    }
    return raw.prepare(sql).all(...args);
  },

  run: async (sql, ...args) => {
    await ready;
    if (client) {
      const r = await client.execute({ sql, args });
      return {
        lastInsertRowid: Number(r.lastInsertRowid),
        changes: Number(r.rowsAffected),
      };
    }
    const r = raw.prepare(sql).run(...args);
    return {
      lastInsertRowid: Number(r.lastInsertRowid),
      changes: Number(r.changes),
    };
  },

  // `fn` é async e recebe os argumentos.
  // Local: BEGIN/COMMIT/ROLLBACK de verdade (o node:sqlite mantém a conexão).
  // Remote: os transportes do libSQL (HTTP/WS/embarcado) não garantem que um
  // BEGIN sobreviva entre executes separados — cada statement já commita.
  // Então a transação vira um invólucro simples: leituras dentro de fn
  // enxergam as escritas anteriores (auto-commit) e a janela sem
  // atomicidade é aceitável num app de uso pessoal.
  transaction(fn) {
    return async (...args) => {
      await ready;
      if (client) return fn(...args);
      raw.exec('BEGIN');
      try {
        const result = await fn(...args);
        raw.exec('COMMIT');
        return result;
      } catch (err) {
        raw.exec('ROLLBACK');
        throw err;
      }
    };
  },

  close: async () => {
    await ready;
    if (client) await client.close();
    else raw?.close();
  },
};