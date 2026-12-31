import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import BookCover from '../components/BookCover.jsx';
import ProgressBar, { StatusPill } from '../components/ProgressBar.jsx';
import ProgressSheet from '../components/ProgressSheet.jsx';
import Sheet from '../components/Sheet.jsx';
import BookForm from '../components/BookForm.jsx';
import Rating from '../components/Rating.jsx';
import { useToast } from '../components/Toast.jsx';
import {
  IconChevronLeft,
  IconPencil,
  IconTrash,
  IconStar,
  IconCheck,
  IconBookOpen,
} from '../icons.jsx';
import { fmtNum, formatDate, pct } from '../utils.js';

export default function BookDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();

  const [book, setBook] = useState(null);
  const [notes, setNotes] = useState('');
  const [editOpen, setEditOpen] = useState(false);
  const [progressOpen, setProgressOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  async function load() {
    try {
      const b = await api.getBook(id);
      setBook(b);
      setNotes(b.notes);
    } catch (err) {
      toast(err.message, 'error');
      navigate('/estante');
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (!book) return <div className="loading">Carregando…</div>;

  const p = pct(book.current_page, book.total_pages);

  async function toggleFavorite() {
    try {
      const updated = await api.updateBook(book.id, { favorite: !book.favorite });
      setBook(updated);
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  async function saveNotes() {
    try {
      const updated = await api.updateBook(book.id, { notes });
      setBook(updated);
      toast('Notas salvas.', 'success');
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  async function reread() {
    try {
      const updated = await api.updateBook(book.id, { status: 'reading' });
      setBook(updated);
      toast('Modo relida ativado — boa leitura!', 'success');
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  async function handleEdit(values, image) {
    let updated = await api.updateBook(book.id, values);
    if (image !== undefined) updated = await api.uploadCover(book.id, image);
    setBook(updated);
    setNotes(updated.notes);
    setEditOpen(false);
    toast('Livro atualizado.', 'success');
  }

  async function handleDelete() {
    try {
      await api.deleteBook(book.id);
      toast(`“${book.title}” foi removido da estante.`);
      navigate('/estante');
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  return (
    <>
      <Link to="/estante" className="back-link">
        <IconChevronLeft size={16} /> Estante
      </Link>

      <div className="card detail-hero">
        <BookCover book={book} size="lg" />
        <div className="detail-info">
          <StatusPill status={book.status} />
          <h1>{book.title}</h1>
          <p className="muted">{book.author || 'Autor desconhecido'}</p>
          {book.rating ? (
            <span className="detail-rating">
              <Rating value={book.rating} size={16} />
              <span className="muted detail-rating-num">{book.rating} de 5</span>
            </span>
          ) : null}
          <button
            type="button"
            className={`btn-fav${book.favorite ? ' active' : ''}`}
            onClick={toggleFavorite}
            aria-label={book.favorite ? 'Remover dos favoritos' : 'Marcar como favorito'}
          >
            <IconStar filled={!!book.favorite} size={20} />
          </button>
        </div>
        <div className="detail-actions">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditOpen(true)}>
            <IconPencil size={14} /> Editar
          </button>
          <button
            type="button"
            className="btn btn-danger-ghost btn-sm"
            onClick={() => setDeleteOpen(true)}
          >
            <IconTrash size={14} /> Excluir
          </button>
        </div>
      </div>

      {book.status === 'finished' ? (
        <div className="card done-card">
          <span className="done-icon">
            <IconCheck size={20} />
          </span>
          <div>
            <strong>Livro concluído</strong>
            <p className="muted">
              Finalizado em {formatDate(book.finished_at)} · {fmtNum.format(book.total_pages)}{' '}
              páginas
            </p>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={reread}>
            Reler do início
          </button>
        </div>
      ) : (
        <div className="card progress-card">
          <div className="progress-card-head">
            <div className="progress-card-titles">
              <span className="progress-big">{p}%</span>
              <span className="muted">
                página {fmtNum.format(book.current_page)} de {fmtNum.format(book.total_pages)}
              </span>
            </div>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setProgressOpen(true)}
            >
              <IconBookOpen size={16} /> Atualizar progresso
            </button>
          </div>
          <ProgressBar value={book.current_page} max={book.total_pages} />
          {book.status === 'want_to_read' ? (
            <p className="muted progress-hint">
              Quando começar a ler, registre a página aqui — guardamos onde você parou.
            </p>
          ) : null}
        </div>
      )}

      <div className="card meta-card">
        <h2>Ficha do livro</h2>
        <dl className="meta-grid">
          <div>
            <dt>Páginas</dt>
            <dd>{fmtNum.format(book.total_pages)}</dd>
          </div>
          <div>
            <dt>Adicionado em</dt>
            <dd>{formatDate(book.created_at)}</dd>
          </div>
          <div>
            <dt>Minha nota</dt>
            <dd>
              {book.rating ? (
                <Rating value={book.rating} size={14} />
              ) : (
                '—'
              )}
            </dd>
          </div>
          <div>
            <dt>Iniciado em</dt>
            <dd>{formatDate(book.started_at)}</dd>
          </div>
          <div>
            <dt>Concluído em</dt>
            <dd>{formatDate(book.finished_at)}</dd>
          </div>
        </dl>
      </div>

      <div className="card notes-card">
        <h2>Notas</h2>
        <textarea
          className="notes-area"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={4}
          placeholder="Citações, impressões, lembretes sobre este livro…"
        />
        <button
          type="button"
          className="btn btn-soft btn-sm"
          disabled={notes.trim() === (book.notes ?? '').trim()}
          onClick={saveNotes}
        >
          Salvar notas
        </button>
      </div>

      <Sheet
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Editar livro"
      >
        <BookForm initial={book} submitLabel="Salvar alterações" onSubmit={handleEdit} />
      </Sheet>

      <ProgressSheet
        book={book}
        open={progressOpen}
        onClose={() => setProgressOpen(false)}
        onSaved={(updated) => {
          setBook(updated);
          setNotes(updated.notes);
        }}
      />

      <Sheet
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Excluir livro"
        footer={
          <div className="sheet-footer-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setDeleteOpen(false)}>
              Cancelar
            </button>
            <button type="button" className="btn btn-danger" onClick={handleDelete}>
              Excluir
            </button>
          </div>
        }
      >
        <p>
          Tem certeza de que deseja excluir <strong>“{book.title}”</strong>? O histórico de
          leitura dele também será removido. Essa ação não pode ser desfeita.
        </p>
      </Sheet>
    </>
  );
}