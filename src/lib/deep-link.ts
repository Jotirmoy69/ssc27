/** Hash format: `#a=<albumId>` or `#a=<albumId>&p=<photoKey>`. */
export type DeepLink = { albumId: string; photoKey: string | null };

export function buildHash(albumId: string | null, photoKey?: string | null): string {
  if (!albumId) return '';
  const params = new URLSearchParams({ a: albumId });
  if (photoKey) params.set('p', photoKey);
  return `#${params.toString()}`;
}

export function parseHash(hash: string): DeepLink | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const albumId = params.get('a');
  if (!albumId) return null;
  return { albumId, photoKey: params.get('p') };
}

export function buildShareUrl(albumId: string, photoKey: string): string {
  return `${window.location.origin}${window.location.pathname}${buildHash(albumId, photoKey)}`;
}
