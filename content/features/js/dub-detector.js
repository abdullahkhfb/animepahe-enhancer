import { PAGE, getPageSessions, getPageType } from "../../helpers/router.js";
import {
  hydrateCache,
  readCacheSync,
  writeCacheSync,
  epCacheKey,
  homeCacheKey,
} from "../../helpers/cache.js";
import { throttler } from "../../helpers/throttler.js";
import { injectStylesheet } from "../../helpers/styles.js";
import { showStatus, hideStatus } from "../../helpers/pill.js";
import { Lifecycle } from "../../helpers/lifecycle.js";
import { micIcon } from "../../helpers/icons.js";

const AUDIO_DUB_VALUES = new Set(["eng", "english", "dub", "dubbed"]);

function _jsonSignalsDub(node) {
  if (node === null || node === undefined) return false;
  if (Array.isArray(node)) return node.some(_jsonSignalsDub);
  if (typeof node === "object") {
    for (const [key, val] of Object.entries(node)) {
      const lk = key.toLowerCase();
      if (lk === "audio") {
        if (
          typeof val === "string" &&
          AUDIO_DUB_VALUES.has(val.trim().toLowerCase())
        )
          return true;
        if (Array.isArray(val) && val.some(_audioArraySignalsDub)) return true;
      }
      if ((lk === "dub" || lk === "dubbed") && val != null) return true;
      if (typeof val === "object" && val !== null && _jsonSignalsDub(val))
        return true;
    }
    return false;
  }
  return false;
}

function _audioArraySignalsDub(track) {
  if (!track || typeof track !== "object") return false;
  for (const [k, v] of Object.entries(track)) {
    const lk = k.toLowerCase();
    if (
      (lk === "lang" || lk === "language" || lk === "code") &&
      typeof v === "string"
    ) {
      const lv = v.trim().toLowerCase();
      if (AUDIO_DUB_VALUES.has(lv) || lv === "en") return true;
    }
    if (
      lk === "label" &&
      typeof v === "string" &&
      /\benglish\b|\bdub\b/i.test(v)
    )
      return true;
  }
  return false;
}

