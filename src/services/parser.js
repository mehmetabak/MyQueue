// src/services/parser.js
import { fetchSeriesDetails, fetchMovieDetails } from './tmdb.js';

// ─── ID Stratejisi ────────────────────────────────────────────────────────────
// Stabil ID = her sync'te aynı anahtar → localStorage tarihleri korunur.
//
//  Film/Dizi (IMDb)  → titleNode.id  (tt1234567)
//  Bölüm             → tt1234567_S01E02
//  Kitap → slug(title)
//  Fallback          → slug(title)   (generateUniqueId ARTIK YOK)

const slugify = (str = '') =>
  str.toLowerCase().trim().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

const episodeId = (imdbId, season, ep) =>
  `${imdbId}_S${String(season).padStart(2,'0')}E${String(ep).padStart(2,'0')}`;

const textValue = (value) => typeof value === 'string' ? value : value?.text;

const getTitleText = (node) =>
  textValue(node?.titleText) ||
  textValue(node?.originalTitleText) ||
  textValue(node?.primaryTitle) ||
  textValue(node?.title) ||
  textValue(node?.name);

const getImdbId = (node) => {
  const value = node?.id || node?.url || node?.['@id'];
  return typeof value === 'string'
    ? value.match(/\b(tt\d+)\b/)?.[1]
    : undefined;
};

const normalizeImdbEdge = (entry) => {
  const node = entry?.listItem || entry?.node || entry?.item || entry;
  const nestedTitle = node?.title && typeof node.title === 'object' ? node.title : node;
  const title = getTitleText(nestedTitle) || (typeof node?.title === 'string' ? node.title : '');
  const imdbId = getImdbId(nestedTitle) || getImdbId(node) || getImdbId(entry);
  if (!title.trim() || !imdbId) return null;

  const rawType = nestedTitle?.titleType?.id ||
    nestedTitle?.titleType ||
    node?.titleType?.id ||
    node?.titleType ||
    '';
  const image = nestedTitle?.primaryImage || nestedTitle?.image || node?.primaryImage || node?.image;
  const yearValue = nestedTitle?.releaseYear?.year ??
    (typeof nestedTitle?.releaseYear === 'number' || typeof nestedTitle?.releaseYear === 'string'
      ? nestedTitle.releaseYear
      : nestedTitle?.year) ??
    node?.releaseYear?.year ??
    node?.year;

  return {
    listItem: {
      id: imdbId,
      titleText: { text: title.trim() },
      originalTitleText: { text: title.trim() },
      titleType: { id: typeof rawType === 'string' ? rawType : '' },
      primaryImage: { url: typeof image === 'string' ? image : image?.url },
      releaseYear: { year: Number(String(yearValue ?? '').slice(0, 4)) || null }
    }
  };
};

