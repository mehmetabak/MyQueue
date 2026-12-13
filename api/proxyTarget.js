class InvalidProxyTargetError extends Error {
  statusCode = 400;
}

export const getProxyTargetUrl = (req, sourcePrefix, origin) => {
  const requestUrl = new URL(req.url, 'http://localhost');
  const sourcePath = requestUrl.searchParams.get('sourcePath') ??
    requestUrl.pathname.replace(sourcePrefix, '');

  if (!sourcePath.startsWith('/') || sourcePath.startsWith('//')) {
    throw new InvalidProxyTargetError('Invalid source path.');
  }

  const targetUrl = new URL(sourcePath, origin);
  if (targetUrl.origin !== origin) {
    throw new InvalidProxyTargetError('Invalid source origin.');
  }

  const query = new URLSearchParams(requestUrl.searchParams);
  query.delete('sourcePath');
  targetUrl.search = query.toString();
  return targetUrl;
};
