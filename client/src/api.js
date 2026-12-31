// No dev e no exe, o frontend e a API vivem na mesma origem (caminhos relativos).
// Na versão hospedada (front no Vercel, API no Render) o build define
// VITE_API_BASE e tudo precisa do prefixo.
const BASE = (import.meta.env.VITE_API_BASE || '').replace(/\/+$/, '');

// Prefixa caminhos do servidor (ex.: "/covers/x.jpg") quando o front está
// em outra origem.
export const assetUrl = (path) => (path ? BASE + path : path);

// ------------------------------------------------------------- sessão ---
// Token JWT do login (só na versão hospedada). Fica no localStorage pra
// sobreviver ao refresh; no exe/offline o login nem existe (sem token).
const TOKEN_KEY = 'estante-token';
let token = '';
try {
  token = localStorage.getItem(TOKEN_KEY) || '';
} catch {
  /* storage indisponível — segue sem token */
}

export function getToken() {
  return token;
}

export function setToken(next) {
  token = next || '';
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage indisponível */
  }
}

// Disparado quando a API rejeita a sessão (401 em rota autenticada) —
// o AuthContext escuta e volta pra tela de login.
export const UNAUTHORIZED_EVENT = 'estante:unauthorized';

async function request(url, options) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(BASE + url, {
    ...options,
    headers: { ...headers, ...(options?.headers ?? {}) },
  });
  const data = await res.json().catch(() => ({}));
  // 401 fora das rotas de auth = sessão expirada/inválida (login/register/
  // me lançam o erro pro próprio formulário tratar).
  if (res.status === 401 && !url.startsWith('/api/auth/')) {
    setToken('');
    window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
  }
  if (!res.ok) throw new Error(data.error || 'Algo deu errado. Tente novamente.');
  return data;
}

export const api = {
  listBooks: () => request('/api/books'),
  getBook: (id) => request(`/api/books/${id}`),
  createBook: (body) => request('/api/books', { method: 'POST', body: JSON.stringify(body) }),
  updateBook: (id, body) =>
    request(`/api/books/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteBook: (id) => request(`/api/books/${id}`, { method: 'DELETE' }),
  setProgress: (id, current_page) =>
    request(`/api/books/${id}/progress`, { method: 'POST', body: JSON.stringify({ current_page }) }),
  uploadCover: (id, image) =>
    request(`/api/books/${id}/cover`, { method: 'POST', body: JSON.stringify({ image }) }),
  reorder: (ids) => request('/api/books/reorder', { method: 'POST', body: JSON.stringify({ ids }) }),
  stats: () => request('/api/stats'),
  seed: () => request('/api/seed', { method: 'POST' }),

  yearStats: () => request('/api/stats/year'),
  setAnnualGoal: (goal) =>
    request('/api/stats/year/goal', { method: 'PUT', body: JSON.stringify({ goal }) }),

  listCollections: () => request('/api/collections'),
  createCollection: (body) => request('/api/collections', { method: 'POST', body: JSON.stringify(body) }),
  getCollection: (id) => request(`/api/collections/${id}`),
  updateCollection: (id, body) =>
    request(`/api/collections/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteCollection: (id) => request(`/api/collections/${id}`, { method: 'DELETE' }),
  addBookToCollection: (collectionId, bookId) =>
    request(`/api/collections/${collectionId}/books/${bookId}`, { method: 'POST' }),
  removeBookFromCollection: (collectionId, bookId) =>
    request(`/api/collections/${collectionId}/books/${bookId}`, { method: 'DELETE' }),

  getProfile: () => request('/api/profile'),
  updateProfile: (body) => request('/api/profile', { method: 'PATCH', body: JSON.stringify(body) }),

  getNetwork: () => request('/api/network'),
  allowFirewall: () => request('/api/network/allow', { method: 'POST' }),

  // ---------------------------------------------------------------- auth
  authConfig: () => request('/api/auth/config'),
  register: (body) => request('/api/auth/register', { method: 'POST', body: JSON.stringify(body) }),
  login: (body) => request('/api/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  me: () => request('/api/auth/me'),

  // --------------------------------------------------------------- admin
  adminUsers: () => request('/api/admin/users'),
  adminResetPassword: (id, password) =>
    request(`/api/admin/users/${id}`, { method: 'PATCH', body: JSON.stringify({ password }) }),
  adminDeleteUser: (id) => request(`/api/admin/users/${id}`, { method: 'DELETE' }),
};