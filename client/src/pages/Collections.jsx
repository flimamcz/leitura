import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import Sheet from '../components/Sheet.jsx';
import { useToast } from '../components/Toast.jsx';
import { IconPlus, IconFolder, IconChevronRight } from '../icons.jsx';
import { COLLECTION_COLORS } from '../collectionColors.js';

export default function Collections() {
  const toast = useToast();
  const [collections, setCollections] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [name, setName] = useState('');
  const [color, setColor] = useState('green');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function load() {
    try {
      setCollections(await api.listCollections());
    } catch (err) {
      toast(err.message, 'error');
      setCollections([]);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!name.trim()) {
      setError('Dê um nome para a coleção.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const created = await api.createCollection({ name: name.trim(), color });
      toast(`Coleção “${created.name}” criada.`, 'success');
      setFormOpen(false);
      setName('');
      setColor('green');
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  if (!collections) return <div className="loading">Carregando coleções…</div>;

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Coleções</h1>
          <p className="muted head-sub">
            {collections.length === 0
              ? 'Organize sua leitura em grupos'
              : `${collections.length} ${collections.length === 1 ? 'coleção' : 'coleções'}`}
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setFormOpen(true)}>
          <IconPlus size={17} /> Nova
        </button>
      </header>

      {collections.length === 0 ? (
        <div className="card empty">
          <div className="empty-icon">
            <IconFolder size={26} />
          </div>
          <h2>Nenhuma coleção ainda</h2>
          <p className="muted">
            Crie grupos temáticos — "Favoritos", "Para debater", "Maratona de terror" — e coloque
            livros deles.
          </p>
          <div className="empty-actions">
            <button type="button" className="btn btn-primary" onClick={() => setFormOpen(true)}>
              <IconPlus size={17} /> Criar coleção
            </button>
          </div>
        </div>
      ) : (
        <ul className="queue-list">
          {collections.map((c) => (
            <li key={c.id}>
              <Link to={`/colecoes/${c.id}`} className="card queue-item">
                <span className={`coll-tile coll-tile--${c.color}`}>
                  <IconFolder size={17} />
                </span>
                <span className="queue-info">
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
      )}

      <Sheet open={formOpen} onClose={() => setFormOpen(false)} title="Nova coleção">
        <form className="book-form" onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="coll-name">Nome da coleção</label>
            <input
              id="coll-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Favoritos"
              maxLength={60}
              autoFocus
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
            {saving ? 'Criando…' : 'Criar coleção'}
          </button>
        </form>
      </Sheet>
    </>
  );
}