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
import { showStatus } from "../../helpers/pill.js";
import { micIcon } from "../../helpers/icons.js";

const AUDIO_DUB_VALUES = new Set(["eng", "english", "dub", "dubbed"]);

// How long to wait after page load before the home scan makes its first
// request, so the site's own scripts get a head start on Cloudflare's budget.
const SCAN_STARTUP_DELAY_MS = 1500;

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
    this._activeSearches = new Map();
    this._searchIdCounter = 0;
    this._maxTotalReqs = 0;
    this._batchDelay = settings.dubBatchDelay ?? 2000;
    this._homeBatchSize = settings.dubHomeBatchSize ?? 2;
    this._homeScanEnabled = settings.dubHomeScanEnabled !== false;
    // Both sub-options only apply while homepage scanning is on. Batch scan
    // (every visible card, automatically) is opt-in; choosing cards by hand is
    // on by default.
    this._homePickerEnabled =
      this._homeScanEnabled && settings.dubHomePickerEnabled !== false;
    this._homeBatchEnabled =
      this._homeScanEnabled && settings.dubHomeBatchEnabled === true;
    this._picker = null;
    this._pickerRunning = false;
    this._cacheTtlMs = (settings.cacheTtlHours ?? 24) * 60 * 60 * 1_000;
    this._itemsScanned = 0;
    this._totalItems = 0;

    this._inFlight = new Map();
    this._statsInFlight = new Map();

    this._settings = settings;
    this._posterGrid = null;
    this._startupDelayDone = false;
  }

  _delay(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async _batchProcess(items, fn, batchSize = 2, batchDelayMs = 2000) {
    const chunks = items.reduce((acc, item, index) => {
      const chunkIndex = Math.floor(index / batchSize);
      if (!acc[chunkIndex]) acc[chunkIndex] = [];
      acc[chunkIndex].push(item);
      return acc;
    }, []);

    await chunks.reduce(async (chain, batch, index) => {
      await chain;

      const results = await Promise.all(batch.map((item) => fn(item)));

      const allCached = results.every((r) => r?.cached);
      const anyNoDub = results.some((r) => !r?.hasDub);

      const skipDelay = allCached || anyNoDub;

      if (index < chunks.length - 1 && !skipDelay) {
        await this._delay(batchDelayMs);
      }
    }, Promise.resolve());
  }

  async init(_initialPageType) {
    injectStylesheet("ape-dub-styles", "content/features/css/dub-detector.css");
    // Cache lookups are synchronous once this has resolved.
    await hydrateCache();
    await this._initPosterGrid();
    this._handleRoute();
    let currentUrl = location.href;
    new MutationObserver(() => {
      if (location.href !== currentUrl) {
        currentUrl = location.href;
        this._handleRoute();
      }
    }).observe(document.body, { childList: true, subtree: true });
  }

  /** Sub-feature: the poster-card "Latest Releases" grid with a Dubbed view. */
  async _initPosterGrid() {
    if (this._settings.dubPosterGridEnabled === false) return;
    try {
      const { PosterGrid } = await import("./poster-grid.js");
      this._posterGrid = new PosterGrid(this, this._storage, this._settings);
      this._posterGrid.start();
    } catch (err) {
      // The site's own grid stays untouched if the sub-feature can't start.
      console.error("[animepahe-enhancer] Poster grid failed to start:", err);
    }
  }

  async _handleRoute() {
    const pageType = getPageType();
    if (
      pageType === PAGE.HOME &&
      this._homeBatchEnabled &&
      !this._startupDelayDone
    ) {
      this._startupDelayDone = true;
      await this._delay(SCAN_STARTUP_DELAY_MS);
    }
    if (pageType !== PAGE.HOME && this._picker) {
      this._picker.stop();
      this._picker = null;
    }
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
    // A hand-picked queue reports through its own panel, not the status pill.
    if (this._pickerRunning && !this._homeBusy) return;
    if (this._totalItems > 0) {
      let pct = Math.floor((this._itemsScanned / this._totalItems) * 100);
      pct = Math.max(
        0,
        Math.min(this._itemsScanned === this._totalItems ? 100 : 99, pct),
      );
      showStatus({ state: "progress", text: this._pillBaseText, percent: pct, live: true });
      return;
    }

    let searchPending = 0;
    for (const size of this._activeSearches.values()) {
      if (size > 1) {
        searchPending += 2 * Math.ceil(Math.log2(size));
      }
    }

    const pending = throttler.pendingCount + searchPending;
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

    showStatus({ state: "progress", text: this._pillBaseText, percent: pct, live: true });
  }

  async _initEpisodeList() {
    const sessions = getPageSessions();
    if (!sessions) return;

    await this._scanEpisodeList(sessions.animeSession);

    if (!this._episodeListObserver) {
      let debounceTimer = null;
      this._episodeListObserver = new MutationObserver(() => {
        if (debounceTimer) return;
        debounceTimer = setTimeout(() => {
          debounceTimer = null;
          const s = getPageSessions();
          if (s) this._scanEpisodeList(s.animeSession);
        }, 100);
      });
      this._episodeListObserver.observe(document.body, {
        childList: true,
        subtree: true,
      });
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

    episodes.reverse();
    this._startEta("Scanning dubs");

    let dubCount;
    try {
      dubCount = await this._binarySearchAndBadge(animeSession, episodes);
    } catch (err) {
      this._stopEta();
      if (!err?.rateLimited) throw err;
      for (const { el } of episodes) delete el.dataset.apeDubDone;
      showStatus({
        state: "empty",
        text: "Dub scan paused (rate limited)",
        autohideMs: 5000,
      });
      clearTimeout(this._retryTimer);
      this._retryTimer = setTimeout(() => {
        const s = getPageSessions();
        if (s) this._scanEpisodeList(s.animeSession);
      }, 90_000);
      return;
    }

    this._stopEta();
    const totals = this._countPageBadges();
    const pageDubs = totals.total ? totals.dubs : dubCount;
    const pageTotal = totals.total || episodes.length;
    this._renderSummary(pageDubs, pageTotal);
    showStatus(
      pageDubs > 0
        ? {
            state: "success",
            text: `${pageDubs} episode${pageDubs === 1 ? "" : "s"} dubbed`,
            autohideMs: 4500,
          }
        : { state: "empty", text: "No dub found", autohideMs: 4500 },
    );
  }

  _countPageBadges() {
    const seen = new Map();
    document
      .querySelectorAll(".ape-dub-badge-ep, .ape-sub-badge-ep")
      .forEach((b, i) => {
        const key = b.dataset.apeEp || `#${i}`;
        const isDub = b.classList.contains("ape-dub-badge-ep");
        seen.set(key, seen.get(key) || isDub);
      });
    let dubs = 0;
    for (const v of seen.values()) if (v) dubs++;
    return { dubs, total: seen.size };
  }

  async _binarySearchAndBadge(animeSession, episodes) {
    const boundaryCount = await this._findBoundaryConcurrent(
      animeSession,
      episodes,
      (ep) => ep.epSession,
    );

    for (let i = 0; i < boundaryCount; i++) {
      this._addEpBadge(episodes[i].el, episodes[i].epSession);
    }

    for (let i = boundaryCount; i < episodes.length; i++) {
      this._addSubEpBadge(episodes[i].el, episodes[i].epSession);
    }

    return boundaryCount;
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
      showStatus({ state: "success", text: "Dub available", autohideMs: 5000 });
    } else {
      this._addSubPlayerBadge();
      showStatus({ state: "empty", text: "Sub only", autohideMs: 4000 });
    }
  }

  _addPlayerBadge() {
    const h1 = document.querySelector("h1");
    if (!h1 || h1.querySelector(".ape-dub-inline")) return;
    const badge = document.createElement("span");
    badge.className = "ape-dub-inline";
    badge.append(micIcon(11), document.createTextNode("DUB"));
    h1.appendChild(badge);
  }

  _addSubPlayerBadge() {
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

  /** Badges every homepage card that already has a remembered result. */
  _applyCachedHomeCards() {
    for (const ref of this.collectHomeCards()) {
      const cached = this.getCachedHomeStats(ref.animeSession);
      if (cached) this._applyHomeStats(ref, cached);
    }
  }

  async _startHomePicker() {
    if (this._picker) return;
    try {
      const { HomeScanPicker } = await import("./home-scan-picker.js");
      this._picker = new HomeScanPicker(this);
      this._picker.start();
    } catch (err) {
      // Scanning still works without the picker.
      console.error("[animepahe-enhancer] Home scan picker failed to start:", err);
    }
  }

  async _initHome() {
    if (this._homePickerEnabled) await this._startHomePicker();

    const scanHomeCards = async () => {
      // Without batch scan nothing is fetched on its own: cards that already
      // have a remembered result get their badge, the rest wait to be picked.
      if (!this._homeBatchEnabled) {
        this._applyCachedHomeCards();
        return;
      }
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
          this._batchDelay,
        );
        this._stopEta();
        showStatus({ state: "success", text: "Home scan complete", autohideMs: 4000 });
      }
      this._homeBusy = false;

      // Poster-grid cards that arrived while a scan was running (a page change
      // in the grid) would otherwise wait for the next unrelated DOM change.
      if (document.querySelector("#ape-pg-root .ape-pg-card:not([data-ape-dub-done])")) {
        setTimeout(scanHomeCards, 150);
      }
    };

    await scanHomeCards();

    if (!this._homeObserver) {
      let debounce = null;
      this._homeObserver = new MutationObserver((records) => {
        // The Dubbed view and the status pill redraw constantly while
        // scanning; none of that can add a card that needs scanning.
        if (records.every((r) => this._isOwnMutation(r))) return;
        if (!this._homeBusy) {
          clearTimeout(debounce);
          debounce = setTimeout(scanHomeCards, 100);
        }
      });
      this._homeObserver.observe(document.body, {
        childList: true,
        subtree: true,
      });
    }
  }

  /**
   * Scans one show for the hand-picked queue: remembered result first, then a
   * paced lookup. Badges every card of that show currently on the page.
   * Resolves `{ stats, cached }`; `stats` is null when the lookup failed.
   */
  async scanHomeSession(animeSession) {
    const cardsOf = () =>
      this.collectHomeCards().filter((r) => r.animeSession === animeSession);

    const cached = this.getCachedHomeStats(animeSession);
    if (cached) {
      for (const ref of cardsOf()) this._applyHomeStats(ref, cached);
      return { stats: cached, cached: true };
    }

    for (const ref of cardsOf()) this._setSpinner(ref.anchor, true);
    let stats = null;
    try {
      stats = await this.getStats(animeSession);
    } catch {
      stats = null;
    }
    // The poster grid may have redrawn while this was running.
    for (const ref of cardsOf()) {
      this._setSpinner(ref.anchor, false);
      if (stats) {
        ref.anchor.querySelector(".ape-dub-badge-home")?.remove();
        this._applyHomeStats(ref, stats);
      }
    }
    return { stats, cached: false };
  }

  /**
   * Runs a hand-picked queue with the same pacing as the batch scan (batch
   * size, delay between rounds). `isCancelled` is checked between rounds, so
   * a cancel lets the round in flight finish.
   */
  async runHomeQueue(sessions, { onStart, onResult, isCancelled = () => false } = {}) {
    this._pickerRunning = true;
    try {
      const size = Math.max(1, this._homeBatchSize);
      for (let i = 0; i < sessions.length; i += size) {
        if (isCancelled()) break;
        const round = sessions.slice(i, i + size);
        for (const s of round) onStart?.(s);
        const results = await Promise.all(
          round.map(async (s) => {
            const r = await this.scanHomeSession(s);
            onResult?.(s, r);
            return r;
          }),
        );
        const skipDelay =
          results.every((r) => r.cached) || results.some((r) => !(r.stats?.dubs > 0));
        if (i + size < sessions.length && !skipDelay && !isCancelled()) {
          await this._delay(this._batchDelay);
        }
      }
    } finally {
      this._pickerRunning = false;
    }
  }

  /** True for DOM changes the detector or poster grid made themselves. */
  _isOwnMutation(record) {
    const t =
      record.target.nodeType === 1 ? record.target : record.target.parentElement;
    if (t?.closest("[data-ape-pg-dubbed], #ape-pill, .ape-pick-ui")) return true;
    const nodes = [...record.addedNodes, ...record.removedNodes];
    return (
      nodes.length > 0 &&
      nodes.every(
        (n) =>
          n.nodeType === 1 &&
          (n.classList.contains("ape-dub-badge") ||
            n.classList.contains("ape-dub-spin") ||
            n.classList.contains("ape-pick-ui")),
      )
    );
  }

  async _scanHomeCard(ref) {
    const cached = readCacheSync(homeCacheKey(ref.animeSession), this._cacheTtlMs);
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

    const first = await this._findDubCountBinary(animeSession, eps);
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
    if (newest && (await this._isEpisodeDubbed(animeSession, sess(newest)))) {
      return mk(total, newest);
    }

    let lo = 1;
    let hi = lastPage + 1;
    while (hi - lo > 1) {
      const mid = Math.floor((lo + hi) / 2);
      const pe = await getPage(mid);
      if (pe.length && (await this._isEpisodeDubbed(animeSession, sess(pe[0])))) {
        lo = mid;
      } else {
        hi = mid;
      }
    }
    const pageEps = await getPage(lo);
    const c = Math.max(1, await this._findDubCountBinary(animeSession, pageEps));
    return mk((lo - 1) * perPage + c, pageEps[c - 1]);
  }

  async _findBoundaryConcurrent(animeSession, eps, sessionExtractor) {
    if (!eps.length) return 0;

    const check = (idx) =>
      this._isEpisodeDubbed(animeSession, sessionExtractor(eps[idx]));

    if (eps.length === 1) return (await check(0)) ? 1 : 0;

    const reqsBeforeInitial = this._reqCompleted;
    const [firstDubbed, lastDubbed] = await Promise.all([
      check(0),
      check(eps.length - 1),
    ]);
    const initialWasCached = this._reqCompleted === reqsBeforeInitial;

    if (!firstDubbed) return 0;
    if (lastDubbed) return eps.length;

    if (!initialWasCached) {
      await this._delay(this._batchDelay);
    }

    const searchId = ++this._searchIdCounter;
    let notDubbedIdx = eps.length - 1;
    let dubbedIdx = 0;
    let step = 1;
    this._activeSearches.set(searchId, notDubbedIdx - dubbedIdx);
    this._tickEta();

    let cursor = notDubbedIdx - step;
    while (cursor > dubbedIdx) {
      if (await check(cursor)) {
        dubbedIdx = cursor;
        break;
      }
      notDubbedIdx = cursor;
      step *= 2;
      cursor = notDubbedIdx - step;
      this._activeSearches.set(searchId, notDubbedIdx - dubbedIdx);
      this._tickEta();
    }

    let left = dubbedIdx;
    let right = notDubbedIdx;
    while (right - left > 1) {
      const mid = Math.floor((left + right) / 2);
      if (await check(mid)) left = mid;
      else right = mid;
      this._activeSearches.set(searchId, right - left);
      this._tickEta();
    }

    this._activeSearches.delete(searchId);
    this._tickEta();
    return left + 1;
  }

  async _findDubCountBinary(animeSession, eps) {
    return this._findBoundaryConcurrent(
      animeSession,
      eps,
      (ep) => ep.session || ep.anime_session,
    );
  }

  _ensureRelative(el) {
    if (getComputedStyle(el).position === "static")
      el.style.setProperty("position", "relative", "important");
  }

  _addEpBadge(el, epSession = "") {
    if (el.querySelector(".ape-dub-badge")) return;
    const badge = document.createElement("span");
    badge.className = "ape-dub-badge ape-dub-badge-ep";
    badge.dataset.apeEp = epSession;
    badge.append(micIcon(11), document.createTextNode("DUB"));
    this._ensureRelative(el);
    el.appendChild(badge);
  }

  _addSubEpBadge(el, epSession = "") {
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
    if (el.querySelector(".ape-dub-badge-home")) return;

    // Poster-grid cards read these two to draw their coverage bar.
    const pct = Math.min(100, Math.round((dubs / Math.max(1, total)) * 100));
    el.style.setProperty("--ape-dub-pct", dubs > 0 ? `${pct}%` : "0%");
    el.dataset.apeDub = dubs <= 0 ? "sub" : dubs >= total ? "full" : "dub";

    this._ensureRelative(el);
    el.appendChild(this.buildHomeBadge(dubs, total));
  }

  _setSpinner(el, on) {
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
    document.querySelectorAll(".ape-dub-summary").forEach((n) => n.remove());
    if (!total) return;
    const host = this._findEpisodesHeading();
    if (!host) return;

    const summary = document.createElement("span");
    summary.className = "ape-dub-summary";
    summary.title = `${dubCount} of ${total} episodes on this page have an English dub`;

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
