/**
 * home-scan-picker.js: the DUB Detector's "Choose cards to scan" sub-feature.
 *
 * A "Choose cards to scan" button on the homepage turns every anime card into
 * something you can tick. A bar then offers "Scan N in queue", and the queue
 * runs through the detector's normal paced lookups, badging each card as it
 * finishes. With batch scan off (the default) this is how homepage cards get
 * scanned at all.
 *
 * The picker owns only its own interface and the selection. Finding cards,
 * badging them, caching and pacing all stay in the DubDetector.
 */

import { injectStylesheet } from "../../helpers/styles.js";
import { checkIcon } from "../../helpers/icons.js";

const UI = "ape-pick-ui";

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

function el(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className ? `${UI} ${className}` : UI;
  if (text != null) node.textContent = text;
  return node;
}

export class HomeScanPicker {
  /** @param {object} detector The DubDetector (cards, badges, cache, pacing). */
  constructor(detector) {
    this._detector = detector;

    this._active = false;
    /** @type {"select"|"running"|"done"} */
    this._phase = "select";
    this._selected = [];
    this._names = new Map();
    this._status = new Map();
    this._results = new Map();
    this._cancelled = false;

    this._toggle = null;
    this._bar = null;
    this._panel = null;
    this._panelParts = null;
    this._observer = null;
    this._scheduled = false;

    this._onClick = (e) => this._handleClick(e);
    this._onKey = (e) => this._handleKey(e);
  }

  start() {
    injectStylesheet(
      "ape-pick-styles",
      "content/features/css/home-scan-picker.css",
    );
    this._observer = new MutationObserver((records) => {
      if (this._scheduled) return;
      if (records.every((r) => this._isOwnMutation(r))) return;
      this._scheduled = true;
      requestAnimationFrame(() => {
        this._scheduled = false;
        this._sync();
      });
    });
    this._observer.observe(document.body, { childList: true, subtree: true });
    this._sync();
  }

  stop() {
    this._cancelled = true;
    this._observer?.disconnect();
    this._observer = null;
    this._setActive(false);
    this._toggle?.remove();
    this._toggle = null;
    this._clearBars();
    this._syncDubbedButton();
    this._decorate();
  }

  // Page integration

  _isOwnMutation(record) {
    const t =
      record.target.nodeType === 1
        ? record.target
        : record.target.parentElement;
    if (t?.closest(".ape-pick-ui, #ape-pill")) return true;
    const nodes = [...record.addedNodes, ...record.removedNodes];
    return (
      nodes.length > 0 &&
      nodes.every(
        (n) =>
          n.nodeType === 1 &&
          (n.classList.contains(UI) ||
            n.classList.contains("ape-dub-badge") ||
            n.classList.contains("ape-dub-spin")),
      )
    );
  }

  /** Keeps the button mounted and the cards decorated after any page change. */
  _sync() {
    this._mountToggle();
    const dubbedView = !!document.querySelector(
      "#ape-pg-root .ape-pg-rel[hidden]",
    );
    if (this._toggle) this._toggle.hidden = dubbedView;
    this._syncDubbedButton();
    // The Dubbed view lists shows that are already scanned; nothing to pick.
    if (dubbedView && this._active && this._phase === "select")
      this._setActive(false);
    this._decorate();
  }

  /**
   * With "Choose cards to scan" on, scanning is done by hand, so the Dubbed
   * view (which needs automatic scanning) is switched off for as long as the
   * picker is running. If the saved view was Dubbed, fall back to Releases.
   */
  _syncDubbedButton() {
    const btn = document.querySelector(
      '#ape-pg-root .ape-pg-seg-btn[data-ape-view="dubbed"]',
    );
    if (!btn) return;
    if (this._observer) {
      if (!btn.disabled) {
        btn.disabled = true;
        btn.dataset.apePickLocked = "1";
        btn.title = "Unavailable while Choose cards to scan is on";
      }
      if (btn.classList.contains("is-on")) {
        document
          .querySelector(
            '#ape-pg-root .ape-pg-seg-btn[data-ape-view="releases"]',
          )
          ?.click();
      }
    } else if (btn.dataset.apePickLocked) {
      btn.disabled = false;
      btn.removeAttribute("title");
      delete btn.dataset.apePickLocked;
    }
  }

