import { useEffect, useState } from 'react';
import { api } from '../api.js';
import StatCard from '../components/StatCard.jsx';
import BarChart from '../components/BarChart.jsx';
import { ProgressBar } from '../components/ProgressBar.jsx';
import { useToast } from '../components/Toast.jsx';
import { IconCheck, IconBookOpen, IconPencil, IconTarget } from '../icons.jsx';
import { fmtNum, monthLabel, todayStr, pct } from '../utils.js';

export default function MyYear() {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [editing, setEditing] = useState(false);
  const [goalInput, setGoalInput] = useState('');
  const [saving, setSaving] = useState(false);

  async function load() {
    try {
      setData(await api.yearStats());
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function startEdit() {
    setGoalInput(data?.goal ? String(data.goal) : '');
    setEditing(true);
  }

  async function saveGoal(e) {
    e.preventDefault();
    const goal = Number(goalInput);
    if (!Number.isInteger(goal) || goal < 1 || goal > 1000) {
      toast('A meta precisa ser um número inteiro entre 1 e 1000.', 'error');
      return;
    }
    setSaving(true);
    try {
      await api.setAnnualGoal(goal);
      setEditing(false);
      await load();
      toast('Meta atualizada.', 'success');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  if (!data) return <div className="loading">Fechando as contas do ano…</div>;

  const { year, goal, finished, pagesRead, longest, monthly } = data;
  const remaining = Math.max(0, goal - finished);
  const currentMonth = todayStr().slice(0, 7);

  const monthlyData = monthly.map((m) => ({
    label: monthLabel(m.month).replace(`/${String(year).slice(2)}`, ''),
    value: m.count,
    emphasis: m.month === currentMonth,
  }));

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Meu ano</h1>
          <p className="muted head-sub">Sua leitura em {year}</p>
        </div>
      </header>

      <section className="section card goal-card">
        <div className="section-head">
          <h2>
            <IconTarget size={18} className="goal-icon" /> Meta de {year}
          </h2>
          {!editing ? (
            <button type="button" className="btn-icon" onClick={startEdit} aria-label="Editar meta">
              <IconPencil size={16} />
            </button>
          ) : null}
        </div>

        {editing ? (
          <form className="goal-edit" onSubmit={saveGoal}>
            <input
              type="number"
              inputMode="numeric"
              min="1"
              max="1000"
              value={goalInput}
              onChange={(e) => setGoalInput(e.target.value)}
              placeholder="Livros que quero ler em ano"
              aria-label="Meta anual de livros"
              autoFocus
            />
            <div className="goal-edit-actions">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(false)}>
                Cancelar
              </button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
                {saving ? 'Salvando…' : 'Salvar'}
              </button>
            </div>
          </form>
        ) : goal > 0 ? (
          <>
            <p className="goal-number">
              <strong>{finished}</strong> de {goal} {goal === 1 ? 'livro' : 'livros'}
            </p>
            <ProgressBar value={Math.min(finished, goal)} max={goal} />
            <p className="muted goal-foot">
              {pct(finished, goal)}% da meta
              {remaining > 0
                ? ` · faltam ${remaining} ${remaining === 1 ? 'livro' : 'livros'}`
                : ' · meta alcançada! 🎉'}
            </p>
          </>
        ) : (
          <div className="goal-empty">
            <p className="muted">Você ainda não definiu uma meta para este ano.</p>
            <button type="button" className="btn btn-primary btn-sm" onClick={startEdit}>
              Definir meta
            </button>
          </div>
        )}
      </section>

      <div className="stat-grid stat-grid--duo">
        <StatCard
          label="Concluídos no ano"
          value={finished}
          sub={goal > 0 ? `meta: ${goal}` : 'sem meta definida'}
          icon={IconCheck}
          tone="green"
        />
        <StatCard
          label="Páginas lidas no ano"
          value={fmtNum.format(pagesRead)}
          sub={`média de ${fmtNum.format(Math.round(pagesRead / (new Date().getMonth() + 1)))}/mês`}
          icon={IconBookOpen}
          tone="blue"
        />
      </div>

      <section className="section card chart-card">
        <div className="section-head">
          <h2>Livros concluídos</h2>
          <span className="muted section-side">mês a mês em {year}</span>
        </div>
        <BarChart data={monthlyData} valueSuffix=" livros" />
      </section>

      <section className="section card">
        <h2>Destaques do ano</h2>
        <ul className="highlight-list">
          <li>
            <span>Livro mais longo concluído em {year}</span>
            <strong>
              {longest
                ? `${longest.title} · ${fmtNum.format(longest.total_pages)} págs`
                : '—'}
            </strong>
          </li>
          <li>
            <span>Mês com mais leituras</span>
            <strong>
              {(() => {
                const best = monthly.reduce((a, m) => (m.count > a.count ? m : a), monthly[0]);
                return best?.count > 0 ? `${monthLabel(best.month)} · ${best.count}` : '—';
              })()}
            </strong>
          </li>
          <li>
            <span>Média de páginas por livro concluído</span>
            <strong>{finished > 0 ? fmtNum.format(Math.round(pagesRead / finished)) : '—'}</strong>
          </li>
        </ul>
      </section>
    </>
  );
}