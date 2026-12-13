import test from 'node:test';
import assert from 'node:assert/strict';
import imdbHandler from '../api/imdb.js';
import goodreadsHandler from '../api/goodreads.js';

const invoke = async (handler, url) => {
  let status;
  let body;
  const headers = {};
  const response = {
    status: 200,
    headers: { get: () => 'application/xml' },
    text: async () => '<items/>'
  };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (...args) => {
    assert.equal(args[0].toString(), url.expectedTarget);
    return response;
  };

  try {
    await handler(
      { url: url.requestUrl },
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
  assert.equal(body, '<items/>');
  assert.equal(headers['Content-Type'], 'application/xml');
};

test('Goodreads proxy preserves the source path and query after a Vercel rewrite', async () => {
  await invoke(goodreadsHandler, {
    requestUrl: '/api/goodreads?sourcePath=%2Freview%2Flist_rss%2F123&key=test-key&shelf=read',
    expectedTarget: 'https://www.goodreads.com/review/list_rss/123?key=test-key&shelf=read'
  });
});

test('IMDb proxy preserves the source path and query after a Vercel rewrite', async () => {
  await invoke(imdbHandler, {
    requestUrl: '/api/imdb?sourcePath=%2Fuser%2Fur123%2Fwatchlist&sort=created',
    expectedTarget: 'https://www.imdb.com/user/ur123/watchlist?sort=created'
  });
});

test('Goodreads proxy still supports direct nested paths', async () => {
  await invoke(goodreadsHandler, {
    requestUrl: '/api/goodreads/review/list_rss/123?key=test-key&shelf=read',
    expectedTarget: 'https://www.goodreads.com/review/list_rss/123?key=test-key&shelf=read'
  });
});

test('proxy rejects source paths that could change the upstream host', async () => {
  let status;
  let body;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error('Fetch must not be called for an invalid path.');
  };
  try {
    await goodreadsHandler(
      { url: '/api/goodreads?sourcePath=%2F%2Fevil.example%2Fpath' },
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
  assert.equal(body, 'Goodreads Proxy Hatası: Invalid source path.');
});

test('Vercel rewrites target exact API function routes', async () => {
  const { default: { rewrites } } = await import('../vercel.json', { with: { type: 'json' } });
  assert.deepEqual(rewrites.map(({ destination }) => destination), [
    '/api/imdb?sourcePath=/$1',
    '/api/goodreads?sourcePath=/$1'
  ]);
});
