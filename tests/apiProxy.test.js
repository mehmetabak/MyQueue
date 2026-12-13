import test from 'node:test';
import assert from 'node:assert/strict';
import proxyHandler from '../api/[...path].js';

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
    assert.equal(args[0], url.expectedTarget);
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
  await invoke(proxyHandler, {
    requestUrl: '/api/goodreads/review/list_rss/123?key=test-key&shelf=read',
    expectedTarget: 'https://www.goodreads.com/review/list_rss/123?key=test-key&shelf=read'
  });
});

test('IMDb proxy preserves the source path and query after a Vercel rewrite', async () => {
  await invoke(proxyHandler, {
    requestUrl: '/api/imdb/user/ur123/watchlist?sort=created',
    expectedTarget: 'https://www.imdb.com/user/ur123/watchlist?sort=created'
  });
});

test('catch-all proxy rejects unrelated API routes', async () => {
  let status;
  let body;
  proxyHandler(
    { url: '/api/unknown/path' },
    {
      status: (value) => {
        status = value;
        return { send: (valueBody) => { body = valueBody; } };
      }
    }
  );

  assert.equal(status, 404);
  assert.equal(body, 'API route not found.');
});
