import test from 'node:test';
import assert from 'node:assert/strict';
import { parseManualData } from './parser.js';

test('parses IMDb JSON-LD ItemList when the page has no Next.js or HTML list markup', async () => {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        item: {
          '@type': 'Movie',
          '@id': 'https://www.imdb.com/title/tt0133093/',
          name: 'The Matrix',
          image: 'https://example.test/matrix.jpg',
          datePublished: '1999-03-31'
        }
      },
      {
        '@type': 'ListItem',
        position: 2,
        item: {
          '@type': 'TVSeries',
          url: 'https://www.imdb.com/title/tt0903747/',
          name: 'Breaking Bad'
        }
      }
    ]
  };
  const originalDOMParser = globalThis.DOMParser;
  globalThis.DOMParser = class {
    parseFromString() {
      return {
        querySelector: () => null,
        querySelectorAll: (selector) => selector === 'script[type="application/ld+json"]'
          ? [{ textContent: JSON.stringify(jsonLd) }]
          : []
      };
    }
  };

  try {
    const items = await parseManualData('<html></html>', 'planned_movies', 'html');
    assert.deepEqual(items.map(({ id, title, type, status, year, poster }) => ({
      id, title, type, status, year, poster
    })), [
      {
        id: 'tt0133093',
        title: 'The Matrix',
        type: 'movie',
        status: 'planned',
        year: 1999,
        poster: 'https://example.test/matrix.jpg'
      },
      {
        id: 'tt0903747',
        title: 'Breaking Bad',
        type: 'series',
        status: 'planned',
        year: null,
        poster: undefined
      }
    ]);
  } finally {
    if (originalDOMParser === undefined) delete globalThis.DOMParser;
    else globalThis.DOMParser = originalDOMParser;
  }
});
