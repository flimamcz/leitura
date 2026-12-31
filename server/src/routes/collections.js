import { Router } from 'express';
import { db } from '../db.js';
import { nowStr } from '../dates.js';
import { ah } from '../async-handler.js';

const router = Router();

export const COLLECTION_COLORS = ['green', 'accent', 'blue', 'danger', 'lavender'];

// Coleção do próprio usuário (IDOR: a de outro responde 404).
async function getCollectionOrFail(req, res) {
  const col = await db.get(
    'SELECT * FROM collections WHERE id = ? AND user_id = ?',
    req.params.id,
    req.uid
  );
  if (!col) res.status(404).json({ error: 'Coleção não encontrada.' });
  return col;
}

// GET /api/collections
router.get(
  '/',
  ah(async (req, res) => {
    const rows = await db.all(
      `SELECT c.*, COUNT(bc.book_id) AS book_count
       FROM collections c
       LEFT JOIN book_collections bc ON bc.collection_id = c.id
       WHERE c.user_id = ?
       GROUP BY c.id
       ORDER BY c.created_at`,
      req.uid
    );
    res.json(rows);
  })
);

// POST /api/collections  { name, color }
router.post(
  '/',
  ah(async (req, res) => {
    const name = String(req.body?.name ?? '').trim();
    if (!name) return res.status(400).json({ error: 'Dê um nome para a coleção.' });
    if (name.length > 60) return res.status(400).json({ error: 'Nome muito longo (máx. 60 caracteres).' });

    const color = COLLECTION_COLORS.includes(req.body?.color) ? req.body.color : 'green';
    const info = await db.run(
      'INSERT INTO collections (user_id, name, color, created_at) VALUES (?, ?, ?, ?)',
      req.uid,
      name,
      color,
      nowStr()
    );

    res.status(201).json({
      ...(await db.get('SELECT * FROM collections WHERE id = ?', info.lastInsertRowid)),
      book_count: 0,
    });
  })
);

// GET /api/collections/:id  (com os livros)
router.get(
  '/:id',
  ah(async (req, res) => {
    const col = await getCollectionOrFail(req, res);
    if (!col) return;

    const books = await db.all(
      `SELECT b.* FROM books b
       JOIN book_collections bc ON bc.book_id = b.id
       WHERE bc.collection_id = ?
       ORDER BY b.title`,
      col.id
    );

    res.json({ ...col, books, book_count: books.length });
  })
);

// PATCH /api/collections/:id  { name?, color? }
router.patch(
  '/:id',
  ah(async (req, res) => {
    const col = await getCollectionOrFail(req, res);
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

    await db.run('UPDATE collections SET name = ?, color = ? WHERE id = ?', name, color, col.id);

    const updated = await db.get('SELECT * FROM collections WHERE id = ?', col.id);
    const { book_count: count } = await db.get(
      'SELECT COUNT(*) AS book_count FROM book_collections WHERE collection_id = ?',
      col.id
    );
    res.json({ ...updated, book_count: count });
  })
);

// DELETE /api/collections/:id
router.delete(
  '/:id',
  ah(async (req, res) => {
    const col = await getCollectionOrFail(req, res);
    if (!col) return;
    await db.run('DELETE FROM collections WHERE id = ?', col.id);
    res.json({ ok: true });
  })
);

// POST /api/collections/:id/books/:bookId
router.post(
  '/:id/books/:bookId',
  ah(async (req, res) => {
    const col = await getCollectionOrFail(req, res);
    if (!col) return;
    // O livro também precisa ser do próprio usuário (IDOR).
    const book = await db.get(
      'SELECT id FROM books WHERE id = ? AND user_id = ?',
      req.params.bookId,
      req.uid
    );
    if (!book) return res.status(404).json({ error: 'Livro não encontrado.' });

    await db.run(
      'INSERT OR IGNORE INTO book_collections (book_id, collection_id) VALUES (?, ?)',
      book.id,
      col.id
    );
    res.json({ ok: true });
  })
);

// DELETE /api/collections/:id/books/:bookId
router.delete(
  '/:id/books/:bookId',
  ah(async (req, res) => {
    const col = await getCollectionOrFail(req, res);
    if (!col) return;
    await db.run(
      'DELETE FROM book_collections WHERE book_id = ? AND collection_id = ?',
      req.params.bookId,
      col.id
    );
    res.json({ ok: true });
  })
);

export default router;