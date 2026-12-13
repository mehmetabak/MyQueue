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

test('finds title records nested in a changed IMDb Next.js payload', async () => {
  const nextData = {
    props: {
      pageProps: {
        content: {
          sections: [{
            entries: [
              {
                item: {
                  id: 'tt0111161',
                  titleText: { text: 'The Shawshank Redemption' },
                  titleType: { id: 'movie' },
                  releaseYear: { year: 1994 }
                }
              }
            ]
          }]
        }
      }
    }
  };
  const originalDOMParser = globalThis.DOMParser;
  globalThis.DOMParser = class {
    parseFromString() {
      return {
        querySelector: (selector) => selector === 'script#__NEXT_DATA__'
          ? { textContent: JSON.stringify(nextData) }
          : null,
        querySelectorAll: () => []
      };
    }
  };

  try {
    const items = await parseManualData('<html></html>', 'planned_movies');
    assert.deepEqual(items.map(({ id, title, type, status, year }) => ({
      id, title, type, status, year
    })), [{
      id: 'tt0111161',
      title: 'The Shawshank Redemption',
      type: 'movie',
      status: 'planned',
      year: 1994
    }]);
  } finally {
    if (originalDOMParser === undefined) delete globalThis.DOMParser;
    else globalThis.DOMParser = originalDOMParser;
  }
});

test('finds title records in embedded application/json payloads', async () => {
  const embeddedData = {
    payload: [{
      id: 'tt0068646',
      title: 'The Godfather',
      titleType: 'movie'
    }, {
      id: 'tt0460649',
      title: 'How I Met Your Mother',
      titleType: 'TV Series'
    }]
  };
  const originalDOMParser = globalThis.DOMParser;
  globalThis.DOMParser = class {
    parseFromString() {
      return {
        querySelector: () => null,
        querySelectorAll: (selector) => selector === 'script[type="application/json"]'
          ? [{ textContent: JSON.stringify(embeddedData) }]
          : []
      };
    }
  };

  try {
    const items = await parseManualData('<html></html>', 'planned_movies');
    assert.deepEqual(items.map(({ id, title, type, status }) => ({
      id, title, type, status
    })), [{
      id: 'tt0068646',
      title: 'The Godfather',
      type: 'movie',
      status: 'planned'
    }, {
      id: 'tt0460649',
      title: 'How I Met Your Mother',
      type: 'series',
      status: 'planned'
    }]);
  } finally {
    if (originalDOMParser === undefined) delete globalThis.DOMParser;
    else globalThis.DOMParser = originalDOMParser;
  }
});

test('reads IMDb title links from a list page when embedded data is absent', async () => {
  const rows = [
    { href: '/title/tt0133093/', text: '1. The Matrix (1999)' },
    { href: '/title/tt0133093/', text: 'The Matrix' },
    { href: '/title/tt0068646/', text: 'The Godfather (1972)' }
  ];
  const links = rows.map(({ href, text }) => ({
    getAttribute: (name) => name === 'href' ? href : null,
    closest: () => ({
      textContent: text,
      querySelector: () => null
    }),
    textContent: text,
    parentElement: null
  }));
  const originalDOMParser = globalThis.DOMParser;
  globalThis.DOMParser = class {
    parseFromString() {
      return {
        querySelector: () => null,
        querySelectorAll: (selector) => selector.includes('main a[href')
          ? links
          : []
      };
    }
  };

  try {
    const items = await parseManualData('<html></html>', 'planned_movies');
    const watched = await parseManualData('<html></html>', 'watched_history');
    assert.deepEqual(items.map(({ id, title, type, status }) => ({
      id, title, type, status
    })), [{
      id: 'tt0133093',
      title: 'The Matrix',
      type: 'movie',
      status: 'planned'
    }, {
      id: 'tt0068646',
      title: 'The Godfather',
      type: 'movie',
      status: 'planned'
    }]);
    assert.deepEqual(watched.map(({ status, dateUnknown }) => ({ status, dateUnknown })), [
      { status: 'watched', dateUnknown: true },
      { status: 'watched', dateUnknown: true }
    ]);
  } finally {
    if (originalDOMParser === undefined) delete globalThis.DOMParser;
    else globalThis.DOMParser = originalDOMParser;
  }
});
