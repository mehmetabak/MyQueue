import test from 'node:test';
import assert from 'node:assert/strict';
import imdbHandler from '../api/imdb.js';

test('IMDb proxy preserves the source path and query after a Vercel rewrite', async () => {
  let status;
  let body;
  const headers = {};
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (target) => {
    assert.equal(target.toString(), 'https://www.imdb.com/user/ur123/watchlist?sort=created');
    return {
      status: 200,
      headers: { get: () => 'text/html' },
      text: async () => '<html>IMDb page</html>'
    };
  };

  try {
    await imdbHandler(
      { url: '/api/imdb?sourcePath=%2Fuser%2Fur123%2Fwatchlist&sort=created' },
      {
        setHeader: (name, value) => { headers[name] = value; },
        status: (value) => {
          status = value;
          return { send: (valueBody) => { body = valueBody; } };
        }
      }
    );
  } finally {
    globalThis.fetch = originalFetch;
  }

  assert.equal(status, 200);
  assert.equal(body, '<html>IMDb page</html>');
  assert.equal(headers['Content-Type'], 'text/html');
});

test('proxy rejects source paths that could change the upstream host', async () => {
  let status;
  let body;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error('Fetch must not be called for an invalid path.');
  };
  try {
    await imdbHandler(
      { url: '/api/imdb?sourcePath=%2F%2Fevil.example%2Fpath' },
      {
        status: (value) => {
          status = value;
          return { send: (valueBody) => { body = valueBody; } };
        }
      }
    );
  } finally {
    globalThis.fetch = originalFetch;
  }

  assert.equal(status, 400);
  assert.equal(body, 'IMDb Proxy Hatası: Invalid source path.');
});

test('Vercel rewrite targets the exact IMDb API function route', async () => {
  const { default: { rewrites } } = await import('../vercel.json', { with: { type: 'json' } });
  assert.deepEqual(rewrites.map(({ destination }) => destination), [
    '/api/imdb?sourcePath=/$1'
  ]);
});
