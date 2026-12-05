import { injectStylesheet } from "../../helpers/styles.js";
import { readCache, writeCache } from "../../helpers/cache.js";
import { throttler } from "../../helpers/throttler.js";
import { Lifecycle } from "../../helpers/lifecycle.js";

const ANILIST_URL = "https://graphql.anilist.co";
const CACHE_PFX = "ape_ss_";
const MIN_TITLE_LEN = 2;

const ANILIST_QUERY = `
query ($q: String) {
  Page(perPage: 15) {
    media(search: $q, type: ANIME, sort: SEARCH_MATCH) {
      title { romaji english }
      synonyms
    }
  }
}`.trim();

function norm(s) {
  return (s ?? "")
    .toLowerCase()
    .replace(/[^\w\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function levenshtein(a, b) {
  const m = a.length,
    n = b.length;
  const dp = Array.from({ length: m + 1 }, (_, i) => [i]);
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] =
        a[i - 1] === b[j - 1]
          ? dp[i - 1][j - 1]
          : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[m][n];
}

function fuzzyMatch(a, b) {
  if (!a || !b) return false;
  if (a.includes(b) || b.includes(a)) return true;
  const maxDist = Math.floor(Math.max(a.length, b.length) * 0.25);
  return levenshtein(a, b) <= maxDist;
}

function isRelevant(itemTitle, altTitlesNorms, nq) {
  const nItem = norm(itemTitle);
  if (nItem.includes(nq) || fuzzyMatch(nItem, nq)) return true;

  for (const nAlt of altTitlesNorms) {
    if (nItem.includes(nAlt) || nAlt.includes(nItem)) return true;
    if (fuzzyMatch(nItem, nAlt)) return true;

    const altWords = nAlt.split(" ");
    let overlap = 0;
    for (const w of altWords) {
      if (nItem.includes(w)) overlap++;
    }
    if (altWords.length > 0 && overlap / altWords.length >= 0.7) return true;
  }
  return false;
}

async function getAltTitles(query, ttlMs) {
  const key = `${CACHE_PFX}${norm(query).replace(/\s/g, "_").slice(0, 80)}`;
  try {
    const hit = await readCache(key, ttlMs);
    if (hit !== null && hit.allTitles && hit.allTitles.length > 0) return hit;
  } catch {}

  const resObj = { allTitles: [], queryCandidates: [], bestMatch: "" };
  try {
    let json = null;
    console.log(`[SmartSearch] Direct fetch to AniList Data...`);

    const res = await fetch(ANILIST_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ query: ANILIST_QUERY, variables: { q: query } }),
    });
    if (res.ok) json = await res.json();

    const media = json?.data?.Page?.media ?? [];

    if (media.length > 0) {
      resObj.bestMatch =
        media[0].title?.english || media[0].title?.romaji || "";
      const nq = norm(query);
      let targetMedia = media[0];
      for (const m of media) {
        const allM = [
          m.title?.romaji,
          m.title?.english,
          ...(m.synonyms || []),
        ].map((t) => norm(t));
        if (allM.some((t) => fuzzyMatch(t, nq))) {
          targetMedia = m;
          break;
        }
      }

      const r = targetMedia.title?.romaji;
      const e = targetMedia.title?.english;
      const syns = targetMedia.synonyms ?? [];
      const rawAll = [r, e, ...syns].filter(Boolean);
      resObj.allTitles = [
        ...new Set(rawAll.filter((t) => t.length >= MIN_TITLE_LEN)),
      ];
      const rawCands = [e, r, ...syns].filter(Boolean);
      resObj.queryCandidates = [
        ...new Set(rawCands.filter((t) => t.length >= MIN_TITLE_LEN)),
      ];

      console.log(`[SmartSearch] Synonyms Extracted:`, resObj.queryCandidates);
    }
  } catch (err) {
    console.error(`[SmartSearch] Critical Error in getAltTitles:`, err);
  }

  if (resObj.allTitles.length > 0) {
    try {
      await writeCache(key, resObj);
    } catch {}
  }
  return resObj;
}

// Short-lived cache so retyping never re-requests a query.
const AP_CACHE_MS = 5 * 60 * 1000;
const apCache = new Map();

async function apSearch(q) {
  const key = norm(q);
  const hit = apCache.get(key);
  if (hit && Date.now() - hit.t < AP_CACHE_MS) return hit.data;

  try {
    // Via the shared throttler: spaced requests with 429 backoff.
    const json = await throttler.fetch(
      `/api?m=search&q=${encodeURIComponent(q)}`,
      true,
      { priority: true, maxRetries: 2 },
    );
    const data = Array.isArray(json?.data) ? json.data : [];
    apCache.set(key, { t: Date.now(), data });
    return data;
  } catch (err) {
    console.debug(`[SmartSearch] AnimePahe search failed for "${q}":`, err?.message ?? err);
    return [];
  }
}

function getInput() {
  return document.querySelector("input[name='q']");
}

