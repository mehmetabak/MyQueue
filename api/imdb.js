// api/imdb.js
import { getProxyTargetUrl } from './proxyTarget.js';

export default async function handler(req, res) {
  try {
    const targetUrl = getProxyTargetUrl(req, '/api/imdb', 'https://www.imdb.com');
    const response = await fetch(targetUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        'Cache-Control': 'no-cache',
      }
    });

    const data = await response.text();
    
    res.setHeader('Content-Type', response.headers.get('content-type') || 'text/html');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.status(response.status).send(data);
  } catch (error) {
    res.status(error.statusCode || 502)
      .send(`IMDb Proxy Hatası: ${error.message}`);
  }
}