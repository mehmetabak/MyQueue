// src/services/parser.js
import { format } from 'date-fns';
import { fetchSeriesDetails, fetchMovieDetails } from './tmdb';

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

// ─── Yardımcılar ──────────────────────────────────────────────────────────────
// İzlenmiş ama IMDb'de dateAdded yoksa → null döndür.
// Scheduler, localStorage'da kayıtlı tarih varsa onu kullanır;
// yoksa rastgele geçmiş tarih üretip kaydeder (bir kez).
const watchedDateOrNull = (dateAdded) =>
  dateAdded ? dateAdded.split('T')[0] : null;

export const parseManualData = async (content, sourceType, formatType) => {
  if (!content) return [];
  const items = [];
  const parser = new DOMParser();

  console.log(`🔧 [${sourceType}] Parser Çalışıyor...`);

  // ── GOODREADS RSS ─────────────────────────────────────────────────────────
  if (formatType === 'rss') {
    const xmlDoc = parser.parseFromString(content, 'text/xml');
    xmlDoc.querySelectorAll('item').forEach(node => {
      const title = node.querySelector('title')?.textContent;
      const poster = node.querySelector('book_image_url')?.textContent;
      const userReadAt = node.querySelector('user_read_at')?.textContent;
      const pubDate = node.querySelector('pubDate')?.textContent;

      let finalDate = null;
      let status = 'planned';

      if (sourceType === 'books_reading') {
        status = 'reading';
        finalDate = format(new Date(), 'yyyy-MM-dd');
      } else if (sourceType === 'watched_books') {
        status = 'watched';
        // Gerçek tarih varsa kullan, yoksa null → scheduler localStorage'dan alır/üretir
        if (userReadAt && userReadAt.length > 5) {
          finalDate = new Date(userReadAt).toISOString().split('T')[0];
        } else if (pubDate) {
          finalDate = new Date(pubDate).toISOString().split('T')[0];
        }
        // null bırak → scheduler halleder
      }

      if (title) {
        items.push({
          id: `book_${slugify(title)}`, // Stabil: title değişmediği sürece aynı
          title,
          date: finalDate,
          type: 'book',
          status,
          poster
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
  if (nextDataScript) {
    try {
      const json = JSON.parse(nextDataScript.textContent);

      const watchlistEdges =
        json?.props?.pageProps?.mainColumnData?.predefinedList?.titleListItemSearch?.edges ||
        json?.props?.pageProps?.listData?.titleListItemSearch?.edges || [];

      const listEdges =
        json?.props?.pageProps?.mainColumnData?.list?.titleListItemSearch?.edges ||
        json?.props?.pageProps?.listData?.items?.edges ||
        json?.props?.pageProps?.list?.titleListItemSearch?.edges ||
        json?.props?.pageProps?.list?.items?.edges ||
        json?.props?.pageProps?.mainColumnData?.titleListItemSearch?.edges || [];

      const edges = watchlistEdges.length > 0 ? watchlistEdges : listEdges;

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

          const dateAdded = edge?.dateAdded || null;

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
                  // watched_history ise dateAdded varsa kullan, yoksa null (scheduler halleder)
                  date: isWatched ? watchedDateOrNull(dateAdded) : null,
                  type: 'series',
                  status: isWatched ? 'watched' : 'planned',
                  poster: seriesData.poster || poster,
                  year: releaseYear ?? null,
                  episode: ep.episodeNumber,
                  season: ep.season,
                  airDate: ep.airDate
                });
              });
              console.log(`✅ ${seriesData.totalSeasons} sezon, ${seriesData.episodes.length} bölüm`);
            } else {
              local.push({
                id: imdbId,
                title,
                date: isWatched ? watchedDateOrNull(dateAdded) : null,
                type: 'series',
                status: isWatched ? 'watched' : 'planned',
                poster,
                year: releaseYear ?? null
              });
            }
          } else {
            const movieDetails = await fetchMovieDetails(title).catch(() => null);
            local.push({
              id: imdbId, // Stabil: tt1234567
              title,
              date: isWatched ? watchedDateOrNull(dateAdded) : null,
              type: 'movie',
              status: isWatched ? 'watched' : 'planned',
              poster: movieDetails?.poster || poster,
              year: releaseYear ?? null,
              airDate: movieDetails?.releaseDate || null
            });
          }
          return local;
        }));

        items.push(...results.flat());
        console.log(`🎬 IMDb (__NEXT_DATA__): ${items.length} öğe`);
        return items;
      }
    } catch (e) {
      console.warn('⚠️ __NEXT_DATA__ parse hatası:', e);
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
      const isSeries = node.textContent.includes('TV Series');

      if (!title) return local;

      const baseId = `imdb_${slugify(title)}`; // Stabil slug

      if (isSeries) {
        const seriesData = await fetchSeriesDetails(title).catch(() => null);
        if (seriesData?.episodes?.length > 0) {
          seriesData.episodes.forEach(ep => {
            local.push({
              id: episodeId(baseId, ep.season, ep.episodeNumber),
              title: `${title} - S${String(ep.season).padStart(2,'0')}E${String(ep.episodeNumber).padStart(2,'0')}: ${ep.name}`,
              originalTitle: title,
              date: isWatched ? null : null, // scheduler halleder
              type: 'series',
              status: isWatched ? 'watched' : 'planned',
              poster: seriesData.poster || poster,
              episode: ep.episodeNumber,
              season: ep.season,
              airDate: ep.airDate
            });
          });
        }
      } else {
        const movieDetails = await fetchMovieDetails(title).catch(() => null);
        local.push({
          id: baseId,
          title,
          date: null, // scheduler halleder
          type: 'movie',
          status: isWatched ? 'watched' : 'planned',
          poster: movieDetails?.poster || poster,
          airDate: movieDetails?.releaseDate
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
      const title = node.querySelector('.lister-item-header a')?.textContent?.trim();
      const poster = node.querySelector('.lister-item-image img')?.getAttribute('src');
      const isSeries = node.textContent.includes('Series');

      if (!title) return local;

      const baseId = `imdb_${slugify(title)}`;

      if (isSeries) {
        const seriesData = await fetchSeriesDetails(title).catch(() => null);
        if (seriesData?.episodes?.length > 0) {
          seriesData.episodes.forEach(ep => {
            local.push({
              id: episodeId(baseId, ep.season, ep.episodeNumber),
              title: `${title} - S${String(ep.season).padStart(2,'0')}E${String(ep.episodeNumber).padStart(2,'0')}: ${ep.name}`,
              originalTitle: title,
              date: null,
              type: 'series',
              status: isWatched ? 'watched' : 'planned',
              poster: seriesData.poster || poster,
              episode: ep.episodeNumber,
              season: ep.season,
              airDate: ep.airDate
            });
          });
        }
      } else {
        const movieDetails = await fetchMovieDetails(title).catch(() => null);
        local.push({
          id: baseId,
          title,
          date: null,
          type: 'movie',
          status: isWatched ? 'watched' : 'planned',
          poster: movieDetails?.poster || poster,
          airDate: movieDetails?.releaseDate
        });
      }
      return local;
    }));

    items.push(...results.flat());
  }

  console.log(`🎬 IMDb (HTML): ${items.length} öğe`);
  return items;
};