function getDropdown() {
  return document.querySelector(".search-results, .search-results ul");
}

// Mirrors the markup of the site's own search results
// (li > a > .result-thumbnail + .result-metadata > .result-title/.result-status)
// so the site's stylesheet styles these rows exactly like its native ones.
function buildRow(item, originalQuery) {
  const thumb = document.createElement("div");
  thumb.className = "result-thumbnail";
  if (item.poster) {
    const img = document.createElement("img");
    img.src = item.poster;
    img.alt = item.title ?? "";
    thumb.appendChild(img);
  }

  // Same line the site's own rows show: "★ 4.1 · TV · 25 Eps · Spring 2016".
  const statusEl = document.createElement("div");
  statusEl.className = "result-status";
  const score = Number(item.score);
  if (Number.isFinite(score) && score > 0) {
    const star = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    star.setAttribute("viewBox", "0 0 24 24");
    star.setAttribute("width", "14");
    star.setAttribute("height", "14");
    star.setAttribute("class", "ape-ss-star");
    star.setAttribute("aria-hidden", "true");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute(
      "d",
      "M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z",
    );
    star.appendChild(path);
    const scoreEl = document.createElement("strong");
    scoreEl.textContent = score.toFixed(1);
    statusEl.append(star, " ", scoreEl);
  }
  const parts = [
    item.type ? { text: item.type, bold: true } : null,
    item.episodes
      ? { text: `${item.episodes} ${Number(item.episodes) === 1 ? "Ep" : "Eps"}` }
      : null,
    item.season || item.year
      ? { text: [item.season, item.year].filter(Boolean).join(" ") }
      : null,
  ].filter(Boolean);
  for (const part of parts) {
    if (statusEl.childNodes.length) statusEl.append(" \u00b7 ");
    if (part.bold) {
      const strong = document.createElement("strong");
      strong.textContent = part.text;
      statusEl.appendChild(strong);
    } else {
      statusEl.append(part.text);
    }
  }

  const titleEl = document.createElement("div");
  titleEl.className = "result-title";
  titleEl.textContent = item.title ?? "";

  const matchEl = document.createElement("div");
  matchEl.className = "ape-ss-match";
  matchEl.textContent = `also matching "${originalQuery}"`;

  const metadata = document.createElement("div");
  metadata.className = "result-metadata";
  metadata.append(titleEl, statusEl, matchEl);

  const link = document.createElement("a");
  link.href = `/anime/${item.session ?? ""}`;
  link.title = item.title ?? "";
  link.append(thumb, metadata);

  const row = document.createElement("li");
  row.dataset.apeSSExtra = "1";
  row.dataset.apeSession = item.session ?? "";
  row.appendChild(link);

  return row;
}

function injectRows(data, originalQuery) {
  injectStylesheet("ape-ss-styles", "content/features/css/smart-search.css");
  const list = getDropdown();
  if (!list) return;

  list
    .querySelectorAll("[data-ape-ss-extra], .ape-ss-dym")
    .forEach((el) => el.remove());

  if (data.dym) {
    const dymRow = document.createElement("li");
    dymRow.className = "ape-ss-dym";
    

    const dymLabel = document.createElement("span");
    dymLabel.className = "ape-ss-dym-label";
    dymLabel.textContent = "Did you mean:";

    const dymLink = document.createElement("a");
    dymLink.href = "#";
    dymLink.className = "ape-ss-dym-link";
    dymLink.textContent = data.dym;

    dymRow.append(dymLabel, " ", dymLink, "?");

    dymLink.addEventListener("click", (e) => {
      e.preventDefault();
      const input = getInput();
      if (input) {
        input.value = data.dym;
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }
    });

    list.insertBefore(dymRow, list.firstChild);
  }

  for (const item of data.items) {
    if (list.querySelector(`[href*="${item.session}"]`)) continue;
    const row = buildRow(item, originalQuery);
    list.appendChild(row);
  }

  if (list.style.display === "none" && (data.items.length > 0 || data.dym)) {
    list.style.display = "block";
  }
}

export class SmartSearch {
  constructor(storage, settings = {}) {
    this._storage = storage;
    this._debounceTimer = null;
    this._lastQuery = "";
    this._pendingResults = null;
    this._dropdownObserver = null;
    this._life = new Lifecycle();
    this._minLen = settings.ssMinQueryLen ?? 2;
    this._debounceMs = settings.ssDebounceMs ?? 400;
    this._maxSynonyms = settings.ssMaxSynonyms ?? 3;
    this._synonymDelay = settings.ssSynonymDelay ?? 250;
    this._cacheTtlMs = (settings.cacheTtlHours ?? 24) * 60 * 60 * 1_000;
  }

  async init(_pageType) {
    this._attachInputListener();
  }

