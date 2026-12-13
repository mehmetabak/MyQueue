// src/services/proxy.js

export const fetchHtmlContent = async (originalUrl) => {
  try {
    const url = new URL(originalUrl);
    const imdb = ['imdb.com', 'www.imdb.com'].includes(url.hostname);
    if (url.protocol !== 'https:' || !imdb) {
      throw new Error('Only HTTPS IMDb URLs are supported.');
    }

    const source = 'IMDb';
    const targetPath = '/api/imdb';
    const query = new URLSearchParams(url.searchParams);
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
    if (/javascript is disabled|not a robot|enable javascript|captcha|robot check|unusual traffic|access denied/i.test(text)) {
      throw new Error('IMDb requires JavaScript bot verification. Server-side sync cannot complete this request; export the list as CSV and import it in My Queue.');
    }
    if (text.length < 100) {
      throw new Error(`${source} blocked the request or returned an incomplete page. Use an IMDb CSV export if this is IMDb.`);
    }
    return text;
  } catch (error) {
    throw new Error(`IMDb sync failed: ${error.message}`);
  }
};