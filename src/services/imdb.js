// src/services/imdb.js
import { fetchHtmlContent } from './proxy';
import { parseManualData } from './parser';

export const syncIMDbWatchlist = async (url) => {
  // Proxy üzerinden HTML çek
  const html = await fetchHtmlContent(url);
  
  if (!html) {
    console.warn("⚠️ HTML alınamadı, analiz atlanıyor.");
    return [];
  }
  
  return parseManualData(html, 'planned_movies', 'html');
};