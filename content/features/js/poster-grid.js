/**
 * Poster grid: a sub-feature of the DUB Detector.
 *
 * Replaces the homepage "Latest Releases" list with poster cards and adds a
 * Releases / Dubbed switch. The Dubbed view lists the newest *dubbed* episode
 * of each recent show and links straight to it in the player.
 *
 * It owns no detection logic. Dub results, caching and request pacing all come
 * from the DubDetector (`getStats`, the shared throttler and the shared cache),
 * and Releases-view cards are badged by the detector's normal home scan, so the
 * two views can never disagree.
 *
 * The data flow (mount, load, pool, paced scan, render) follows the
 * "AnimePahe Dub Detector + Poster Grid" userscript one to one. Cache reads
 * are synchronous (see helpers/cache.js), so nothing waits on browser storage.
 */
import { PAGE, getPageType } from "../../helpers/router.js";
import {
  hydrateCache,
  readCacheSync,
  writeCacheSync,
  homeCacheKey,
  posterCacheKey,
  POSTER_TTL_MS,
} from "../../helpers/cache.js";
import { KEYS } from "../../helpers/storage.js";
import { throttler } from "../../helpers/throttler.js";
import { readSiteResponse } from "../../helpers/site-cache.js";
import { injectStylesheet } from "../../helpers/styles.js";
import { showStatus } from "../../helpers/pill.js";
import { Lifecycle } from "../../helpers/lifecycle.js";
import { micIcon, playIcon } from "../../helpers/icons.js";

const ROOT_ID = "ape-pg-root";
const HIDE_ATTR = "data-ape-pg-hide";
// Pages of releases checked when the Dubbed view opens ("Check more releases"
// then adds one page at a time).
const POOL_PAGES = 3;
const SKELETON_COUNT = 12;
const PLACEHOLDER_TONES = 6;
// The site's own request for a page of the airing list.
const AIRING_RE = /\/api\?m=airing&page=(\d+)(?:&|$)/;

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** A stable placeholder tone (0-5) for a title, so a card keeps its colour. */
function toneFor(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h % PLACEHOLDER_TONES;
}

/** Makes `parent`'s children exactly `nodes`, moving as few nodes as possible. */
function syncChildren(parent, nodes) {
  let ref = parent.firstChild;
  for (const n of nodes) {
    if (ref === n) ref = ref.nextSibling;
    else parent.insertBefore(n, ref);
  }
  while (ref) {
    const next = ref.nextSibling;
    parent.removeChild(ref);
    ref = next;
  }
}

/** The remembered poster URL for an anime, or "" when it is not cached yet. */
function cachedPosterUrl(animeSession) {
  return readCacheSync(posterCacheKey(animeSession), POSTER_TTL_MS) || "";
}

/** Resolves an anime's poster URL (cached, throttled, de-duplicated). */
const posterInflight = new Map();
function getPosterUrl(animeSession) {
  const cached = cachedPosterUrl(animeSession);
  if (cached) return Promise.resolve(cached);
  if (posterInflight.has(animeSession)) return posterInflight.get(animeSession);

  const promise = (async () => {
    try {
      const html = await throttler.fetch(
        `/anime/${encodeURIComponent(animeSession)}`,
        false,
      );
      const doc = new DOMParser().parseFromString(html, "text/html");
      const link = doc.querySelector(".anime-poster a[href]");
      const img = doc.querySelector(".anime-poster img");
      const og = doc.querySelector('meta[property="og:image"]');
      let url =
        link?.getAttribute("href") ||
        img?.getAttribute("data-src") ||
        img?.getAttribute("src") ||
        og?.getAttribute("content") ||
        "";
      if (url) {
        url = new URL(url, location.href).href;
        writeCacheSync(posterCacheKey(animeSession), url);
      }
      return url;
    } catch {
      return "";
    } finally {
      posterInflight.delete(animeSession);
    }
  })();
  posterInflight.set(animeSession, promise);
  return promise;
}

