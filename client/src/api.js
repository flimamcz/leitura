async function request(url, options) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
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
  createCollection: (body) =>
    request('/api/collections', { method: 'POST', body: JSON.stringify(body) }),
  getCollection: (id) => request(`/api/collections/${id}`),
  updateCollection: (id, body) =>
    request(`/api/collections/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteCollection: (id) => request(`/api/collections/${id}`, { method: 'DELETE' }),
  addBookToCollection: (collectionId, bookId) =>
    request(`/api/collections/${collectionId}/books/${bookId}`, { method: 'POST' }),
  removeBookFromCollection: (collectionId, bookId) =>
    request(`/api/collections/${collectionId}/books/${bookId}`, { method: 'DELETE' }),

  getProfile: () => request('/api/profile'),
  updateProfile: (body) =>
    request('/api/profile', { method: 'PATCH', body: JSON.stringify(body) }),

  getNetwork: () => request('/api/network'),
  allowFirewall: () => request('/api/network/allow', { method: 'POST' }),
};