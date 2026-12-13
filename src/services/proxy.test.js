import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchHtmlContent } from './proxy.js';

const verifyRequest = async (originalUrl, expectedPath, expectedSource) => {
  const originalFetch = globalThis.fetch;
  const body = '<feed>'.padEnd(120, ' ') + '</feed>';
  globalThis.fetch = async (requestUrl) => {
    const request = new URL(requestUrl, 'https://app.example');
    assert.equal(request.pathname, expectedPath);
    assert.equal(request.searchParams.get('sourcePath'), new URL(originalUrl).pathname);
    assert.equal(request.searchParams.get('key'), new URL(originalUrl).searchParams.get('key'));
    assert.equal(request.searchParams.get(expectedSource[0]), expectedSource[1]);
    return {
      ok: true,
      text: async () => body
    };
  };

  try {
    assert.equal(await fetchHtmlContent(originalUrl), body);
  } finally {
    globalThis.fetch = originalFetch;
  }
};

test('Goodreads sync calls the exact API function path and preserves query parameters', async () => {
  await verifyRequest(
    'https://www.goodreads.com/review/list_rss/123?key=test-key&shelf=read',
    '/api/goodreads',
    ['shelf', 'read']
  );
});

test('IMDb sync calls the exact API function path and preserves query parameters', async () => {
  await verifyRequest(
    'https://www.imdb.com/user/ur123/watchlist?key=test-key&sort=created',
    '/api/imdb',
    ['sort', 'created']
  );
});
