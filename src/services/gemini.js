// src/services/gemini.js
import { GoogleGenAI } from '@google/genai';

const API_KEY = import.meta.env.VITE_GEMINI_API_KEY;
const ai = new GoogleGenAI({ apiKey: API_KEY });

export const analyzeContent = async (htmlContent, sourceType) => {
  if (!htmlContent || htmlContent.length < 1000) return [];

  console.log(`🧹 [${sourceType}] Akıllı Ayrıştırma Başlıyor...`);

  // RSS FEED (XML) İÇİN ÖZEL İŞLEM
  if (sourceType.includes('books')) {
     // RSS feed zaten temiz XML'dir, direkt metne çevirip gönderelim
     // <item> tagleri arasını alabiliriz ama Gemini halleder.
     const cleanXml = htmlContent.substring(0, 100000); // RSS küçüktür
     return await askGemini(cleanXml, 'book');
  }

  // IMDB HTML İÇİN ÖZEL TEMİZLİK (25 Öğe Sorunu Çözümü)
  const parser = new DOMParser();
  const doc = parser.parseFromString(htmlContent, 'text/html');

  // Hedef: Sadece film listesi satırlarını al.
  // IMDb'de listeler genellikle 'ipc-metadata-list-summary-item' sınıfına sahiptir.
  const listItems = doc.querySelectorAll('.ipc-metadata-list-summary-item, .lister-item');
  
  let targetedText = "";
  
  if (listItems.length > 0) {
    console.log(`🎯 ${listItems.length} adet liste elemanı tespit edildi. Sadece bunlar işlenecek.`);
    listItems.forEach(item => {
        targetedText += item.innerText + " | "; // Öğeleri birleştir
    });
  } else {
    // Eğer sınıf bulamazsa (yapı değişmişse) eski yöntem: Body al ama Scriptleri sil
    console.warn("⚠️ Liste yapısı bulunamadı, genel body temizliği yapılıyor.");
    doc.querySelectorAll('script, style, nav, footer, header').forEach(e => e.remove());
    targetedText = doc.body.innerText;
  }

  // Boşlukları temizle ve limiti 400k yap
  targetedText = targetedText.replace(/\s+/g, ' ').substring(0, 400000);

  return await askGemini(targetedText, sourceType === 'watched_history' ? 'history' : 'watchlist');
};

// Gemini İstek Fonksiyonu (Tekrarı önlemek için ayırdım)
async function askGemini(payload, mode) {
    let prompt = "";
    if (mode === 'book') {
        prompt = "Bu bir Goodreads RSS verisidir. <item> içindeki <title> (Kitap Adı) ve <pubDate> verilerini al. Format: [{'title': '...', 'type': 'book', 'status': 'planned'}]";
    } else if (mode === 'history') {
        prompt = "Bu IMDb İzlenenler listesidir. 'Watched on' tarihlerini kesin bul. Format: [{'title': '...', 'date': 'YYYY-MM-DD', 'type': 'movie', 'status': 'watched'}]";
    } else {
        prompt = "Bu IMDb İzlenecekler (Watchlist). Sadece film/dizi adını al. Tarih varsa al yoksa null yap. Format: [{'title': '...', 'date': null, 'type': 'movie', 'status': 'planned'}]";
    }

    try {
        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            config: { temperature: 0.1 },
            contents: [{ role: 'user', parts: [{ text: `
                GÖREV: JSON Listesi çıkar.
                BAĞLAM: ${prompt}
                
                ÖNEMLİ: 
                1. Listenin tamamını çıkar (Yarıda kesme).
                2. Sadece JSON Array ver.
                
                VERİ:
                ${payload}
            `}]}]
        });

        let txt = response?.candidates?.[0]?.content?.parts?.[0]?.text || "[]";
        txt = txt.replace(/```json|```/g, '').trim();
        
        const data = JSON.parse(txt);
        console.log(`✨ Gemini ${data.length} öğe çıkardı.`);
        return data;

    } catch (e) {
        console.error("Gemini Hatası:", e);
        return [];
    }
}