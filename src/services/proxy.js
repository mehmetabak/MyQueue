// src/services/proxy.js

export const fetchHtmlContent = async (originalUrl) => {
  try {
    const url = new URL(originalUrl);
    const imdb = ['imdb.com', 'www.imdb.com'].includes(url.hostname);
    const goodreads = ['goodreads.com', 'www.goodreads.com'].includes(url.hostname);
    if (url.protocol !== 'https:' || (!imdb && !goodreads)) {
      throw new Error('Only HTTPS IMDb and Goodreads URLs are supported.');
    }

    const source = imdb ? 'IMDb' : 'Goodreads';
    const targetPath = imdb ? '/api/imdb' : '/api/goodreads';
    const query = new URLSearchParams(url.searchParams);
    query.delete('key');
    query.set('sourcePath', url.pathname);
    const requestUrl = `${targetPath}?${query.toString()}`;
    const response = await fetch(requestUrl);
    if (!response.ok) {
      const upstreamStatus = response.headers.get('x-proxy-upstream-status');
      throw new Error(upstreamStatus
        ? `${source} upstream returned HTTP ${upstreamStatus}.`
        : `${source} API returned HTTP ${response.status}.`);
    }

    const text = await response.text();
    if (text.length < 100 || /captcha|robot check|unusual traffic|access denied/i.test(text)) {
      throw new Error(`${source} blocked the request or returned an incomplete page. Use an IMDb CSV export if this is IMDb.`);
    }
    return text;
  } catch (error) {
    throw new Error(`IMDb/Goodreads sync failed: ${error.message}`);
  }
};