import test from 'node:test';
import assert from 'node:assert/strict';
import { parseGoodreadsCsv } from './goodreadsCsv.js';

const csv = '\uFEFFBook Id,Title,Exclusive Shelf,Date Read,Bookshelves\r\n' +
  '1,"Dune, Messiah",read,2024/03/12,"read, science-fiction"\r\n' +
  '2,The Way of Kings,currently-reading,,currently-reading\r\n' +
  '3,The Hobbit,to-read,,to-read\r\n' +
  '4,Custom shelf,reference,,reference\r\n';

test('imports Goodreads shelves, titles, IDs, and real read dates from a library export', () => {
  const { items, skipped } = parseGoodreadsCsv(csv);

  assert.equal(skipped, 1);
  assert.deepEqual(items.map(({ id, title, status, date, dateUnknown }) => ({
    id, title, status, date, dateUnknown
  })), [
    {
      id: 'book_1',
      title: 'Dune, Messiah',
      status: 'watched',
      date: '2024-03-12',
      dateUnknown: false
    },
    {
      id: 'book_2',
      title: 'The Way of Kings',
      status: 'reading',
      date: null,
      dateUnknown: false
    },
    {
      id: 'book_3',
      title: 'The Hobbit',
      status: 'planned',
      date: null,
      dateUnknown: false
    }
  ]);
});

test('does not invent read dates, accepts empty snapshots, and rejects unsupported exports', () => {
  const { items } = parseGoodreadsCsv('Title,Exclusive Shelf,Date Read\nUnread date,read,\n');
  assert.equal(items[0].date, null);
  assert.equal(items[0].dateUnknown, true);
  assert.throws(() => parseGoodreadsCsv('wrong,headers\n1,2'), /Title.*Exclusive Shelf/);
  assert.deepEqual(
    parseGoodreadsCsv('Title,Exclusive Shelf\nUnknown,reference'),
    { items: [], skipped: 1 }
  );
  assert.deepEqual(
    parseGoodreadsCsv('Title,Exclusive Shelf\n'),
    { items: [], skipped: 0 }
  );
});
