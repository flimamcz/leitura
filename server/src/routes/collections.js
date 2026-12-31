import { Router } from 'express';
import { db } from '../db.js';
import { nowStr } from '../dates.js';

const router = Router();

export const COLLECTION_COLORS = ['green', 'accent', 'blue', 'danger', 'lavender'];

function getCollectionOrFail(req, res) {
  const col = db.prepare('SELECT * FROM collections WHERE id = ?').get(req.params.id);
  if (!col) res.status(404).json({ error: 'Coleção não encontrada.' });
  return col;
}

// GET /api/collections
router.get('/', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT c.*, COUNT(bc.book_id) AS book_count
       FROM collections c
       LEFT JOIN book_collections bc ON bc.collection_id = c.id
       GROUP BY c.id
       ORDER BY c.created_at`
    )
    .all();
  res.json(rows);
});

// POST /api/collections  { name, color }
router.post('/', (req, res) => {
  const name = String(req.body?.name ?? '').trim();
  if (!name) return res.status(400).json({ error: 'Dê um nome para a coleção.' });
  if (name.length > 60) return res.status(400).json({ error: 'Nome muito longo (máx. 60 caracteres).' });

  const color = COLLECTION_COLORS.includes(req.body?.color) ? req.body.color : 'green';
  const info = db
    .prepare('INSERT INTO collections (name, color, created_at) VALUES (?, ?, ?)')
    .run(name, color, nowStr());

  res
    .status(201)
    .json({ ...db.prepare('SELECT * FROM collections WHERE id = ?').get(info.lastInsertRowid), book_count: 0 });
});

// GET /api/collections/:id  (com os livros)
router.get('/:id', (req, res) => {
  const col = getCollectionOrFail(req, res);
  if (!col) return;

  const books = db
    .prepare(
      `SELECT b.* FROM books b
       JOIN book_collections bc ON bc.book_id = b.id
       WHERE bc.collection_id = ?
       ORDER BY b.title`
    )
    .all(col.id);

  res.json({ ...col, books, book_count: books.length });
});

// PATCH /api/collections/:id  { name?, color? }
router.patch('/:id', (req, res) => {
  const col = getCollectionOrFail(req, res);
  if (!col) return;

  const name = req.body?.name !== undefined ? String(req.body.name).trim() : col.name;
  if (!name) return res.status(400).json({ error: 'O nome não pode ficar vazio.' });
  if (name.length > 60) return res.status(400).json({ error: 'Nome muito longo (máx. 60 caracteres).' });

  const color =
    req.body?.color !== undefined
      ? COLLECTION_COLORS.includes(req.body.color)
        ? req.body.color
        : col.color
      : col.color;

  db.prepare('UPDATE collections SET name = ?, color = ? WHERE id = ?').run(name, color, col.id);

  const updated = db.prepare('SELECT * FROM collections WHERE id = ?').get(col.id);
  const { book_count: count } = db
    .prepare('SELECT COUNT(*) AS book_count FROM book_collections WHERE collection_id = ?')
    .get(col.id);
  res.json({ ...updated, book_count: count });
});

// DELETE /api/collections/:id
router.delete('/:id', (req, res) => {
  const col = getCollectionOrFail(req, res);
  if (!col) return;
  db.prepare('DELETE FROM collections WHERE id = ?').run(col.id);
  res.json({ ok: true });
});

// POST /api/collections/:id/books/:bookId
router.post('/:id/books/:bookId', (req, res) => {
  const col = getCollectionOrFail(req, res);
  if (!col) return;
  const book = db.prepare('SELECT id FROM books WHERE id = ?').get(req.params.bookId);
  if (!book) return res.status(404).json({ error: 'Livro não encontrado.' });

  db.prepare('INSERT OR IGNORE INTO book_collections (book_id, collection_id) VALUES (?, ?)').run(
    book.id,
    col.id
  );
  res.json({ ok: true });
});

// DELETE /api/collections/:id/books/:bookId
router.delete('/:id/books/:bookId', (req, res) => {
  const col = getCollectionOrFail(req, res);
  if (!col) return;
  db.prepare('DELETE FROM book_collections WHERE book_id = ? AND collection_id = ?').run(
    req.params.bookId,
    col.id
  );
  res.json({ ok: true });
});

export default router;