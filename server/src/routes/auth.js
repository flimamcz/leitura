import { Router } from 'express';
import { db } from '../db.js';
import {
  authEnabled,
  hashPassword,
  verifyPassword,
  signToken,
  requireAuth,
  rateLimit,
  rateReset,
} from '../auth.js';
import { nowStr } from '../dates.js';
import { ah } from '../async-handler.js';

const router = Router();

// Usuário: 5 a 30 caracteres (letras, números, ponto ou underline). A
// comparação (duplicidade e login) ignora maiúsculas/minúsculas — "Filipe"
// e "filipe" são a MESMA conta (evita personificação com usuário curto).
// E-mail: formato básico, único. Senha: mínimo 8, com letras E números.
const USERNAME_RE = /^[A-Za-z0-9_.]{5,30}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Anti brute force: só conta FALHA de login; o teto é por IP.
const LOGIN_MAX_FAILS = 10;
const LOGIN_WINDOW_MS = 10 * 60 * 1000; // 10 minutos
// Cadastro: tentativas (válidas ou não) por IP, pra não virar spam.
const REGISTER_MAX = 10;
const REGISTER_WINDOW_MS = 60 * 60 * 1000; // 1 hora

const clientIp = (req) => req.ip || req.socket?.remoteAddress || 'desconhecido';
const minutes = (ms) => Math.max(1, Math.ceil(ms / 60000));

const publicUser = (u) => ({
  id: Number(u.id),
  username: u.username,
  email: u.email,
  role: u.role === 'admin' ? 'admin' : 'user',
});

// POST /api/auth/register
router.post(
  '/register',
  ah(async (req, res) => {
    if (!authEnabled) {
      return res.status(400).json({ error: 'Esta versão não usa conta — é o app offline.' });
    }

    const ipKey = `register:${clientIp(req)}`;
    const reg = rateLimit(ipKey, REGISTER_MAX, REGISTER_WINDOW_MS);
    if (reg.blocked) {
      return res
        .status(429)
        .json({ error: `Muitos cadastros vindo deste endereço. Tente em ~${minutes(reg.retryAfterMs)} min.` });
    }

    const b = req.body ?? {};
    const username = String(b.username ?? '').trim();
    const email = String(b.email ?? '').trim().toLowerCase();
    const password = String(b.password ?? '');

    if (!USERNAME_RE.test(username)) {
      return res.status(400).json({
        error: 'O usuário precisa ter de 5 a 30 caracteres (letras, números, ponto ou _).',
      });
    }
    if (!EMAIL_RE.test(email) || email.length > 120) {
      return res.status(400).json({ error: 'Informe um e-mail válido.' });
    }
    if (password.length < 8 || password.length > 200) {
      return res.status(400).json({ error: 'A senha precisa ter pelo menos 8 caracteres.' });
    }
    // Reforço: senha só com letras (ou só números) é fácil de chutar.
    if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      return res
        .status(400)
        .json({ error: 'A senha precisa conter letras e números (mínimo 8 caracteres).' });
    }

    const dup = await db.get(
      'SELECT id FROM users WHERE LOWER(username) = LOWER(?) OR email = ?',
      username,
      email
    );
    if (dup) {
      return res.status(409).json({ error: 'Já existe uma conta com esse usuário ou e-mail.' });
    }

    const info = await db.run(
      'INSERT INTO users (username, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)',
      username,
      email,
      hashPassword(password),
      'user',
      nowStr()
    );
    const uid = Number(info.lastInsertRowid);

    // A primeira conta adota os dados que existiam antes do login
    // (livros/coleções/config sem dono — ex.: estante migrada do exe).
    const countRow = await db.get('SELECT COUNT(*) AS c FROM users');
    if (countRow.c === 1) {
      for (const table of ['books', 'sessions', 'collections', 'settings']) {
        await db.run(`UPDATE ${table} SET user_id = ? WHERE user_id IS NULL`, uid);
      }
    }

    const token = await signToken(uid, username, 'user');
    res.status(201).json({ token, user: publicUser({ id: uid, username, email, role: 'user' }) });
  })
);

// POST /api/auth/login — o campo "username" também aceita e-mail.
router.post(
  '/login',
  ah(async (req, res) => {
    if (!authEnabled) {
      return res.status(400).json({ error: 'Esta versão não usa login — é o app offline.' });
    }

    const ip = clientIp(req);
    const ipKey = `login:${ip}`;
    const gate = rateLimit(ipKey, LOGIN_MAX_FAILS, LOGIN_WINDOW_MS);
    if (gate.blocked) {
      return res.status(429).json({
        error: `Muitas tentativas erradas. Aguarde ~${minutes(gate.retryAfterMs)} min e tente de novo.`,
      });
    }

    const ident = String(req.body?.username ?? '').trim();
    const password = String(req.body?.password ?? '');
    if (!ident || !password) {
      return res.status(400).json({ error: 'Informe usuário e senha.' });
    }

    const u = await db.get(
      'SELECT * FROM users WHERE LOWER(username) = LOWER(?) OR email = ?',
      ident,
      ident.toLowerCase()
    );
    if (!u || !verifyPassword(password, u.password_hash)) {
      // mensagem genérica de propósito: não revela se o usuário existe
      return res.status(401).json({ error: 'Usuário ou senha incorretos.' });
    }

    rateReset(ipKey); // sucesso zera o contador de falhas do IP
    const role = u.role === 'admin' ? 'admin' : 'user';
    const token = await signToken(u.id, u.username, role);
    res.json({ token, user: publicUser(u) });
  })
);

// GET /api/auth/me — exige token válido (quem chama é o front logado).
router.get(
  '/me',
  requireAuth,
  ah(async (req, res) => {
    const u = await db.get('SELECT id, username, email, role FROM users WHERE id = ?', req.uid);
    if (!u) return res.status(401).json({ error: 'Conta não encontrada.' });
    res.json({ user: publicUser(u) });
  })
);

// GET /api/auth/config — pública: o front usa pra saber se mostra o login.
router.get('/config', (_req, res) => {
  res.json({ authEnabled });
});

export default router;