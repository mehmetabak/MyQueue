/* eslint-disable no-undef */
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react-swc'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa' // PWA EKLENTİSİ
import https from 'node:https'
import http from 'node:http'
import { URL } from 'node:url'
import zlib from 'node:zlib'
import { getProxyTargetUrl } from './api/proxyTarget.js'

const IMDB_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
  'Accept-Encoding': 'gzip, deflate, br',
  'Referer': 'https://www.imdb.com/',
  'Cache-Control': 'no-cache',
  'Sec-Fetch-Dest': 'document',
  'Sec-Fetch-Mode': 'navigate',
  'Sec-Fetch-Site': 'same-origin',
  'Upgrade-Insecure-Requests': '1',
};

const GOODREADS_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  'Accept': 'application/xml,text/xml,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
  'Accept-Encoding': 'gzip, deflate, br',
  'Cache-Control': 'no-cache',
};

// Node ile redirect takip eden fetcher (retry + timeout destekli)
function nodeFetch(targetUrl, headers, redirectCount = 0, retryCount = 0) {
  return new Promise((resolve, reject) => {
    if (redirectCount > 5) return reject(new Error('Çok fazla redirect'));

    const parsed = new URL(targetUrl);
    const lib = parsed.protocol === 'https:' ? https : http;

    console.log(`  [proxy-plugin] → ${parsed.origin}${parsed.pathname}`);

    const req = lib.request({
      hostname: parsed.hostname,
      port: parsed.port || (parsed.protocol === 'https:' ? 443 : 80),
      path: parsed.pathname + parsed.search,
      method: 'GET',
      headers,
      rejectUnauthorized: false,
      timeout: 15000,
    }, (res) => {
      const { statusCode, headers: resHeaders } = res;
      console.log(`  [proxy-plugin] ← ${statusCode} | ${resHeaders['content-type']} | enc: ${resHeaders['content-encoding'] ?? 'none'}`);

      // Redirect takibi
      if ([301, 302, 303, 307, 308].includes(statusCode) && resHeaders.location) {
        const nextUrl = new URL(resHeaders.location, targetUrl).toString();
        const nextParsedUrl = new URL(nextUrl);
        console.log(`  [proxy-plugin] ↪ Redirect → ${nextParsedUrl.origin}${nextParsedUrl.pathname}`);
        res.resume();
        return resolve(nodeFetch(nextUrl, headers, redirectCount + 1, retryCount));
      }

      // Encoding çözme
      let stream = res;
      const enc = resHeaders['content-encoding'];
      if (enc === 'gzip')    stream = res.pipe(zlib.createGunzip());
      else if (enc === 'br') stream = res.pipe(zlib.createBrotliDecompress());
      else if (enc === 'deflate') stream = res.pipe(zlib.createInflate());

      const chunks = [];
      stream.on('data', c => chunks.push(c));
      stream.on('end', () => resolve({
        statusCode,
        contentType: resHeaders['content-type'] || 'text/html',
        body: Buffer.concat(chunks).toString('utf-8'),
      }));
      stream.on('error', reject);
    });

    // Timeout
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('İstek zaman aşımına uğradı (15s)'));
    });

    // DNS/ağ hatası → 2 kez retry
    req.on('error', async (err) => {
      if (retryCount < 2) {
        const delay = (retryCount + 1) * 1500;
        console.warn(`  [proxy-plugin] ⚠️ Hata (${err.code}), ${delay}ms sonra retry ${retryCount + 1}/2...`);
        await new Promise(r => setTimeout(r, delay));
        return resolve(nodeFetch(targetUrl, headers, redirectCount, retryCount + 1));
      }
      reject(err);
    });

    req.end();
  });
}

// Vite Plugin: /api-imdb/* ve /api-goodreads/* isteklerini Node ile karşıla
const proxyPlugin = (goodreadsApiKey) => ({
  name: 'node-proxy',
  configureServer(server) {
    server.middlewares.use(async (req, res, next) => {
      let targetUrl = null;
      let headers = null;
      let label = '';

      const requestUrl = req.url || '';
      if (requestUrl.startsWith('/api-imdb/') || /^\/api\/imdb(?:\?|$)/.test(requestUrl)) {
        targetUrl = getProxyTargetUrl(
          req,
          requestUrl.startsWith('/api-imdb/') ? '/api-imdb' : '/api/imdb',
          'https://www.imdb.com'
        ).toString();
        headers = IMDB_HEADERS;
        label = 'IMDb';
      } else if (requestUrl.startsWith('/api-goodreads/') || /^\/api\/goodreads(?:\?|$)/.test(requestUrl)) {
        targetUrl = getProxyTargetUrl(
          req,
          requestUrl.startsWith('/api-goodreads/') ? '/api-goodreads' : '/api/goodreads',
          'https://www.goodreads.com'
        );
        targetUrl.searchParams.delete('key');
        if (!goodreadsApiKey) {
          res.writeHead(500, { 'Content-Type': 'text/plain' });
          res.end('GOODREADS_API_KEY is not configured on the server.');
          return;
        }
        targetUrl.searchParams.set('key', goodreadsApiKey);
        targetUrl = targetUrl.toString();
        headers = GOODREADS_HEADERS;
        label = 'Goodreads';
      } else {
        return next();
      }

      const parsedTarget = new URL(targetUrl);
      console.log(`\n[proxy-plugin] 📡 ${label} → ${parsedTarget.origin}${parsedTarget.pathname}`);

      try {
        const result = await nodeFetch(targetUrl, headers);
        const sizeKB = (result.body.length / 1024).toFixed(2);
        console.log(`[proxy-plugin] ✅ ${label} yanıtı: ${result.statusCode} | ${sizeKB} KB`);

        res.writeHead(result.statusCode, {
          'Content-Type': result.contentType,
          'Access-Control-Allow-Origin': '*',
          ...(label === 'Goodreads'
            ? { 'X-Proxy-Upstream-Status': String(result.statusCode) }
            : {})
        });
        res.end(result.body);
      } catch (err) {
        console.error(`[proxy-plugin] ❌ ${label} Hatası:`, err.message);
        res.writeHead(502, { 'Content-Type': 'text/plain' });
        res.end(`${label} Proxy Hatası: ${err.message}`);
      }
    });
  }
});

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const goodreadsApiKey = env.GOODREADS_API_KEY || env.VITE_GR_KEY;

  return {
    plugins: [
      react(),
      tailwindcss(),
      proxyPlugin(goodreadsApiKey),

      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['logo.png', 'logo_512.png'],
        manifest: {
          name: 'My Queue',
          short_name: 'My Queue',
          description: 'Kişisel Dizi, Film ve Kitap Takip Takvimi',
          theme_color: '#1a1a1a',
          background_color: '#1a1a1a',
          display: 'standalone',
          icons: [
            {
              src: '/logo.png',
              sizes: '400x400',
              type: 'image/png'
            },
            {
              src: '/logo_512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any maskable'
            }
          ]
        }
      })
    ]
  };
});