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
    assert.equal(request.searchParams.has('key'), false);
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

test('source sync identifies an upstream 404 separately from a missing API route', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: false,
    status: 404,
    headers: { get: () => '404' },
    text: async () => ''
  });

  try {
    await assert.rejects(
      fetchHtmlContent('https://www.goodreads.com/review/list_rss/123?shelf=read'),
      /Goodreads upstream returned HTTP 404/
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
