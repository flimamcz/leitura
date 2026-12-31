import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { api } from '../api.js';
import BookCard from '../components/BookCard.jsx';
import Sheet from '../components/Sheet.jsx';
import BookForm from '../components/BookForm.jsx';
import { useToast } from '../components/Toast.jsx';
import { IconPlus, IconSearch, IconLibrary } from '../icons.jsx';

const FILTERS = [
  { value: 'all', label: 'Todos' },
  { value: 'reading', label: 'Lendo' },
  { value: 'want_to_read', label: 'Quero ler' },
  { value: 'finished', label: 'Lidos' },
];

export default function AllBooks() {
  const toast = useToast();
  const location = useLocation();
  const [books, setBooks] = useState(null);
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [addOpen, setAddOpen] = useState(false);

  async function load() {
    try {
      setBooks(await api.listBooks());
    } catch (err) {
      toast(err.message, 'error');
      setBooks([]);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (location.state?.openAdd) setAddOpen(true);
  }, [location.state]);

  const visible = useMemo(() => {
    if (!books) return [];
    const q = query.trim().toLowerCase();
    return books.filter(
      (b) =>
        (filter === 'all' || b.status === filter) &&
        (!q || b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q))
    );
  }, [books, filter, query]);

  const counts = useMemo(() => {
    const c = { all: books?.length ?? 0, reading: 0, want_to_read: 0, finished: 0 };
    for (const b of books ?? []) c[b.status] += 1;
    return c;
  }, [books]);

  async function handleAdd(values, image) {
    const created = await api.createBook(values);
    if (image !== undefined) await api.uploadCover(created.id, image);
    toast(`“${created.title}” foi para a estante.`, 'success');
    setAddOpen(false);
    await load();
  }

  async function loadSamples() {
    try {
      await api.seed();
      toast('Exemplos carregados. Explore à vontade!', 'success');
      await load();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  if (!books) return <div className="loading">Carregando livros…</div>;

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Todos os livros</h1>
          <p className="muted head-sub">
            {books.length === 0
              ? 'Nenhum livro ainda'
              : `${books.length} ${books.length === 1 ? 'livro' : 'livros'} na sua coleção`}
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setAddOpen(true)}>
          <IconPlus size={17} /> Adicionar
        </button>
      </header>

      {books.length === 0 ? (
        <div className="card empty">
          <div className="empty-icon">
            <IconLibrary size={26} />
          </div>
          <h2>Sua estante está vazia</h2>
          <p className="muted">
            Adicione seu primeiro livro ou carregue alguns exemplos para conhecer o app.
          </p>
          <div className="empty-actions">
            <button type="button" className="btn btn-primary" onClick={() => setAddOpen(true)}>
              <IconPlus size={17} /> Adicionar livro
            </button>
            <button type="button" className="btn btn-ghost" onClick={loadSamples}>
              Carregar exemplos
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="search">
            <IconSearch size={17} />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por título ou autor…"
              aria-label="Buscar livros"
            />
          </div>

          <div className="chips" role="tablist" aria-label="Filtrar por situação">
            {FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                role="tab"
                aria-selected={filter === f.value}
                className={`chip${filter === f.value ? ' active' : ''}`}
                onClick={() => setFilter(f.value)}
              >
                {f.label}
                <span className="chip-count">{counts[f.value]}</span>
              </button>
            ))}
          </div>

          {visible.length === 0 ? (
            <div className="card empty empty--slim">
              <p className="muted">Nenhum livro encontrado com esse filtro.</p>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setFilter('all');
                  setQuery('');
                }}
              >
                Limpar filtros
              </button>
            </div>
          ) : (
            <ul className="book-grid">
              {visible.map((b, i) => (
                <BookCard key={b.id} book={b} index={i} />
              ))}
            </ul>
          )}
        </>
      )}

      <Sheet open={addOpen} onClose={() => setAddOpen(false)} title="Novo livro">
        <BookForm submitLabel="Adicionar à estante" onSubmit={handleAdd} />
      </Sheet>
    </>
  );
}