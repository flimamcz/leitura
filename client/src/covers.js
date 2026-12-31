// Paleta de capas — tons suaves e charmosos (rosé, lavanda, sálvia…).
export const COVERS = [
  { from: '#D8A3AD', to: '#B07286', name: 'Rosé' },
  { from: '#D9BC93', to: '#B3906A', name: 'Areia' },
  { from: '#B3A6C9', to: '#8577A3', name: 'Lavanda' },
  { from: '#A9BFA8', to: '#7D998A', name: 'Sálvia' },
  { from: '#DDA793', to: '#B57A67', name: 'Pêssego' },
  { from: '#A9B7CC', to: '#7E90AC', name: 'Névoa' },
];

export function coverPalette(index, seedStr) {
  if (Number.isInteger(index) && index >= 0 && index < COVERS.length) return COVERS[index];
  let h = 0;
  for (const ch of String(seedStr)) h = (h * 31 + ch.codePointAt(0)) % 997;
  return COVERS[h % COVERS.length];
}