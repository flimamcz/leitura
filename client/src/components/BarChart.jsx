// Gráfico de barras simples em SVG, responsivo via viewBox.
export default function BarChart({ data, valueSuffix = '' }) {
  const W = 560;
  const H = 190;
  const PAD = { l: 6, r: 6, t: 16, b: 26 };
  const innerH = H - PAD.t - PAD.b;
  const max = Math.max(1, ...data.map((d) => d.value));
  const slot = (W - PAD.l - PAD.r) / data.length;
  const barW = Math.min(26, slot * 0.62);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label="Gráfico de barras">
      {[0.33, 0.66, 1].map((t) => (
        <line
          key={t}
          x1={PAD.l}
          x2={W - PAD.r}
          y1={PAD.t + innerH * (1 - t)}
          y2={PAD.t + innerH * (1 - t)}
          className="chart-grid"
        />
      ))}

      {data.map((d, i) => {
        const h = Math.max(0, (innerH * d.value) / max);
        const x = PAD.l + i * slot + (slot - barW) / 2;
        const y = PAD.t + innerH - h;
        return (
          <g key={i}>
            <rect
              x={x}
              y={PAD.t + innerH - 2.5}
              width={barW}
              height={2.5}
              rx={1.25}
              className="chart-baseline"
            />
            {d.value > 0 ? (
              <rect
                x={x}
                y={y}
                width={barW}
                height={h}
                rx={Math.min(5, barW / 2)}
                className={d.emphasis ? 'chart-bar chart-bar--strong' : 'chart-bar'}
              >
                <title>{`${d.label}: ${d.value}${valueSuffix}`}</title>
              </rect>
            ) : null}
            <text x={x + barW / 2} y={H - 8} textAnchor="middle" className="chart-label">
              {d.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}