import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import BookCover from './BookCover.jsx';
import { ProgressBar } from './ProgressBar.jsx';
import Rating from './Rating.jsx';
import { IconStar } from '../icons.jsx';
import { fmtNum, pct, formatDate, STATUS_META } from '../utils.js';

// Card de livro da grade (capa grande + status + progresso).
// `footer` aceita ações extras (reordenar fila, remover de coleção…).
// `index` dá o escalonamento da entrada (stagger) na grade.
export default function BookCard({ book, footer, index = 0 }) {
  const reduce = useReducedMotion();
  const meta = STATUS_META[book.status];

  return (
    <motion.li
      className="book-card"
      initial={reduce ? false : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.32,
        delay: reduce ? 0 : Math.min(index * 0.045, 0.4),
        ease: 'easeOut',
      }}
    >
      <Link to={`/livro/${book.id}`} className="card-link">
        <span className="card-cover">
          <BookCover book={book} size="card" />
          <span className={`pill pill--${meta.tone} card-pill`}>{meta.label}</span>
          {book.favorite ? (
            <span className="card-fav" title="Favorito">
              <IconStar filled size={14} />
            </span>
          ) : null}
        </span>
        <span className="card-body">
          <span className="card-title">{book.title}</span>
          <span className="card-author muted">{book.author || 'Autor desconhecido'}</span>
          {book.rating ? (
            <Rating value={book.rating} size={12} className="card-rating" />
          ) : null}
          {book.status === 'reading' ? (
            <>
              <ProgressBar value={book.current_page} max={book.total_pages} />
              <span className="card-progress muted">
                p. {fmtNum.format(book.current_page)} de {fmtNum.format(book.total_pages)} ·{' '}
                {pct(book.current_page, book.total_pages)}%
              </span>
            </>
          ) : book.status === 'finished' ? (
            <span className="card-progress muted">
              Lido{book.finished_at ? ` · ${formatDate(book.finished_at)}` : ''}
            </span>
          ) : (
            <span className="card-progress muted">{fmtNum.format(book.total_pages)} páginas</span>
          )}
        </span>
      </Link>
      {footer ?? null}
    </motion.li>
  );
}