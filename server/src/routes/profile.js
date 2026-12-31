import { Router } from 'express';
import { db } from '../db.js';
import { ah } from '../async-handler.js';

const router = Router();

// Categorias de citação — precisa casar com QUOTE_CATEGORIES em client/src/quotes.js
const CATEGORIES = ['all', 'leitura', 'motivacional', 'emotivas', 'sabedoria'];

// Paletas de cores — precisa casar com as opções em client/src/pages/Profile.jsx
const PALETTES = ['rose', 'neutra', 'salvia'];

// Valores padrão quando a chave ainda não foi definida no banco.
const DEFAULTS = {
  profile_name: '',
  profile_avatar: '',
  app_name: 'Estante',
  show_quote: '1',
  quote_category: 'all',
  palette: 'rose',
};

// Configurações são por usuário (user_id) — cada conta tem o próprio
// perfil, paleta e citação.
async function getSetting(uid, key) {
  const row = await db.get('SELECT value FROM settings WHERE user_id = ? AND key = ?', uid, key);
  return row === undefined ? DEFAULTS[key] : row.value;
}

async function setSetting(uid, key, value) {
  await db.run(
    `INSERT INTO settings (user_id, key, value) VALUES (?, ?, ?)
     ON CONFLICT(user_id, key) DO UPDATE SET value = excluded.value`,
    uid,
    key,
    value
  );
}

async function readProfile(uid) {
  return {
    name: await getSetting(uid, 'profile_name'),
    avatar: await getSetting(uid, 'profile_avatar'),
    appName: await getSetting(uid, 'app_name'),
    showQuote: (await getSetting(uid, 'show_quote')) === '1',
    quoteCategory: await getSetting(uid, 'quote_category'),
    palette: await getSetting(uid, 'palette'),
  };
}

// GET /api/profile — perfil + configurações (nome, foto, nome do app, citação)
router.get(
  '/',
  ah(async (req, res) => {
    res.json(await readProfile(req.uid));
  })
);

// PATCH /api/profile — atualiza apenas os campos enviados
router.patch(
  '/',
  ah(async (req, res) => {
    const b = req.body || {};

    if (b.name !== undefined) {
      const name = String(b.name).trim();
      if (name.length > 60) {
        return res.status(400).json({ error: 'O nome pode ter no máximo 60 caracteres.' });
      }
      await setSetting(req.uid, 'profile_name', name);
    }

    if (b.avatar !== undefined) {
      const avatar = String(b.avatar ?? '');
      if (avatar !== '' && !/^data:image\/[a-z0-9.+-]+;base64,/i.test(avatar)) {
        return res.status(400).json({ error: 'A foto de perfil precisa ser uma imagem.' });
      }
      if (avatar.length > 2 * 1024 * 1024) {
        return res.status(400).json({ error: 'A foto de perfil é muito grande.' });
      }
      await setSetting(req.uid, 'profile_avatar', avatar);
    }

    if (b.appName !== undefined) {
      const appName = String(b.appName).trim() || 'Estante';
      if (appName.length > 40) {
        return res.status(400).json({ error: 'O nome do app pode ter no máximo 40 caracteres.' });
      }
      await setSetting(req.uid, 'app_name', appName);
    }

    if (b.showQuote !== undefined) {
      await setSetting(req.uid, 'show_quote', b.showQuote ? '1' : '0');
    }

    if (b.quoteCategory !== undefined) {
      const cat = String(b.quoteCategory);
      if (!CATEGORIES.includes(cat)) {
        return res.status(400).json({ error: 'Categoria de citação inválida.' });
      }
      await setSetting(req.uid, 'quote_category', cat);
    }

    if (b.palette !== undefined) {
      const pal = String(b.palette);
      if (!PALETTES.includes(pal)) {
        return res.status(400).json({ error: 'Paleta de cores inválida.' });
      }
      await setSetting(req.uid, 'palette', pal);
    }

    res.json(await readProfile(req.uid));
  })
);

export default router;