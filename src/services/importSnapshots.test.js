import test from 'node:test';
import assert from 'node:assert/strict';
import {
  replaceGoodreadsSnapshot,
  replaceIMDbSnapshot
} from './importSnapshots.js';

test('Goodreads re-import replaces its complete shelf snapshot', () => {
  const current = [
    { id: 'book_old', source: 'goodreads', status: 'planned' },
    { id: 'book_read', source: 'goodreads', status: 'watched' },
    { id: 'tt123', source: 'imdb', status: 'planned' }
  ];
  const next = replaceGoodreadsSnapshot(current, [
    { id: 'book_read', source: 'goodreads', status: 'reading' },
    { id: 'book_new', source: 'goodreads', status: 'planned' }
  ]);

  assert.deepEqual(next, [
    { id: 'tt123', source: 'imdb', status: 'planned' },
    { id: 'book_read', source: 'goodreads', status: 'reading' },
    { id: 'book_new', source: 'goodreads', status: 'planned' }
  ]);
});

test('IMDb snapshots replace one export type and retain watched status on ID overlap', () => {
  const current = [
    { id: 'tt1', source: 'imdb', status: 'planned' },
    { id: 'tt2', source: 'imdb', status: 'watched' },
    { id: 'book1', source: 'goodreads', status: 'planned' }
  ];
  const next = replaceIMDbSnapshot(current, [
    { id: 'tt2', source: 'imdb', status: 'planned' },
    { id: 'tt3', source: 'imdb', status: 'planned' }
  ], 'watchlist');

  assert.deepEqual(next, [
    { id: 'tt2', source: 'imdb', status: 'watched' },
    { id: 'book1', source: 'goodreads', status: 'planned' },
    { id: 'tt3', source: 'imdb', status: 'planned' }
  ]);
});

test('IMDb ratings snapshot replaces old ratings but keeps the watchlist snapshot', () => {
  const current = [
    { id: 'tt1', source: 'imdb', status: 'planned' },
    { id: 'tt2', source: 'imdb', status: 'watched' }
  ];
  const next = replaceIMDbSnapshot(current, [
    { id: 'tt3', source: 'imdb', status: 'watched' }
  ], 'ratings');

  assert.deepEqual(next, [
    { id: 'tt1', source: 'imdb', status: 'planned' },
    { id: 'tt3', source: 'imdb', status: 'watched' }
  ]);
});

test('a valid empty snapshot clears only its own source collection', () => {
  const current = [
    { id: 'book1', source: 'goodreads', status: 'watched' },
    { id: 'tt1', source: 'imdb', status: 'planned' }
  ];
  assert.deepEqual(replaceGoodreadsSnapshot(current, []), [current[1]]);
});
