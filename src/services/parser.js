// src/services/parser.js
import { format } from 'date-fns';
import { fetchSeriesDetails, fetchMovieDetails } from './tmdb.js';

// ─── ID Stratejisi ────────────────────────────────────────────────────────────
// Stabil ID = her sync'te aynı anahtar → localStorage tarihleri korunur.
//
//  Film/Dizi (IMDb)  → titleNode.id  (tt1234567)
//  Bölüm             → tt1234567_S01E02
//  Kitap (Goodreads) → slug(title)
//  Fallback          → slug(title)   (generateUniqueId ARTIK YOK)

const slugify = (str = '') =>
  str.toLowerCase().trim().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

const episodeId = (imdbId, season, ep) =>
  `${imdbId}_S${String(season).padStart(2,'0')}E${String(ep).padStart(2,'0')}`;

const extractJsonLdListEdges = (scripts) => {
  const edges = [];

  const visit = (value) => {
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    if (!value || typeof value !== 'object') return;

    const types = [value['@type']].flat().filter((type) => typeof type === 'string');
    if (types.some((type) => type.toLowerCase() === 'itemlist')) {
      for (const entry of [value.itemListElement].flat().filter(Boolean)) {
        const item = entry?.item || entry;
        const title = item?.name || item?.title;
        const url = item?.url || item?.['@id'] || entry?.url;
        const imdbId = url?.match(/\/title\/(tt\d+)/)?.[1] || url?.match(/\b(tt\d+)\b/)?.[1];
        if (!title || !imdbId) continue;

        const itemTypes = [item['@type']].flat().filter((type) => typeof type === 'string');
        const image = Array.isArray(item.image) ? item.image[0] : item.image;
        const poster = typeof image === 'string' ? image : image?.url;
        const yearValue = item.datePublished ?? item.year;
        const year = Number(String(yearValue ?? '').slice(0, 4)) || null;

        edges.push({
          listItem: {
            id: imdbId,
            titleText: { text: title },
            originalTitleText: { text: title },
            titleType: { id: itemTypes[0] || '' },
            primaryImage: { url: poster },
            releaseYear: { year }
          }
        });
      }
      return;
    }

    Object.values(value).forEach(visit);
  };

  scripts.forEach((script) => {
    try {
      visit(JSON.parse(script.textContent));
    } catch {
      // Ignore malformed JSON-LD blocks and keep checking other page data.
    }
  });

  return edges;
};

