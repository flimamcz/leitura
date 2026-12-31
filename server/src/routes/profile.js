import { Router } from 'express';
import { db } from '../db.js';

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

function getSetting(key) {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row === undefined ? DEFAULTS[key] : row.value;
}

function setSetting(key, value) {
  db.prepare(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`
  ).run(key, value);
}

function readProfile() {
  return {
    name: getSetting('profile_name'),
    avatar: getSetting('profile_avatar'),
    appName: getSetting('app_name'),
    showQuote: getSetting('show_quote') === '1',
    quoteCategory: getSetting('quote_category'),
    palette: getSetting('palette'),
  };
}

// GET /api/profile — perfil + configurações (nome, foto, nome do app, citação)
router.get('/', (_req, res) => {
  res.json(readProfile());
});

// PATCH /api/profile — atualiza apenas os campos enviados
router.patch('/', (req, res) => {
  const b = req.body || {};

  if (b.name !== undefined) {
    const name = String(b.name).trim();
    if (name.length > 60) {
      return res.status(400).json({ error: 'O nome pode ter no máximo 60 caracteres.' });
    }
    setSetting('profile_name', name);
  }

  if (b.avatar !== undefined) {
    const avatar = String(b.avatar ?? '');
    if (avatar !== '' && !/^data:image\/[a-z0-9.+-]+;base64,/i.test(avatar)) {
      return res.status(400).json({ error: 'A foto de perfil precisa ser uma imagem.' });
    }
    if (avatar.length > 2 * 1024 * 1024) {
      return res.status(400).json({ error: 'A foto de perfil é muito grande.' });
    }
    setSetting('profile_avatar', avatar);
  }

  if (b.appName !== undefined) {
    const appName = String(b.appName).trim() || 'Estante';
    if (appName.length > 40) {
      return res.status(400).json({ error: 'O nome do app pode ter no máximo 40 caracteres.' });
    }
    setSetting('app_name', appName);
  }

  if (b.showQuote !== undefined) {
    setSetting('show_quote', b.showQuote ? '1' : '0');
  }

  if (b.quoteCategory !== undefined) {
    const cat = String(b.quoteCategory);
    if (!CATEGORIES.includes(cat)) {
      return res.status(400).json({ error: 'Categoria de citação inválida.' });
    }
    setSetting('quote_category', cat);
  }

  if (b.palette !== undefined) {
    const pal = String(b.palette);
    if (!PALETTES.includes(pal)) {
      return res.status(400).json({ error: 'Paleta de cores inválida.' });
    }
    setSetting('palette', pal);
  }

  res.json(readProfile());
});

export default router;
