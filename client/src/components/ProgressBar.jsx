import { STATUS_META } from '../utils.js';

export function ProgressBar({ value, max }) {
  const p = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div
      className="progress"
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-label="Progresso de leitura"
    >
      <div className="progress-fill" style={{ width: `${p}%` }} />
    </div>
  );
}

export function StatusPill({ status }) {
  const meta = STATUS_META[status] ?? { label: status, tone: 'blue' };
  return <span className={`pill pill--${meta.tone}`}>{meta.label}</span>;
}

export default ProgressBar;