export class PosterGrid {
  /**
   * @param {object} detector The DubDetector (shared stats, cache, pacing).
   * @param {object} storage  The extension storage helper.
   * @param {object} settings Popup settings.
   */
  constructor(detector, storage, settings = {}) {
    this._detector = detector;
    this._storage = storage;

    this._scanOn = settings.dubHomeScanEnabled !== false;
    this._dubbedOn = this._scanOn && settings.dubDubbedViewEnabled !== false;
    this._batchSize = Math.max(1, settings.dubHomeBatchSize ?? 3);
    this._cacheTtlMs = (settings.cacheTtlHours ?? 24) * 60 * 60 * 1_000;

    this._root = null;
    this._heading = null;
    this._relBody = null;
    this._dubBody = null;
    this._dubGrid = null;
    this._dubEmpty = null;
    this._dubStatus = null;
    this._dubBar = null;
    this._dubBtn = null;
    this._dubCount = null;
    this._seg = null;
    this._segBtns = {};

    this._view = "releases";
    // The page of the airing list being shown (null until it is known), so a
    // re-mount keeps it and the first load follows the site's own page.
    this._page = null;
    this._gen = 0;
    this._failed = false;
    this._loadedOnce = false;
    this._scheduled = false;

    this._pool = { entries: [], seen: new Set(), pages: 0, last: 1, loading: false, error: false };
    this._scanBusy = false;
    this._scanFetched = false;
    this._life = new Lifecycle();
  }

  /** Removes the grid and gives the site's own list back. */
  destroy() {
    this._life.dispose();
    this._failed = true;
    this._gen++;
    this._root?.remove();
    this._root = null;
    for (const n of document.querySelectorAll(`[${HIDE_ATTR}]`)) {
      n.removeAttribute(HIDE_ATTR);
    }
  }

  /** Begins watching the page and mounts the grid as soon as it can. */
  async start() {
    injectStylesheet("ape-pg-styles", "content/features/css/poster-grid.css");
    try {
      const saved = await this._storage.get(KEYS.PG_VIEW);
      if (saved === "dubbed" && this._dubbedOn) this._view = "dubbed";
    } catch {
      // Falls back to the Releases view.
    }

    if (this._life.disposed) return;
    this._life.observe(document.body, { childList: true, subtree: true }, (records) => {
      if (this._scheduled) return;
      // Our own redraws (cards, badges, the status pill) never change what the
      // site's own list needs hiding, so only outside changes trigger a mount.
      if (this._root?.isConnected && records.every((r) => this._isOwnMutation(r))) {
        return;
      }
      this._scheduled = true;
      requestAnimationFrame(() => {
        this._scheduled = false;
        this._mount();
      });
    });
    this._mount();
  }

  // Mounting ----------------------------------------------------------------

  _isOwnMutation(record) {
    const t =
      record.target.nodeType === 1 ? record.target : record.target.parentElement;
    return !!t && (!!this._root?.contains(t) || !!t.closest("#ape-pill"));
  }

  /** @return {?Element} The site's own "Latest Releases" heading. */
  _findHeading() {
    for (const n of document.querySelectorAll("h1,h2,h3,h4,div,span")) {
      if (n.closest(`#${ROOT_ID}`) || n.closest("#ape-cw-section")) continue;
      if (
        n.children.length === 0 &&
        n.textContent.trim().toLowerCase() === "latest releases"
      ) {
        return n;
      }
    }
    return null;
  }

  _mount() {
    if (this._life.disposed || this._failed || getPageType() !== PAGE.HOME) return;

    let root = document.getElementById(ROOT_ID);
    if (!root) {
      const heading = this._findHeading();
      if (!heading) return;
      this._heading = heading;

      root = el("div", "ape-pg-root");
      root.id = ROOT_ID;
      this._adoptHeadingStyle(root, heading);
      heading.insertAdjacentElement("afterend", root);
      this._root = root;
      this._dubGrid = null;
      this._loadedOnce = false;

      this._relBody = el("div", "ape-pg-rel");
      this._dubBody = el("div", "ape-pg-dubbed");
      this._dubBody.setAttribute("data-ape-pg-dubbed", "");
      root.append(this._buildHead(), this._relBody, this._dubBody);
      this._setView(this._view, { persist: false });
      // null: open on whichever page the site itself is showing.
      void this._load(this._page);
    }
    this._hideOriginals(root);
  }

