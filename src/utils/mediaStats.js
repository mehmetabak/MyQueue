const COMPLETED_STATUSES = new Set(['watched', 'read']);

export function getMediaStats(items, now = new Date()) {
  const safeItems = Array.isArray(items) ? items : [];
  const completed = safeItems.filter((item) => COMPLETED_STATUSES.has(item?.status));
  const byType = { movie: 0, series: 0, book: 0 };
  const byGenre = new Map();
  let timeSpentMinutes = 0;

  for (const item of safeItems) {
    if (Object.hasOwn(byType, item?.type)) byType[item.type]++;
    const genre = typeof item?.genre === 'string' ? item.genre.trim() : '';
    if (genre) byGenre.set(genre, (byGenre.get(genre) || 0) + 1);
    if (
      COMPLETED_STATUSES.has(item?.status) &&
      Number.isSafeInteger(item?.timeSpentMinutes) &&
      item.timeSpentMinutes > 0
    ) {
      timeSpentMinutes += item.timeSpentMinutes;
    }
  }

  const months = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - 5 + index, 1);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    return {
      key,
      date,
      count: completed.filter((item) => (
        typeof item.date === 'string' && item.date.startsWith(key)
      )).length
    };
  });

  return {
    total: safeItems.length,
    completed: completed.length,
    planned: safeItems.length - completed.length,
    byType,
    byGenre: [...byGenre.entries()]
      .map(([genre, count]) => ({ genre, count }))
      .sort((a, b) => b.count - a.count || a.genre.localeCompare(b.genre)),
    timeSpentMinutes,
    months
  };
}
