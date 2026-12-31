import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Router } from 'express';
import { db, coversDir } from '../db.js';
import { nowStr, todayStr } from '../dates.js';

const router = Router();
const VALID_STATUS = ['want_to_read', 'reading', 'finished'];

function getBookOrFail(req, res) {
  const book = db.prepare('SELECT * FROM books WHERE id = ?').get(Number(req.params.id));
  if (!book) {
    res.status(404).json({ error: 'Livro não encontrado.' });
    return null;
  }
  return book;
}

function addSession(bookId, pages, createdAt) {
  if (pages === 0) return;
  db.prepare('INSERT INTO sessions (book_id, pages, day, created_at) VALUES (?, ?, ?, ?)')
    .run(bookId, pages, todayStr(), createdAt);
}

// GET /api/books?status=&q=
router.get('/', (req, res) => {
  const { status, q } = req.query;
  let rows = db.prepare('SELECT * FROM books').all();

  if (status && VALID_STATUS.includes(status)) {
    rows = rows.filter((b) => b.status === status);
  }
  if (q) {
    const s = String(q).toLowerCase();
    rows = rows.filter(
      (b) => b.title.toLowerCase().includes(s) || b.author.toLowerCase().includes(s)
    );
  }

  const group = { reading: 0, want_to_read: 1, finished: 2 };
  rows.sort((a, b) => {
    const g = group[a.status] - group[b.status];
    if (g !== 0) return g;
    if (a.status === 'want_to_read') return a.position - b.position;
    return String(b.updated_at).localeCompare(String(a.updated_at));
  });

  res.json(rows);
});

// POST /api/books
router.post('/', (req, res) => {
  const { title, author, total_pages, status = 'want_to_read', notes, cover } = req.body ?? {};

  const t = String(title ?? '').trim();
  if (!t) return res.status(400).json({ error: 'O título é obrigatório.' });

  const pages = Number(total_pages);
  if (!Number.isInteger(pages) || pages < 1 || pages > 20000) {
    return res.status(400).json({ error: 'Informe um número de páginas válido (1 a 20000).' });
  }

  const st = VALID_STATUS.includes(status) ? status : 'want_to_read';
  const now = nowStr();
  const position = db.prepare('SELECT COALESCE(MAX(position), 0) + 1 AS p FROM books').get().p;

  const info = db
    .prepare(
      `INSERT INTO books (title, author, total_pages, current_page, status, position, notes, cover, started_at, finished_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      t,
      String(author ?? '').trim(),
      pages,
      st === 'finished' ? pages : 0,
      st,
      position,
      String(notes ?? ''),
      Number.isInteger(cover) ? cover : -1,
      st === 'want_to_read' ? null : now,
      st === 'finished' ? now : null,
      now,
      now
    );

  if (st === 'finished') addSession(info.lastInsertRowid, pages, now);

  res.status(201).json(db.prepare('SELECT * FROM books WHERE id = ?').get(info.lastInsertRowid));
});

// POST /api/books/reorder  (define antes de /:id)
router.post('/reorder', (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number) : [];
  if (ids.length === 0) return res.status(400).json({ error: 'Envie a lista de ids.' });

  const upd = db.prepare('UPDATE books SET position = ?, updated_at = ? WHERE id = ?');
  const now = nowStr();
  db.transaction(() => {
    ids.forEach((id, i) => upd.run(i + 1, now, id));
  })();

  res.json({ ok: true });
});

// GET /api/books/:id
router.get('/:id', (req, res) => {
  const book = getBookOrFail(req, res);
  if (book) res.json(book);
});

// PATCH /api/books/:id
router.patch('/:id', (req, res) => {
  const book = getBookOrFail(req, res);
  if (!book) return;

  const b = req.body ?? {};
  const next = { ...book };
  const now = nowStr();

  if (b.title !== undefined) {
    const t = String(b.title).trim();
    if (!t) return res.status(400).json({ error: 'O título é obrigatório.' });
    next.title = t;
  }
  if (b.author !== undefined) next.author = String(b.author).trim();
  if (b.notes !== undefined) next.notes = String(b.notes);
  if (b.cover !== undefined) next.cover = Number.isInteger(b.cover) ? b.cover : -1;
  if (b.favorite !== undefined) next.favorite = b.favorite ? 1 : 0;

  if (b.total_pages !== undefined) {
    const pages = Number(b.total_pages);
    if (!Number.isInteger(pages) || pages < 1 || pages > 20000) {
      return res.status(400).json({ error: 'Informe um número de páginas válido (1 a 20000).' });
    }
    next.total_pages = pages;
    if (next.current_page > pages) next.current_page = pages;
  }

  if (b.status !== undefined) {
    if (!VALID_STATUS.includes(b.status)) {
      return res.status(400).json({ error: 'Status inválido.' });
    }
    if (b.status !== book.status) {
      next.status = b.status;

      if (b.status === 'reading') {
        next.finished_at = null;
        if (book.status === 'finished') {
          // Reler do início
          next.current_page = 0;
          next.started_at = now;
        } else if (!next.started_at) {
          next.started_at = now;
        }
        if (next.current_page >= next.total_pages) {
          next.current_page = Math.max(0, next.total_pages - 1);
        }
      }

      if (b.status === 'finished') {
        next.finished_at = now;
        addSession(book.id, next.total_pages - book.current_page, now);
        next.current_page = next.total_pages;
      }

      if (b.status === 'want_to_read') {
        next.started_at = null;
        next.finished_at = null;
        next.current_page = 0;
      }
    }
  }

  next.updated_at = now;

  db.prepare(
    `UPDATE books SET title = ?, author = ?, total_pages = ?, current_page = ?, status = ?,
     favorite = ?, notes = ?, cover = ?, started_at = ?, finished_at = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    next.title,
    next.author,
    next.total_pages,
    next.current_page,
    next.status,
    next.favorite,
    next.notes,
    next.cover,
    next.started_at,
    next.finished_at,
    next.updated_at,
    book.id
  );

  res.json(db.prepare('SELECT * FROM books WHERE id = ?').get(book.id));
});

