// Fundo ambiente — três "manchas" de luz que derivam bem devagar.
// Só CSS (transform + gradientes), sem JS: custo zero de script e GPU-friendly.
// A regra global de prefers-reduced-motion já as congela.
export default function Ambient() {
  return (
    <div className="ambient" aria-hidden="true">
      <span className="ambient-blob ambient-blob--rose" />
      <span className="ambient-blob ambient-blob--lav" />
      <span className="ambient-blob ambient-blob--gold" />
    </div>
  );
}