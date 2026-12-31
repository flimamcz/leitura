export const fmtNum = new Intl.NumberFormat('pt-BR');

export function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(String(iso).replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-BR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function pct(current, total) {
  return total > 0 ? Math.round((current / total) * 100) : 0;
}

export function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

export function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Bom dia';
  if (h < 18) return 'Boa tarde';
  return 'Boa noite';
}

export function longDate(d = new Date()) {
  const s = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(d);
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function todayStr() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const MONTHS_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

export function monthLabel(key) {
  // key: "2026-07"
  const [y, m] = key.split('-').map(Number);
  return `${MONTHS_SHORT[m - 1]}${y !== new Date().getFullYear() ? `/${String(y).slice(2)}` : ''}`;
}

export const STATUS_META = {
  reading: { label: 'Lendo', tone: 'accent' },
  want_to_read: { label: 'Quero ler', tone: 'blue' },
  finished: { label: 'Lido', tone: 'green' },
};