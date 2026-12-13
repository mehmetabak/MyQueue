import test from 'node:test';
import assert from 'node:assert/strict';
import process from 'node:process';
import imdbHandler from '../api/imdb.js';
import goodreadsHandler from '../api/goodreads.js';

const invoke = async (handler, url) => {
  let status;
  let body;
  const headers = {};
  const response = {
    status: url.responseStatus ?? 200,
    headers: { get: () => 'application/xml' },
    text: async () => '<items/>'
  };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (...args) => {
    const actualTarget = new URL(args[0]);
    const expectedTarget = new URL(url.expectedTarget);
    assert.equal(actualTarget.origin + actualTarget.pathname, expectedTarget.origin + expectedTarget.pathname);
    assert.deepEqual(
      [...actualTarget.searchParams].sort(),
      [...expectedTarget.searchParams].sort()
    );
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

  assert.equal(status, url.expectedStatus ?? url.responseStatus ?? 200);
  assert.equal(body, '<items/>');
  assert.equal(headers['Content-Type'], 'application/xml');
  if (url.expectedUpstreamStatus) {
    assert.equal(headers['X-Proxy-Upstream-Status'], String(url.expectedUpstreamStatus));
  }
};

test('Goodreads proxy uses its server-side key and preserves source query parameters', async () => {
  const previousKey = process.env.GOODREADS_API_KEY;
  process.env.GOODREADS_API_KEY = 'server-test-key';
  try {
    await invoke(goodreadsHandler, {
      requestUrl: '/api/goodreads?sourcePath=%2Freview%2Flist_rss%2F123&key=client-test-key&shelf=read',
      expectedTarget: 'https://www.goodreads.com/review/list_rss/123?key=server-test-key&shelf=read'
    });
  } finally {
    if (previousKey === undefined) delete process.env.GOODREADS_API_KEY;
    else process.env.GOODREADS_API_KEY = previousKey;
  }
});

test('Goodreads proxy identifies upstream HTTP failures in its response headers', async () => {
  const previousKey = process.env.GOODREADS_API_KEY;
  process.env.GOODREADS_API_KEY = 'server-test-key';
  try {
    await invoke(goodreadsHandler, {
      requestUrl: '/api/goodreads?sourcePath=%2Freview%2Flist_rss%2F123&shelf=read',
      expectedTarget: 'https://www.goodreads.com/review/list_rss/123?key=server-test-key&shelf=read',
      responseStatus: 404,
      expectedUpstreamStatus: 404
    });
  } finally {
    if (previousKey === undefined) delete process.env.GOODREADS_API_KEY;
    else process.env.GOODREADS_API_KEY = previousKey;
  }
});

test('Goodreads proxy accepts the existing Vite key as a server-side migration fallback', async () => {
  const previousGoodreadsKey = process.env.GOODREADS_API_KEY;
  const previousLegacyKey = process.env.VITE_GR_KEY;
  delete process.env.GOODREADS_API_KEY;
  process.env.VITE_GR_KEY = 'legacy-server-test-key';
  try {
    await invoke(goodreadsHandler, {
      requestUrl: '/api/goodreads?sourcePath=%2Freview%2Flist_rss%2F123&shelf=read',
      expectedTarget: 'https://www.goodreads.com/review/list_rss/123?key=legacy-server-test-key&shelf=read'
    });
  } finally {
    if (previousGoodreadsKey === undefined) delete process.env.GOODREADS_API_KEY;
    else process.env.GOODREADS_API_KEY = previousGoodreadsKey;
    if (previousLegacyKey === undefined) delete process.env.VITE_GR_KEY;
    else process.env.VITE_GR_KEY = previousLegacyKey;
  }
});

test('IMDb proxy preserves the source path and query after a Vercel rewrite', async () => {
  await invoke(imdbHandler, {
    requestUrl: '/api/imdb?sourcePath=%2Fuser%2Fur123%2Fwatchlist&sort=created',
    expectedTarget: 'https://www.imdb.com/user/ur123/watchlist?sort=created'
  });
});

test('Goodreads proxy still supports direct nested paths', async () => {
  const previousKey = process.env.GOODREADS_API_KEY;
  process.env.GOODREADS_API_KEY = 'server-test-key';
  try {
    await invoke(goodreadsHandler, {
      requestUrl: '/api/goodreads/review/list_rss/123?shelf=read',
      expectedTarget: 'https://www.goodreads.com/review/list_rss/123?key=server-test-key&shelf=read'
    });
  } finally {
    if (previousKey === undefined) delete process.env.GOODREADS_API_KEY;
    else process.env.GOODREADS_API_KEY = previousKey;
  }
});

test('proxy rejects source paths that could change the upstream host', async () => {
  let status;
  let body;
  const originalFetch = globalThis.fetch;
  const previousKey = process.env.GOODREADS_API_KEY;
  process.env.GOODREADS_API_KEY = 'server-test-key';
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
    if (previousKey === undefined) delete process.env.GOODREADS_API_KEY;
    else process.env.GOODREADS_API_KEY = previousKey;
  }

  assert.equal(status, 400);
  assert.equal(body, 'Goodreads Proxy Hatası: Invalid source path.');
});

test('Goodreads proxy reports a missing server-side key before making upstream requests', async () => {
  const previousGoodreadsKey = process.env.GOODREADS_API_KEY;
  const previousLegacyKey = process.env.VITE_GR_KEY;
  delete process.env.GOODREADS_API_KEY;
  delete process.env.VITE_GR_KEY;
  let status;
  let body;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error('Fetch must not be called without a configured key.');
  };
  try {
    await goodreadsHandler(
      { url: '/api/goodreads?sourcePath=%2Freview%2Flist_rss%2F123' },
      {
        status: (value) => {
          status = value;
          return { send: (valueBody) => { body = valueBody; } };
        }
      }
    );
  } finally {
    globalThis.fetch = originalFetch;
    if (previousGoodreadsKey !== undefined) process.env.GOODREADS_API_KEY = previousGoodreadsKey;
    if (previousLegacyKey !== undefined) process.env.VITE_GR_KEY = previousLegacyKey;
  }

  assert.equal(status, 500);
  assert.equal(body, 'GOODREADS_API_KEY is not configured on the server.');
});

test('Vercel rewrites target exact API function routes', async () => {
  const { default: { rewrites } } = await import('../vercel.json', { with: { type: 'json' } });
  assert.deepEqual(rewrites.map(({ destination }) => destination), [
    '/api/imdb?sourcePath=/$1',
    '/api/goodreads?sourcePath=/$1'
  ]);
});