  /** Lets our title match whatever size the site gives its own heading. */
  _adoptHeadingStyle(root, heading) {
    try {
      const cs = getComputedStyle(heading);
      root.style.setProperty("--pg-title-size", cs.fontSize);
      root.style.setProperty("--pg-title-weight", cs.fontWeight);
      root.style.setProperty("--pg-title-spacing", cs.letterSpacing);
    } catch {
      // The stylesheet's defaults apply.
    }
  }

  /** Hides the site's own grid, heading and pagination. */
  _hideOriginals(root) {
    const hide = (n) => {
      if (n && n !== root && !n.contains(root)) n.setAttribute(HIDE_ATTR, "");
    };
    if (this._heading && !root.contains(this._heading)) hide(this._heading);

    const skip =
      "header, nav, .navbar, #ape-cw-section, .ui-autocomplete, .search-results, form";
    for (const a of document.querySelectorAll('a[href*="/play/"]')) {
      if (root.contains(a) || a.closest(skip) || a.closest(`[${HIDE_ATTR}]`)) continue;
      let n = a;
      while (
        n.parentElement &&
        !n.parentElement.contains(root) &&
        n.parentElement !== document.body
      ) {
        n = n.parentElement;
      }
      hide(n);
    }
    for (const p of document.querySelectorAll(
      ".pagination, nav[aria-label*='agination' i]",
    )) {
      if (!root.contains(p)) hide(p);
    }
    for (let s = root.nextElementSibling; s; s = s.nextElementSibling) hide(s);
  }

  /** Gives the site its own grid back when the poster grid cannot load. */
  _fail() {
    this._failed = true;
    this._root?.remove();
    for (const n of document.querySelectorAll(`[${HIDE_ATTR}]`)) {
      n.removeAttribute(HIDE_ATTR);
    }
  }

  // Header ------------------------------------------------------------------

  _buildHead() {
    const head = el("div", "ape-pg-head");
    this._titleEl = el("h1", "ape-pg-title", "Latest Releases");
    head.appendChild(this._titleEl);
    if (!this._dubbedOn) return head;

    const seg = el("div", "ape-pg-seg");
    seg.setAttribute("role", "group");
    seg.setAttribute("aria-label", "View");
    for (const [id, label] of [
      ["releases", "Releases"],
      ["dubbed", "Dubbed"],
    ]) {
      const btn = el("button", "ape-pg-seg-btn");
      btn.type = "button";
      btn.append(document.createTextNode(label));
      if (id === "dubbed") {
        this._dubCount = el("span", "ape-pg-count");
        btn.append(this._dubCount);
      }
      btn.dataset.apeView = id;
      btn.addEventListener("click", () => this._setView(id));
      this._segBtns[id] = btn;
      seg.appendChild(btn);
    }
    this._seg = seg;
    head.appendChild(seg);
    return head;
  }

  _setView(view, { persist = true } = {}) {
    if (view === "dubbed" && !this._dubbedOn) view = "releases";
    this._view = view;
    if (persist) void this._storage.set(KEYS.PG_VIEW, view).catch(() => {});
    this._relBody.hidden = view !== "releases";
    this._dubBody.hidden = view !== "dubbed";
    if (this._titleEl) {
      this._titleEl.textContent = view === "dubbed" ? "Latest Dub Releases" : "Latest Releases";
    }
    for (const [id, btn] of Object.entries(this._segBtns)) {
      btn.classList.toggle("is-on", id === view);
      btn.setAttribute("aria-pressed", String(id === view));
    }
    if (view === "dubbed") void this._enterDubbed();
  }

  // Cards -------------------------------------------------------------------

  /** Poster art: tinted placeholder first, then the poster image. */
  _buildArt(item, title) {
    const art = el("span", "ape-pg-art");
    art.appendChild(el("span", "ape-pg-glyph", title.charAt(0).toUpperCase()));
    const img = document.createElement("img");
    img.alt = "";
    img.loading = "lazy";
    img.decoding = "async";
    img.addEventListener("load", () => img.classList.add("is-in"));
    img.addEventListener(
      "error",
      () => {
        if (item.snapshot && img.src !== item.snapshot) img.src = item.snapshot;
      },
      { once: true },
    );
    art.appendChild(img);

    // A remembered poster is set synchronously; anything else is resolved
    // through the shared throttler and falls back to the episode snapshot.
    const hit = cachedPosterUrl(item.anime_session);
    if (hit) {
      img.src = hit;
    } else {
      void getPosterUrl(item.anime_session).then((url) => {
        img.src = url || item.snapshot || "";
      });
    }
    return art;
  }

