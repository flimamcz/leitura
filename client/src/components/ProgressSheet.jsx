import { useEffect, useState } from 'react';
import Sheet from './Sheet.jsx';
import { api } from '../api.js';
import { useToast } from './Toast.jsx';
import { clamp, fmtNum, pct } from '../utils.js';

export default function ProgressSheet({ book, open, onClose, onSaved }) {
  const toast = useToast();
  const [value, setValue] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open && book) setValue(book.current_page);
  }, [open, book]);

  if (!book) return null;

  const total = book.total_pages;
  const p = pct(value, total);
  const remaining = Math.max(0, total - value);

  function bump(delta) {
    setValue((v) => clamp(v + delta, 0, total));
  }

  async function save() {
    setSaving(true);
    try {
      const updated = await api.setProgress(book.id, value);
      if (updated.status === 'finished' && book.status !== 'finished') {
        toast(`🎉 Parabéns! Você concluiu “${updated.title}”.`, 'success');
      } else {
        toast('Progresso atualizado.', 'success');
      }
      onSaved?.(updated);
      onClose();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={`Progresso · ${book.title}`}
      footer={
        <div className="sheet-footer-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className="btn btn-primary" onClick={save} disabled={saving}>
            {saving ? 'Salvando…' : 'Salvar progresso'}
          </button>
        </div>
      }
    >
      <div className="progress-editor">
        <div className="progress-editor-display">
          <span className="progress-editor-page">
            pág. <strong>{fmtNum.format(value)}</strong>
          </span>
          <span className="muted">de {fmtNum.format(total)}</span>
        </div>

        <input
          type="range"
          className="range"
          min="0"
          max={total}
          value={value}
          onChange={(e) => setValue(Number(e.target.value))}
          aria-label="Página atual"
        />

        <div className="progress-editor-row">
          <input
            type="number"
            className="input-number"
            min="0"
            max={total}
            value={value}
            onChange={(e) => setValue(clamp(Number(e.target.value) || 0, 0, total))}
            aria-label="Número da página"
          />
          <div className="quick-buttons">
            {[5, 10, 25].map((n) => (
              <button key={n} type="button" className="btn btn-soft btn-sm" onClick={() => bump(n)}>
                +{n}
              </button>
            ))}
          </div>
        </div>

        <p className="progress-editor-hint">
          {p}% concluído{remaining > 0 ? ` · faltam ${fmtNum.format(remaining)} páginas` : ' · livro completo!'}
        </p>
      </div>
    </Sheet>
  );
}