export default function StatCard({ label, value, sub, icon: Icon, tone = 'green' }) {
  return (
    <div className="card stat-card">
      <div className={`stat-icon stat-icon--${tone}`}>
        {Icon ? <Icon size={18} /> : null}
      </div>
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
      {sub ? <div className="stat-sub">{sub}</div> : null}
    </div>
  );
}