  _buildEp(value) {
    const wrap = el("span", "ape-pg-epwrap");
    wrap.append(el("small", "", "EP"), el("span", "ape-pg-ep", String(value)));
    return wrap;
  }

  _buildCard(item, { href, ep, label }) {
    const title = item.anime_title || "Untitled";
    const a = el("a", `ape-pg-card t${toneFor(title)}`);
    a.href = href;
    a.dataset.anime = item.anime_session;
    a.setAttribute("aria-label", label);
    a.title = label;

    const overlay = el("span", "ape-pg-ov");
    overlay.setAttribute("aria-hidden", "true");
    const disc = el("span", "ape-pg-play");
    disc.appendChild(playIcon(20));
    overlay.appendChild(disc);

    const meta = el("span", "ape-pg-meta");
    const text = el("span", "ape-pg-text");
    text.appendChild(el("span", "ape-pg-name", title));
    meta.append(text, this._buildEp(ep));

    a.append(this._buildArt(item, title), overlay, meta);
    return { a, text };
  }

  _buildReleaseCard(item) {
    const { a } = this._buildCard(item, {
      href: `/play/${item.anime_session}/${item.session}`,
      ep: item.episode,
      label: `${item.anime_title || "Untitled"} - Episode ${item.episode}`,
    });
    a.dataset.apeDub = "";

    // Show an already-remembered result straight away, with no scan flash.
    if (this._scanOn) {
      const hit = readCacheSync(homeCacheKey(item.anime_session), this._cacheTtlMs);
      if (hit) {
        a.dataset.apeDubDone = "1";
        this._detector._addHomeBadge(a, hit.dubs, hit.total);
      }
    }
    return a;
  }

  _buildSkeleton(withChip = false) {
    const s = el("div", "ape-pg-skel");
    s.setAttribute("aria-hidden", "true");
    if (withChip) {
      const chip = el("span", "ape-dub-spin");
      chip.append(el("i", "ape-dub-ring"), el("span", "ape-pg-chip-label", "SCANNING"));
      s.appendChild(chip);
    }
    return s;
  }

  // Releases view -----------------------------------------------------------

  /** Pager: first, previous, current page, next, last (as in the userscript). */
  _buildPager(page, last) {
    const bar = el("nav", "ape-pg-pager");
    bar.setAttribute("aria-label", "Pagination");
    const add = (label, target, { disabled = false, on = false, aria } = {}) => {
      const b = el("button", on ? "is-on" : "", label);
      b.type = "button";
      b.setAttribute("aria-label", aria || `Page ${target}`);
      if (on) b.setAttribute("aria-current", "page");
      b.disabled = disabled || on;
      if (!b.disabled) {
        b.addEventListener("click", () => {
          void this._load(target, label);
          this._root.scrollIntoView({ block: "start" });
        });
      }
      bar.appendChild(b);
    };

    add("«", 1, { disabled: page <= 1, aria: "First page" });
    add("‹", page - 1, { disabled: page <= 1, aria: "Previous page" });
    add(String(page), page, { on: true, aria: `Page ${page}` });
    add("›", page + 1, { disabled: page >= last, aria: "Next page" });
    add("»", last, { disabled: page >= last, aria: "Last page" });
    return bar;
  }

