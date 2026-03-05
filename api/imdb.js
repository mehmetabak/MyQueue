// api/imdb.js
export default async function handler(req, res) {
  // Gelen isteğin URL'sini alıp IMDb hedefine çeviriyoruz
  const targetPath = req.url.replace('/api-imdb', '');
  const targetUrl = `https://www.imdb.com${targetPath}`;

  try {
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
    res.status(502).send(`IMDb Proxy Hatası: ${error.message}`);
  }
}