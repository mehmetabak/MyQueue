// api/goodreads.js
import process from 'node:process';
import { getProxyTargetUrl } from './proxyTarget.js';

export default async function handler(req, res) {
  try {
    const targetUrl = getProxyTargetUrl(req, '/api/goodreads', 'https://www.goodreads.com');
    targetUrl.searchParams.delete('key');
    const apiKey = process.env.GOODREADS_API_KEY || process.env.VITE_GR_KEY;
    if (!apiKey) {
      return res.status(500).send('GOODREADS_API_KEY is not configured on the server.');
    }
    targetUrl.searchParams.set('key', apiKey);

    const response = await fetch(targetUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
        'Accept': 'application/xml,text/xml,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        'Cache-Control': 'no-cache',
      }
    });

    const data = await response.text();
    res.setHeader('X-Proxy-Upstream-Status', String(response.status));
    res.setHeader('Content-Type', response.headers.get('content-type') || 'application/xml');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.status(response.status).send(data);
  } catch (error) {
    res.status(error.statusCode || 502)
      .send(`Goodreads Proxy Hatası: ${error.message}`);
  }
}