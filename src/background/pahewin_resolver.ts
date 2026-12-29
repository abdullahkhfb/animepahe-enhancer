/**
 * @fileoverview Finds the Kwik download page behind a pahe.win link, which
 * skips pahe.win's countdown.
 */

// Only pahe.win links: this must not become a general fetch proxy.
const PAHE_LINK = /^https:\/\/(?:[\w-]+\.)*pahe\.win\/[\w-]+\/?$/i;

// Also matches escaped slashes, as inside an inline script.
const KWIK_LINK =
  /https?:(?:\\?\/){2}(kwik\.[a-z]{2,})(?:\\?\/)([fde])(?:\\?\/)([A-Za-z0-9]+)/i;

const FETCH_TIMEOUT_MS = 15_000;

export function isPaheLink(url: unknown): url is string {
  return typeof url === 'string' && PAHE_LINK.test(url);
}

/** Returns the Kwik download address named in `text`. */
export function findKwikUrl(text: string): string | undefined {
  const match = KWIK_LINK.exec(text);
  if (!match) return undefined;
  const [, host, , id] = match;
  return `https://${host!.toLowerCase()}/f/${id}`;
}

export async function resolveKwikUrl(paheUrl: string): Promise<string> {
  const response = await fetch(paheUrl, {
    credentials: 'include',
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  // pahe.win may redirect straight to Kwik, or name it in the page.
  const found = findKwikUrl(response.url) ?? findKwikUrl(await response.text());
  if (!found) throw new Error('No kwik link found on the pahe.win page');
  return found;
}
