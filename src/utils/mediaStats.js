const COMPLETED_STATUSES = new Set(['watched', 'read']);

export function getMediaStats(items, now = new Date()) {
  const safeItems = Array.isArray(items) ? items : [];
  const completed = safeItems.filter((item) => COMPLETED_STATUSES.has(item?.status));
  const byType = { movie: 0, series: 0, book: 0 };

  for (const item of safeItems) {
    if (Object.hasOwn(byType, item?.type)) byType[item.type]++;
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
    months
  };
}