  /** Stops listening and removes the extra rows it added to the search dropdown. */
  destroy() {
    this._life.dispose();
    clearTimeout(this._debounceTimer);
    this._dropdownObserver?.disconnect();
    this._dropdownObserver = null;
    this._pendingResults = null;
    this._lastQuery = "";
    document
      .querySelectorAll("[data-ape-ss-extra], .ape-ss-dym")
      .forEach((el) => el.remove());
  }

  _attachInputListener() {
    this._life.listen(
      document,
      "input",
      (e) => {
        const input = e.target;
        if (!(input instanceof Element) || !input.matches("input[name='q']")) return;

        const q = input.value.trim();
        clearTimeout(this._debounceTimer);

        if (q.length < this._minLen) {
          this._lastQuery = "";
          this._pendingResults = null;
          const list = getDropdown();
          if (list)
            list
              .querySelectorAll("[data-ape-ss-extra], .ape-ss-dym")
              .forEach((el) => el.remove());
          return;
        }

        this._debounceTimer = this._life.timeout(() => {
          this._prefetch(q);
        }, this._debounceMs);
      },
      true,
    );
  }

  _observeDropdown() {
    if (this._life.disposed) return;
    const list = getDropdown();
    if (!list) return;
    const parent = list.parentElement || document.body;

    if (this._dropdownObserver) this._dropdownObserver.disconnect();

    this._dropdownObserver = new MutationObserver(() => {
      if (this._life.disposed) {
        this._dropdownObserver.disconnect();
        return;
      }
      const currentList = getDropdown();
      if (currentList && !currentList.querySelector("[data-ape-ss-extra]")) {
        this._dropdownObserver.disconnect();
        this._tryInjectPending();
        this._dropdownObserver.observe(parent, {
          childList: true,
          subtree: true,
        });
      }
    });

    this._dropdownObserver.observe(parent, { childList: true, subtree: true });
  }

  async _prefetch(query) {
    console.log(`\n--- [SmartSearch] INITIALIZED FOR: "${query}" ---`);
    const nq = norm(query);
    if (nq === norm(this._lastQuery)) return;
    this._lastQuery = query;
    this._pendingResults = null;

    const promise = this._fetchExtras(query, nq);
    this._pendingResults = { nq, promise, data: null, originalQuery: query };

    promise.then((data) => {
      if (!this._life.disposed && this._pendingResults?.nq === nq) {
        this._pendingResults.data = data;
        this._waitForDropdown().then(() => {
          this._observeDropdown();
          this._tryInjectPending();
        });
      }
    });
  }

  async _fetchExtras(query, nq) {
    const [altData, nativeItems] = await Promise.all([
      getAltTitles(query, this._cacheTtlMs),
      apSearch(query),
    ]);

    console.log(
      `[SmartSearch] Native AnimePahe Results Found:`,
      nativeItems.length,
    );

    const altTitles = altData.allTitles || [];
    const queryCandidates = altData.queryCandidates || [];
    const nativeNorms = new Set(nativeItems.map((r) => norm(r.title ?? "")));
    const altTitlesNorms = altTitles.map((t) => norm(t));

    const candidates = [
      ...new Set(queryCandidates.filter((t) => norm(t) !== nq)),
    ].slice(0, this._maxSynonyms);

    const result = { items: [], dym: null };

    if (
      nativeItems.length === 0 &&
      altData.bestMatch &&
      norm(altData.bestMatch) !== nq
    ) {
      result.dym = altData.bestMatch;
    }

    if (!candidates.length) {
      console.log(`[SmartSearch] No extra synonyms needed searching.`);
      return result;
    }

    const seen = new Set(nativeNorms);

    for (const c of candidates) {
      // The user kept typing: skip this stale lookup.
      if (norm(this._lastQuery) !== nq) return result;
      console.log(`[SmartSearch] Querying AnimePahe API for synonym: "${c}"`);
      const batch = await apSearch(c);

      for (const item of batch) {
        const n = norm(item.title ?? "");
        if (!seen.has(n) && isRelevant(item.title, altTitlesNorms, nq)) {
          seen.add(n);
          result.items.push(item);
        }
      }

      if (this._life.disposed) return result;
      await new Promise((resolve) => setTimeout(resolve, this._synonymDelay));
    }

    console.log(
      `[SmartSearch] Total extra relevant results injected:`,
      result.items.length,
    );
    return result;
  }

  _tryInjectPending() {
    const pending = this._pendingResults;
    if (this._life.disposed || !pending || !pending.data) return;

    const currentNq = norm(getInput()?.value?.trim() ?? "");
    if (currentNq !== pending.nq) return;

    injectRows(pending.data, pending.originalQuery);
  }

  _waitForDropdown(maxMs = 2000) {
    return new Promise((resolve) => {
      if (getDropdown()) return resolve();
      const t0 = Date.now();
      const obs = this._life.observe(
        document.body,
        { childList: true, subtree: true },
        () => {
          if (getDropdown() || Date.now() - t0 > maxMs) {
            obs.disconnect();
            resolve();
          }
        },
      );
      this._life.onDispose(resolve);
    });
  }
}
