/**
 * @fileoverview Reads a response the site itself just fetched from the
 * browser's HTTP cache, so the extension doesn't request it again. The copy is
 * read with `only-if-cached`, which never touches the network.
 */

/** Which of the site's requests to accept, and how long to wait for it. */
export interface SiteResponseOptions {
  waitMs?: number;
  maxAgeMs?: number;
  /** Accept only a request started after this `performance.now()` value. */
  sinceMs?: number;
}

type Matcher = (entry: PerformanceResourceTiming) => boolean;

function findEntry(
  matches: Matcher,
  maxAgeMs: number,
): PerformanceResourceTiming | undefined {
  const entries = performance.getEntriesByType(
    'resource',
  ) as PerformanceResourceTiming[];
  const last = entries.filter(matches).pop();
  // An old entry's cached copy may be stale.
  return last && performance.now() - last.responseEnd <= maxAgeMs
    ? last
    : undefined;
}

function waitForEntry(
  matches: Matcher,
  maxAgeMs: number,
  waitMs: number,
): Promise<PerformanceResourceTiming | undefined> {
  const existing = findEntry(matches, maxAgeMs);
  if (existing) return Promise.resolve(existing);
  return new Promise(resolve => {
    const observer = new PerformanceObserver(list => {
      const entries = list.getEntries() as PerformanceResourceTiming[];
      const found = entries.filter(matches).pop();
      if (found) finish(found);
    });
    const timer = setTimeout(() => finish(undefined), waitMs);
    function finish(entry: PerformanceResourceTiming | undefined): void {
      observer.disconnect();
      clearTimeout(timer);
      resolve(entry);
    }
    observer.observe({type: 'resource', buffered: true});
  });
}

/** Returns the JSON and address, or undefined if the caller must fetch. */
export async function readSiteResponse(
  matches: Matcher,
  {waitMs = 2000, maxAgeMs = 15_000, sinceMs}: SiteResponseOptions = {},
): Promise<{data: unknown; url: string} | undefined> {
  const isWanted: Matcher = entry =>
    (sinceMs === undefined || entry.startTime >= sinceMs - 5) && matches(entry);
  try {
    const entry = await waitForEntry(isWanted, maxAgeMs, waitMs);
    if (!entry) return undefined;
    const response = await fetch(entry.name, {
      cache: 'only-if-cached',
      mode: 'same-origin',
      credentials: 'include',
      headers: {Accept: 'application/json'},
    });
    const type = response.headers.get('content-type') ?? '';
    if (!response.ok || !type.includes('json')) return undefined;
    const data: unknown = await response.json();
    return data && typeof data === 'object'
      ? {data, url: entry.name}
      : undefined;
  } catch {
    return undefined;
  }
}
