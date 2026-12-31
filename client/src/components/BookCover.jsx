import { coverPalette } from '../covers.js';
import { assetUrl } from '../api.js';

export default function BookCover({ book, size = 'md' }) {
  if (book.cover_url) {
    return (
      <img
        className={`cover cover--${size} cover--img`}
        src={assetUrl(book.cover_url)}
        alt={`Capa de ${book.title}`}
        loading="lazy"
        decoding="async"
      />
    );
  }

  const pal = coverPalette(book.cover, `${book.title}${book.author ?? ''}`);
  return (
    <div
      className={`cover cover--${size}`}
      style={{ background: `linear-gradient(165deg, ${pal.from} 0%, ${pal.to} 100%)` }}
      aria-hidden="true"
    >
      <div className="cover-spine" />
      <div className="cover-gloss" />
    </div>
  );
}