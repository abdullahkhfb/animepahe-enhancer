// Reads a JSON response the site itself just fetched (its own XHR) straight
// from the browser's HTTP cache, so the extension doesn't ask for it again.
//
// The page's resource timings tell us the site's request has finished (so its
// response is cached) and give us its exact URL. The copy is then read with
// `only-if-cached`, which never touches the network. Anything unusable (no
// matching request, too old, nothing cached) resolves null and the caller
// does its normal request instead.

function findEntry(isMatch, maxAgeMs) {
  const entries = performance.getEntriesByType("resource").filter(isMatch);
  const last = entries[entries.length - 1];
  if (!last) return null;
  // Entries only exist once the response has finished; reject old ones so a
  // stale cached copy is never mistaken for the site's fresh request.
  return performance.now() - last.responseEnd <= maxAgeMs ? last : null;
}

// Wraps a matcher so it only accepts requests that started at or after `sinceMs`
// (a `performance.now()` value), i.e. requests made in response to something
// we just did, never an earlier one for the same URL.
function since(isMatch, sinceMs) {
  return sinceMs == null ? isMatch : (e) => e.startTime >= sinceMs - 5 && isMatch(e);
}

function waitForEntry(isMatch, maxAgeMs, waitMs) {
  const existing = findEntry(isMatch, maxAgeMs);
  if (existing) return Promise.resolve(existing);
  if (typeof PerformanceObserver !== "function") return Promise.resolve(null);

  return new Promise((resolve) => {
    let done = false;
    let observer = null;
    const finish = (entry) => {
      if (done) return;
      done = true;
      observer?.disconnect();
      clearTimeout(timer);
      resolve(entry);
    };
    const timer = setTimeout(() => finish(null), waitMs);
    try {
      observer = new PerformanceObserver((list) => {
        const hit = list.getEntries().filter(isMatch).pop();
        if (hit) finish(hit);
      });
      observer.observe({ type: "resource", buffered: true });
    } catch {
      finish(null);
    }
  });
}

/**
 * @param {(entry: PerformanceResourceTiming) => boolean} isMatch
 *   Picks the site's request out of the page's resource timings.
 * @param {{ waitMs?: number, maxAgeMs?: number }} [opts]
 *   `waitMs`: how long to wait for the site's request to finish.
 *   `maxAgeMs`: how old that request may be (match the response's max-age).
 *   `sinceMs`: only accept a request that started after this
 *   `performance.now()` value (to wait for one we just triggered).
 * @returns {Promise<{ data: any, url: string } | null>}
 */
export async function readSiteResponse(isMatch, opts = {}) {
  const { waitMs = 2000, maxAgeMs = 15_000, sinceMs = null } = opts;
  try {
    const entry = await waitForEntry(since(isMatch, sinceMs), maxAgeMs, waitMs);
    if (!entry) return null;

    const res = await fetch(entry.name, {
      cache: "only-if-cached",
      mode: "same-origin",
      credentials: "include",
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;
    if (!(res.headers.get("content-type") ?? "").includes("json")) return null;

    const data = await res.json();
    return data && typeof data === "object" ? { data, url: entry.name } : null;
  } catch {
    return null;
  }
}
