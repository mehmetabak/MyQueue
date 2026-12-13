import test from 'node:test';
import assert from 'node:assert/strict';
import { syncSources } from '../src/services/sourceSync.js';

test('a valid empty source is reported separately from a failed source', async () => {
  const results = await syncSources(
    [{ url: '/imdb', type: 'planned_movies', format: 'html' }],
    async () => '<html>Valid list</html>',
    async () => []
  );

  assert.deepEqual(results.map(({ status, count }) => ({ status, count })), [
    { status: 'success', count: 0 }
  ]);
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
        { url: '/watchlist', type: 'planned_movies', format: 'html' },
        { url: '/history', type: 'watched_history', format: 'html' }
      ],
      async (url) => {
        if (url === '/watchlist') throw new Error('HTTP 404');
        return '<html>Valid list</html>';
      },
      async () => [{ id: 'tt0133093', title: 'The Matrix' }]
    );

    assert.deepEqual(results.map(({ type, status, count }) => ({ type, status, count })), [
      { type: 'planned_movies', status: 'failed', count: 0 },
      { type: 'watched_history', status: 'success', count: 1 }
    ]);
    assert.match(results[0].error, /HTTP 404/);
  } finally {
    console.warn = originalWarn;
  }
});