// ─── Yardımcılar ──────────────────────────────────────────────────────────────
export const parseManualData = async (content, sourceType, formatType) => {
  if (!content) return [];
  const items = [];
  const parser = new DOMParser();

  console.log(`🔧 [${sourceType}] Parser Çalışıyor...`);

  // ── GOODREADS RSS ─────────────────────────────────────────────────────────
  if (formatType === 'rss') {
    const xmlDoc = parser.parseFromString(content, 'text/xml');
    const channel = xmlDoc.querySelector('rss > channel');
    const entries = Array.from(xmlDoc.querySelectorAll('rss > channel > item'));
    if (xmlDoc.querySelector('parsererror') || !channel) {
      throw new Error('Goodreads returned an invalid RSS feed.');
    }
    if (entries.some((node) => !node.querySelector('title')?.textContent?.trim())) {
      throw new Error('Goodreads RSS contains a book without a title.');
    }

    entries.forEach(node => {
      const title = node.querySelector('title')?.textContent;
      const poster = node.querySelector('book_image_url')?.textContent;
      const userReadAt = node.querySelector('user_read_at')?.textContent;

      let finalDate = null;
      let status = 'planned';

      if (sourceType === 'books_reading') {
        status = 'reading';
        finalDate = format(new Date(), 'yyyy-MM-dd');
      } else if (sourceType === 'watched_books') {
        status = 'watched';
        // Goodreads user_read_at is an actual completion date; publication date is not.
        if (userReadAt && userReadAt.length > 5) {
          finalDate = new Date(userReadAt).toISOString().split('T')[0];
        }
      }

      if (title) {
        items.push({
          id: `book_${slugify(title)}`, // Stabil: title değişmediği sürece aynı
          title,
          date: finalDate,
          type: 'book',
          status,
          poster,
          dateUnknown: status === 'watched' && !finalDate,
          source: 'goodreads'
        });
      }
    });

    console.log(`📚 Goodreads RSS: ${items.length} kitap bulundu.`);
    return items;
  }

  // ── IMDb HTML ─────────────────────────────────────────────────────────────
  const doc = parser.parseFromString(content, 'text/html');
  const isWatched = sourceType === 'watched_history';

  // ✅ YÖNTEM 1: __NEXT_DATA__ JSON
  const nextDataScript = doc.querySelector('script#__NEXT_DATA__');
  const jsonLdEdges = extractJsonLdListEdges(
    Array.from(doc.querySelectorAll('script[type="application/ld+json"]'))
  );
  if (nextDataScript || jsonLdEdges.length > 0) {
    try {
      const json = nextDataScript ? JSON.parse(nextDataScript.textContent) : {};

      const watchlistEdges =
        json?.props?.pageProps?.mainColumnData?.predefinedList?.titleListItemSearch?.edges ||
        json?.props?.pageProps?.listData?.titleListItemSearch?.edges || [];

      const listEdges =
        json?.props?.pageProps?.mainColumnData?.list?.titleListItemSearch?.edges ||
        json?.props?.pageProps?.listData?.items?.edges ||
        json?.props?.pageProps?.list?.titleListItemSearch?.edges ||
        json?.props?.pageProps?.list?.items?.edges ||
        json?.props?.pageProps?.mainColumnData?.titleListItemSearch?.edges || [];

      const edges = watchlistEdges.length > 0
        ? watchlistEdges
        : listEdges.length > 0
          ? listEdges
          : jsonLdEdges;

      if (edges.length > 0) {
        const results = await Promise.all(edges.map(async (edge) => {
          const local = [];
          const node = edge?.listItem || edge?.node || edge;
          const titleNode = node?.title || node;

          const title = titleNode?.titleText?.text || titleNode?.originalTitleText?.text;
          const poster = titleNode?.primaryImage?.url;
          const titleType = (titleNode?.titleType?.id || '').toLowerCase();
          const releaseYear = titleNode?.releaseYear?.year;
          const imdbId = titleNode?.id || `imdb_${slugify(title)}`; // tt... veya slug fallback

          if (!title) return local;

          const isSeries = titleType.includes('tvseries') ||
                           titleType.includes('tvminiseries') ||
                           titleType.includes('tvepisode');

          if (isSeries) {
            console.log(`🔍 Dizi: ${title}`);
            const seriesData = await fetchSeriesDetails(title).catch(() => null);

            if (seriesData?.episodes?.length > 0) {
              seriesData.episodes.forEach(ep => {
                local.push({
                  // Stabil ID: tt1234567_S01E02
                  id: episodeId(imdbId, ep.season, ep.episodeNumber),
                  title: `${title} - S${String(ep.season).padStart(2,'0')}E${String(ep.episodeNumber).padStart(2,'0')}: ${ep.name}`,
                  originalTitle: title,
                  date: null,
                  dateUnknown: isWatched,
                  type: 'series',
                  status: isWatched ? 'watched' : 'planned',
                  poster: seriesData.poster || poster,
                  year: releaseYear ?? null,
                  episode: ep.episodeNumber,
                  season: ep.season,
                  airDate: ep.airDate,
                  source: 'imdb'
                });
              });
              console.log(`✅ ${seriesData.totalSeasons} sezon, ${seriesData.episodes.length} bölüm`);
            } else {
              local.push({
                id: imdbId,
                title,
                date: null,
                dateUnknown: isWatched,
                type: 'series',
                status: isWatched ? 'watched' : 'planned',
                poster,
                year: releaseYear ?? null,
                source: 'imdb'
              });
            }
          } else {
            const movieDetails = await fetchMovieDetails(title).catch(() => null);
            local.push({
              id: imdbId, // Stabil: tt1234567
              title,
              date: null,
              dateUnknown: isWatched,
              type: 'movie',
              status: isWatched ? 'watched' : 'planned',
              poster: movieDetails?.poster || poster,
              year: releaseYear ?? null,
              airDate: movieDetails?.releaseDate || null,
              source: 'imdb'
            });
          }
          return local;
        }));

        items.push(...results.flat());
        if (items.length === 0) {
          throw new Error('IMDb list structure was not recognized. Export the list as CSV and import it in My Queue.');
        }
        console.log(`🎬 IMDb (structured data): ${items.length} öğe`);
        return items;
      }
    } catch (e) {
      console.warn('⚠️ IMDb structured data parse hatası:', e);
    }
  }

  // ✅ YÖNTEM 2: Modern HTML
  const modernNodes = doc.querySelectorAll('.ipc-metadata-list-summary-item');
  if (modernNodes.length > 0) {
    const results = await Promise.all(Array.from(modernNodes).map(async (node) => {
      const local = [];
      const rawTitle = node.querySelector('.ipc-title__text')?.textContent ?? '';
      const title = rawTitle.replace(/^\d+\.\s+/, '').trim();
      const poster = node.querySelector('img.ipc-image')?.getAttribute('src');
      const titleLink = node.querySelector('a[href*="/title/tt"]');
      const imdbId = titleLink?.getAttribute('href')?.match(/\/title\/(tt\d+)/)?.[1];
      const isSeries = node.textContent.includes('TV Series');

      if (!title) return local;

      const baseId = imdbId || `imdb_${slugify(title)}`;

      if (isSeries) {
        const seriesData = await fetchSeriesDetails(title).catch(() => null);
        if (seriesData?.episodes?.length > 0) {
          seriesData.episodes.forEach(ep => {
            local.push({
              id: episodeId(baseId, ep.season, ep.episodeNumber),
              title: `${title} - S${String(ep.season).padStart(2,'0')}E${String(ep.episodeNumber).padStart(2,'0')}: ${ep.name}`,
              originalTitle: title,
              date: null,
              dateUnknown: isWatched,
              type: 'series',
              status: isWatched ? 'watched' : 'planned',
              poster: seriesData.poster || poster,
              episode: ep.episodeNumber,
              season: ep.season,
              airDate: ep.airDate,
              source: 'imdb'
            });
          });
        }
      } else {
        const movieDetails = await fetchMovieDetails(title).catch(() => null);
        local.push({
          id: baseId,
          title,
          date: null,
          dateUnknown: isWatched,
          type: 'movie',
          status: isWatched ? 'watched' : 'planned',
          poster: movieDetails?.poster || poster,
          airDate: movieDetails?.releaseDate,
          source: 'imdb'
        });
      }
      return local;
    }));

    items.push(...results.flat());
  }

  // ✅ YÖNTEM 3: Eski HTML
  if (items.length === 0) {
    const legacyNodes = doc.querySelectorAll('.lister-item');
    const results = await Promise.all(Array.from(legacyNodes).map(async (node) => {
      const local = [];
      const titleLink = node.querySelector('.lister-item-header a');
      const title = titleLink?.textContent?.trim();
      const poster = node.querySelector('.lister-item-image img')?.getAttribute('src');
      const imdbId = titleLink?.getAttribute('href')?.match(/\/title\/(tt\d+)/)?.[1];
      const isSeries = node.textContent.includes('Series');

      if (!title) return local;

      const baseId = imdbId || `imdb_${slugify(title)}`;

      if (isSeries) {
        const seriesData = await fetchSeriesDetails(title).catch(() => null);
        if (seriesData?.episodes?.length > 0) {
          seriesData.episodes.forEach(ep => {
            local.push({
              id: episodeId(baseId, ep.season, ep.episodeNumber),
              title: `${title} - S${String(ep.season).padStart(2,'0')}E${String(ep.episodeNumber).padStart(2,'0')}: ${ep.name}`,
              originalTitle: title,
              date: null,
              dateUnknown: isWatched,
              type: 'series',
              status: isWatched ? 'watched' : 'planned',
              poster: seriesData.poster || poster,
              episode: ep.episodeNumber,
              season: ep.season,
              airDate: ep.airDate,
              source: 'imdb'
            });
          });
        }
      } else {
        const movieDetails = await fetchMovieDetails(title).catch(() => null);
        local.push({
          id: baseId,
          title,
          date: null,
          dateUnknown: isWatched,
          type: 'movie',
          status: isWatched ? 'watched' : 'planned',
          poster: movieDetails?.poster || poster,
          airDate: movieDetails?.releaseDate,
          source: 'imdb'
        });
      }
      return local;
    }));

    items.push(...results.flat());
  }

  if (items.length === 0 && (sourceType === 'planned_movies' || sourceType === 'watched_history')) {
    throw new Error('IMDb list structure was not recognized. Export the list as CSV and import it in My Queue.');
  }

  console.log(`🎬 IMDb (HTML): ${items.length} öğe`);
  return items;
};