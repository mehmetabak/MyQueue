// src/services/proxy.js

export const fetchHtmlContent = async (originalUrl) => {
  try {
    let targetPath = originalUrl;

    if (originalUrl.includes('imdb.com')) {
      const urlObj = new URL(originalUrl);
      targetPath = `/api-imdb${urlObj.pathname}${urlObj.search}`;
    } else if (originalUrl.includes('goodreads.com')) {
      const urlObj = new URL(originalUrl);
      targetPath = `/api-goodreads${urlObj.pathname}${urlObj.search}`;
    }

    console.log(`📡 Proxy İsteği: ${targetPath}`);

    const response = await fetch(targetPath);

    // ── Response meta bilgileri ──────────────────────────────────────
    console.group(`🔍 Response Detayları [${targetPath}]`);
    console.log('Status        :', response.status, response.statusText);
    console.log('Redirected    :', response.redirected);
    console.log('Final URL     :', response.url);
    console.log('Content-Type  :', response.headers.get('content-type'));
    console.log('Content-Length:', response.headers.get('content-length'));
    console.log('X-Imdb-*      :', [...response.headers.entries()]
      .filter(([k]) => k.startsWith('x-imdb') || k.startsWith('x-amz') || k === 'server' || k === 'location')
      .reduce((o, [k, v]) => ({ ...o, [k]: v }), {}));
    console.groupEnd();

    if (!response.ok) {
      console.error(`❌ HTTP Hatası (${response.status}): ${targetPath}`);
      const errText = await response.text();
      console.error('Hata gövdesi:', errText.slice(0, 1000));
      return null;
    }

    const text = await response.text();
    const sizeKB = (text.length / 1024).toFixed(2);

    console.group(`📄 İçerik Analizi [${sizeKB} KB]`);
    console.log('İlk 800 karakter:\n', text.slice(0, 800));
    console.log('Son 300 karakter:\n', text.slice(-300));
    console.log('__NEXT_DATA__ var mı:', text.includes('__NEXT_DATA__'));
    console.log('lister-item var mı  :', text.includes('lister-item'));
    console.log('ipc-metadata var mı :', text.includes('ipc-metadata-list-summary-item'));
    console.log('<title> içeriği     :', text.match(/<title[^>]*>(.*?)<\/title>/s)?.[1]?.trim() ?? '—');
    console.log('robots/captcha söz. :', /captcha|robot|unusual.traffic|access.denied|cloudflare/i.test(text));
    console.groupEnd();

    if (text.length < 500) {
      console.warn(`⚠️ Yanıt çok küçük (${sizeKB} KB) — tam içerik yukarıda.`);
      return null;
    }

    if (originalUrl.includes('imdb.com') &&
        !text.includes('__NEXT_DATA__') &&
        !text.includes('lister-item') &&
        !text.includes('ipc-metadata-list-summary-item')) {
      console.warn(`⚠️ IMDb yanıtı (${sizeKB} KB) geldi ama beklenen veri yapısı yok — detaylar yukarıda.`);
      return null;
    }

    console.log(`✅ Çekildi! Boyut: ${sizeKB} KB`);
    return text;

  } catch (error) {
    console.error("🚨 Proxy Hatası:", error.name, error.message);
    console.error(error);
    return null;
  }
};