import goodreadsHandler from './goodreads.js';
import imdbHandler from './imdb.js';

const proxyHandlers = {
  goodreads: goodreadsHandler,
  imdb: imdbHandler
};

export default function handler(req, res) {
  const service = req.url?.match(/^\/api\/(goodreads|imdb)(?:\/|$)/)?.[1];
  const proxyHandler = proxyHandlers[service];

  if (!proxyHandler) {
    return res.status(404).send('API route not found.');
  }

  return proxyHandler(req, res);
}
