import { useState } from 'react';
import { IconStar } from '../icons.jsx';

// Nota do livro: 5 estrelas (ícones do react-icons).
// - Com `onChange`: seletor — toque numa estrela marca a nota; toque de novo
//   na mesma estrela limpa (volta para "sem nota").
// - Sem `onChange`: só exibição (cards, detalhe do livro).
export default function Rating({ value = 0, onChange, size = 20, className = '' }) {
  const [hover, setHover] = useState(0);
  const shown = hover || value || 0;

  const stars = [1, 2, 3, 4, 5].map((n) => (
    <IconStar
      key={n}
      filled={shown >= n}
      size={size}
      className={n <= shown ? 'star-on' : 'star-off'}
    />
  ));

  if (!onChange) {
    return (
      <span className={`rating rating--static ${className}`.trim()} aria-label={`Nota ${value} de 5`}>
        {stars}
      </span>
    );
  }

  return (
    <span
      className={`rating ${className}`.trim()}
      role="radiogroup"
      aria-label="Nota do livro, de 1 a 5 estrelas"
      onMouseLeave={() => setHover(0)}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={n === 1 ? '1 estrela' : `${n} estrelas`}
          className={`rating-btn${shown >= n ? ' on' : ''}`}
          onMouseEnter={() => setHover(n)}
          onFocus={() => setHover(n)}
          onBlur={() => setHover(0)}
          onClick={() => onChange(value === n ? null : n)}
        >
          <IconStar
            filled={shown >= n}
            size={size}
            className={n <= shown ? 'star-on' : 'star-off'}
          />
        </button>
      ))}
    </span>
  );
}