// POST /api/books/:id/progress  { current_page }
router.post('/:id/progress', (req, res) => {
  const book = getBookOrFail(req, res);
  if (!book) return;

  const raw = Number(req.body?.current_page);
  if (!Number.isInteger(raw)) {
    return res.status(400).json({ error: 'Informe uma página válida.' });
  }

  const target = Math.max(0, Math.min(book.total_pages, raw));
  const delta = target - book.current_page;
  const now = nowStr();

  let status = book.status;
  let started = book.started_at;
  let finished = book.finished_at;
  let current = target;

  if (status === 'want_to_read' && target > 0) {
    status = 'reading';
    started = now;
  }
  if (status === 'finished' && target < book.total_pages) {
    status = 'reading';
    finished = null;
  }
  if (target >= book.total_pages) {
    status = 'finished';
    finished = finished ?? now;
    current = book.total_pages;
  }

  db.transaction(() => {
    addSession(book.id, delta, now);
    db.prepare(
      'UPDATE books SET current_page = ?, status = ?, started_at = ?, finished_at = ?, updated_at = ? WHERE id = ?'
    ).run(current, status, started, finished, now, book.id);
  })();

  res.json(db.prepare('SELECT * FROM books WHERE id = ?').get(book.id));
});

// POST /api/books/:id/cover  { image: "data:image/...;base64,..." }
router.post('/:id/cover', (req, res) => {
  const book = getBookOrFail(req, res);
  if (!book) return;

  const dataUrl = req.body?.image;

  // image: null remove a capa atual
  if (dataUrl === null) {
    if (book.cover_url) {
      const oldPath = path.join(coversDir, path.basename(book.cover_url));
      fs.unlink(oldPath, () => {});
    }
    db.prepare('UPDATE books SET cover_url = NULL, updated_at = ? WHERE id = ?').run(
      nowStr(),
      book.id
    );
    return res.json(db.prepare('SELECT * FROM books WHERE id = ?').get(book.id));
  }

  if (typeof dataUrl !== 'string') {
    return res.status(400).json({ error: 'Envie a imagem no formato data URL.' });
  }
  const match = dataUrl.match(/^data:(image\/jpeg|image\/png|image\/webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    return res.status(400).json({ error: 'Formato não suportado. Use JPG, PNG ou WebP.' });
  }

  const buf = Buffer.from(match[2], 'base64');
  if (buf.length > 4 * 1024 * 1024) {
    return res.status(400).json({ error: 'Imagem muito grande (máximo de 4 MB).' });
  }

  const ext = match[1] === 'image/jpeg' ? 'jpg' : match[1].split('/')[1];
  // nome com hash do conteúdo: reenviar a MESMA imagem gera a mesma URL
  // (cache do navegador continua válido); imagem diferente ⇒ URL nova
  // (invalida o cache antigo na hora, mesmo com immutable no servidor)
  const hash = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 8);
  const file = `cover-${book.id}-${hash}.${ext}`;
  fs.writeFileSync(path.join(coversDir, file), buf);

  // remove arquivo de capa antigo (se houver e for de outra extensão)
  if (book.cover_url) {
    const oldPath = path.join(coversDir, path.basename(book.cover_url));
    if (oldPath !== path.join(coversDir, file) && fs.existsSync(oldPath)) {
      fs.unlink(oldPath, () => {});
    }
  }

  db.prepare('UPDATE books SET cover_url = ?, updated_at = ? WHERE id = ?').run(
    `/covers/${file}`,
    nowStr(),
    book.id
  );
  res.json(db.prepare('SELECT * FROM books WHERE id = ?').get(book.id));
});

// DELETE /api/books/:id
router.delete('/:id', (req, res) => {
  const book = getBookOrFail(req, res);
  if (!book) return;
  if (book.cover_url) {
    const oldPath = path.join(coversDir, path.basename(book.cover_url));
    fs.unlink(oldPath, () => {});
  }
  db.prepare('DELETE FROM books WHERE id = ?').run(book.id);
  res.json({ ok: true });
});

export default router;