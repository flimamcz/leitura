// Autenticação da versão hospedada (modo remote/Turso — ou ESTANTE_AUTH=1).
//
// O exe continua sem login: authEnabled é falso no modo local e todo mundo
// é o usuário 1 (LOCAL_UID) — o middleware só injeta o uid e segue.
//
// Segurança em camadas (tudo com crypto do Node — zero dependências novas,
// o bundle do exe não muda):
// - senha: scrypt com salt aleatório (nunca em texto puro, comparação em
//   tempo constante);
// - token: JWT HS256 (header.payload.signature) assinado com segredo guardado
//   na tabela settings (user_id 0 = sistema) — sobrevive ao restart do
//   container no Render; expiração em 30 dias;
// - brute force: limitador por IP nas rotas de login/cadastro (falhas
//   seguidas travam por alguns minutos — ver `rateLimit`);
// - IDOR: toda query de dados filtra por user_id (req.uid injetado aqui);
//   recurso de outro usuário responde 404, como se não existisse.
import crypto from 'node:crypto';
import { db, remote } from './db.js';

export const LOCAL_UID = 1;
export const authEnabled = remote || process.env.ESTANTE_AUTH === '1';

const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 dias

// -------------------------------------------------------------- senhas ---

export function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64);
  return `${salt.toString('hex')}:${hash.toString('hex')}`;
}

export function verifyPassword(password, stored) {
  try {
    const [saltHex, hashHex] = String(stored).split(':');
    const salt = Buffer.from(saltHex, 'hex');
    const expected = Buffer.from(hashHex, 'hex');
    if (!salt.length || !expected.length) return false;
    const actual = crypto.scryptSync(password, salt, expected.length);
    return crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

// ------------------------------------------------------- tokens (JWT) ---

async function getSecret() {
  const row = await db.get("SELECT value FROM settings WHERE user_id = 0 AND key = 'auth_secret'");
  if (row?.value) return row.value;
  const secret = crypto.randomBytes(32).toString('hex');
  await db.run(
    `INSERT INTO settings (user_id, key, value) VALUES (0, 'auth_secret', ?)
     ON CONFLICT(user_id, key) DO NOTHING`,
    secret
  );
  return secret;
}

const b64url = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');

export async function signToken(uid, username, role) {
  const secret = await getSecret();
  const header = b64url({ alg: 'HS256', typ: 'JWT' });
  const payload = b64url({
    sub: uid,
    un: username,
    role,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor((Date.now() + TOKEN_TTL_MS) / 1000),
  });
  const sig = crypto.createHmac('sha256', secret).update(`${header}.${payload}`).digest('base64url');
  return `${header}.${payload}.${sig}`;
}

// Retorna { uid, username, role } ou null (token inválido/expirado/adulterado).
export async function verifyToken(token) {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, payload, sig] = parts;

  let hdr;
  try {
    hdr = JSON.parse(Buffer.from(header, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (hdr?.alg !== 'HS256' || hdr?.typ !== 'JWT') return null;

  const secret = await getSecret();
  const expected = crypto.createHmac('sha256', secret).update(`${header}.${payload}`).digest();
  const given = Buffer.from(sig, 'base64url');
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return null;

  let data;
  try {
    data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (!data || typeof data.sub !== 'number' || typeof data.exp !== 'number') return null;
  if (data.exp * 1000 < Date.now()) return null;
  return {
    uid: data.sub,
    username: typeof data.un === 'string' ? data.un : null,
    role: data.role === 'admin' ? 'admin' : 'user',
  };
}

// --------------------------------------------------- freio brute force ---
// Contador por chave (IP etc.) em memória. Conta só FALHAS: sucesso zera a
// chave (`rateReset`). Janela deslizante simples pelo resetAt.

const buckets = new Map();

// true = bloqueado. retryAfterMs ≈ tempo até a janela abrir de novo.
export function rateLimit(key, max, windowMs) {
  const now = Date.now();
  let entry = buckets.get(key);
  if (!entry || entry.resetAt <= now) {
    entry = { count: 0, resetAt: now + windowMs };
    buckets.set(key, entry);
  }
  entry.count++;
  if (entry.count > max) {
    return { blocked: true, retryAfterMs: entry.resetAt - now };
  }
  return { blocked: false, retryAfterMs: 0 };
}

export function rateReset(key) {
  buckets.delete(key);
}

// -------------------------------------------------- super admin (boot) ---
// Credenciais via ambiente (Render → Environment):
//   ESTANTE_ADMIN_USER, ESTANTE_ADMIN_PASSWORD, [ESTANTE_ADMIN_EMAIL]
// A cada subida: se o usuário do admin não existe, cria (role 'admin');
// se existe, atualiza a senha — o ambiente é a fonte da verdade (permite
// recuperar o acesso trocando a senha no painel do Render).
export async function bootstrapAdmin() {
  if (!authEnabled) return null;
  const username = String(process.env.ESTANTE_ADMIN_USER ?? '').trim();
  const password = String(process.env.ESTANTE_ADMIN_PASSWORD ?? '');
  if (!username || !password) return null;

  const usernameOk = /^[A-Za-z0-9_.]{5,30}$/.test(username);
  const passwordOk =
    password.length >= 8 && password.length <= 200 && /[A-Za-z]/.test(password) && /\d/.test(password);
  if (!usernameOk || !passwordOk) {
    console.error(
      '⚠️  ESTANTE_ADMIN_USER/PASSWORD inválidos (usuário 5-30 chars [A-Za-z0-9_.], senha ≥ 8 com letras e números) — admin não criado.'
    );
    return null;
  }

  const email =
    String(process.env.ESTANTE_ADMIN_EMAIL ?? '')
      .trim()
      .toLowerCase() || `${username.toLowerCase()}@admin.local`;

  // Mesma regra do cadastro: maiúsculas/minúsculas não criam conta nova.
  const existing = await db.get('SELECT id FROM users WHERE LOWER(username) = LOWER(?)', username);
  if (existing) {
    await db.run('UPDATE users SET password_hash = ?, role = ? WHERE id = ?', hashPassword(password), 'admin', existing.id);
    console.log(`👑 Super admin "${username}" sincronizado (senha do ambiente).`);
    return Number(existing.id);
  }

  // e-mail do admin já em uso por outro usuário? gera um alternativo.
  const emailTaken = await db.get('SELECT id FROM users WHERE email = ?', email);
  const finalEmail = emailTaken ? `${username.toLowerCase()}+admin@admin.local` : email;

  const info = await db.run(
    'INSERT INTO users (username, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)',
    username,
    finalEmail,
    hashPassword(password),
    'admin',
    new Date().toISOString()
  );
  console.log(`👑 Super admin "${username}" criado (${finalEmail}).`);
  return Number(info.lastInsertRowid);
}

// ---------------------------------------------------------- middleware ---
// No modo hospedado exige Bearer token válido; no exe/local injeta o
// usuário 1. A rota /covers fica fora (nomes levam hash do conteúdo —
// inchar guessable — e <img> não envia header de autorização).
export const requireAuth = (req, res, next) => {
  if (!authEnabled) {
    req.uid = LOCAL_UID;
    req.username = null;
    req.role = 'user';
    return next();
  }
  const header = req.get('authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  verifyToken(token)
    .then((data) => {
      if (!data) {
        res.status(401).json({ error: 'Sessão inválida ou expirada. Entre de novo.' });
        return;
      }
      req.uid = data.uid;
      req.username = data.username;
      req.role = data.role;
      next();
    })
    .catch(next);
};