import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import BookCover from '../components/BookCover.jsx';
import { ProgressBar } from '../components/ProgressBar.jsx';
import ProgressSheet from '../components/ProgressSheet.jsx';
import { useToast } from '../components/Toast.jsx';
import { IconChevronRight } from '../icons.jsx';
import { fmtNum, pct } from '../utils.js';

export default function ReadingNow() {
  const toast = useToast();
  const [books, setBooks] = useState(null);
  const [progressBook, setProgressBook] = useState(null);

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

  if (!books) return <div className="loading">Carregando…</div>;

  const reading = books.filter((b) => b.status === 'reading');

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Lendo agora</h1>
          <p className="muted head-sub">
            {reading.length === 0
              ? 'Nenhum livro em andamento'
              : `${reading.length} ${reading.length === 1 ? 'livro em andamento' : 'livros em andamento'}`}
          </p>
        </div>
      </header>

      {reading.length === 0 ? (
        <div className="card empty empty--slim">
          <p className="muted">
            Você não está lendo nada agora.{' '}
            <Link to="/lista" className="link-quiet">
              Escolher um livro da fila <IconChevronRight size={14} />
            </Link>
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

      <ProgressSheet
        book={progressBook}
        open={!!progressBook}
        onClose={() => setProgressBook(null)}
        onSaved={() => load()}
      />
    </>
  );
}