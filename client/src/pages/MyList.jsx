import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useToast } from '../components/Toast.jsx';
import { IconArrowUp, IconArrowDown, IconChevronRight, IconList } from '../icons.jsx';
import { fmtNum } from '../utils.js';

// "Minha lista" — a fila de leitura (quero ler), com reordenação.
export default function MyList() {
  const toast = useToast();
  const [books, setBooks] = useState(null);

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

  const queue = useMemo(
    () => (books ?? []).filter((b) => b.status === 'want_to_read'),
    [books]
  );

  async function move(id, dir) {
    const ids = queue.map((b) => b.id);
    const i = ids.indexOf(id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    try {
      await api.reorder(ids);
      await load();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  if (!books) return <div className="loading">Carregando sua lista…</div>;

  const totalPages = queue.reduce((acc, b) => acc + b.total_pages, 0);

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Minha lista</h1>
          <p className="muted head-sub">
            {queue.length === 0
              ? 'Fila de leitura vazia'
              : `${queue.length} ${queue.length === 1 ? 'livro' : 'livros'} · ${fmtNum.format(totalPages)} páginas para ler`}
          </p>
        </div>
      </header>

      {queue.length === 0 ? (
        <div className="card empty">
          <div className="empty-icon">
            <IconList size={26} />
          </div>
          <h2>Nada na fila</h2>
          <p className="muted">
            Adicione livros à situação "Quero ler" e monte sua fila de leitura.
          </p>
          <div className="empty-actions">
            <Link to="/livros" className="btn btn-primary">
              Ver todos os livros
            </Link>
          </div>
        </div>
      ) : (
        <ul className="queue-list">
          {queue.map((b, i) => (
            <li key={b.id} className="card queue-item queue-item--row">
              <span className="queue-pos">{i + 1}</span>
              <Link to={`/livro/${b.id}`} className="queue-info">
                <strong>{b.title}</strong>
                <span className="muted">
                  {b.author ? `${b.author} · ` : ''}
                  {fmtNum.format(b.total_pages)} páginas
                </span>
              </Link>
              <span className="queue-actions">
                <button
                  type="button"
                  className="btn-icon btn-icon-sm"
                  disabled={i === 0}
                  onClick={() => move(b.id, -1)}
                  aria-label={`Mover ${b.title} para cima`}
                >
                  <IconArrowUp size={15} />
                </button>
                <button
                  type="button"
                  className="btn-icon btn-icon-sm"
                  disabled={i === queue.length - 1}
                  onClick={() => move(b.id, 1)}
                  aria-label={`Mover ${b.title} para baixo`}
                >
                  <IconArrowDown size={15} />
                </button>
              </span>
              <Link to={`/livro/${b.id}`} className="muted" aria-label={`Abrir ${b.title}`}>
                <IconChevronRight size={16} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}