  /**
   * Clicks the matching control of the site's own (hidden) pager so the site
   * itself requests that page. The pager is `ul.pagination > li.page-item`
   * (first, previous, current, next, last), so the control is found by its
   * position around the `.active` item, with the pager symbol (« ‹ › ») as a
   * fallback. Returns `null` when no usable control exists, otherwise
   * `{ handled }`: whether the site's own script took the click over (so it is
   * sending the request). A click the site doesn't handle is cancelled so it
   * can't navigate the page away.
   */
  _clickSitePager(label) {
    for (const ul of document.querySelectorAll("ul.pagination, .pagination")) {
      if (this._root?.contains(ul)) continue;
      const items = [...ul.querySelectorAll(":scope > li.page-item, :scope > li")];
      const active = items.find((li) => li.classList.contains("active"));
      let item = null;
      if (label === "«") item = items[0];
      else if (label === "»") item = items[items.length - 1];
      else if (active && label === "‹") item = active.previousElementSibling;
      else if (active && label === "›") item = active.nextElementSibling;
      if (!item || item === active) {
        item = items.find((li) => (li.textContent || "").trim() === label) ?? null;
      }
      if (!item || item.classList.contains("disabled")) continue;

      const ctl = item.querySelector("a, button") || item;
      if (ctl.disabled || ctl.getAttribute("aria-disabled") === "true") continue;

      let handled = false;
      const probe = (e) => {
        handled = e.defaultPrevented;
        if (!handled) e.preventDefault();
      };
      document.addEventListener("click", probe, { once: true });
      ctl.dispatchEvent(
        new MouseEvent("click", { bubbles: true, cancelable: true, view: window }),
      );
      document.removeEventListener("click", probe);
      return { handled };
    }
    return null;
  }

  /**
   * One page of the airing list. Without a pager click, page 1 is taken from
   * the browser cache copy of the request the site made when the home page
   * opened. When the user pages through the list (`via` is the pager symbol),
   * the site's own pager is clicked so the site sends the request, and that
   * response is read from the cache as soon as it lands: the extension does not
   * request the page itself. If the site's pager or its request can't be found,
   * or nothing usable is cached, the page goes through the throttler as before.
   */
  async _fetchAiring(page, via = null) {
    const pageRe = new RegExp(`/api\\?m=airing&page=${page}(?:&|$)`);
    if (via) {
      const since = performance.now();
      const click = this._clickSitePager(via);
      if (click) {
        // A click the site's script took over is a request on its way; one it
        // ignored gets only a short grace period before we fetch ourselves.
        const site = await readSiteResponse((e) => pageRe.test(e.name), {
          sinceMs: since,
          waitMs: click.handled ? 3000 : 800,
        });
        if (site && Array.isArray(site.data.data)) return site.data;
      }
    } else if (page === 1) {
      const site = await readSiteResponse((e) => pageRe.test(e.name));
      if (site && Array.isArray(site.data.data)) return site.data;
    }
    return throttler.fetch(`/api?m=airing&page=${page}`, true);
  }

  /**
   * Works out which page of the airing list the site itself opened on. The
   * site remembers the page across reloads and requests it on its own, so we
   * follow that request instead of assuming page 1. Falls back to the site's
   * (hidden) pager, then to page 1.
   * @return {Promise<{ page: number, data: ?object }>}
   */
  async _detectSitePage() {
    const anyAiring = (e) => AIRING_RE.test(e.name);
    const site = await readSiteResponse(anyAiring);
    if (site && Array.isArray(site.data.data)) {
      const fromUrl = Number(AIRING_RE.exec(site.url)?.[1]);
      const page = Number(site.data.current_page) || fromUrl || 1;
      return { page, data: site.data };
    }

    // The response couldn't be read back, but the request still names the page.
    const first = performance.getEntriesByType("resource").find(anyAiring);
    const fromEntry = Number(first && AIRING_RE.exec(first.name)?.[1]);
    if (fromEntry) return { page: fromEntry, data: null };

    for (const ul of document.querySelectorAll("ul.pagination, .pagination")) {
      if (this._root?.contains(ul)) continue;
      const n = parseInt(ul.querySelector(".active")?.textContent ?? "", 10);
      if (n > 0) return { page: n, data: null };
    }
    return { page: 1, data: null };
  }