  _mountToggle() {
    if (this._toggle?.isConnected) return;

    const head = document.querySelector("#ape-pg-root .ape-pg-head");
    const anchor = head ? null : this._findHeading();
    if (!head && !anchor) return;

    const btn = el("button", "ape-pick-toggle");
    btn.type = "button";
    btn.setAttribute("aria-pressed", String(this._active));
    btn.append(checkIcon(14), el("span", "ape-pick-toggle-label"));
    btn.addEventListener("click", () => this._setActive(!this._active));
    this._toggle = btn;

    if (head) {
      head.insertBefore(btn, head.querySelector(".ape-pg-seg"));
    } else {
      // Before the heading and floated right, so it sits on the heading's
      // line at the right edge instead of wrapping underneath it.
      anchor.insertAdjacentElement("beforebegin", btn);
      btn.classList.add("ape-pick-toggle-inline");
    }
    this._renderToggle();
  }

  /** The site's own "Latest Releases" heading (poster grid off). */
  _findHeading() {
    for (const n of document.querySelectorAll("h1,h2,h3,h4,div,span")) {
      if (n.closest("#ape-cw-section") || n.closest(".ape-pick-ui")) continue;
      if (
        n.children.length === 0 &&
        n.textContent.trim().toLowerCase() === "latest releases"
      ) {
        return n;
      }
    }
    return null;
  }

  _renderToggle() {
    if (!this._toggle) return;
    const running = this._phase === "running";
    this._toggle.setAttribute("aria-pressed", String(this._active));
    this._toggle.disabled = running;
    this._toggle.querySelector(".ape-pick-toggle-label").textContent = this
      ._active
      ? "Choosing cards"
      : "Choose cards to scan";
  }

  // Selection

  _setActive(on) {
    if (on === this._active) return;
    this._active = on;
    if (on) {
      this._phase = "select";
      document.addEventListener("click", this._onClick, true);
      document.addEventListener("keydown", this._onKey, true);
    } else {
      document.removeEventListener("click", this._onClick, true);
      document.removeEventListener("keydown", this._onKey, true);
      this._selected = [];
    }
    this._renderToggle();
    this._renderBars();
    this._syncDubbedButton();
    this._decorate();
  }

  _toggleSession(session) {
    if (this._phase !== "select") return;
    const i = this._selected.indexOf(session);
    if (i >= 0) this._selected.splice(i, 1);
    else this._selected.push(session);
    this._renderBars();
    this._decorate();
  }

  _handleClick(e) {
    if (!this._active || this._phase !== "select") return;
    if (!(e.target instanceof Element) || e.target.closest(".ape-pick-bar"))
      return;
    const card = e.target.closest("[data-ape-pick-session]");
    if (!card) return;
    // While choosing, a click ticks the card instead of opening it.
    e.preventDefault();
    e.stopPropagation();
    this._toggleSession(card.dataset.apePickSession);
  }

  _handleKey(e) {
    if (!this._active || this._phase !== "select") return;
    if (e.key !== " " && e.key !== "Enter") return;
    const box =
      e.target instanceof Element ? e.target.closest(".ape-pick-box") : null;
    if (!box) return;
    e.preventDefault();
    e.stopPropagation();
    this._toggleSession(
      box.closest("[data-ape-pick-session]").dataset.apePickSession,
    );
  }

  /** Remembers a show's title while its card is on the page. */
  _rememberName(ref) {
    if (this._names.has(ref.animeSession)) return;
    const link = ref.link;
    const name =
      link.querySelector(".ape-pg-name")?.textContent ||
      link.querySelector("img")?.getAttribute("alt") ||
      link.getAttribute("title") ||
      link.textContent ||
      "";
    this._names.set(
      ref.animeSession,
      name
        .replace(/\s+/g, " ")
        .trim()
        .replace(/\s*-?\s*Episode\s*\d+.*$/i, "") || ref.animeSession,
    );
  }

