import { useRef, useState } from 'react';
import { COVERS } from '../covers.js';
import { compressImage } from '../image.js';
import { IconImage } from '../icons.jsx';
import { assetUrl } from '../api.js';
import { todayStr } from '../utils.js';
import Rating from './Rating.jsx';

const STATUS_OPTIONS = [
  { value: 'want_to_read', label: 'Quero ler' },
  { value: 'reading', label: 'Lendo agora' },
  { value: 'finished', label: 'Já li' },
];

export default function BookForm({ initial = null, submitLabel = 'Salvar', onSubmit }) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [author, setAuthor] = useState(initial?.author ?? '');
  const [pages, setPages] = useState(initial?.total_pages != null ? String(initial.total_pages) : '');
  const [status, setStatus] = useState(initial?.status ?? 'want_to_read');
  const [cover, setCover] = useState(initial?.cover ?? -1);
  const [rating, setRating] = useState(initial?.rating ?? null);
  const [notes, setNotes] = useState(initial?.notes ?? '');
  // Data de conclusão (ao marcar "Já li"): pré-preenchida com o dia já
  // registrado do livro ou com hoje; o usuário pode escolher outro dia.
  const [finishedDate, setFinishedDate] = useState(() =>
    initial?.finished_at ? String(initial.finished_at).slice(0, 10) : todayStr()
  );
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // imagem de capa: preview (data URL, URL prefixada ou null) + flag de alteração
  const [coverPreview, setCoverPreview] = useState(
    initial?.cover_url ? assetUrl(initial.cover_url) : null
  );
  const [coverDirty, setCoverDirty] = useState(false);
  const fileRef = useRef(null);

  async function handleFile(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    try {
      const dataUrl = await compressImage(file);
      setCoverPreview(dataUrl);
      setCoverDirty(true);
    } catch (err) {
      setError(err.message);
    }
  }

  function removeCover() {
    setCoverPreview(null);
    setCoverDirty(true);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (!title.trim()) {
      setError('Informe o título do livro.');
      return;
    }
    const pagesNum = Number(pages);
    if (!Number.isInteger(pagesNum) || pagesNum < 1 || pagesNum > 20000) {
      setError('Informe um número de páginas válido (1 a 20000).');
      return;
    }

    setSaving(true);
    try {
      const image = coverDirty ? coverPreview : undefined;
      await onSubmit(
        {
          title: title.trim(),
          author: author.trim(),
          total_pages: pagesNum,
          status,
          cover,
          rating,
          // Só manda a data quando o livro está como lido e há dia escolhido.
          ...(status === 'finished' && finishedDate ? { finished_at: finishedDate } : {}),
          notes: notes.trim(),
        },
        image
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="book-form" onSubmit={handleSubmit}>
      <div className="field">
        <label htmlFor="bf-title">Título</label>
        <input
          id="bf-title"
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Ex.: O Nome do Vento"
          autoFocus
        />
      </div>

      <div className="field">
        <label htmlFor="bf-author">Autor(a)</label>
        <input
          id="bf-author"
          type="text"
          value={author}
          onChange={(e) => setAuthor(e.target.value)}
          placeholder="Ex.: Patrick Rothfuss"
        />
      </div>

      <div className="field">
        <label htmlFor="bf-pages">Número de páginas</label>
        <input
          id="bf-pages"
          type="number"
          inputMode="numeric"
          min="1"
          max="20000"
          value={pages}
          onChange={(e) => setPages(e.target.value)}
          placeholder="Ex.: 656"
        />
      </div>

      <div className="field">
        <span className="field-label">
          Sua nota {rating ? `(${rating} de 5)` : '(opcional)'}
        </span>
        <Rating value={rating} onChange={setRating} size={26} />
        <small className="muted rating-hint">
          Toque numa estrela para marcar; toque de novo na mesma para limpar.
        </small>
      </div>

      <div className="field">
        <span className="field-label">Capa</span>
        {coverPreview ? (
          <div className="cover-upload-preview">
            <img src={coverPreview} alt="Prévia da capa" />
            <div className="cover-upload-actions">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => fileRef.current?.click()}>
                Trocar
              </button>
              <button type="button" className="btn btn-danger-ghost btn-sm" onClick={removeCover}>
                Remover
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            className="cover-upload-btn"
            onClick={() => fileRef.current?.click()}
          >
            <IconImage size={22} />
            <span>Enviar foto da capa</span>
            <small className="muted">JPG, PNG ou WebP</small>
          </button>
        )}
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          onChange={handleFile}
          aria-label="Enviar foto da capa"
        />
      </div>

      <div className="field">
        <span className="field-label">Cor da capa (sem foto)</span>
        <div className="swatches" role="radiogroup" aria-label="Cor da capa">
          <button
            type="button"
            role="radio"
            aria-checked={cover === -1}
            aria-label="Cor automática"
            title="Automática"
            className={`swatch swatch--auto${cover === -1 ? ' selected' : ''}`}
            onClick={() => setCover(-1)}
          />
          {COVERS.map((c, i) => (
            <button
              key={c.name}
              type="button"
              role="radio"
              aria-checked={cover === i}
              aria-label={c.name}
              title={c.name}
              className={`swatch${cover === i ? ' selected' : ''}`}
              style={{ background: `linear-gradient(135deg, ${c.from}, ${c.to})` }}
              onClick={() => setCover(i)}
            />
          ))}
        </div>
      </div>

      <div className="field">
        <label htmlFor="bf-notes">Notas (opcional)</label>
        <textarea
          id="bf-notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Impressões, citações, por que você quer ler…"
          rows={3}
        />
      </div>

      <div className="field">
        <span className="field-label">Situação</span>
        <div className="segmented" role="radiogroup" aria-label="Situação do livro">
          {STATUS_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={status === opt.value}
              className={`segmented-btn${status === opt.value ? ' active' : ''}`}
              onClick={() => setStatus(opt.value)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {status === 'finished' ? (
        <div className="field">
          <label htmlFor="bf-finished">Quando você terminou?</label>
          <input
            id="bf-finished"
            type="date"
            value={finishedDate}
            max={todayStr()}
            onChange={(e) => setFinishedDate(e.target.value)}
          />
          <small className="muted field-hint">
            Escolha o dia em que concluiu o livro — as estatísticas contam a partir dele.
          </small>
        </div>
      ) : null}

      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}

      <button type="submit" className="btn btn-primary btn-block" disabled={saving}>
        {saving ? 'Salvando…' : submitLabel}
      </button>
    </form>
  );
}