  async _load(page, via = null) {
    const gen = ++this._gen;

    // Keep the old page in place (dimmed) so the layout does not jump.
    const existing = this._relBody.querySelector(".ape-pg-grid");
    if (existing) {
      existing.classList.add("is-busy");
    } else {
      const grid = el("div", "ape-pg-grid");
      for (let i = 0; i < SKELETON_COUNT; i++) grid.appendChild(this._buildSkeleton());
      this._relBody.replaceChildren(grid);
    }

    try {
      let json = null;
      if (page == null) {
        const found = await this._detectSitePage();
        page = found.page;
        json = found.data;
      }
      json ??= await this._fetchAiring(page, via);
      await hydrateCache();
      if (gen !== this._gen) return;
      if (!json || !Array.isArray(json.data)) {
        throw new Error("Unexpected API response");
      }
      const grid = el("div", "ape-pg-grid");
      for (const item of json.data) grid.appendChild(this._buildReleaseCard(item));
      this._relBody.replaceChildren(
        grid,
        this._buildPager(json.current_page || page, json.last_page || 1),
      );
      this._page = json.current_page || page;
      this._loadedOnce = true;
    } catch (err) {
      if (gen !== this._gen) return;
      if (!this._loadedOnce) {
        console.warn("[animepahe-enhancer] Poster grid failed, restoring the site's list", err);
        this._fail();
        return;
      }
      existing?.classList.remove("is-busy");
      const retry = el("button", "ape-pg-btn", "Try again");
      retry.type = "button";
      retry.addEventListener("click", () => void this._load(page ?? this._page));
      const msg = el("div", "ape-pg-msg", "Couldn't load that page. ");
      msg.appendChild(retry);
      this._relBody.querySelector(".ape-pg-msg")?.remove();
      this._relBody.appendChild(msg);
    }
  }

  // Dubbed view -------------------------------------------------------------

  _buildDubbedShell() {
    this._dubGrid = el("div", "ape-pg-grid");
    this._dubEmpty = el("div", "ape-pg-msg");
    this._dubEmpty.hidden = true;

    const foot = el("div", "ape-pg-foot");
    const info = el("div", "ape-pg-foot-info");
    this._dubStatus = el("span", "ape-pg-foot-text");
    this._dubStatus.setAttribute("role", "status");
    this._dubStatus.setAttribute("aria-live", "polite");
    const track = el("span", "ape-pg-track");
    track.setAttribute("aria-hidden", "true");
    this._dubBar = el("i");
    track.appendChild(this._dubBar);
    info.append(this._dubStatus, track);

    this._dubBtn = el("button", "ape-pg-btn", "Check more releases");
    this._dubBtn.type = "button";
    this._dubBtn.addEventListener("click", () => void this._loadPoolPages(1));
    foot.append(info, this._dubBtn);

    this._dubBody.append(this._dubGrid, this._dubEmpty, foot);
  }

  async _enterDubbed() {
    if (!this._dubGrid) this._buildDubbedShell();
    this._renderDubbed();
    if (this._pool.pages === 0 && !this._pool.loading) {
      await this._loadPoolPages(POOL_PAGES);
    }
  }

  /** Loads `n` more pages of releases into the Dubbed pool. */
  async _loadPoolPages(n) {
    const pool = this._pool;
    if (pool.loading) return;
    pool.loading = true;
    pool.error = false;
    this._renderDubbed();
    try {
      for (let i = 0; i < n && pool.pages < pool.last; i++) {
        if (this._life.disposed) return;
        const page = pool.pages + 1;
        const json = await this._fetchAiring(page);
        if (this._life.disposed) return;
        if (!json || !Array.isArray(json.data)) {
          throw new Error("Unexpected API response");
        }
        pool.last = json.last_page || page;
        pool.pages = page;
        for (const item of json.data) {
          if (pool.seen.has(item.anime_session)) continue;
          pool.seen.add(item.anime_session);
          pool.entries.push({ item, state: "pending", stats: null, node: null, skel: null });
        }
        this._renderDubbed();
        void this._scanDubbed();
      }
    } catch (err) {
      console.warn("[animepahe-enhancer] Dubbed view: could not load releases", err);
      pool.error = true;
    } finally {
      pool.loading = false;
      this._renderDubbed();
    }
  }

  _setEntry(entry, stats) {
    entry.stats = stats;
    entry.state = stats && stats.dubs > 0 && stats.ep ? "dub" : "none";
    entry.node = null;
  }

  _pendingCount() {
    return this._pool.entries.filter((e) => e.state === "pending").length;
  }

