// Leva os dados do Estante local (SQLite + capas em disco) para o Turso.
//
// Uso:
//   TURSO_URL=libsql://... TURSO_AUTH_TOKEN=... \
//   node scripts/migrate-cloud.mjs "C:\...\estante-data" [--force]
//
// - Sem --force: recusa se o banco remoto já tiver livros.
// - Com --force: apaga o conteúdo remoto antes de importar.
// O banco local é aberto só leitura; nada é alterado na sua pasta de dados.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { DatabaseSync } from 'node:sqlite';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function fail(msg) {
  console.error(`\n✗ ${msg}`);
  process.exit(1);
}

const args = process.argv.slice(2);
const force = args.includes('--force');
const dataDir = args.find((a) => !a.startsWith('--'));

if (!dataDir) {
  fail('uso: node scripts/migrate-cloud.mjs <pasta-de-dados-do-estante> [--force]');
}
if (!fs.existsSync(path.join(dataDir, 'estante.db'))) {
  fail(`não achei estante.db em ${dataDir}`);
}
if (!process.env.TURSO_URL) {
  fail('defina TURSO_URL (e TURSO_AUTH_TOKEN se o seu banco exigir) no ambiente');
}

// @libsql/client mora em server/node_modules — resolve por lá.
const requireServer = createRequire(path.join(ROOT, 'server', 'package.json'));
const { createClient } = requireServer('@libsql/client');

// Importa o db.js do servidor com ESTANTE_DATA_DIR num diretório temporário:
// assim o schema é criado no Turso sem tocar nos dados locais.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'estante-migrate-'));
process.env.ESTANTE_DATA_DIR = tmp;
const { db } = await import('../server/src/db.js');

const local = new DatabaseSync(path.join(dataDir, 'estante.db'), { readOnly: true });
const localColumns = local.prepare('PRAGMA table_info(books)').all().map((c) => c.name);
const hasCoverUrl = localColumns.includes('cover_url');

// O banco remoto já está populado?
const remoteCount = await db.get('SELECT COUNT(*) AS c FROM books');
if (remoteCount.c > 0 && !force) {
  fail(
    `o banco remoto já tem ${remoteCount.c} livros. Para sobrescrever, rode com --force.`
  );
}
if (force) {
  for (const table of ['sessions', 'book_collections', 'books', 'collections', 'covers', 'settings']) {
    await db.run(`DELETE FROM ${table}`);
  }
  console.log('• banco remoto limpo (--force)');
}

async function insertRows(table, rows, columns) {
  for (const row of rows) {
    await db.run(
      `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
      ...columns.map((c) => (row[c] === undefined ? null : row[c]))
    );
  }
}

const books = local.prepare('SELECT * FROM books').all();
const sessions = local.prepare('SELECT * FROM sessions').all();
const collections = local.prepare('SELECT * FROM collections').all();
const links = local.prepare('SELECT * FROM book_collections').all();
const settings = local.prepare('SELECT * FROM settings').all();

console.log(`• ${books.length} livros, ${sessions.length} sessões, ${collections.length} coleções`);

await insertRows(
  'books',
  books.map((b) => ({ ...b, cover_url: hasCoverUrl ? b.cover_url : null })),
  [
    'id',
    'title',
    'author',
    'total_pages',
    'current_page',
    'status',
    'position',
    'favorite',
    'notes',
    'cover',
    'rating',
    'started_at',
    'finished_at',
    'created_at',
    'updated_at',
    'cover_url',
  ]
);
await insertRows('sessions', sessions, ['id', 'book_id', 'pages', 'day', 'created_at']);
await insertRows('collections', collections, ['id', 'name', 'color', 'created_at']);
await insertRows('book_collections', links, ['book_id', 'collection_id']);
await insertRows('settings', settings, ['key', 'value']);

// Capas: arquivos em <dataDir>/covers → linhas na tabela covers.
const coversSrc = path.join(dataDir, 'covers');
const MIME_BY_EXT = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };
let coversCount = 0;
if (fs.existsSync(coversSrc)) {
  for (const name of fs.readdirSync(coversSrc)) {
    const ext = path.extname(name).toLowerCase();
    const mime = MIME_BY_EXT[ext];
    if (!mime) continue;
    const buf = fs.readFileSync(path.join(coversSrc, name));
    await db.run(
      'INSERT INTO covers (name, mime, data, created_at) VALUES (?, ?, ?, ?)',
      name,
      mime,
      buf.toString('base64'),
      new Date().toISOString()
    );
    coversCount++;
  }
}
console.log(`• ${coversCount} capas importadas`);

local.close();
fs.rmSync(tmp, { recursive: true, force: true });

console.log('\n✓ Migração concluída. Aponte TURSO_URL do seu serviço para este banco.');