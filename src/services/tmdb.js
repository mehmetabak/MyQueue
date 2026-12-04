// src/services/tmdb.js

const API_KEY = import.meta.env?.VITE_TMDB_API_KEY;
const BASE_URL = "https://api.themoviedb.org/3";
const IMAGE_BASE = "https://image.tmdb.org/t/p/w200";

// Yardımcı: Gecikme (Rate Limit yememek için)
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

export const fetchPoster = async (title, type) => {
  if (!API_KEY) return null;
  try {
    await delay(100); // Rate limit koruması
    const searchType = type === 'series' ? 'tv' : 'movie';
    const res = await fetch(`${BASE_URL}/search/${searchType}?api_key=${API_KEY}&query=${encodeURIComponent(title)}`);
    const data = await res.json();
    if (data.results?.[0]?.poster_path) {
      return `${IMAGE_BASE}${data.results[0].poster_path}`;
    }
    return null;
  } catch (err) {
    console.warn(`⚠️ TMDB Poster hatası (${title}):`, err.message);
    return null;
  }
};

// Dizi Detaylarını ve Tüm Sezonların Bölümlerini Çek
export const fetchSeriesDetails = async (title, maxSeasons = 19) => {
  if (!API_KEY) return null;
  try {
    // 1. Diziyi Ara ve ID bul
    await delay(100);
    const searchRes = await fetch(`${BASE_URL}/search/tv?api_key=${API_KEY}&query=${encodeURIComponent(title)}`);
    const searchData = await searchRes.json();
    
    if (!searchData.results || searchData.results.length === 0) {
      console.warn(`⚠️ Dizi bulunamadı: ${title}`);
      return null;
    }
    
    const show = searchData.results[0];
    const showId = show.id;

    // 2. Dizi Detaylarını Çek (kaç sezon var?)
    await delay(100);
    const showRes = await fetch(`${BASE_URL}/tv/${showId}?api_key=${API_KEY}`);
    const showData = await showRes.json();
    
    const totalSeasons = Math.min(showData.number_of_seasons || 1, maxSeasons);
    const poster = show.poster_path ? `${IMAGE_BASE}${show.poster_path}` : null;

    console.log(`📺 ${title}: ${totalSeasons} sezon bulundu (max: ${maxSeasons})`);

    // 3. Tüm Sezonların Bölümlerini Çek
    const allEpisodes = [];
    
    for (let seasonNum = 1; seasonNum <= totalSeasons; seasonNum++) {
      try {
        await delay(150); // API koruması
        const seasonRes = await fetch(`${BASE_URL}/tv/${showId}/season/${seasonNum}?api_key=${API_KEY}`);
        const seasonData = await seasonRes.json();

        if (seasonData.episodes && seasonData.episodes.length > 0) {
          seasonData.episodes.forEach(ep => {
            allEpisodes.push({
              season: seasonNum,
              episodeNumber: ep.episode_number,
              name: ep.name || `Episode ${ep.episode_number}`,
              airDate: ep.air_date, // "2024-04-12" formatında
              overview: ep.overview,
              stillPath: ep.still_path ? `${IMAGE_BASE}${ep.still_path}` : null
            });
          });
          console.log(`  ✅ Sezon ${seasonNum}: ${seasonData.episodes.length} bölüm`);
        }
      } catch (seasonErr) {
        console.warn(`⚠️ Sezon ${seasonNum} alınamadı:`, seasonErr.message);
      }
    }

    if (allEpisodes.length === 0) {
      console.warn(`⚠️ ${title} için bölüm bulunamadı`);
      return null;
    }

    console.log(`✅ ${title}: Toplam ${totalSeasons} sezon, ${allEpisodes.length} bölüm alındı`);

    return {
      poster,
      totalSeasons,
      episodes: allEpisodes
    };

  } catch (error) {
    console.warn(`❌ TMDB Dizi hatası (${title}):`, error.message);
    return null;
  }
};

// Film Detaylarını Çek (çıkış tarihi için)
export const fetchMovieDetails = async (title) => {
  if (!API_KEY) return null;
  try {
    await delay(100);
    const searchRes = await fetch(`${BASE_URL}/search/movie?api_key=${API_KEY}&query=${encodeURIComponent(title)}`);
    const searchData = await searchRes.json();
    
    if (!searchData.results || searchData.results.length === 0) {
      return null;
    }
    
    const movie = searchData.results[0];
    
    return {
      id: movie.id,
      title: movie.title,
      poster: movie.poster_path ? `${IMAGE_BASE}${movie.poster_path}` : null,
      releaseDate: movie.release_date, // "2024-12-25" formatı
      overview: movie.overview,
      voteAverage: movie.vote_average
    };
  } catch (err) {
    console.warn(`⚠️ TMDB Film hatası (${title}):`, err.message);
    return null;
  }
};