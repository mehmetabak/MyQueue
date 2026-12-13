import test from 'node:test';
import assert from 'node:assert/strict';
import { parseManualData } from '../src/services/parser.js';
import { syncSources } from '../src/services/sourceSync.js';

const withDOMParser = async (document, run) => {
  const original = globalThis.DOMParser;
  globalThis.DOMParser = class {
    parseFromString() {
      return document;
    }
  };

  try {
    await run();
  } finally {
    if (original === undefined) delete globalThis.DOMParser;
    else globalThis.DOMParser = original;
  }
};

test('valid empty Goodreads shelves are successful syncs', async () => {
  await withDOMParser({
    querySelector: (selector) => selector === 'rss > channel' ? {} : null,
    querySelectorAll: () => []
  }, async () => {
    const results = await syncSources(
      [{ url: '/goodreads', type: 'planned_books', format: 'rss' }],
      async () => '<rss><channel></channel></rss>',
      parseManualData
    );

    assert.deepEqual(results.map(({ status, count }) => ({ status, count })), [
      { status: 'success', count: 0 }
    ]);
  });
});

test('invalid Goodreads responses are reported as failed sources', async () => {
  const originalWarn = console.warn;
  console.warn = () => {};
  try {
    await withDOMParser({
      querySelector: () => null,
      querySelectorAll: () => []
    }, async () => {
      const results = await syncSources(
        [{ url: '/goodreads', type: 'planned_books', format: 'rss' }],
        async () => '<html>Not an RSS feed</html>',
        parseManualData
      );

      assert.deepEqual(results.map(({ type, status, count }) => ({ type, status, count })), [
        { type: 'planned_books', status: 'failed', count: 0 }
      ]);
    });
  } finally {
    console.warn = originalWarn;
  }
});

test('empty source responses fail instead of silently appearing as empty lists', async () => {
  const originalWarn = console.warn;
  console.warn = () => {};
  try {
    const results = await syncSources(
      [{ url: '/imdb', type: 'planned_movies', format: 'html' }],
      async () => '',
      async () => []
    );

    assert.equal(results[0].status, 'failed');
  } finally {
    console.warn = originalWarn;
  }
});

test('one failed source does not hide successful source results', async () => {
  const originalWarn = console.warn;
  console.warn = () => {};
  try {
    const results = await syncSources(
      [
        { url: '/goodreads', type: 'planned_books', format: 'rss' },
        { url: '/imdb', type: 'planned_movies', format: 'html' }
      ],
      async (url) => {
        if (url === '/imdb') throw new Error('HTTP 404');
        return '<rss><channel><item/></channel></rss>';
      },
      async () => [{ id: 'book_dune', title: 'Dune' }]
    );

    assert.deepEqual(results.map(({ type, status, count }) => ({ type, status, count })), [
      { type: 'planned_books', status: 'success', count: 1 },
      { type: 'planned_movies', status: 'failed', count: 0 }
    ]);
  } finally {
    console.warn = originalWarn;
  }
});
