const VALID_TYPES = new Set(['movie', 'series', 'book']);

export function createManualEntry({ title, type, status = 'planned', date = '' }) {
  const cleanTitle = typeof title === 'string' ? title.trim() : '';
  if (!cleanTitle || cleanTitle.length > 200) {
    throw new Error('Enter a title between 1 and 200 characters.');
  }
  if (!VALID_TYPES.has(type)) {
    throw new Error('Choose a supported media type.');
  }
  if (status !== 'planned' && status !== 'completed') {
    throw new Error('Choose planned or completed status.');
  }
  if (date && !isValidDate(date)) {
    throw new Error('Enter a valid calendar date.');
  }

  return {
    id: `manual-${crypto.randomUUID()}`,
    title: cleanTitle,
    type,
    status: status === 'completed' ? (type === 'book' ? 'read' : 'watched') : 'planned',
    date: date || null,
    poster: null,
    isManual: true
  };
}

export function readManualEntries(rawValue) {
  try {
    const entries = JSON.parse(rawValue || '[]');
    if (!Array.isArray(entries)) return [];
    return entries.filter((entry) =>
      entry?.isManual === true &&
      typeof entry.id === 'string' &&
      typeof entry.title === 'string' &&
      VALID_TYPES.has(entry.type)
    );
  } catch {
    return [];
  }
}

export function mergeManualEntries(scheduled, manual) {
  const byId = new Map(scheduled.map((entry) => [entry.id, entry]));
  for (const entry of manual) {
    if (!byId.has(entry.id)) byId.set(entry.id, entry);
  }
  return [...byId.values()];
}

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
