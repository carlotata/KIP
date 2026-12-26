/**
 * One place for the map tile style host.
 *
 * The app uses the free OpenFreeMap community server by default, so it has no
 * hosting cost. To move to another free or self-hosted tile host later, set
 * EXPO_PUBLIC_MAP_STYLE_URL at build time. No code change is needed.
 */
export const DEFAULT_MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';

/**
 * Style/host version. Bump it when the tile host or the style changes, so new
 * offline packs never reuse tiles named by an older style.
 */
export const MAP_STYLE_VERSION = 'ofm-positron-v1';

export const MAP_STYLE_URL =
  process.env.EXPO_PUBLIC_MAP_STYLE_URL?.trim() || DEFAULT_MAP_STYLE_URL;

/** Native MapLibre offline pack name for a region. It includes the style version. */
export function getMapPackName(regionId: string): string {
  return `${regionId}@${MAP_STYLE_VERSION}`;
}

/** Turns a relative style asset path into a full URL, so a cached copy still works. */
function resolveStyleAssetUrl(value: string, baseUrl: string): string {
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) return value;
  const match = baseUrl.match(/^(https?:\/\/[^/]+)(\/.*)?$/i);
  if (!match) return value;
  const origin = match[1];
  const basePath = (match[2] ?? '/').replace(/[^/]*$/, '');
  return value.startsWith('/') ? `${origin}${value}` : `${origin}${basePath}${value}`;
}

/**
 * Makes every sprite, glyph, source and tile URL absolute. The style JSON is
 * then safe to read from a local file with no network base URL.
 */
export function absolutizeStyleUrls(
  style: Record<string, unknown>,
  baseUrl: string = MAP_STYLE_URL,
): Record<string, unknown> {
  const next: Record<string, unknown> = { ...style };

  if (typeof next.sprite === 'string') {
    next.sprite = resolveStyleAssetUrl(next.sprite, baseUrl);
  }
  if (typeof next.glyphs === 'string') {
    next.glyphs = resolveStyleAssetUrl(next.glyphs, baseUrl);
  }

  const sources = next.sources;
  if (sources && typeof sources === 'object') {
    const nextSources: Record<string, unknown> = {};
    for (const [key, raw] of Object.entries(sources as Record<string, unknown>)) {
      if (!raw || typeof raw !== 'object') {
        nextSources[key] = raw;
        continue;
      }
      const source = { ...(raw as Record<string, unknown>) };
      if (typeof source.url === 'string') {
        source.url = resolveStyleAssetUrl(source.url, baseUrl);
      }
      if (Array.isArray(source.tiles)) {
        source.tiles = source.tiles.map((tile) =>
          typeof tile === 'string' ? resolveStyleAssetUrl(tile, baseUrl) : tile,
        );
      }
      nextSources[key] = source;
    }
    next.sources = nextSources;
  }

  return next;
}