  /** Draws (or removes) the checkboxes, selection rings and queue markers. */
  _decorate() {
    const refs = this._detector.collectHomeCards();
    const seen = new Set();

    for (const ref of refs) {
      const { anchor, animeSession } = ref;
      this._rememberName(ref);
      seen.add(anchor);

      const selecting = this._active && this._phase === "select";
      const picked = this._selected.includes(animeSession);
      const status = this._status.get(animeSession);
      const inQueue = this._active && this._phase === "running" && status;

      if (!this._active && !anchor.hasAttribute("data-ape-pick-session"))
        continue;

      if (selecting || inQueue) {
        anchor.dataset.apePickSession = animeSession;
        this._detector._ensureRelative(anchor);
      }

      let box = anchor.querySelector(":scope > .ape-pick-box");
      if (selecting) {
        if (!box) {
          box = el("span", "ape-pick-box");
          box.setAttribute("role", "checkbox");
          box.tabIndex = 0;
          box.append(checkIcon(14));
          anchor.append(box);
        }
        box.setAttribute("aria-checked", String(picked));
        box.setAttribute("aria-label", `Scan ${this._names.get(animeSession)}`);
        anchor.dataset.apePick = picked ? "on" : "off";
      } else {
        box?.remove();
        delete anchor.dataset.apePick;
      }

      if (inQueue && status === "queued") {
        anchor.dataset.apePickState = "queued";
        anchor.dataset.apePickPos = String(this._queuePosition(animeSession));
      } else {
        delete anchor.dataset.apePickState;
        delete anchor.dataset.apePickPos;
      }

      if (!selecting && !inQueue) delete anchor.dataset.apePickSession;
    }

    // Cards that left the page keep no leftovers.
    for (const stale of document.querySelectorAll("[data-ape-pick-session]")) {
      if (seen.has(stale)) continue;
      stale.querySelector(":scope > .ape-pick-box")?.remove();
      delete stale.dataset.apePick;
      delete stale.dataset.apePickState;
      delete stale.dataset.apePickPos;
      delete stale.dataset.apePickSession;
    }
  }

  _queuePosition(session) {
    let n = 0;
    for (const s of this._selected) {
      if (this._status.get(s) === "queued") n++;
      if (s === session) return n;
    }
    return n;
  }

  _selectAllNew() {
    for (const ref of this._detector.collectHomeCards()) {
      const s = ref.animeSession;
      if (this._selected.includes(s)) continue;
      if (this._detector.getCachedHomeStats(s)) continue;
      this._selected.push(s);
    }
    this._renderBars();
    this._decorate();
  }

  // Queue

  async _startQueue() {
    const sessions = [...this._selected];
    if (!sessions.length || this._phase !== "select") return;

    this._phase = "running";
    this._cancelled = false;
    this._status = new Map(sessions.map((s) => [s, "queued"]));
    this._results = new Map();
    this._renderToggle();
    this._renderBars();
    this._decorate();

    await this._detector.runHomeQueue(sessions, {
      isCancelled: () => this._cancelled,
      onStart: (s) => {
        this._status.set(s, "scanning");
        this._renderPanel();
        this._decorate();
      },
      onResult: (s, r) => {
        this._status.set(s, r.stats ? "done" : "failed");
        this._results.set(s, r.stats);
        this._renderPanel();
        this._decorate();
      },
    });

    if (this._cancelled) {
      // Finished shows keep their badges; the rest stay selected to resume.
      this._selected = sessions.filter(
        (s) => !["done", "failed"].includes(this._status.get(s)),
      );
      this._status = new Map();
      this._phase = "select";
    } else {
      this._phase = "done";
    }
    this._renderToggle();
    this._renderBars();
    this._decorate();
  }

  _cancelQueue() {
    this._cancelled = true;
    this._renderPanel();
  }

  _finish() {
    this._selected = [];
    this._status = new Map();
    this._results = new Map();
    this._phase = "select";
    this._renderToggle();
    this._renderBars();
    this._decorate();
  }

  // Interface

  /**
   * The bar and panel hang off <html>, not <body>: the poster grid hides every
   * sibling that follows its root, and a body-level bar can end up among them.
   */
  _mountFloating(node) {
    document.documentElement.append(node);
  }

  _clearBars() {
    this._bar?.remove();
    this._panel?.remove();
    this._bar = null;
    this._panel = null;
    this._panelParts = null;
  }

  _renderBars() {
    const showBar = this._active && this._phase === "select";
    const showPanel = this._active && this._phase !== "select";

    if (!showBar) {
      this._bar?.remove();
      this._bar = null;
    }
    if (!showPanel) {
      this._panel?.remove();
      this._panel = null;
      this._panelParts = null;
    }
    if (showBar) this._renderBar();
    if (showPanel) this._renderPanel(true);
  }

