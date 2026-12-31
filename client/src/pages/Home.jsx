import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import BookCover from '../components/BookCover.jsx';
import ProgressBar from '../components/ProgressBar.jsx';
import ProgressSheet from '../components/ProgressSheet.jsx';
import { useToast } from '../components/Toast.jsx';
import {
  IconFlame,
  IconPlus,
  IconChevronRight,
  IconBookOpen,
  IconBookmark,
} from '../icons.jsx';
import { fmtNum, greeting, longDate, pct } from '../utils.js';
import { quoteOfDay } from '../quotes.js';
import { useProfile } from '../ProfileContext.jsx';

export default function Home() {
  const toast = useToast();
  const navigate = useNavigate();
  const { profile } = useProfile();
  const [books, setBooks] = useState(null);
  const [stats, setStats] = useState(null);
  const [progressBook, setProgressBook] = useState(null);
  const quote = quoteOfDay(new Date(), profile.quoteCategory);

  async function load() {
    try {
      const [b, s] = await Promise.all([api.listBooks(), api.stats()]);
      setBooks(b);
      setStats(s);
    } catch (err) {
      toast(err.message, 'error');
      setBooks([]);
      setStats(null);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
  const year = new Date().getFullYear();

  return (
    <>
      <header className="page-head">
        <div>
          <p className="eyebrow">{longDate()}</p>
          <h1>{profile.name ? `${greeting()}, ${profile.name}!` : `${greeting()}!`}</h1>
          {stats ? (
            <p className="muted head-sub">
              {reading.length > 0
                ? `${reading.length} ${reading.length === 1 ? 'livro em andamento' : 'livros em andamento'} · ${fmtNum.format(stats.pages.thisWeek)} páginas nesta semana`
                : `${fmtNum.format(stats.pages.thisWeek)} páginas nesta semana`}
            </p>
          ) : null}
        </div>
      </header>

      {profile.showQuote ? (
        <figure className="card quote-card">
          <blockquote className="quote-text">“{quote.text}”</blockquote>
          <figcaption className="quote-author">— {quote.author}</figcaption>
        </figure>
      ) : null}

      {books.length === 0 ? (
        <div className="card empty">
          <div className="empty-icon">
            <IconBookOpen size={26} />
          </div>
          <h2>Sua estante está vazia</h2>
          <p className="muted">
            Registre seus livros, acompanhe onde parou em cada um e veja sua leitura ganhar forma.
          </p>
          <div className="empty-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => navigate('/estante', { state: { openAdd: true } })}
            >
              <IconPlus size={17} /> Adicionar livro
            </button>
            <button type="button" className="btn btn-ghost" onClick={loadSamples}>
              Carregar exemplos
            </button>
          </div>
        </div>
      ) : (
        <>
          {reading.length > 0 ? (
            <section className="section">
              <div className="section-head">
                <h2>Continuar de onde parou</h2>
                <Link to="/estante" className="link-quiet">
                  ver estante <IconChevronRight size={14} />
                </Link>
              </div>
              {reading.map((b) => (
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
              ))}
            </section>
          ) : books.length > 0 ? (
            <section className="section">
              <div className="card empty empty--slim">
                <p className="muted">
                  Você não está lendo nada agora.{' '}
                  {queue.length > 0
                    ? 'Que tal escolher o próximo da fila?'
                    : 'Adicione um livro para começar.'}
                </p>
              </div>
            </section>
          ) : null}

          {stats ? (
            <section className="section">
              <div className="section-head">
                <h2>Sua leitura em números</h2>
                <Link to="/estatisticas" className="link-quiet">
                  estatísticas <IconChevronRight size={14} />
                </Link>
              </div>
              <div className="mini-grid">
                <div className="card mini-card">
                  <span className="mini-icon tone-accent">
                    <IconFlame size={16} />
                  </span>
                  <div className="mini-text">
                    <strong>
                      {stats.streak} {stats.streak === 1 ? 'dia' : 'dias'}
                    </strong>
                    <span>sequência de leitura</span>
                  </div>
                </div>
                <div className="card mini-card">
                  <span className="mini-icon tone-green">
                    <IconBookOpen size={16} />
                  </span>
                  <div className="mini-text">
                    <strong>{fmtNum.format(stats.pages.thisWeek)}</strong>
                    <span>páginas nesta semana</span>
                  </div>
                </div>
                <div className="card mini-card">
                  <span className="mini-icon tone-blue">
                    <IconBookmark size={16} />
                  </span>
                  <div className="mini-text">
                    <strong>{stats.highlights.finishedThisYear}</strong>
                    <span>concluídos em {year}</span>
                  </div>
                </div>
              </div>
            </section>
          ) : null}

          {queue.length > 0 ? (
            <section className="section">
              <div className="section-head">
                <h2>Da fila de leitura</h2>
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

      <ProgressSheet
        book={progressBook}
        open={!!progressBook}
        onClose={() => setProgressBook(null)}
        onSaved={() => load()}
      />
    </>
  );
}