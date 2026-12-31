import fs from 'node:fs';
import path from 'node:path';
import { db, coversDir, remote } from './db.js';

// Armazenamento de capas, com a mesma superfície nos dois modos:
// - local: arquivo em DATA_DIR/covers (como sempre);
// - remote (Turso): linha na tabela `covers` (base64), porque o disco do
//   container é efêmero.
// `coverUrl` é o valor guardado em books.cover_url ("​/covers/<arquivo>").

function nameOf(coverUrl) {
  return path.basename(String(coverUrl));
}

export async function storeCover(coverUrl, mime, buf) {
  const name = nameOf(coverUrl);
  if (remote) {
    await db.run(
      `INSERT INTO covers (name, mime, data, created_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(name) DO UPDATE SET mime = excluded.mime, data = excluded.data`,
      name,
      mime,
      buf.toString('base64'),
      new Date().toISOString()
    );
  } else {
    await fs.promises.writeFile(path.join(coversDir, name), buf);
  }
}

export async function readCover(coverUrl) {
  if (!remote) return null; // no modo local o express.static serve os arquivos
  const row = await db.get('SELECT mime, data FROM covers WHERE name = ?', nameOf(coverUrl));
  if (!row) return null;
  return { mime: row.mime, data: Buffer.from(String(row.data), 'base64') };
}

export async function removeCover(coverUrl) {
  if (!coverUrl) return;
  if (remote) {
    await db.run('DELETE FROM covers WHERE name = ?', nameOf(coverUrl));
  } else {
    await fs.promises.rm(path.join(coversDir, nameOf(coverUrl)), { force: true });
  }
}