const extractNestedImdbEdges = (value) => {
  const edges = [];
  const seen = new Set();
  const visit = (candidate) => {
    if (Array.isArray(candidate)) {
      candidate.forEach(visit);
      return;
    }
    if (!candidate || typeof candidate !== 'object') return;

    const edge = normalizeImdbEdge(candidate);
    if (edge && !seen.has(edge.listItem.id)) {
      seen.add(edge.listItem.id);
      edges.push(edge);
    }
    Object.values(candidate).forEach(visit);
  };

  visit(value);
  return edges;
};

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
        const title = getTitleText(item);
        const url = item?.url || item?.['@id'] || entry?.url;
        const imdbId = getImdbId(item) || getImdbId({ url });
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
export const parseManualData = async (content, sourceType) => {
  if (!content) return [];
  const items = [];
  const parser = new DOMParser();

  console.log(`🔧 [${sourceType}] Parser Çalışıyor...`);

  // ── IMDb HTML ─────────────────────────────────────────────────────────────
  const doc = parser.parseFromString(content, 'text/html');
  const isWatched = sourceType === 'watched_history';

  // ✅ YÖNTEM 1: __NEXT_DATA__ JSON
  const nextDataScript = doc.querySelector('script#__NEXT_DATA__');
  const embeddedJsonScripts = Array.from(doc.querySelectorAll('script[type="application/json"]'));
  const embeddedJson = embeddedJsonScripts.flatMap((script) => {
    try {
      return [JSON.parse(script.textContent)];
    } catch {
      return [];
    }
  });
  const jsonLdEdges = extractJsonLdListEdges(
    Array.from(doc.querySelectorAll('script[type="application/ld+json"]'))
  );
  if (nextDataScript || embeddedJson.length > 0 || jsonLdEdges.length > 0) {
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

      const explicitEdges = watchlistEdges.length > 0
        ? watchlistEdges
        : listEdges.length > 0
          ? listEdges
          : jsonLdEdges;
      let edges = explicitEdges
        .map(normalizeImdbEdge)
        .filter(Boolean);
      if (edges.length === 0) {
        edges = extractNestedImdbEdges([json, ...embeddedJson]);
      }

      if (edges.length > 0) {
        const results = await Promise.all(edges.map(async (edge) => {
          const local = [];
          const node = edge?.listItem || edge?.node || edge;
          const titleNode = node?.title && typeof node.title === 'object' ? node.title : node;
          const title = getTitleText(titleNode) ||
            (typeof node?.title === 'string' ? node.title : '');
          const poster = titleNode?.primaryImage?.url;
          const titleType = (titleNode?.titleType?.id || titleNode?.titleType || '')
            .toLowerCase()
            .replace(/[\s_-]+/g, '');
          const releaseYearValue = titleNode?.releaseYear?.year ??
            (typeof titleNode?.releaseYear === 'number' || typeof titleNode?.releaseYear === 'string'
              ? titleNode.releaseYear
              : titleNode?.year);
          const releaseYear = Number(String(releaseYearValue ?? '').slice(0, 4)) || null;
          const imdbId = getImdbId(titleNode) || getImdbId(node) || `imdb_${slugify(title)}`;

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

  if (items.length === 0) {
    const scopedTitleLinks = Array.from(doc.querySelectorAll(
      'main a[href*="/title/tt"], #main a[href*="/title/tt"], ' +
      '.ipc-metadata-list a[href*="/title/tt"], .lister-list a[href*="/title/tt"]'
    ));
    const titleLinks = scopedTitleLinks.length > 0
      ? scopedTitleLinks
      : Array.from(doc.querySelectorAll('a[href*="/title/tt"]'));
    const seenIds = new Set();
    const results = await Promise.all(titleLinks.map(async (link) => {
      const local = [];
      const href = link.getAttribute('href') || '';
      const imdbId = getImdbId({ url: href });
      if (!imdbId || seenIds.has(imdbId)) return local;

      const row = link.closest(
        '.ipc-metadata-list-summary-item, .lister-item, li, article, tr, [data-testid*="title"]'
      ) || link.parentElement;
      const sectionHeading = link.closest('section')?.querySelector('h2, h3')?.textContent || '';
      if (/\b(more like this|related titles|recommended|you may also like)\b/i.test(sectionHeading)) {
        return local;
      }
      const title = (
        row?.querySelector('.ipc-title__text')?.textContent ||
        link.getAttribute('aria-label') ||
        link.getAttribute('title') ||
        link.textContent ||
        ''
      )
        .replace(/^\d+\.\s+/, '')
        .replace(/\s*\((?:19|20)\d{2}\)\s*$/, '')
        .trim();
      if (!title) return local;
      seenIds.add(imdbId);

      const rowText = row?.textContent || '';
      const isSeries = /\bTV\s+(?:Mini\s+)?Series\b|\bTV Episode\b/i.test(rowText);
      const poster = row?.querySelector('img')?.getAttribute('src') ||
        row?.querySelector('img')?.getAttribute('data-src');
      const year = Number(rowText.match(/\b((?:19|20)\d{2})\b/)?.[1]) || null;

      if (isSeries) {
        const seriesData = await fetchSeriesDetails(title).catch(() => null);
        if (seriesData?.episodes?.length > 0) {
          seriesData.episodes.forEach((episode) => {
            local.push({
              id: episodeId(imdbId, episode.season, episode.episodeNumber),
              title: `${title} - S${String(episode.season).padStart(2, '0')}E${String(episode.episodeNumber).padStart(2, '0')}: ${episode.name}`,
              originalTitle: title,
              date: null,
              dateUnknown: isWatched,
              type: 'series',
              status: isWatched ? 'watched' : 'planned',
              poster: seriesData.poster || poster,
              year,
              episode: episode.episodeNumber,
              season: episode.season,
              airDate: episode.airDate,
              source: 'imdb'
            });
          });
        } else {
          local.push({
            id: imdbId,
            title,
            date: null,
            dateUnknown: isWatched,
            type: 'series',
            status: isWatched ? 'watched' : 'planned',
            poster,
            year,
            source: 'imdb'
          });
        }
      } else {
        const movieDetails = await fetchMovieDetails(title).catch(() => null);
        local.push({
          id: imdbId,
          title,
          date: null,
          dateUnknown: isWatched,
          type: 'movie',
          status: isWatched ? 'watched' : 'planned',
          poster: movieDetails?.poster || poster,
          year,
          airDate: movieDetails?.releaseDate || null,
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