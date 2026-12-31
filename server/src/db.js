import path from 'node:path';
import { DATA_DIR, COVERS_DIR } from './paths.js';

// Dois modos, um código só:
//
// - local (padrão — exe standalone, testes e dev): arquivo SQLite via
//   node:sqlite dentro de DATA_DIR. Zero dependências nativas, funciona
//   offline — é o modo do Estante.exe. Sem login (auth.js): todo mundo é
//   o usuário 1 (LOCAL_UID).
// - remote (TURSO_URL definido): Turso (libSQL) pela rede. É o modo da
//   versão hospedada (Render), onde o disco do container é efêmero: o banco
//   (e as capas) precisam morar fora dele. Aqui o login existe e cada
//   usuário só enxerga os próprios dados (coluna user_id em tudo).
//
// A API pública é assíncrona nos dois modos, então as rotas são idênticas
// em qualquer modo. Toda operação espera `ready` (conexão + schema), o que
// permite iniciar o servidor antes do banco terminar de subir.
export const remote = Boolean(process.env.TURSO_URL);
export const coversDir = COVERS_DIR;

// Tabelas (criadas se não existirem). Bancos novos já nascem com user_id.
const TABLES = [
  // Contas. No exe/local a tabela existe mas fica vazia (login desligado).
  `CREATE TABLE IF NOT EXISTS users (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     username TEXT NOT NULL UNIQUE,
     email TEXT NOT NULL UNIQUE,
     password_hash TEXT NOT NULL,
     role TEXT NOT NULL DEFAULT 'user',
     created_at TEXT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS books (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     user_id INTEGER,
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
     user_id INTEGER,
     pages INTEGER NOT NULL,
     day TEXT NOT NULL,
     created_at TEXT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS collections (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     user_id INTEGER,
     name TEXT NOT NULL,
     color TEXT NOT NULL DEFAULT 'green',
     created_at TEXT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS book_collections (
     book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
     collection_id INTEGER NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
     PRIMARY KEY (book_id, collection_id)
   )`,
  // user_id = 0 fica reservado pra configurações de sistema (segredo de
  // tokens). Chaves são por usuário: cada conta tem o próprio perfil/meta.
  `CREATE TABLE IF NOT EXISTS settings (
     user_id INTEGER,
     key TEXT NOT NULL,
     value TEXT NOT NULL,
     PRIMARY KEY (user_id, key)
   )`,
  // Capas no modo remote (disco efêmero): o binário guarda base64.
  // No modo local as capas continuam como arquivos em COVERS_DIR.
  // Nomes levam o hash do conteúdo (cover-<id>-<hash>) — inchar guessable;
  // a rota de capas fica pública de propósito (não carrega token em <img>).
  `CREATE TABLE IF NOT EXISTS covers (
     name TEXT PRIMARY KEY,
     mime TEXT NOT NULL,
     data TEXT NOT NULL,
     created_at TEXT NOT NULL
   )`,
];

// Colunas adicionadas depois do lançamento (bancos antigos). Erro = já existe.
const MIGRATIONS = [
  'ALTER TABLE books ADD COLUMN cover_url TEXT',
  'ALTER TABLE books ADD COLUMN rating INTEGER',
  'ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT \'user\'',
  'ALTER TABLE books ADD COLUMN user_id INTEGER',
  'ALTER TABLE sessions ADD COLUMN user_id INTEGER',
  'ALTER TABLE collections ADD COLUMN user_id INTEGER',
];

// Índices — criados DEPOIS das tabelas/migrações (um índice em coluna que
// ainda não existe derrubaria o servidor em bancos antigos).
const INDEXES = [
  'CREATE INDEX IF NOT EXISTS idx_sessions_day ON sessions (day)',
  'CREATE INDEX IF NOT EXISTS idx_sessions_book ON sessions (book_id)',
  'CREATE INDEX IF NOT EXISTS idx_sessions_user_day ON sessions (user_id, day)',
  'CREATE INDEX IF NOT EXISTS idx_books_status ON books (status)',
  'CREATE INDEX IF NOT EXISTS idx_books_user ON books (user_id)',
  'CREATE INDEX IF NOT EXISTS idx_collections_user ON collections (user_id)',
  // Unicidade de usuário sem diferenciar maiúsculas ("Filipe" = "filipe").
  // Se um banco ANTIGO tiver pares que diferem só pelo case, a criação falha
  // (engolida no catch) e a checagem LOWER(...) nas queries continua valendo.
  'CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username_ci ON users (LOWER(username))',
];

let raw = null; // node:sqlite (modo local)
let client = null; // @libsql/client (modo remote)

const execSql = async (sql) => {
  if (client) await client.execute(sql);
  else raw.exec(sql);
};

const getSql = async (sql, ...args) => {
  if (client) {
    const r = await client.execute({ sql, args });
    return r.rows[0];
  }
  return raw.prepare(sql).get(...args);
};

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
  for (const sql of TABLES) await execSql(sql);
  for (const ddl of MIGRATIONS) {
    try {
      await execSql(ddl);
    } catch {
      /* coluna já existe */
    }
  }
  // settings: banco antigo tinha `key` como PK única (um dono só). Reconstrói
  // com (user_id, key) preservando as linhas existentes (dono NULL até a
  // primeira conta nascer e adotá-las — ver routes/auth.js).
  const settingsRow = await getSql(
    "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'settings'"
  );
  const settingsSql = String(settingsRow?.sql ?? '');
  if (settingsSql && !settingsSql.includes('user_id')) {
    await execSql(
      `CREATE TABLE settings_new (
         user_id INTEGER,
         key TEXT NOT NULL,
         value TEXT NOT NULL,
         PRIMARY KEY (user_id, key)
       )`
    );
    await execSql(
      'INSERT INTO settings_new (user_id, key, value) SELECT NULL, key, value FROM settings'
    );
    await execSql('DROP TABLE settings');
    await execSql('ALTER TABLE settings_new RENAME TO settings');
  }
  for (const sql of INDEXES) {
    try {
      await execSql(sql);
    } catch {
      /* índice já existe (ou banco muito antigo — segue) */
    }
  }
  // Modo local (exe/dev): usuário único — adota linhas antigas sem dono como
  // usuário 1. Idempotente; no modo remote quem adota é a primeira conta.
  if (!remote) {
    await execSql('UPDATE books SET user_id = 1 WHERE user_id IS NULL');
    await execSql('UPDATE sessions SET user_id = 1 WHERE user_id IS NULL');
    await execSql('UPDATE collections SET user_id = 1 WHERE user_id IS NULL');
    await execSql("UPDATE settings SET user_id = 1 WHERE user_id IS NULL AND key <> 'auth_secret'");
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
  // Remote: os transportes do libSQL não garantem que um BEGIN sobreviva
  // entre executes separados — cada statement já commita. Então a transação
  // vira um invólucro simples: leituras dentro de fn enxergam as escritas
  // anteriores (auto-commit) e a janela sem atomicidade é aceitável num app
  // de uso pessoal.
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