function _htmlSignalsDub(html, doc) {
  for (const el of doc.querySelectorAll(
    "[data-audio],[data-lang],[data-dub]",
  )) {
    const v = (el.dataset.audio || el.dataset.lang || el.dataset.dub || "")
      .trim()
      .toLowerCase();
    if (AUDIO_DUB_VALUES.has(v) || v === "en") return true;
  }

  const area =
    doc.getElementById("pickDownload") || doc.getElementById("scrollArea");
  if (area) {
    const txt = area.textContent;
    if (/\bDub\b(?!\s*(?:bed|bing|subtitle|sub\b))/i.test(txt)) return true;
    if (
      /\b(?:English|Eng)\b(?!\s*(?:sub|subtitle|subtitles|subbed|dub\s+sub))/i.test(
        txt,
      )
    )
      return true;
  }

  const audioFieldRe =
    /['"']?(?:audio|lang|language|dubbed)['"']?\s*:\s*['"](?:eng|en|english|dub|dubbed)['"]/i;
  const audioProximityRe =
    /['"']?audio['"']?\s*:[^;{}]{0,80}['"](?:eng|en|english|dub|dubbed)['"]/i;

  for (const s of doc.querySelectorAll("script:not([src])")) {
    const t = s.textContent || "";
    if (audioFieldRe.test(t) || audioProximityRe.test(t)) return true;
  }

  {
    const lhtml = html.toLowerCase();
    const needles = ['"audio":', "'audio':"];
    for (const needle of needles) {
      let pos = 0;
      while ((pos = lhtml.indexOf(needle, pos)) !== -1) {
        const snippet = lhtml.slice(pos, pos + 60);
        if (/["'](eng|en|english|dub|dubbed)["']/.test(snippet)) return true;
        pos += needle.length;
      }
    }
  }

  return false;
}

/**
 * The release list (`/api?m=release`) carries an `audio` field on every
 * episode: animepahe lists a dub as its own entry whose episodes are `eng`,
 * and a sub entry's episodes are `jpn` with no dub behind them. So when the
 * field is there it is the answer, and no per-episode lookup is needed. If it
 * is ever missing, callers fall back to probing the episode.
 */
function _hasListedAudio(item) {
  return typeof item?.audio === "string" && item.audio.trim() !== "";
}

/** True when a listed episode is an English dub (a title that says "sub" is not). */
function _listedAsDub(item) {
  if (String(item?.audio ?? "").trim().toLowerCase() !== "eng") return false;
  return !/\bsub(?:bed|s)?\b/i.test(String(item?.title ?? ""));
}

export class DubDetector {
  constructor(storage, settings = {}) {
    this._storage = storage;
    this._episodeListObserver = null;
    this._homeObserver = null;
    this._homeBusy = false;

    this._scanStart = 0;
    this._reqCompleted = 0;
    this._etaInterval = null;
    this._pillBaseText = "";
    this._maxTotalReqs = 0;
    this._homeBatchSize = settings.dubHomeBatchSize ?? 3;
    this._homeScanEnabled = settings.dubHomeScanEnabled !== false;
    // On the homepage every visible card is batch scanned automatically.
    this._cacheTtlMs = (settings.cacheTtlHours ?? 24) * 60 * 60 * 1_000;
    this._itemsScanned = 0;
    this._totalItems = 0;

    this._inFlight = new Map();
    this._statsInFlight = new Map();

    this._settings = settings;
    this._posterGrid = null;

    this._life = new Lifecycle();
    // Elements whose `position` we set so a badge can be placed on them.
    this._relativeEls = new Set();
    this._retryTimer = null;
  }

  _showStatus(opts) {
    if (!this._life.disposed) showStatus(opts);
  }

  /**
   * Runs `fn` over `items` in rounds of `batchSize`. `shouldStop` is checked
   * before each round (the detector being switched off, or batch scan being
   * turned off mid-scan); the round already in flight always finishes.
   */
  async _batchProcess(items, fn, batchSize = 3, shouldStop = () => false) {
    const chunks = [];
    for (let i = 0; i < items.length; i += batchSize) chunks.push(items.slice(i, i + batchSize));

    for (let index = 0; index < chunks.length; index++) {
      if (this._life.disposed || shouldStop()) return;

      await Promise.all(chunks[index].map((item) => fn(item)));
    }
  }

  async init(_initialPageType) {
    injectStylesheet("ape-dub-styles", "content/features/css/dub-detector.css");
    // Cache lookups are synchronous once this has resolved.
    await hydrateCache();
    if (this._life.disposed) return;
    await this._initPosterGrid();
    if (this._life.disposed) return;
    this._handleRoute();
    let currentUrl = location.href;
    this._life.observe(document.body, { childList: true, subtree: true }, () => {
      if (location.href !== currentUrl) {
        currentUrl = location.href;
        this._handleRoute();
      }
    });
  }

  /** Stops the detector and removes everything it added to the page. */
  destroy() {
    this._life.dispose();
    this._stopEta();
    this._posterGrid?.destroy();
    this._posterGrid = null;
    this._episodeListObserver = null;
    this._homeObserver = null;
    this._homeBusy = false;

    document
      .querySelectorAll(
        ".ape-dub-badge, .ape-dub-spin, .ape-dub-inline, .ape-sub-inline, .ape-dub-summary",
      )
      .forEach((n) => n.remove());
    for (const n of document.querySelectorAll("[data-ape-dub-done]")) {
      delete n.dataset.apeDubDone;
    }
    for (const n of document.querySelectorAll("[data-ape-dub]")) {
      delete n.dataset.apeDub;
      n.style.removeProperty("--ape-dub-pct");
    }
    for (const el of this._relativeEls) el.style.removeProperty("position");
    this._relativeEls.clear();
    hideStatus();
  }

  /** Sub-feature: the poster-card "Latest Releases" grid with a Dubbed view. */
  async _initPosterGrid() {
    if (this._settings.dubPosterGridEnabled === false) return;
    try {
      const { PosterGrid } = await import("./poster-grid.js");
      if (this._life.disposed) return;
      this._posterGrid = new PosterGrid(this, this._storage, this._settings);
      this._posterGrid.start();
    } catch (err) {
      // The site's own grid stays untouched if the sub-feature can't start.
      console.error("[animepahe-enhancer] Poster grid failed to start:", err);
    }
  }

  async _handleRoute() {
    if (this._life.disposed) return;
    const pageType = getPageType();
    switch (pageType) {
      case PAGE.EPISODE_LIST:
        await this._initEpisodeList();
        break;
      case PAGE.PLAYER:
        await this._initPlayer();
        break;
      case PAGE.HOME:
        if (this._homeScanEnabled) await this._initHome();
        break;
      default:
        break;
    }
  }

  _getThumbnailTarget(anchor) {
    let img = anchor.querySelector("img");
    if (img) return anchor;
    let p = anchor.parentElement;
    for (let d = 0; p && d < 4; d++) {
      img = p.querySelector("img");
      if (img) break;
      p = p.parentElement;
    }
    if (img) return img.closest("a") || img.parentElement || anchor;
    return anchor;
  }

  _startEta(baseText, totalItems = 0) {
    this._stopEta();
    this._scanStart = Date.now();
    this._reqCompleted = 0;
    this._maxTotalReqs = 0;
    this._itemsScanned = 0;
    this._totalItems = totalItems;
    this._pillBaseText = baseText;

    this._tickEta();

    if (totalItems === 0) {
      this._etaInterval = setInterval(() => this._tickEta(), 50);
    }
  }

  _stopEta() {
    if (this._etaInterval) {
      clearInterval(this._etaInterval);
      this._etaInterval = null;
    }
  }

  _itemCompleted() {
    this._itemsScanned++;
    this._tickEta();
  }

  _tickEta() {
    if (this._totalItems > 0) {
      let pct = Math.floor((this._itemsScanned / this._totalItems) * 100);
      pct = Math.max(
        0,
        Math.min(this._itemsScanned === this._totalItems ? 100 : 99, pct),
      );
      this._showStatus({ state: "progress", text: this._pillBaseText, percent: pct, live: true });
      return;
    }

    const pending = throttler.pendingCount;
    const currentTotal = this._reqCompleted + pending;
    if (currentTotal > this._maxTotalReqs) this._maxTotalReqs = currentTotal;

    let pct = null;
    if (this._maxTotalReqs > 0) {
      pct = Math.floor((this._reqCompleted / this._maxTotalReqs) * 100);
      pct = Math.max(
        0,
        Math.min(pending === 0 && this._reqCompleted > 0 ? 100 : 99, pct),
      );
    }

    this._showStatus({ state: "progress", text: this._pillBaseText, percent: pct, live: true });
  }

  async _initEpisodeList() {
    const sessions = getPageSessions();
    if (!sessions) return;

    await this._scanEpisodeList(sessions.animeSession);

    if (!this._episodeListObserver) {
      let debounceTimer = null;
      this._episodeListObserver = this._life.observe(
        document.body,
        { childList: true, subtree: true },
        () => {
          if (debounceTimer) return;
          debounceTimer = this._life.timeout(() => {
            debounceTimer = null;
            const s = getPageSessions();
            if (s) this._scanEpisodeList(s.animeSession);
          }, 100);
        },
      );
    }
  }

  async _scanEpisodeList(animeSession) {
    const cards = [
      ...document.querySelectorAll(
        ".episode-list-wrapper a, .episode-grid a, a[href*='/play/']",
      ),
    ];
    if (!cards.length) return;

    const episodes = [];
    const seenSessions = new Set();

    for (const a of cards) {
      if (a.closest("#ape-cw-section")) continue;
      const href = a.getAttribute("href") || "";
      const m = href.match(/\/play\/[^/]+\/([^/?#]+)/);
      if (!m) continue;
      const epSession = m[1];
      const target = this._getThumbnailTarget(a);
      if (target.dataset.apeDubDone) continue;
      target.dataset.apeDubDone = "1";
      if (
        !seenSessions.has(epSession) &&
        !document.querySelector(`[data-ape-ep="${CSS.escape(epSession)}"]`)
      ) {
        seenSessions.add(epSession);
        episodes.push({ el: target, epSession });
      }
    }

    if (!episodes.length) return;

    this._startEta("Scanning dubs");

    let show;
    try {
      show = await this._loadShowAudio(animeSession);
    } catch (err) {
      this._stopEta();
      if (!err?.rateLimited) throw err;
      for (const { el } of episodes) delete el.dataset.apeDubDone;
      this._showStatus({
        state: "empty",
        text: "Dub scan paused (rate limited)",
        autohideMs: 5000,
      });
      this._life.clearTimeout(this._retryTimer);
      this._retryTimer = this._life.timeout(() => {
        const s = getPageSessions();
        if (s) this._scanEpisodeList(s.animeSession);
      }, 90_000);
      return;
    }

    this._stopEta();
    if (!show) {
      // The list could not be read: leave the cards unbadged and retry later.
      for (const { el } of episodes) delete el.dataset.apeDubDone;
      return;
    }

    for (const { el, epSession } of episodes) {
      if (show.dubbed.has(epSession)) this._addEpBadge(el, epSession);
      else this._addSubEpBadge(el, epSession);
    }

    this._renderSummary(show.dubs, show.total);
    this._showStatus(
      show.dubs > 0
        ? {
            state: "success",
            text: `${show.dubs} episode${show.dubs === 1 ? "" : "s"} dubbed`,
            autohideMs: 4500,
          }
        : { state: "empty", text: "No dub found", autohideMs: 4500 },
    );
  }

  /**
   * Reads the whole show's release list once (every page) and remembers which
   * episode sessions the list marks as an English dub. Resolves
   * `{ dubbed: Set<session>, dubs, total }`, or null when the list can't be
   * read. Rate-limit errors are thrown so the caller can pause and retry.
   */
  _loadShowAudio(animeSession) {
    this._showAudio ??= new Map();
    if (this._showAudio.has(animeSession)) return this._showAudio.get(animeSession);

    const listUrl = (page) =>
      `/api?m=release&id=${animeSession}&sort=episode_asc&page=${page}`;
    const toEps = (d) =>
      Array.isArray(d?.data) ? d.data : Object.values(d?.data || {});

    const promise = (async () => {
      // On the anime's own page the site has just fetched page 1 itself, so
      // that cached response is always used instead of asking again. Only the
      // remaining pages (if the show has more than one) are fetched, in the
      // same sort order as the site's request. The plain fetch of every page
      // below is only the fallback for when no cached copy is available.
      const site = await this._readSiteRelease(animeSession);
      if (site) {
        const siteEps = toEps(site.data);
        if (siteEps.length) {
          const lastPage = Number(site.data.last_page) || 1;
          const rest = [];
          for (let n = 2; n <= lastPage; n++) {
            rest.push(
              this._apiFetch(
                site.url.replace(/([?&]page=)\d+/, `$1${n}`),
                true,
              ).then(toEps),
            );
          }
          for (const more of await Promise.all(rest)) siteEps.push(...more);
          return this._summarizeShowAudio(site.data, siteEps);
        }
      }

      let first;
      try {
        first = await this._apiFetch(listUrl(1), true);
      } catch (err) {
        if (err?.rateLimited) throw err;
        return null;
      }
      const eps = toEps(first);
      if (!eps.length) return null;

      const lastPage = Number(first.last_page) || 1;
      const rest = [];
      for (let n = 2; n <= lastPage; n++) {
        rest.push(
          this._apiFetch(listUrl(n), true).then(toEps),
        );
      }
      for (const more of await Promise.all(rest)) eps.push(...more);

      return this._summarizeShowAudio(first, eps);
    })();

    this._showAudio.set(animeSession, promise);
    // A failed or unreadable lookup is never kept, so the next scan tries again.
    promise.then(
      (r) => r || this._showAudio.delete(animeSession),
      () => this._showAudio.delete(animeSession),
    );
    return promise;
  }

  /** Which listed episodes are dubbed: `{ dubbed: Set<session>, dubs, total }`. */
  _summarizeShowAudio(firstPage, eps) {
    const dubbed = new Set();
    for (const e of eps) {
      if (this._itemDubbed(e)) dubbed.add(e.session || e.anime_session || "");
    }
    const total =
      (typeof firstPage.total === "number" ? firstPage.total : 0) || eps.length;
    return { dubbed, dubs: dubbed.size, total };
  }

  /**
   * The URL of the release-list request the site itself made for this anime's
   * first page, read from the page's resource timings (an entry only appears
   * once that request has finished, so its response is already cached). Waits
   * briefly if the site hasn't finished yet. Resolves null if it never shows.
   */
  _findSiteReleaseUrl(animeSession, waitMs = 2000) {
    const id = `id=${animeSession}`;
    const isMatch = (e) =>
      e.name.includes("m=release") &&
      e.name.includes(id) &&
      /[?&]page=1(?:&|$)/.test(e.name);

    const existing = performance.getEntriesByType("resource").find(isMatch);
    if (existing) return Promise.resolve(existing.name);
    if (typeof PerformanceObserver !== "function") return Promise.resolve(null);

    return new Promise((resolve) => {
      let done = false;
      let observer = null;
      const finish = (url) => {
        if (done) return;
        done = true;
        observer?.disconnect();
        clearTimeout(timer);
        resolve(url);
      };
      const timer = setTimeout(() => finish(null), waitMs);
      try {
        observer = new PerformanceObserver((list) => {
          const hit = list.getEntries().find(isMatch);
          if (hit) finish(hit.name);
        });
        observer.observe({ type: "resource", buffered: true });
      } catch {
        finish(null);
      }
    });
  }

  /**
   * The release list's first page (`{ data, url }`), taken from the browser cache copy of the
   * request the site made when the anime page opened. Makes no network request
   * of its own (`only-if-cached`). Resolves null when this isn't the anime's
   * own page, the site's request wasn't seen, or nothing usable is cached, so
   * the caller falls back to fetching the list itself.
   */
  async _readSiteRelease(animeSession) {
    try {
      if (getPageType() !== PAGE.EPISODE_LIST) return null;
      if (getPageSessions()?.animeSession !== animeSession) return null;

      const url = await this._findSiteReleaseUrl(animeSession);
      if (!url) return null;

      const res = await fetch(url, {
        cache: "only-if-cached",
        mode: "same-origin",
        credentials: "include",
        headers: { Accept: "application/json" },
      });
      if (!res.ok) return null;
      if (!(res.headers.get("content-type") ?? "").includes("json")) return null;

      const data = await res.json();
      return data && typeof data === "object" ? { data, url } : null;
    } catch {
      return null;
    }
  }

  async _initPlayer() {
    const sessions = getPageSessions();
    if (!sessions) return;

    document.querySelector(".ape-dub-inline")?.remove();
    document.querySelector(".ape-sub-inline")?.remove();

    this._startEta("Checking dub");
    const dubbed = await this._isEpisodeDubbed(
      sessions.animeSession,
      sessions.epSession,
    );
    this._stopEta();

    if (dubbed) {
      this._addPlayerBadge();
      this._showStatus({ state: "success", text: "Dub available", autohideMs: 5000 });
    } else {
      this._addSubPlayerBadge();
      this._showStatus({ state: "empty", text: "Sub only", autohideMs: 4000 });
    }
  }

  _addPlayerBadge() {
    if (this._life.disposed) return;
    const h1 = document.querySelector("h1");
    if (!h1 || h1.querySelector(".ape-dub-inline")) return;
    const badge = document.createElement("span");
    badge.className = "ape-dub-inline";
    badge.append(micIcon(11), document.createTextNode("DUB"));
    h1.appendChild(badge);
  }

  _addSubPlayerBadge() {
    if (this._life.disposed) return;
    const h1 = document.querySelector("h1");
    if (
      !h1 ||
      h1.querySelector(".ape-sub-inline") ||
      h1.querySelector(".ape-dub-inline")
    )
      return;
    const badge = document.createElement("span");
    badge.className = "ape-sub-inline";
    badge.textContent = "SUB ONLY";
    h1.appendChild(badge);
  }

  /**
   * Every anime card on the homepage, as `{ link, anchor, animeSession }`
   * (`anchor` is the element that carries the badge). Cards of the site's own
   * list, the poster grid's Releases view and Continue Watching are told apart
   * here so none of them is scanned or picked by mistake.
   */
  collectHomeCards() {
    const cards = [
      ...document.querySelectorAll('a[href*="/anime/"], a[href*="/play/"]'),
    ].filter(
      (a) =>
        !a.closest("#ape-cw-section") &&
        !a.closest("[data-ape-pg-hide], [data-ape-pg-dubbed]") &&
        !a.closest(
          ".ui-autocomplete, .search-results, header, .top-header, form",
        ),
    );

    const refs = [];
    for (const a of cards) {
      const href = a.getAttribute("href") || "";
      const m = href.match(/(?:\/anime\/|\/play\/)([^/?#]+)/);
      if (!m) continue;
      refs.push({
        link: a,
        anchor: this._getThumbnailTarget(a),
        animeSession: m[1],
      });
    }
    return this._dedupeCardLinks(refs);
  }

  /**
   * The site's own cards have two links to the same show (the thumbnail goes
   * to the episode, the title to the anime page). Keep one ref per card,
   * preferring the thumbnail link, so a card gets one badge and one checkbox.
   *
   * A card is the largest ancestor whose links all point at the same show, so
   * two cards of the same show (different episodes) stay separate.
   */
  _dedupeCardLinks(refs) {
    const linkSelector = 'a[href*="/anime/"], a[href*="/play/"]';
    const sessionOf = (a) =>
      (a.getAttribute("href") || "").match(/(?:\/anime\/|\/play\/)([^/?#]+)/)?.[1];

    const cardRoot = (ref) => {
      let root = ref.link;
      for (let d = 0; d < 10 && root.parentElement; d++) {
        const parent = root.parentElement;
        const mixed = [...parent.querySelectorAll(linkSelector)].some(
          (l) => sessionOf(l) && sessionOf(l) !== ref.animeSession,
        );
        if (mixed) break;
        root = parent;
      }
      return root;
    };

    const byRoot = new Map();
    for (const ref of refs) {
      const root = cardRoot(ref);
      const prev = byRoot.get(root);
      if (!prev || (!prev.link.querySelector("img") && ref.link.querySelector("img"))) {
        byRoot.set(root, ref);
      }
    }
    // Keep document order.
    return refs.filter((r) => [...byRoot.values()].includes(r));
  }

  /** The remembered dub stats for a show, or null. */
  getCachedHomeStats(animeSession) {
    return readCacheSync(homeCacheKey(animeSession), this._cacheTtlMs);
  }

  async _initHome() {
    if (this._life.disposed) return;
    await this._scanHomeCards();

    if (!this._homeObserver && !this._life.disposed) {
      let debounce = null;
      this._homeObserver = this._life.observe(
        document.body,
        { childList: true, subtree: true },
        (records) => {
          // The Dubbed view and the status pill redraw constantly while
          // scanning; none of that can add a card that needs scanning.
          if (records.every((r) => this._isOwnMutation(r))) return;
          if (!this._homeBusy) {
            this._life.clearTimeout(debounce);
            debounce = this._life.timeout(() => this._scanHomeCards(), 100);
          }
        },
      );
    }
  }

  async _scanHomeCards() {
    if (this._life.disposed) return;
    if (this._homeBusy) return;
    this._homeBusy = true;

    const cards = this.collectHomeCards();
    if (!cards.length) {
      this._homeBusy = false;
      return;
    }

    const work = [];
    const seenSessions = new Set();

    for (const { anchor: target, animeSession } of cards) {
      if (target.dataset.apeDubDone) continue;
      target.dataset.apeDubDone = "1";
      if (!seenSessions.has(animeSession)) {
        seenSessions.add(animeSession);
        work.push({ anchor: target, animeSession });
      }
    }

    if (work.length > 0) {
      this._startEta("Scanning home cards", work.length);
      await this._batchProcess(
        work,
        (item) => this._scanHomeCard(item),
        this._homeBatchSize,
        () => !this._homeScanEnabled,
      );
      this._stopEta();
      // Batch scan turned off part-way: the unscanned cards were unmarked, so
      // turning it on again picks them up.
      if (this._homeScanEnabled) {
        this._showStatus({ state: "success", text: "Home scan complete", autohideMs: 4000 });
      } else {
        hideStatus();
      }
    }
    this._homeBusy = false;

    // Cards that arrived while a scan was running (a page change in the poster
    // grid) would otherwise wait for the next unrelated DOM change.
    if (
      !this._life.disposed &&
      this._homeScanEnabled &&
      this.collectHomeCards().some((c) => !c.anchor.dataset.apeDubDone)
    ) {
      this._life.timeout(() => this._scanHomeCards(), 150);
    }
  }

  /** True for DOM changes the detector or poster grid made themselves. */
  _isOwnMutation(record) {
    const t =
      record.target.nodeType === 1 ? record.target : record.target.parentElement;
    if (t?.closest("[data-ape-pg-dubbed], #ape-pill")) return true;
    const nodes = [...record.addedNodes, ...record.removedNodes];
    return (
      nodes.length > 0 &&
      nodes.every(
        (n) =>
          n.nodeType === 1 &&
          (n.classList.contains("ape-dub-badge") ||
            n.classList.contains("ape-dub-spin")),
      )
    );
  }

  async _scanHomeCard(ref) {
    const cached = readCacheSync(homeCacheKey(ref.animeSession), this._cacheTtlMs);
    if (!cached && (!this._homeScanEnabled || this._life.disposed)) {
      // Batch scan was turned off before this card's turn: leave it unmarked.
      delete ref.anchor.dataset.apeDubDone;
      return { cached: true, hasDub: true };
    }
    if (cached) {
      this._applyHomeStats(ref, cached);
      this._itemCompleted();
      return { cached: true, hasDub: cached.dubs > 0 };
    }

    this._setSpinner(ref.anchor, true);
    let hasDub = false;
    try {
      const stats = await this.getStats(ref.animeSession);
      if (stats) {
        this._applyHomeStats(ref, stats);
        hasDub = stats.dubs > 0;
      }
    } catch {
      // Cache miss + error: no badge.
    } finally {
      this._setSpinner(ref.anchor, false);
    }

    this._itemCompleted();
    return { cached: false, hasDub };
  }

  /** Badges a card and every other poster card of the same anime. */
  _applyHomeStats(ref, stats) {
    const targets = new Set([ref.anchor]);
    for (const c of document.querySelectorAll("#ape-pg-root .ape-pg-rel .ape-pg-card")) {
      if (c.dataset.anime === ref.animeSession) targets.add(c);
    }
    for (const t of targets) this._addHomeBadge(t, stats.dubs, stats.total);
  }

  /**
   * Cached or fresh dub stats for one anime, de-duplicated across callers
   * (the home scan and the poster grid's Dubbed view share this).
   * Resolves `{dubs, total, ep}`, where `ep` is the newest dubbed episode
   * (`{session, episode}`) or null; resolves null when unknown (a failed
   * lookup is never cached, so the next visit simply tries again).
   */
  async getStats(animeSession) {
    const cached = readCacheSync(homeCacheKey(animeSession), this._cacheTtlMs);
    if (cached) return cached;
    if (this._statsInFlight.has(animeSession)) {
      return this._statsInFlight.get(animeSession);
    }
    const promise = (async () => {
      try {
        const stats = await this._fetchAnimeStats(animeSession);
        if (stats) writeCacheSync(homeCacheKey(animeSession), stats);
        return stats;
      } catch {
        return null;
      } finally {
        this._statsInFlight.delete(animeSession);
      }
    })();
    this._statsInFlight.set(animeSession, promise);
    return promise;
  }

  async _fetchAnimeStats(animeSession) {
    const listUrl = (page) =>
      `/api?m=release&id=${animeSession}&sort=episode_asc&page=${page}`;
    const toEps = (d) =>
      Array.isArray(d?.data) ? d.data : Object.values(d?.data || {});
    const sess = (e) => e?.session || e?.anime_session || "";

    let data;
    try {
      data = await this._apiFetch(listUrl(1), true);
    } catch {
      return null;
    }

    const total =
      (typeof data.total === "number" ? data.total : 0) ||
      (Array.isArray(data.data) ? data.data.length : 0);
    if (!total) return null;

    const eps = toEps(data);
    if (!eps.length) return { dubs: 0, total };

    const mk = (dubs, ep) => ({
      dubs,
      total,
      ep: ep ? { session: sess(ep), episode: ep.episode } : null,
    });

    const first = this._dubCountOnPage(eps);
    if (first === 0) return { dubs: 0, total };

    const lastPage = Number(data.last_page) || Math.ceil(total / eps.length);
    if (first < eps.length || lastPage <= 1 || total <= eps.length) {
      return mk(first, eps[first - 1]);
    }

    // Every episode on page 1 is dubbed and the show has more pages
    // (long-running series): find the dub boundary across pages.
    const pages = new Map([[1, eps]]);
    const getPage = async (n) => {
      if (!pages.has(n)) {
        try {
          pages.set(n, toEps(await this._apiFetch(listUrl(n), true)));
        } catch {
          pages.set(n, []);
        }
      }
      return pages.get(n);
    };

    const perPage = eps.length;
    const lastEps = await getPage(lastPage);
    const newest = lastEps[lastEps.length - 1];
    if (newest && this._itemDubbed(newest)) {
      return mk(total, newest);
    }

    let lo = 1;
    let hi = lastPage + 1;
    while (hi - lo > 1) {
      const mid = Math.floor((lo + hi) / 2);
      const pe = await getPage(mid);
      if (pe.length && this._itemDubbed(pe[0])) {
        lo = mid;
      } else {
        hi = mid;
      }
    }
    const pageEps = await getPage(lo);
    const c = Math.max(1, this._dubCountOnPage(pageEps));
    return mk((lo - 1) * perPage + c, pageEps[c - 1]);
  }

  /** Whether one listed episode is dubbed, from the list's own audio. */
  _itemDubbed(item) {
    return _hasListedAudio(item) && _listedAsDub(item);
  }

  /**
   * How many of a page's episodes (oldest first) are dubbed, up to the last
   * one the list marks as English. Costs no requests.
   */
  _dubCountOnPage(eps) {
    let last = -1;
    eps.forEach((e, i) => {
      if (this._itemDubbed(e)) last = i;
    });
    return last + 1;
  }

  _ensureRelative(el) {
    if (getComputedStyle(el).position === "static") {
      el.style.setProperty("position", "relative", "important");
      this._relativeEls.add(el);
    }
  }

  _addEpBadge(el, epSession = "") {
    if (this._life.disposed) return;
    if (el.querySelector(".ape-dub-badge")) return;
    const badge = document.createElement("span");
    badge.className = "ape-dub-badge ape-dub-badge-ep";
    badge.dataset.apeEp = epSession;
    badge.append(micIcon(11), document.createTextNode("DUB"));
    this._ensureRelative(el);
    el.appendChild(badge);
  }

  _addSubEpBadge(el, epSession = "") {
    if (this._life.disposed) return;
    if (el.querySelector(".ape-dub-badge")) return;
    const badge = document.createElement("span");
    badge.className = "ape-dub-badge ape-sub-badge-ep";
    badge.dataset.apeEp = epSession;
    badge.textContent = "SUB ONLY";
    this._ensureRelative(el);
    el.appendChild(badge);
  }

  /** Builds the home-card badge: DUB coverage with a meter, or SUB ONLY. */
  buildHomeBadge(dubs, total) {
    const badge = document.createElement("span");
    badge.className = "ape-dub-badge ape-dub-badge-home";

    if (dubs > 0) {
      badge.title = `${dubs} of ${total} episodes dubbed`;
      const meter = document.createElement("span");
      meter.className = "ape-dub-meter";
      const fill = document.createElement("b");
      fill.style.setProperty(
        "width",
        `${Math.min(100, Math.round((dubs / Math.max(1, total)) * 100))}%`,
        "important",
      );
      meter.appendChild(fill);
      badge.append(micIcon(11), document.createTextNode(`${dubs}/${total}`), meter);
    } else {
      badge.textContent = "SUB ONLY";
      badge.classList.add("ape-sub-badge-home");
    }
    return badge;
  }

  _addHomeBadge(el, dubs, total) {
    if (this._life.disposed) return;
    if (el.querySelector(".ape-dub-badge-home")) return;

    // Poster-grid cards read these two to draw their coverage bar.
    const pct = Math.min(100, Math.round((dubs / Math.max(1, total)) * 100));
    el.style.setProperty("--ape-dub-pct", dubs > 0 ? `${pct}%` : "0%");
    el.dataset.apeDub = dubs <= 0 ? "sub" : dubs >= total ? "full" : "dub";

    this._ensureRelative(el);
    el.appendChild(this.buildHomeBadge(dubs, total));
  }

  _setSpinner(el, on) {
    if (on && this._life.disposed) return;
    if (on) {
      if (el.querySelector(".ape-dub-spin")) return;
      const chip = document.createElement("span");
      chip.className = "ape-dub-spin";
      const ring = document.createElement("i");
      ring.className = "ape-dub-ring";
      chip.append(ring, document.createTextNode("SCANNING"));
      this._ensureRelative(el);
      el.appendChild(chip);
    } else {
      el.querySelector(".ape-dub-spin")?.remove();
    }
  }

  _renderSummary(dubCount, total) {
    if (this._life.disposed) return;
    document.querySelectorAll(".ape-dub-summary").forEach((n) => n.remove());
    if (!total) return;
    const host = this._findEpisodesHeading();
    if (!host) return;

    const summary = document.createElement("span");
    summary.className = "ape-dub-summary";
    summary.title = `${dubCount} of ${total} episodes of this show have an English dub`;

    const bar = document.createElement("span");
    bar.className = "ape-dub-seg";
    bar.setAttribute("aria-hidden", "true");
    const segs = Math.min(total, 30);
    const on = Math.round((dubCount / total) * segs);
    for (let i = 0; i < segs; i++) {
      const seg = document.createElement("i");
      if (i < on) seg.className = "on";
      bar.appendChild(seg);
    }

    summary.append(micIcon(13), document.createTextNode(`${dubCount} of ${total} dubbed`), bar);
    host.appendChild(summary);
  }

  _findEpisodesHeading() {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (/^\s*Episodes\s*\(\d+\)\s*$/i.test(node.nodeValue)) {
        const el = node.parentElement;
        if (el && !el.closest("#ape-cw-section")) return el;
      }
    }
    return null;
  }

  async _apiFetch(url, wantJson = true) {
    const result = await throttler.fetch(url, wantJson);
    this._reqCompleted++;
    this._tickEta();
    return result;
  }

  async _isEpisodeDubbed(animeSession, epSession) {
    const cached = readCacheSync(epCacheKey(epSession), this._cacheTtlMs);
    if (cached !== null) return cached;

    if (this._inFlight.has(epSession)) {
      return this._inFlight.get(epSession);
    }

    const promise = this._fetchDubStatus(animeSession, epSession);
    this._inFlight.set(epSession, promise);

    try {
      return await promise;
    } finally {
      this._inFlight.delete(epSession);
    }
  }

  async _fetchDubStatus(animeSession, epSession) {
    let dubbed = null;
    let apiError = null;

    try {
      dubbed = await this._checkDubViaApi(animeSession, epSession);
    } catch (err) {
      apiError = err;
      if (err?.rateLimited) return false;
    }

    if (dubbed === null) {
      try {
        dubbed = await this._checkDubViaHtml(animeSession, epSession);
      } catch {
        return false;
      }
    }

    writeCacheSync(epCacheKey(epSession), dubbed);
    return dubbed;
  }

  async _checkDubViaApi(animeSession, epSession) {
    const data = await this._apiFetch(
      `/api?m=links&id=${animeSession}&session=${epSession}&p=kwik`,
    );
    return _jsonSignalsDub(data);
  }

  async _checkDubViaHtml(animeSession, epSession) {
    const html = await this._apiFetch(
      `/play/${animeSession}/${epSession}`,
      false,
    );
    const doc = new DOMParser().parseFromString(html, "text/html");
    return _htmlSignalsDub(html, doc);
  }
}