  /** Resolves pending entries: cache first, then paced lookups. */
  async _scanDubbed() {
    if (this._scanBusy) return;
    this._scanBusy = true;
    try {
      await hydrateCache();
      for (;;) {
        if (this._life.disposed) break;
        const entries = this._pool.entries;
        for (const e of entries) {
          if (e.state !== "pending") continue;
          const hit = readCacheSync(homeCacheKey(e.item.anime_session), this._cacheTtlMs);
          if (hit) this._setEntry(e, hit);
        }
        this._renderDubbed();

        const todo = entries.filter((e) => e.state === "pending");
        if (!todo.length) break;

        this._scanFetched = true;
        await Promise.all(
          todo.slice(0, this._batchSize).map(async (e) => {
            this._setEntry(e, await this._detector.getStats(e.item.anime_session));
          }),
        );
        if (this._life.disposed) break;
        this._renderDubbed();
        this._reportProgress();
      }
    } finally {
      this._scanBusy = false;
    }

    if (!this._life.disposed && this._scanFetched && this._pendingCount() === 0) {
      this._scanFetched = false;
      const dubs = this._pool.entries.filter((e) => e.state === "dub").length;
      showStatus(
        dubs > 0
          ? { state: "success", text: `${plural(dubs, "show")} with a dub`, autohideMs: 4500 }
          : { state: "empty", text: "No dubbed shows found", autohideMs: 4500 },
      );
    }
  }

  _reportProgress() {
    const total = this._pool.entries.length;
    if (this._life.disposed || !total || !this._dubBody || this._dubBody.hidden) return;
    const done = total - this._pendingCount();
    if (done >= total) return;
    showStatus({
      state: "progress",
      text: "Scanning releases",
      percent: Math.min(99, Math.floor((done / total) * 100)),
      live: true,
    });
  }

  _buildDubCard(entry) {
    const { item, stats } = entry;
    const ep = stats.ep;
    const title = item.anime_title || "Untitled";
    const { a, text } = this._buildCard(item, {
      href: `/play/${item.anime_session}/${ep.session}`,
      ep: ep.episode,
      label: `Play ${title}, dubbed episode ${ep.episode}`,
    });
    a.classList.add("is-dubbed");
    // Every card here has a dub, so the badge is just "DUB": no count, no bar.
    const badge = el("span", "ape-dub-badge");
    badge.append(micIcon(11), document.createTextNode("DUB"));
    a.appendChild(badge);

    // When the sub is further along than the dub, say by how much.
    const lag = Number(item.episode) - Number(ep.episode);
    if (Number.isFinite(lag) && lag > 0 && lag < 100) {
      text.appendChild(el("span", "ape-pg-lag", `Sub is ${lag} ahead`));
    }
    return a;
  }

  _renderDubbed() {
    if (!this._dubGrid || !this._root?.isConnected) return;
    const pool = this._pool;
    const nodes = [];
    let dubs = 0;
    let pending = 0;

    for (const e of pool.entries) {
      if (e.state === "dub") {
        dubs++;
        e.node ??= this._buildDubCard(e);
        nodes.push(e.node);
      } else if (e.state === "pending") {
        pending++;
        e.skel ??= this._buildSkeleton(true);
        nodes.push(e.skel);
      }
    }
    if (!pool.pages && !pool.error) {
      pool.skel ??= Array.from({ length: SKELETON_COUNT }, () => this._buildSkeleton());
      nodes.push(...pool.skel);
    }
    syncChildren(this._dubGrid, nodes);

    if (this._dubCount) this._dubCount.textContent = pool.pages ? String(dubs) : "";

    let text;
    if (pool.error) {
      text = "Couldn't load the releases list. Try again in a moment.";
    } else if (!pool.pages) {
      text = "Loading releases…";
    } else {
      text = `Checked ${plural(pool.pages, "page")} of releases · ${plural(dubs, "show")} with an English dub`;
      if (pending) text += ` · still checking ${pending}`;
    }
    this._dubStatus.textContent = text;

    const total = pool.entries.length;
    const scanning = pending > 0;
    this._dubBar.style.width = total ? `${((total - pending) / total) * 100}%` : "0%";
    this._dubBar.parentElement.classList.toggle("is-on", scanning);

    this._dubBtn.disabled =
      pool.loading || (!pool.error && pool.pages >= pool.last && pool.pages > 0);
    this._dubBtn.textContent = pool.loading
      ? "Loading…"
      : pool.error
        ? "Try again"
        : "Check more releases";

    const empty = pool.pages > 0 && !pool.loading && !pending && dubs === 0;
    this._dubEmpty.hidden = !empty;
    if (empty) this._dubEmpty.textContent = "No dubbed shows found in these releases yet.";
  }
}
