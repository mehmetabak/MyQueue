import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchHtmlContent } from './proxy.js';

test('IMDb sync calls the exact API function path and preserves query parameters', async () => {
  const originalFetch = globalThis.fetch;
  const body = '<html>'.padEnd(120, ' ') + '</html>';
  globalThis.fetch = async (requestUrl) => {
    const request = new URL(requestUrl, 'https://app.example');
    assert.equal(request.pathname, '/api/imdb');
    assert.equal(request.searchParams.get('sourcePath'), '/user/ur123/watchlist');
    assert.equal(request.searchParams.get('sort'), 'created');
    return {
      ok: true,
      text: async () => body
    };
  };

  try {
    assert.equal(
      await fetchHtmlContent('https://www.imdb.com/user/ur123/watchlist?sort=created'),
      body
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('source sync reports missing IMDb API routes clearly', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: false,
    status: 404,
    headers: { get: () => null },
    text: async () => ''
  });

  try {
    await assert.rejects(
      fetchHtmlContent('https://www.imdb.com/user/ur123/watchlist'),
      /IMDb API returned HTTP 404/
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('IMDb JavaScript bot checks are reported as an unsupported automatic sync', async () => {
  const originalFetch = globalThis.fetch;
  const challenge = 'JavaScript is disabled. In order to continue, we need to verify that you are not a robot.';
  globalThis.fetch = async () => ({
    ok: true,
    text: async () => `<html>${challenge.padEnd(120, ' ')}</html>`
  });

  try {
    await assert.rejects(
      fetchHtmlContent('https://www.imdb.com/list/ls123'),
      /IMDb requires JavaScript bot verification.*export the list as CSV/
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
