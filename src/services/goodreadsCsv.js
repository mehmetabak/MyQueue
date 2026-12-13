import { parseCsvRows } from '../utils/csv.js';

const normalizeHeader = (value) => value.trim().toLowerCase().replace(/[\s_-]+/g, '');

const validDate = (value) => {
  const date = value?.trim().replaceAll('/', '-');
  if (!date) return null;

  const match = date.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!match) return null;
  const [, year, month, day] = match;
  const normalized = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  const parsed = new Date(`${normalized}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === normalized
    ? normalized
    : null;
};

const shelfStatus = (value) => {
  const shelf = value.trim().toLowerCase().replace(/[\s_]+/g, '-');
  if (shelf === 'read') return 'watched';
  if (shelf === 'currently-reading') return 'reading';
  if (shelf === 'to-read') return 'planned';
  return null;
};

export function parseGoodreadsCsv(content) {
  if (typeof content !== 'string' || !content.trim()) {
    throw new Error('Choose a non-empty Goodreads library CSV export.');
  }
  if (content.length > 10 * 1024 * 1024) {
    throw new Error('Goodreads CSV must be 10 MB or smaller.');
  }

  const rows = parseCsvRows(content);
  if (rows.length < 2) throw new Error('Goodreads CSV has no book rows.');

  const headers = rows[0].map(normalizeHeader);
  const column = (...names) => headers.findIndex((header) => names.includes(header));
  const idIndex = column('bookid', 'id');
  const titleIndex = column('title', 'name');
  const shelfIndex = column('exclusiveshelf', 'shelf');
  const dateReadIndex = column('dateread', 'readdate');

  if (titleIndex < 0 || shelfIndex < 0) {
    throw new Error('Goodreads CSV needs the "Title" and "Exclusive Shelf" columns. Export your library from Goodreads and try again.');
  }

  const items = [];
  let skipped = 0;
  for (const values of rows.slice(1)) {
    const title = values[titleIndex]?.trim();
    const status = shelfStatus(values[shelfIndex] || '');
    if (!title || !status) {
      skipped += 1;
      continue;
    }

    const bookId = values[idIndex]?.trim();
    const date = status === 'watched' && dateReadIndex >= 0
      ? validDate(values[dateReadIndex])
      : null;
    items.push({
      id: bookId ? `book_${bookId}` : `book_${title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
      title,
      date,
      dateUnknown: status === 'watched' && !date,
      type: 'book',
      status,
      poster: null,
      source: 'goodreads',
      isImported: true
    });
  }

  if (items.length === 0) {
    throw new Error('No books on the read, currently-reading, or to-read shelves were found in this Goodreads CSV.');
  }
  return { items, skipped };
}
