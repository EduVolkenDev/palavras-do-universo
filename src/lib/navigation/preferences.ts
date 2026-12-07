/** Keep visible preferences when moving between product pages. */
export function withNavigationPreferences(path: string, locale: string, currency: string) {
  if (!path.startsWith('/') || path.startsWith('//')) return path;
  const url = new URL(path, 'https://palavrasdouniverso.com');
  url.searchParams.set('lang', locale === 'en' ? 'en' : 'pt');
  url.searchParams.set('currency', currency);
  return `${url.pathname}${url.search}${url.hash}`;
}
