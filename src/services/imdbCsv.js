const parseCsvRows = (content) => {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  const text = content.replace(/^\uFEFF/, '');

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];

    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
    } else if (character === '"' && field.length === 0) {
      quoted = true;
    } else if (character === ',') {
      row.push(field);
      field = '';
    } else if (character === '\n' || character === '\r') {
      if (character === '\r' && text[index + 1] === '\n') index += 1;
      row.push(field);
      if (row.some((value) => value.trim())) rows.push(row);
      row = [];
      field = '';
    } else {
      field += character;
    }
  }

  if (quoted) throw new Error('IMDb CSV contains an unclosed quoted field.');
  row.push(field);
  if (row.some((value) => value.trim())) rows.push(row);
  return rows;
};

const normalizeHeader = (value) => value.trim().toLowerCase().replace(/[\s_-]+/g, '');
const validDate = (value) => {
  const date = value?.trim();
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const parsed = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date
    ? date
    : null;
};

const mediaType = (value) => {
  const type = value.trim().toLowerCase().replace(/[\s_-]+/g, '');
  if (['tvseries', 'tvminiseries', 'tvepisode', 'tvspecial'].includes(type)) {
    return 'series';
  }
  if (['movie', 'videomovie', 'tvmovie', 'tvshort'].includes(type)) return 'movie';
  return null;
};

export function parseIMDbCsv(content, mode = 'watchlist') {
  if (typeof content !== 'string' || !content.trim()) {
    throw new Error('Choose a non-empty IMDb CSV export.');
  }
  if (content.length > 10 * 1024 * 1024) {
    throw new Error('IMDb CSV must be 10 MB or smaller.');
  }
  if (mode !== 'watchlist' && mode !== 'ratings') {
    throw new Error('Choose a supported IMDb CSV export type.');
  }

  const rows = parseCsvRows(content);
  if (rows.length < 2) throw new Error('IMDb CSV has no title rows.');

  const headers = rows[0].map(normalizeHeader);
  const column = (...names) => headers.findIndex((header) => names.includes(header));
  const idIndex = column('const', 'imdbid');
  const titleIndex = column('title', 'name');
  const typeIndex = column('titletype', 'type');
  const yearIndex = column('year', 'releaseyear');
  const genresIndex = column('genres', 'genre');
  const dateRatedIndex = column('daterated', 'ratingdate');
  const releaseDateIndex = column('releasedate');

  if (idIndex < 0 || titleIndex < 0) {
    throw new Error('IMDb CSV needs the "Const" and "Title" columns. Export your IMDb list as CSV and try again.');
  }

  const items = [];
  let skipped = 0;
  for (const values of rows.slice(1)) {
    const id = values[idIndex]?.trim();
    const title = values[titleIndex]?.trim();
    const type = typeIndex < 0 ? 'movie' : mediaType(values[typeIndex] || '');
    if (!/^tt\d+$/.test(id || '') || !title || !type) {
      skipped += 1;
      continue;
    }

    const dateRated = dateRatedIndex < 0 ? null : validDate(values[dateRatedIndex]);
    items.push({
      id,
      title,
      type,
      status: mode === 'ratings' ? 'watched' : 'planned',
      date: null,
      dateUnknown: mode === 'ratings',
      dateRated,
      airDate: type === 'movie' && releaseDateIndex >= 0
        ? validDate(values[releaseDateIndex])
        : null,
      year: yearIndex < 0 ? null : Number(values[yearIndex]) || null,
      genre: genresIndex < 0 ? null : values[genresIndex]?.trim() || null,
      source: 'imdb',
      isImported: true,
      poster: null
    });
  }

  if (items.length === 0) {
    throw new Error('No supported IMDb movies or TV titles were found in this CSV.');
  }
  return { items, skipped };
}
