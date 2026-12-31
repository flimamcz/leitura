import crypto from 'node:crypto';
import { Router } from 'express';
import { db } from '../db.js';
import { storeCover, removeCover } from '../covers-store.js';
import { nowStr, todayStr } from '../dates.js';
import { ah } from '../async-handler.js';

const router = Router();
const VALID_STATUS = ['want_to_read', 'reading', 'finished'];

// Nota do livro: inteiro de 1 a 5 ou null (sem nota). undefined também vira
// null — o campo é opcional no cadastro/edição.
function parseRating(raw) {
  if (raw === undefined || raw === null) return { ok: true, value: null };
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > 5) return { ok: false };
  return { ok: true, value: n };
}

// Data de conclusão escolhida pelo usuário no formulário: "YYYY-MM-DD"
// (formato do <input type="date">). Retorna a data válida ou null; valores
// fora do formato ou do calendário são recusados pela chamada (400).
function parseDateOnly(raw) {
  if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const [y, m, d] = raw.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    return null;
  }
  return raw;
}

// Data escolhida guardada com meio-dia no mesmo formato dos demais
// timestamps ("YYYY-MM-DD HH:MM:SS"): o meio-dia evita que o cliente
// interprete a data como UTC e exiba o dia anterior (fuso negativo).
const atNoon = (day) => `${day} 12:00:00`;

// Livro já filtrado pelo dono (IDOR: livro de outro usuário responde 404 —
// nem revela que ele existe).
async function getBookOrFail(req, res) {
  const book = await db.get(
    'SELECT * FROM books WHERE id = ? AND user_id = ?',
    Number(req.params.id),
    req.uid
  );
  if (!book) {
    res.status(404).json({ error: 'Livro não encontrado.' });
    return null;
  }
  return book;
}

// Sessão de leitura. `day` (YYYY-MM-DD) é o dia que conta nas estatísticas —
// ao marcar como lido com data escolhida, a sessão cai naquele dia (não em
// hoje), evitando inflar o streak de quem registra retroativamente.
async function addSession(uid, bookId, pages, createdAt, day) {
  if (pages === 0) return;
  await db.run(
    'INSERT INTO sessions (book_id, user_id, pages, day, created_at) VALUES (?, ?, ?, ?, ?)',
    bookId,
    uid,
    pages,
    day ?? todayStr(),
    createdAt
  );
}

// GET /api/books?status=&q=
router.get(
  '/',
  ah(async (req, res) => {
    const { status, q } = req.query;
    let rows = await db.all('SELECT * FROM books WHERE user_id = ?', req.uid);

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
  })
);

