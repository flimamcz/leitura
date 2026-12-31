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

async function getSetting(key) {
  const row = await db.get('SELECT value FROM settings WHERE key = ?', key);
  return row === undefined ? DEFAULTS[key] : row.value;
}

async function setSetting(key, value) {
  await db.run(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    key,
    value
  );
}

async function readProfile() {
  return {
    name: await getSetting('profile_name'),
    avatar: await getSetting('profile_avatar'),
    appName: await getSetting('app_name'),
    showQuote: (await getSetting('show_quote')) === '1',
    quoteCategory: await getSetting('quote_category'),
    palette: await getSetting('palette'),
  };
}

// GET /api/profile — perfil + configurações (nome, foto, nome do app, citação)
router.get(
  '/',
  ah(async (_req, res) => {
    res.json(await readProfile());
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
      await setSetting('profile_name', name);
    }

    if (b.avatar !== undefined) {
      const avatar = String(b.avatar ?? '');
      if (avatar !== '' && !/^data:image\/[a-z0-9.+-]+;base64,/i.test(avatar)) {
        return res.status(400).json({ error: 'A foto de perfil precisa ser uma imagem.' });
      }
      if (avatar.length > 2 * 1024 * 1024) {
        return res.status(400).json({ error: 'A foto de perfil é muito grande.' });
      }
      await setSetting('profile_avatar', avatar);
    }

    if (b.appName !== undefined) {
      const appName = String(b.appName).trim() || 'Estante';
      if (appName.length > 40) {
        return res.status(400).json({ error: 'O nome do app pode ter no máximo 40 caracteres.' });
      }
      await setSetting('app_name', appName);
    }

    if (b.showQuote !== undefined) {
      await setSetting('show_quote', b.showQuote ? '1' : '0');
    }

    if (b.quoteCategory !== undefined) {
      const cat = String(b.quoteCategory);
      if (!CATEGORIES.includes(cat)) {
        return res.status(400).json({ error: 'Categoria de citação inválida.' });
      }
      await setSetting('quote_category', cat);
    }

    if (b.palette !== undefined) {
      const pal = String(b.palette);
      if (!PALETTES.includes(pal)) {
        return res.status(400).json({ error: 'Paleta de cores inválida.' });
      }
      await setSetting('palette', pal);
    }

    res.json(await readProfile());
  })
);

export default router;