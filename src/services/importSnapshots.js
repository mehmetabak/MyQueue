const dedupeById = (items) => {
  const byId = new Map();
  for (const item of items) {
    if (!item?.id) continue;
    const existing = byId.get(item.id);
    if (existing?.status === 'watched' && item.status === 'planned') continue;
    byId.set(item.id, item);
  }
  return [...byId.values()];
};

export const replaceImportSnapshot = (current, incoming, isReplacedBySnapshot) => {
  const retained = current.filter((item) => !isReplacedBySnapshot(item));
  return dedupeById([...retained, ...incoming]);
};

export const replaceIMDbSnapshot = (current, incoming, mode) => {
  if (mode !== 'watchlist' && mode !== 'ratings') {
    throw new Error('Choose a supported IMDb CSV export type.');
  }
  const replacedStatus = mode === 'ratings' ? 'watched' : 'planned';
  return replaceImportSnapshot(
    current,
    incoming,
    (item) => item.source === 'imdb' && item.status === replacedStatus
  );
};

export const replaceGoodreadsSnapshot = (current, incoming) =>
  replaceImportSnapshot(current, incoming, (item) => item.source === 'goodreads');