// POST /api/books
router.post(
  '/',
  ah(async (req, res) => {
    const { title, author, total_pages, status = 'want_to_read', notes, cover, rating } =
      req.body ?? {};

    const t = String(title ?? '').trim();
    if (!t) return res.status(400).json({ error: 'O título é obrigatório.' });

    const pages = Number(total_pages);
    if (!Number.isInteger(pages) || pages < 1 || pages > 20000) {
      return res.status(400).json({ error: 'Informe um número de páginas válido (1 a 20000).' });
    }

    const ratingParsed = parseRating(rating);
    if (!ratingParsed.ok) {
      return res.status(400).json({ error: 'A nota deve ser um número inteiro de 1 a 5.' });
    }

    // Data de conclusão escolhida no formulário (opcional). Sem ela, vale agora.
    let finishedDate = null;
    if (req.body?.finished_at !== undefined && req.body?.finished_at !== null) {
      finishedDate = parseDateOnly(req.body.finished_at);
      if (!finishedDate) {
        return res.status(400).json({ error: 'Data de conclusão inválida.' });
      }
    }

    const st = VALID_STATUS.includes(status) ? status : 'want_to_read';
    const now = nowStr();
    const posRow = await db.get(
      'SELECT COALESCE(MAX(position), 0) + 1 AS p FROM books WHERE user_id = ?',
      req.uid
    );
    const position = posRow.p;

    const info = await db.run(
      `INSERT INTO books (user_id, title, author, total_pages, current_page, status, position, notes, cover, rating, started_at, finished_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      req.uid,
      t,
      String(author ?? '').trim(),
      pages,
      st === 'finished' ? pages : 0,
      st,
      position,
      String(notes ?? ''),
      Number.isInteger(cover) ? cover : -1,
      ratingParsed.value,
      // Começou a ler: agora (lendo) ou o dia escolhido (já li — mantém
      // início e fim coerentes quando o usuário registra retroativamente).
      st === 'want_to_read'
        ? null
        : st === 'finished' && finishedDate
          ? atNoon(finishedDate)
          : now,
      st === 'finished' ? (finishedDate ? atNoon(finishedDate) : now) : null,
      now,
      now
    );

    if (st === 'finished') {
      await addSession(req.uid, info.lastInsertRowid, pages, now, finishedDate ?? todayStr());
    }

    res.status(201).json(await db.get('SELECT * FROM books WHERE id = ?', info.lastInsertRowid));
  })
);

// POST /api/books/reorder  (define antes de /:id)
router.post(
  '/reorder',
  ah(async (req, res) => {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number) : [];
    if (ids.length === 0) return res.status(400).json({ error: 'Envie a lista de ids.' });

    const now = nowStr();
    await db.transaction(async () => {
      for (const [i, id] of ids.entries()) {
        await db.run(
          'UPDATE books SET position = ?, updated_at = ? WHERE id = ? AND user_id = ?',
          i + 1,
          now,
          id,
          req.uid
        );
      }
    })();

    res.json({ ok: true });
  })
);

// GET /api/books/:id
router.get(
  '/:id',
  ah(async (req, res) => {
    const book = await getBookOrFail(req, res);
    if (book) res.json(book);
  })
);

// PATCH /api/books/:id
router.patch(
  '/:id',
  ah(async (req, res) => {
    const book = await getBookOrFail(req, res);
    if (!book) return;

    const b = req.body ?? {};
    const next = { ...book };
    const now = nowStr();

    // Data de conclusão enviada pelo formulário (opcional).
    let bFinishedDate = null;
    if (b.finished_at !== undefined && b.finished_at !== null) {
      bFinishedDate = parseDateOnly(b.finished_at);
      if (!bFinishedDate) {
        return res.status(400).json({ error: 'Data de conclusão inválida.' });
      }
    }

    if (b.title !== undefined) {
      const t = String(b.title).trim();
      if (!t) return res.status(400).json({ error: 'O título é obrigatório.' });
      next.title = t;
    }
    if (b.author !== undefined) next.author = String(b.author).trim();
    if (b.notes !== undefined) next.notes = String(b.notes);
    if (b.cover !== undefined) next.cover = Number.isInteger(b.cover) ? b.cover : -1;
    if (b.favorite !== undefined) next.favorite = b.favorite ? 1 : 0;
    if (b.rating !== undefined) {
      const ratingParsed = parseRating(b.rating);
      if (!ratingParsed.ok) {
        return res.status(400).json({ error: 'A nota deve ser um número inteiro de 1 a 5.' });
      }
      next.rating = ratingParsed.value;
    }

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
          // Marcar como lido registra o fim — e garante que o início também
          // exista (ex.: livro que foi de "quero ler" direto para "já li").
          // Com data escolhida no formulário, inicio e fim usam esse dia.
          const day = bFinishedDate ?? todayStr();
          if (!next.started_at) next.started_at = now;
          next.finished_at = bFinishedDate ? atNoon(bFinishedDate) : now;
          await addSession(
            req.uid,
            book.id,
            next.total_pages - book.current_page,
            now,
            day
          );
          next.current_page = next.total_pages;
        }

        if (b.status === 'want_to_read') {
          next.started_at = null;
          next.finished_at = null;
          next.current_page = 0;
        }
      }
    }

    // Correção/definição da data de conclusão em livro já lido (o formulário
    // envia a data junto ao status). Mantém início ≤ fim: se o início
    // registrado for posterior ao dia escolhido, ele passa a ser esse dia.
    if (bFinishedDate && next.status === 'finished') {
      next.finished_at = atNoon(bFinishedDate);
      const startedDay = next.started_at ? String(next.started_at).slice(0, 10) : null;
      if (!startedDay || startedDay > bFinishedDate) next.started_at = atNoon(bFinishedDate);
    }

    next.updated_at = now;

    await db.run(
      `UPDATE books SET title = ?, author = ?, total_pages = ?, current_page = ?, status = ?,
       favorite = ?, notes = ?, cover = ?, rating = ?, started_at = ?, finished_at = ?, updated_at = ?
       WHERE id = ?`,
      next.title,
      next.author,
      next.total_pages,
      next.current_page,
      next.status,
      next.favorite,
      next.notes,
      next.cover,
      next.rating,
      next.started_at,
      next.finished_at,
      next.updated_at,
      book.id
    );

    res.json(await db.get('SELECT * FROM books WHERE id = ?', book.id));
  })
);

// POST /api/books/:id/progress  { current_page }
router.post(
  '/:id/progress',
  ah(async (req, res) => {
    const book = await getBookOrFail(req, res);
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
    const current = target;

    if (status === 'want_to_read' && target > 0) {
      status = 'reading';
      started = now;
    }
    if (status === 'finished' && target < book.total_pages) {
      status = 'reading';
      finished = null;
    }
    let finalPage = current;
    if (target >= book.total_pages) {
      status = 'finished';
      finished = finished ?? now;
      finalPage = book.total_pages;
    }

    await db.transaction(async () => {
      await addSession(req.uid, book.id, delta, now);
      await db.run(
        'UPDATE books SET current_page = ?, status = ?, started_at = ?, finished_at = ?, updated_at = ? WHERE id = ?',
        finalPage,
        status,
        started,
        finished,
        now,
        book.id
      );
    })();

    res.json(await db.get('SELECT * FROM books WHERE id = ?', book.id));
  })
);

// POST /api/books/:id/cover  { image: "data:image/...;base64,..." }
router.post(
  '/:id/cover',
  ah(async (req, res) => {
    const book = await getBookOrFail(req, res);
    if (!book) return;

    const dataUrl = req.body?.image;

    // image: null remove a capa atual
    if (dataUrl === null) {
      await removeCover(book.cover_url);
      await db.run('UPDATE books SET cover_url = NULL, updated_at = ? WHERE id = ?', nowStr(), book.id);
      return res.json(await db.get('SELECT * FROM books WHERE id = ?', book.id));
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
    const url = `/covers/${file}`;
    await storeCover(url, match[1], buf);

    // remove a capa antiga, se houver e for de outro arquivo
    if (book.cover_url && book.cover_url !== url) await removeCover(book.cover_url);

    await db.run('UPDATE books SET cover_url = ?, updated_at = ? WHERE id = ?', url, nowStr(), book.id);
    res.json(await db.get('SELECT * FROM books WHERE id = ?', book.id));
  })
);

// DELETE /api/books/:id
router.delete(
  '/:id',
  ah(async (req, res) => {
    const book = await getBookOrFail(req, res);
    if (!book) return;
    await removeCover(book.cover_url);
    await db.run('DELETE FROM books WHERE id = ?', book.id);
    res.json({ ok: true });
  })
);

export default router;