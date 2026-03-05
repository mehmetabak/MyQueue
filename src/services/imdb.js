// src/services/imdb.js
import { fetchHtmlContent } from './proxy';
import { analyzeContent } from './gemini';

export const syncIMDbWatchlist = async (url) => {
  // Proxy üzerinden HTML çek
  const html = await fetchHtmlContent(url);
  
  if (!html) {
    console.warn("⚠️ HTML alınamadı, analiz atlanıyor.");
    return [];
  }
  
  // Gemini ile analiz et
  return await analyzeContent(html, "IMDb Watchlist");
};