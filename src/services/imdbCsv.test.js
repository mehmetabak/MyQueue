import test from 'node:test';
import assert from 'node:assert/strict';
import { parseIMDbCsv } from './imdbCsv.js';

const csv = '\uFEFFConst,Your Rating,Date Rated,Title,Title Type,Year,Genres,Release Date\r\n' +
  'tt0133093,9,2024-06-02,"The Matrix, Reloaded",movie,1999,"Action, Sci-Fi",2030-01-01\r\n' +
  'tt0903747,,,"Breaking Bad",tvSeries,2008,Crime,\r\n';

test('parses IMDb watchlist exports with quoted fields and stable IMDb IDs', () => {
  const { items, skipped } = parseIMDbCsv(csv);

  assert.equal(skipped, 0);
  assert.equal(items.length, 2);
  assert.equal(items[0].id, 'tt0133093');
  assert.equal(items[0].title, 'The Matrix, Reloaded');
  assert.equal(items[0].genre, 'Action, Sci-Fi');
  assert.equal(items[0].status, 'planned');
  assert.equal(items[0].date, null);
  assert.equal(items[0].airDate, '2030-01-01');
  assert.equal(items[1].type, 'series');
});

test('treats IMDb ratings as watched without inventing a watch date', () => {
  const { items } = parseIMDbCsv(csv, 'ratings');

  assert.equal(items[0].status, 'watched');
  assert.equal(items[0].date, null);
  assert.equal(items[0].dateUnknown, true);
  assert.equal(items[0].dateRated, '2024-06-02');
});

test('rejects malformed or unsupported exports and counts skipped rows', () => {
  assert.throws(() => parseIMDbCsv('wrong,headers\n1,2'), /Const.*Title/);
  assert.throws(() => parseIMDbCsv('"unclosed,title'), /unclosed quoted field/i);
  const { items, skipped } = parseIMDbCsv(
    'Const,Title,Title Type\ninvalid,Unsupported,videoGame\ntt0133093,Matrix,movie'
  );
  assert.equal(items.length, 1);
  assert.equal(skipped, 1);
  assert.deepEqual(
    parseIMDbCsv('Const,Title,Title Type\n'),
    { items: [], skipped: 0 }
  );
});
