import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import BookCard from '../components/BookCard.jsx';
import Sheet from '../components/Sheet.jsx';
import { useToast } from '../components/Toast.jsx';
import {
  IconChevronLeft,
  IconPencil,
  IconTrash,
  IconPlus,
  IconFolder,
  IconCheck,
} from '../icons.jsx';
import { COLLECTION_COLORS } from '../collectionColors.js';

export default function CollectionDetail() {
  const { id } = useParams();
  const toast = useToast();
  const navigate = useNavigate();
  const [collection, setCollection] = useState(null);
  const [allBooks, setAllBooks] = useState([]);
  const [editOpen, setEditOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [name, setName] = useState('');
  const [color, setColor] = useState('green');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function load() {
    try {
      const [col, books] = await Promise.all([api.getCollection(id), api.listBooks()]);
      setCollection(col);
      setAllBooks(books);
    } catch (err) {
      toast(err.message, 'error');
      navigate('/colecoes');
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    if (collection) {
      setName(collection.name);
      setColor(collection.color);
    }
  }, [collection]);

  async function handleEdit(e) {
    e.preventDefault();
    if (!name.trim()) {
      setError('O nome não pode ficar vazio.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const updated = await api.updateCollection(id, { name: name.trim(), color });
      setCollection((c) => ({ ...c, ...updated }));
      setEditOpen(false);
      toast('Coleção atualizada.', 'success');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!window.confirm(`Excluir a coleção “${collection.name}”? Os livros continuam na estante.`)) {
      return;
    }
    try {
      await api.deleteCollection(id);
      toast('Coleção excluída.', 'success');
      navigate('/colecoes');
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  async function toggleBook(book, inCollection) {
    try {
      if (inCollection) {
        await api.removeBookFromCollection(id, book.id);
      } else {
        await api.addBookToCollection(id, book.id);
      }
      await load();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  if (!collection) return <div className="loading">Carregando coleção…</div>;

  const inIds = new Set(collection.books.map((b) => b.id));

  return (
    <>
      <Link to="/colecoes" className="back-link">
        <IconChevronLeft size={16} /> Coleções
      </Link>

      <header className="page-head">
        <div className="coll-head">
          <span className={`coll-tile coll-tile--lg coll-tile--${collection.color}`}>
            <IconFolder size={22} />
          </span>
          <div>
            <h1>{collection.name}</h1>
            <p className="muted head-sub">
              {collection.book_count} {collection.book_count === 1 ? 'livro' : 'livros'}
            </p>
          </div>
        </div>
        <div className="head-actions">
          <button
            type="button"
            className="btn-icon"
            onClick={() => setEditOpen(true)}
            aria-label="Editar coleção"
          >
            <IconPencil size={17} />
          </button>
          <button
            type="button"
            className="btn-icon btn-icon-danger"
            onClick={handleDelete}
            aria-label="Excluir coleção"
          >
            <IconTrash size={17} />
          </button>
        </div>
      </header>

      {collection.books.length === 0 ? (
        <div className="card empty">
          <div className="empty-icon">
            <IconFolder size={26} />
          </div>
          <h2>Coleção vazia</h2>
          <p className="muted">Adicione livros da sua estante para preenchê-la.</p>
          <div className="empty-actions">
            <button type="button" className="btn btn-primary" onClick={() => setAddOpen(true)}>
              <IconPlus size={17} /> Adicionar livros
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="page-actions">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAddOpen(true)}>
              <IconPlus size={15} /> Adicionar livros
            </button>
          </div>
          <ul className="book-grid">
            {collection.books.map((b, i) => (
              <BookCard
                key={b.id}
                book={b}
                index={i}
                footer={
                  <div className="card-footer-actions">
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => toggleBook(b, true)}
                    >
                      Remover da coleção
                    </button>
                  </div>
                }
              />
            ))}
          </ul>
        </>
      )}

      <Sheet open={editOpen} onClose={() => setEditOpen(false)} title="Editar coleção">
        <form className="book-form" onSubmit={handleEdit}>
          <div className="field">
            <label htmlFor="coll-edit-name">Nome</label>
            <input
              id="coll-edit-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={60}
            />
          </div>
          <div className="field">
            <span className="field-label">Cor</span>
            <div className="swatches" role="radiogroup" aria-label="Cor da coleção">
              {COLLECTION_COLORS.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  role="radio"
                  aria-checked={color === c.key}
                  aria-label={c.label}
                  title={c.label}
                  className={`swatch swatch--coll swatch--${c.key}${color === c.key ? ' selected' : ''}`}
                  onClick={() => setColor(c.key)}
                />
              ))}
            </div>
          </div>
          {error ? (
            <p className="form-error" role="alert">
              {error}
            </p>
          ) : null}
          <button type="submit" className="btn btn-primary btn-block" disabled={saving}>
            {saving ? 'Salvando…' : 'Salvar'}
          </button>
        </form>
      </Sheet>

      <Sheet open={addOpen} onClose={() => setAddOpen(false)} title="Livros da estante">
        <ul className="picker-list">
          {allBooks.map((b) => {
            const inside = inIds.has(b.id);
            return (
              <li key={b.id}>
                <button
                  type="button"
                  className={`picker-item${inside ? ' picked' : ''}`}
                  onClick={() => toggleBook(b, inside)}
                >
                  <span className="picker-check" aria-hidden="true">
                    {inside ? <IconCheck size={14} /> : null}
                  </span>
                  <span className="picker-info">
                    <strong>{b.title}</strong>
                    <span className="muted">
                      {b.author ? `${b.author} · ` : ''}
                      {b.total_pages} páginas
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </Sheet>
    </>
  );
}