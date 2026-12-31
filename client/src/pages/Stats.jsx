import { useEffect, useState } from 'react';
import { api } from '../api.js';
import StatCard from '../components/StatCard.jsx';
import BarChart from '../components/BarChart.jsx';
import { useToast } from '../components/Toast.jsx';
import { IconCheck, IconBookOpen, IconLayers, IconFlame } from '../icons.jsx';
import { fmtNum, monthLabel, todayStr } from '../utils.js';

export default function Stats() {
  const toast = useToast();
  const [stats, setStats] = useState(null);

  useEffect(() => {
    api
      .stats()
      .then(setStats)
      .catch((err) => toast(err.message, 'error'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!stats) return <div className="loading">Calculando suas estatísticas…</div>;

  const dailyData = stats.last14Days.map((d) => ({
    label: d.day.slice(8),
    value: d.pages,
    emphasis: d.day === todayStr(),
  }));

  const monthlyData = stats.monthlyFinished.map((m) => ({
    label: monthLabel(m.month),
    value: m.count,
  }));

  const total14 = stats.last14Days.reduce((acc, d) => acc + d.pages, 0);

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Estatísticas</h1>
          <p className="muted head-sub">Sua leitura em números</p>
        </div>
      </header>

      <div className="stat-grid">
        <StatCard
          label="Livros concluídos"
          value={fmtNum.format(stats.totals.finished)}
          sub={`${stats.totals.total} na estante`}
          icon={IconCheck}
          tone="green"
        />
        <StatCard
          label="Páginas lidas"
          value={fmtNum.format(stats.pages.read)}
          sub={`+${fmtNum.format(stats.pages.thisWeek)} nesta semana`}
          icon={IconBookOpen}
          tone="blue"
        />
        <StatCard
          label="Em andamento"
          value={stats.totals.reading}
          sub={`${stats.totals.want_to_read} na fila de leitura`}
          icon={IconLayers}
          tone="accent"
        />
        <StatCard
          label="Sequência"
          value={`${stats.streak} ${stats.streak === 1 ? 'dia' : 'dias'}`}
          sub="lendo dias seguidos"
          icon={IconFlame}
          tone="accent"
        />
      </div>

      <section className="section card chart-card">
        <div className="section-head">
          <h2>Páginas por dia</h2>
          <span className="muted section-side">últimos 14 dias</span>
        </div>
        <BarChart data={dailyData} valueSuffix=" páginas" />
        <p className="chart-foot muted">{fmtNum.format(total14)} páginas no período</p>
      </section>

      <section className="section card chart-card">
        <div className="section-head">
          <h2>Livros concluídos</h2>
          <span className="muted section-side">últimos 6 meses</span>
        </div>
        <BarChart data={monthlyData} valueSuffix=" livros" />
      </section>

      <section className="section card">
        <h2>Destaques</h2>
        <ul className="highlight-list">
          <li>
            <span>Média de páginas por livro concluído</span>
            <strong>{fmtNum.format(stats.highlights.avgPagesFinished)}</strong>
          </li>
          <li>
            <span>Livro mais longo da estante</span>
            <strong>
              {stats.highlights.longest
                ? `${stats.highlights.longest.title} · ${fmtNum.format(stats.highlights.longest.total_pages)} págs`
                : '—'}
            </strong>
          </li>
          <li>
            <span>Páginas hoje</span>
            <strong>{fmtNum.format(stats.pages.today)}</strong>
          </li>
          <li>
            <span>Dias com leitura nos últimos 30</span>
            <strong>{stats.highlights.activeDays30}</strong>
          </li>
        </ul>
      </section>
    </>
  );
}