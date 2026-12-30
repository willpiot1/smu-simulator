// Build a same-origin capture URL without duplicate path slashes.
export function joinUrl(base, suffix = '') {
  const url = new URL(base);
  const text = String(suffix).trim();
  if (/^[a-z][a-z\d+.-]*:/i.test(text)) throw new Error('Capture path must be relative');

  const hashAt = text.indexOf('#');
  const hash = hashAt >= 0 ? text.slice(hashAt + 1) : '';
  const beforeHash = hashAt >= 0 ? text.slice(0, hashAt) : text;
  const queryAt = beforeHash.indexOf('?');
  const pathname = queryAt >= 0 ? beforeHash.slice(0, queryAt) : beforeHash;
  const query = queryAt >= 0 ? beforeHash.slice(queryAt + 1) : '';

  const parts = [url.pathname, pathname].flatMap(p => p.split('/')).filter(Boolean);
  let joined = '/' + parts.join('/');
  if (parts.length && (pathname.endsWith('/') || (!pathname && url.pathname.endsWith('/')))) joined += '/';
  url.pathname = joined;
  if (query) url.search = url.search ? url.search + '&' + query : '?' + query;
  if (hashAt >= 0) url.hash = hash;
  return url.href;
}
