import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { DATA_DIR, COVERS_DIR } from './paths.js';

export const coversDir = COVERS_DIR;

const raw = new DatabaseSync(path.join(DATA_DIR, 'estante.db'), {
  enableForeignKeyConstraints: true,
});

// Wrapper mínimo com a superfície de API que o app usa (prepare/exec/pragma/
// transaction). O banco é o node:sqlite embutido no Node — zero dependências
// nativas, o que permite empacotar tudo em um único executável (SEA).
export const db = {
  prepare: (sql) => raw.prepare(sql),
  exec: (sql) => raw.exec(sql),
  pragma: (nome) => raw.exec(`PRAGMA ${nome}`),
  transaction(fn) {
    return (...args) => {
      raw.exec('BEGIN');
      try {
        const result = fn(...args);
        raw.exec('COMMIT');
        return result;
      } catch (err) {
        raw.exec('ROLLBACK');
        throw err;
      }
    };
  },
  close: () => raw.close(),
};

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS books (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    author TEXT NOT NULL DEFAULT '',
    total_pages INTEGER NOT NULL,
    current_page INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'want_to_read',
    position INTEGER NOT NULL DEFAULT 0,
    favorite INTEGER NOT NULL DEFAULT 0,
    notes TEXT NOT NULL DEFAULT '',
    cover INTEGER NOT NULL DEFAULT -1,
    started_at TEXT,
    finished_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    pages INTEGER NOT NULL,
    day TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_sessions_day ON sessions (day);
  CREATE INDEX IF NOT EXISTS idx_sessions_book ON sessions (book_id);
  CREATE INDEX IF NOT EXISTS idx_books_status ON books (status);

  CREATE TABLE IF NOT EXISTS collections (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    color TEXT NOT NULL DEFAULT 'green',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS book_collections (
    book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    collection_id INTEGER NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
    PRIMARY KEY (book_id, collection_id)
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

// Migração leve: coluna de capa enviada pelo usuário
const columns = db.prepare('PRAGMA table_info(books)').all().map((c) => c.name);
if (!columns.includes('cover_url')) {
  db.exec('ALTER TABLE books ADD COLUMN cover_url TEXT');
}