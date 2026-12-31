import { Router } from 'express';
import { db } from '../db.js';
import { authEnabled, hashPassword } from '../auth.js';
import { removeCover } from '../covers-store.js';
import { ah } from '../async-handler.js';

const router = Router();

// Tudo aqui exige sessão admin. A confiação NÃO descansa só no papel dentro
// do token (poderia estar velho): consulta o papel atual no banco.
const requireAdmin = ah(async (req, res, next) => {
  if (!authEnabled) {
    return res.status(403).json({ error: 'Administração só existe na versão com login.' });
  }
  const u = await db.get('SELECT id, role FROM users WHERE id = ?', req.uid);
  if (!u || u.role !== 'admin') {
    return res.status(403).json({ error: 'Somente o administrador pode fazer isso.' });
  }
  next();
});

// GET /api/admin/users — lista com contagens (para o painel de administração)
router.get(
  '/users',
  requireAdmin,
  ah(async (_req, res) => {
    const users = await db.all(
      'SELECT id, username, email, role, created_at FROM users ORDER BY id'
    );
    const out = [];
    for (const u of users) {
      const books = await db.get('SELECT COUNT(*) AS c FROM books WHERE user_id = ?', u.id);
      const cols = await db.get(
        'SELECT COUNT(*) AS c FROM collections WHERE user_id = ?',
        u.id
      );
      out.push({
        id: Number(u.id),
        username: u.username,
        email: u.email,
        role: u.role === 'admin' ? 'admin' : 'user',
        created_at: u.created_at,
        book_count: Number(books.c),
        collection_count: Number(cols.c),
      });
    }
    res.json(out);
  })
);

// PATCH /api/admin/users/:id  { password } — redefine a senha de um usuário
router.patch(
  '/users/:id',
  requireAdmin,
  ah(async (req, res) => {
    const id = Number(req.params.id);
    const password = String(req.body?.password ?? '');
    if (password.length < 8 || password.length > 200) {
      return res.status(400).json({ error: 'A senha precisa ter pelo menos 8 caracteres.' });
    }
    // Mesma regra do cadastro: senhas sem letras ou sem números são recusadas.
    if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      return res
        .status(400)
        .json({ error: 'A senha precisa conter letras e números (mínimo 8 caracteres).' });
    }
    const target = await db.get('SELECT id FROM users WHERE id = ?', id);
    if (!target) return res.status(404).json({ error: 'Usuário não encontrado.' });

    await db.run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(password), id);
    res.json({ ok: true });
  })
);

// DELETE /api/admin/users/:id — apaga a conta e TODOS os dados dela
router.delete(
  '/users/:id',
  requireAdmin,
  ah(async (req, res) => {
    const id = Number(req.params.id);
    if (id === req.uid) {
      return res.status(400).json({ error: 'Você não pode apagar a própria conta.' });
    }
    const target = await db.get('SELECT id, role FROM users WHERE id = ?', id);
    if (!target) return res.status(404).json({ error: 'Usuário não encontrado.' });

    if (target.role === 'admin') {
      const admins = await db.get("SELECT COUNT(*) AS c FROM users WHERE role = 'admin'");
      if (Number(admins.c) <= 1) {
        return res
          .status(400)
          .json({ error: 'Esta é a única conta admin — promova ou crie outra antes.' });
      }
    }

    // Capas: remove os arquivos/linhas antes de perder a referência.
    const covers = await db.all(
      'SELECT cover_url FROM books WHERE user_id = ? AND cover_url IS NOT NULL',
      id
    );
    for (const c of covers) await removeCover(c.cover_url);

    // Dados do usuário, na ordem certa (filhos antes dos pais — o modo
    // remoto não conta com FK cascade).
    await db.run(
      `DELETE FROM sessions WHERE user_id = ?
        OR book_id IN (SELECT id FROM books WHERE user_id = ?)`,
      id,
      id
    );
    await db.run(
      `DELETE FROM book_collections
        WHERE book_id IN (SELECT id FROM books WHERE user_id = ?)
           OR collection_id IN (SELECT id FROM collections WHERE user_id = ?)`,
      id,
      id
    );
    await db.run('DELETE FROM books WHERE user_id = ?', id);
    await db.run('DELETE FROM collections WHERE user_id = ?', id);
    await db.run('DELETE FROM settings WHERE user_id = ?', id);
    await db.run('DELETE FROM users WHERE id = ?', id);

    res.json({ ok: true });
  })
);

export default router;