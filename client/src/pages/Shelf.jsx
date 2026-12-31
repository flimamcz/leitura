import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import BookCover from '../components/BookCover.jsx';
import { ProgressBar } from '../components/ProgressBar.jsx';
import ProgressSheet from '../components/ProgressSheet.jsx';
import Sheet from '../components/Sheet.jsx';
import BookForm from '../components/BookForm.jsx';
import { useToast } from '../components/Toast.jsx';
import {
  IconPlus,
  IconChevronRight,
  IconBookOpen,
  IconCheck,
  IconList,
  IconFolder,
} from '../icons.jsx';
import { fmtNum, pct } from '../utils.js';

// "Minha estante" — hub da coleção: leitura atual, números, coleções e fila.
export default function Shelf() {
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [books, setBooks] = useState(null);
  const [stats, setStats] = useState(null);
  const [collections, setCollections] = useState([]);
  const [addOpen, setAddOpen] = useState(false);
  const [progressBook, setProgressBook] = useState(null);

  async function load() {
    try {
      const [b, s, c] = await Promise.all([api.listBooks(), api.stats(), api.listCollections()]);
      setBooks(b);
      setStats(s);
      setCollections(c);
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

  if (!books) return <div className="loading">Carregando sua estante…</div>;

  const reading = books.filter((b) => b.status === 'reading');
  const queue = books.filter((b) => b.status === 'want_to_read');

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Minha estante</h1>
          <p className="muted head-sub">
            {books.length === 0
              ? 'Nenhum livro ainda'
              : `${books.length} ${books.length === 1 ? 'livro' : 'livros'} · ${collections.length} ${collections.length === 1 ? 'coleção' : 'coleções'}`}
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setAddOpen(true)}>
          <IconPlus size={17} /> Adicionar
        </button>
      </header>

      {books.length === 0 ? (
        <div className="card empty">
          <div className="empty-icon">
            <IconBookOpen size={26} />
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
          <section className="section">
            <div className="section-head">
              <h2>Lendo agora</h2>
              <Link to="/lendo" className="link-quiet">
                ver todos <IconChevronRight size={14} />
              </Link>
            </div>
            {reading.length === 0 ? (
              <div className="card empty empty--slim">
                <p className="muted">
                  Nada em andamento.{' '}
                  {queue.length > 0 ? (
                    <Link to="/lista" className="link-quiet">
                      Escolha o próximo da fila <IconChevronRight size={14} />
                    </Link>
                  ) : (
                    'Adicione um livro para começar.'
                  )}
                </p>
              </div>
            ) : (
              reading.map((b) => (
                <article key={b.id} className="card continue-card">
                  <Link to={`/livro/${b.id}`} aria-label={b.title}>
                    <BookCover book={b} size="md" />
                  </Link>
                  <div className="continue-info">
                    <Link to={`/livro/${b.id}`} className="continue-title">
                      {b.title}
                    </Link>
                    {b.author ? <p className="muted continue-author">{b.author}</p> : null}
                    <ProgressBar value={b.current_page} max={b.total_pages} />
                    <div className="continue-meta">
                      <span>
                        página {fmtNum.format(b.current_page)} de {fmtNum.format(b.total_pages)}
                      </span>
                      <strong>{pct(b.current_page, b.total_pages)}%</strong>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary continue-btn"
                    onClick={() => setProgressBook(b)}
                  >
                    Continuar
                  </button>
                </article>
              ))
            )}
          </section>

          <section className="section">
            <div className="mini-grid">
              <Link to="/livros" className="card mini-card mini-link">
                <span className="mini-icon tone-green">
                  <IconCheck size={16} />
                </span>
                <div className="mini-text">
                  <strong>{stats ? stats.totals.finished : '—'}</strong>
                  <span>lidos</span>
                </div>
              </Link>
              <Link to="/lista" className="card mini-card mini-link">
                <span className="mini-icon tone-blue">
                  <IconList size={16} />
                </span>
                <div className="mini-text">
                  <strong>{queue.length}</strong>
                  <span>na fila de leitura</span>
                </div>
              </Link>
              <Link to="/colecoes" className="card mini-card mini-link">
                <span className="mini-icon tone-accent">
                  <IconFolder size={16} />
                </span>
                <div className="mini-text">
                  <strong>{collections.length}</strong>
                  <span>
                    {collections.length === 1 ? 'coleção' : 'coleções'}
                  </span>
                </div>
              </Link>
            </div>
          </section>

          {collections.length > 0 ? (
            <section className="section">
              <div className="section-head">
                <h2>Coleções</h2>
                <Link to="/colecoes" className="link-quiet">
                  ver todas <IconChevronRight size={14} />
                </Link>
              </div>
              <ul className="coll-grid">
                {collections.slice(0, 4).map((c) => (
                  <li key={c.id}>
                    <Link to={`/colecoes/${c.id}`} className="card coll-card">
                      <span className={`coll-tile coll-tile--${c.color}`}>
                        <IconFolder size={18} />
                      </span>
                      <span className="coll-info">
                        <strong>{c.name}</strong>
                        <span className="muted">
                          {c.book_count} {c.book_count === 1 ? 'livro' : 'livros'}
                        </span>
                      </span>
                      <IconChevronRight size={16} className="muted" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {queue.length > 0 ? (
            <section className="section">
              <div className="section-head">
                <h2>Minha lista</h2>
                <Link to="/lista" className="link-quiet">
                  gerenciar fila <IconChevronRight size={14} />
                </Link>
              </div>
              <ul className="queue-list">
                {queue.slice(0, 3).map((b, i) => (
                  <li key={b.id}>
                    <Link to={`/livro/${b.id}`} className="card queue-item">
                      <span className="queue-pos">{i + 1}</span>
                      <span className="queue-info">
                        <strong>{b.title}</strong>
                        <span className="muted">
                          {b.author ? `${b.author} · ` : ''}
                          {fmtNum.format(b.total_pages)} páginas
                        </span>
                      </span>
                      <IconChevronRight size={16} className="muted" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      )}

      <Sheet open={addOpen} onClose={() => setAddOpen(false)} title="Novo livro">
        <BookForm submitLabel="Adicionar à estante" onSubmit={handleAdd} />
      </Sheet>

      <ProgressSheet
        book={progressBook}
        open={!!progressBook}
        onClose={() => setProgressBook(null)}
        onSaved={() => load()}
      />
    </>
  );
}