  _renderBar() {
    if (!this._bar) {
      this._bar = el("div", "ape-pick-bar");
      this._bar.setAttribute("role", "region");
      this._bar.setAttribute("aria-label", "Homepage scan selection");
      this._mountFloating(this._bar);
    }
    const n = this._selected.length;

    const title = el(
      "span",
      "ape-pick-bar-title",
      n ? `${n} selected` : "No cards selected",
    );
    const sub = el(
      "span",
      "ape-pick-bar-sub",
      n ? "scanned in this order" : "click cards to add them",
    );
    sub.setAttribute("role", "status");

    const all = el("button", "ape-pick-link", "Select all new");
    all.type = "button";
    all.addEventListener("click", () => this._selectAllNew());

    const clear = el("button", "ape-pick-link", "Clear");
    clear.type = "button";
    clear.disabled = n === 0;
    clear.addEventListener("click", () => {
      this._selected = [];
      this._renderBars();
      this._decorate();
    });

    const go = el(
      "button",
      "ape-pick-go",
      n ? `Scan ${n} in queue` : "Scan queue",
    );
    go.type = "button";
    go.disabled = n === 0;
    go.addEventListener("click", () => void this._startQueue());

    this._bar.replaceChildren(
      title,
      sub,
      el("span", "ape-pick-spacer"),
      all,
      clear,
      go,
    );
  }

  _renderPanel(rebuild = false) {
    if (!this._panel) {
      this._panel = el("div", "ape-pick-panel");
      this._panel.setAttribute("role", "region");
      this._panel.setAttribute("aria-label", "Homepage scan queue");
      this._mountFloating(this._panel);
      rebuild = true;
    }
    if (!rebuild && this._panelParts) {
      this._updatePanel();
      return;
    }

    const title = el("span", "ape-pick-bar-title");
    const count = el("span", "ape-pick-bar-sub");
    count.setAttribute("role", "status");
    const action = el("button", "ape-pick-action");
    action.type = "button";
    action.addEventListener("click", () =>
      this._phase === "done" ? this._finish() : this._cancelQueue(),
    );
    const head = el("div", "ape-pick-panel-head");
    head.append(title, count, el("span", "ape-pick-spacer"), action);

    const track = el("div", "ape-pick-track");
    const fill = el("div", "ape-pick-fill");
    track.append(fill);

    const list = el("div", "ape-pick-list");
    const rows = new Map();
    for (const s of this._selected) {
      const dot = el("span", "ape-pick-dot");
      const name = el("span", "ape-pick-name", this._names.get(s) || s);
      const state = el("span", "ape-pick-state");
      const row = el("div", "ape-pick-row");
      row.append(dot, name, state);
      list.append(row);
      rows.set(s, { row, dot, state });
    }

    this._panel.replaceChildren(head, track, list);
    this._panelParts = { title, count, action, fill, rows };
    this._updatePanel();
  }

  _updatePanel() {
    const { title, count, action, fill, rows } = this._panelParts;
    const total = this._selected.length;
    const finished = this._selected.filter((s) =>
      ["done", "failed"].includes(this._status.get(s)),
    ).length;
    const done = this._phase === "done";

    title.textContent = done ? "Scan complete" : "Scanning queue";
    if (done) {
      const dubbed = this._selected.filter(
        (s) => this._results.get(s)?.dubs > 0,
      ).length;
      const failed = this._selected.filter(
        (s) => this._status.get(s) === "failed",
      ).length;
      const sub = total - dubbed - failed;
      count.textContent =
        `${dubbed} dubbed · ${sub} sub only` +
        (failed ? ` · ${failed} failed` : "");
    } else {
      count.textContent = `${Math.min(finished + 1, total)} of ${total}`;
    }
    action.textContent = done
      ? "Done"
      : this._cancelled
        ? "Stopping…"
        : "Cancel";
    action.disabled = !done && this._cancelled;
    fill.style.setProperty(
      "width",
      `${total ? Math.round((finished / total) * 100) : 0}%`,
    );

    for (const [s, { row, dot, state }] of rows) {
      const st = this._status.get(s) || "queued";
      const stats = this._results.get(s);
      row.dataset.apePickRow =
        st === "done" ? (stats?.dubs > 0 ? "dub" : "sub") : st;
      state.textContent =
        st === "scanning"
          ? "Checking episodes"
          : st === "failed"
            ? "Couldn't check"
            : st === "done"
              ? stats.dubs > 0
                ? `${stats.dubs} of ${stats.total} dubbed`
                : "Sub only"
              : "Queued";
      dot.dataset.apePickDot = row.dataset.apePickRow;
    }
  }
}
