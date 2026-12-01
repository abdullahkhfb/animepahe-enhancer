# Features (in depth)

> This page has the full technical and visual detail for every feature in
> **animepahe Enhancer**. If you just want the short overview, see the [main
> README](/README.md#what-it-does), or see the [Usage Guide](USAGE.md) for
> step-by-step instructions.

## Contents

*   [At a glance](#at-a-glance)
*   [Continue Watching](#continue-watching)
*   [DUB Detector](#dub-detector)
*   [Smart Search](#smart-search)
*   [Intro / Outro Skip](#intro--outro-skip)
*   [Binge Watch](#binge-watch)
*   [Skip Wait](#skip-wait)
*   [Browse](#browse)
*   [Schedule](#schedule)
*   [Cloudflare and rate-limit protection](#cloudflare-and-rate-limit-protection)
*   [Advanced settings](#advanced-settings)

## At a glance

Every feature is a self-contained ES module loaded dynamically by
`content/main.js` only when enabled in the popup. Each feature has its own SVG
icon (`popup/components/icons/`) and proportional segment in the popup's status
timeline strip:

*   **![Continue Watching](assets/continue-watching.svg)**
    *   Feature: **[Continue Watching](#continue-watching)**
    *   Default: **On**
    *   Active pages: Home (`/`) · Player (`/play/…`) · All pages (snapshot
        harvesting)
    *   Popup sub-options: `Classic style` (**Off**)
    *   Storage / cache keys: `ape_cw_v1` · `ape_cw_snaps`

*   **![DUB Detector](assets/dub-detector.svg)**
    *   Feature: **[DUB Detector](#dub-detector)**
    *   Default: **On**
    *   Active pages: Episode list (`/anime/…`) · Home (`/`) · Player
        (`/play/…`)
    *   Popup sub-options: `Scan homepage cards` (**On**) · `Choose cards to
        scan` (**On**) · `Batch scan all cards` (**Off**) · `Poster grid`
        (**On**) · `Dubbed view` (**On**)
    *   Storage / cache keys: `d2_{epSession}` · `h3_{animeSession}` ·
        `p2_{animeSession}` · `ape_pg_view`

*   **![Smart Search](assets/smart-search.svg)**
    *   Feature: **[Smart Search](#smart-search)**
    *   Default: **On**
    *   Active pages: All pages with search bar (`input[name="q"]`)
    *   Storage / cache keys: `ape_ss_{query}` · 5-min in-memory `apCache`

*   **![Intro / Outro Skip](assets/intro-skip.svg)**
    *   Feature: **[Intro / Outro Skip](#intro--outro-skip)**
    *   Default: **On**
    *   Active pages: Player (`/play/…`) + Kwik iframe (`kwik.cx`)
    *   Popup sub-options: `Auto-skip automatically` (**Off**) ·
        `Highlight on progress bar` (**On**)
    *   Storage / cache keys: `ape_isid_v1_{session}` · `ape_is_db_meta` ·
        IndexedDB `ape_intro_skip`

*   **![Binge Watch](assets/binge-watch.svg)**
    *   Feature: **[Binge Watch](#binge-watch)**
    *   Default: **Off**
    *   Active pages: Player (`/play/…`) + Kwik iframe (`kwik.cx`)

*   **![Skip Wait](assets/skip-wait.svg)**
    *   Feature: **[Skip Wait](#skip-wait)**
    *   Default: **On**
    *   Active pages: Player (`/play/…`) + Background worker (`pahe.win`)

*   **![Browse](assets/browse.svg)**
    *   Feature: **[Browse](#browse)**
    *   Default: **On**
    *   Active pages: All pages (menu tab) + `/anime#browse`
    *   Popup sub-options: _None_
    *   Storage / cache keys: `bl2_*` (filter lists), `ape_br_posters_v1`,
        `ape_br_lib_v1`, `ape_br_state_v1`

*   **![Schedule](assets/schedule.svg)**
    *   Feature: **[Schedule](#schedule)**
    *   Default: **On**
    *   Active pages: All pages (menu tab) + `/anime#schedule`
    *   Popup sub-options: _None_
    *   Storage / cache keys: `ape_sc_week_*` (weekly schedule),
        `ape_sc_state_v1`, `ape_sc_notify_v1` (followed shows and feed); shares `ape_br_lib_v1` and `ape_br_posters_v1` with
        Browse

## Continue Watching

Never lose your place again. **Continue Watching** tracks your exact playback
position for every anime you watch inside the embedded Kwik video player and
surfaces a native-looking **Continue Watching** shelf directly above **Latest
Releases** on the animepahe home page.

### Shelf and card anatomy

The Continue Watching shelf (`.ape-cw-section`) dynamically inspects animepahe's
own **Latest Releases** heading and card grid at runtime (`_matchSite()`) —
copying its exact typography, left/right alignment bounds, grid gap
(`--ape-cw-gap`), and border radius (`--ape-cw-radius`) and re-aligning
automatically on window resize, font load, or late DOM updates. Two styles are
available, switched by the **Classic style** sub-option in the popup
(`cwClassicLayout`, **Off** by default, applies live without a reload; the
heading typography is only copied from the site in the default style):

*   **Default** — a single row of **6** small 16:9 episode thumbnails (**4** at
    `≤ 1100px`, **3** at `≤ 780px`, **2** at `≤ 520px`), with the remove (![Remove](assets/close.svg))
    button always visible. This is the layout shown in the README screenshot.
*   **Classic style** — the older look, switched on with the **Classic style**
    option in the popup (off by default): small portrait poster cards in a row
    with the title in a bar underneath, an `EP n` pill on the poster, a plain
    bold heading (no count pill) and a dark **Clear All** button.

*   **Entry Count Pill** (`.ape-cw-count`)
    *   Visual / badge: ![6](assets/cw-count.svg)
    *   Location: Shelf header (next to `Continue Watching` heading)
    *   Behaviour and details: Displays the total number of anime series
        currently saved in your Continue Watching list; updates live as cards
        are removed.

*   **Show more / Show less** (`#ape-cw-toggle`)
    *   Visual / badge: ![Show more](assets/cw-btn-more.svg)
    *   Location: Shelf header (top-right controls)
    *   Behaviour and details: Appears automatically when your saved list
        exceeds **6 cards** by default (`cwCardsPerPage`, configurable 2–20).
        Toggles visibility of overflow rows (`.ape-cw-extra`).

*   **Clear all & Inline Confirm** (`#ape-cw-clear` / `.ape-cw-confirm`)
    *   Visual / badge: ![Clear all](assets/cw-btn-clear.svg)
    *   Location: Shelf header (top-right controls)
    *   Behaviour and details: Opens an inline confirmation popover
        (`Clear all N episodes from Continue Watching?` with `Cancel` and
        `Clear all` actions, `Escape` key and click-outside dismissal) instead
        of a blocking browser `confirm()` dialog.

*   **Center Play Overlay** (`playIcon` in `.ape-cw-play`)
    *   Visual / badge: ![▶](assets/play.svg)
    *   Location: Center of 16:9 card thumbnail (on hover / focus)
    *   Behaviour and details: A 36×36 px brand-pink (`#d5015b`) circular play
        button containing the inline SVG `playIcon` from
        `content/helpers/icons.js`, revealed over a darkened backdrop when
        hovering or keyboard-focusing a card.

*   **Remove Entry Button** (`closeIcon` in `.ape-cw-remove-btn`)
    *   Visual / badge: ![Remove](assets/close.svg)
    *   Location: Top-right of card thumbnail (always visible; on hover / focus
        only in the classic style, and always on touch)
    *   Behaviour and details: A 26×26 px (24×24 px in the classic style)
        circular button containing the inline SVG `closeIcon` (![Remove](assets/close.svg)) from
        `content/helpers/icons.js`. Clicking removes that anime from
        `ape_cw_v1`, animates the card out (`.ape-cw-pop-out`), and removes the
        entire shelf if no entries remain.

*   **Time Remaining Pill** (`.ape-cw-left`)
    *   Visual / badge: ![14 min left](assets/cw-time-left.svg)
    *   Location: Top-left of card thumbnail (on hover / focus)
    *   Behaviour and details: Calculated from `duration - time`: shows
        **`N min left`** (rounded up to the nearest minute), or
        **`Almost done`** when less than 60 seconds remain.

*   **Anime Title** (`.ape-cw-title`)
    *   Visual / badge: ![Kill Blue](assets/cw-title.svg)
    *   Location: Bottom-left of card thumbnail
    *   Behaviour and details: Single-line ellipsis-truncated series title over
        a dark bottom gradient (`.ape-cw-grad`).

*   **Episode Badge** (`.ape-cw-ep`)
    *   Visual / badge: ![EP 6](assets/cw-ep-badge.svg)
    *   Location: Bottom-right of card thumbnail
    *   Behaviour and details: Styled `<small>EP</small>` prefix next to a large
        bold episode number.

*   **Playback Progress Bar** (`.ape-cw-prog-bar`)
    *   Visual / badge: ![Progress bar](assets/cw-prog-bar.svg)
    *   Location: Bottom edge of card thumbnail
    *   Behaviour and details: Glowing `3px` brand-pink (`#d5015b`) progress
        fill spanning `(time / duration) * 100%` across the full width of the
        card.

### How progress tracking and thumbnail harvesting work

1.  **Cross-origin `postMessage` bridge**: Because the `<video>` element lives
    inside a sandboxed Kwik `<iframe>` (`kwik.cx`) on a separate origin,
    `content/iframe-player.js` communicates with
    `content/features/js/continue-watching.js` via `window.parent.postMessage`:
    *   On player load, the iframe sends `AP_CW_REQUEST_TIME`; if the current
        `animeSession` + `epSession` matches a saved entry, the parent replies
        with `AP_CW_RESTORE_TIME { time }` and the iframe seeks
        `video.currentTime` immediately (or on `loadedmetadata`).
    *   While playing, the iframe posts `AP_CW_UPDATE_TIME { time, duration }`
        every **2 seconds** by default (`playerUpdateInterval`, configurable
        500–10,000 ms), as well as immediately on `pause` and `ended`.
2.  **Coalesced storage writes (`FLUSH_MS = 5000`)**: Rather than rewriting
    `chrome.storage.local` on every 2-second tick, `continue-watching.js`
    buffers the latest tick in memory and flushes to `ape_cw_v1` at most once
    every **5 seconds** — or **immediately** when:
    *   You switch episodes (`animeSession` or `epSession` changes),
    *   You manually seek more than **10 seconds** (`SEEK_JUMP_S = 10`) away
        from natural playback progression,
    *   The tab is hidden (`visibilitychange` → `hidden`) or closed/navigated
        away (`pagehide`).
3.  **One entry per anime series (MRU ordering)**: Watching a new episode of a
    series replaces that series' previous entry
    (`list.filter(x => x.animeSession !== meta.animeSession)`) and moves it to
    the front of the list (`unshift`). Up to **24 series** are kept by default
    (`cwMaxEntries`, configurable 5–100); when the cap is exceeded, the
    least-recently-watched series at the tail of the list is pruned.
4.  **Zero-request episode thumbnail harvesting (`ape_cw_snaps`)**:
    *   Each card displays the **episode's own 16:9 still image** (snapshot)
        rather than the vertical anime poster.
    *   As you browse any animepahe page (home page, episode lists), a debounced
        `MutationObserver` (`_harvestSnapshots()`, 400 ms debounce) inspects
        `<a href*="/play/">` links and harvests real `/snapshots/` image URLs
        directly from the DOM with **zero network requests**, saving up to
        **300** episode session → URL pairs (LRU) in `ape_cw_snaps` (debounced
        2s writes).
    *   When rendering the Continue Watching shelf on the home page,
        `_resolveThumbnails()` resolves each card's image in order of lowest
        cost:
        1.  **Harvested snapshot** in `ape_cw_snaps` (instant, zero network
            requests).
        2.  **Saved episode snapshot** already stored on the entry
            (`thumbKind: "episode"`).
        3.  **Single release-API lookup**
            (`/api?m=release&id={animeSession}&sort=episode_asc&page={page}`,
            jumping directly to `Math.ceil(epNumber / 30)` via
            `RequestThrottler` with `maxRetries: 1`) — executed for **at most
            one missing entry per home-page visit**, never while a video is
            playing. If the API returns no snapshot, the entry is marked
            `thumbKind: "poster"` so it is never queried again.
        4.  **Anime poster fallback** extracted from the player page DOM.

### Classic style (popup sub-option)

*   **Classic style** (`cwClassicLayout`, default **Off**) is a toggle on the
    Continue Watching row in the popup's Features tab. When on,
    `.ape-cw-section` gets the `ape-cw-classic` class; every classic rule sits
    in the last block of `continue-watching.css`, so turning it **Off** simply
    removes the class and the default compact shelf is shown unchanged.
*   The setting is read when the shelf is built and is also watched through
    `chrome.storage.onChanged` (`_listenForLayoutChange()`), so flipping the
    toggle restyles an already-open home page immediately — no reload needed,
    even though the popup still shows its generic _Reload page to apply_ notice.
*   **Images:** the default shows the episode still; the classic style shows the
    anime **poster**. Each entry therefore stores `posterUrl` next to
    `thumbnailUrl` (read by `_imgUrl()`). Entries saved before `posterUrl`
    existed have no stored poster, so classic falls back to their episode still
    (cropped to portrait) until the show is watched again.
*   Classic sizing: 126 px wide poster cards (2:3) with a 9 px gap, left-aligned
    in a wrapping row. The heading uses its own 20 px bold style instead of
    copying Latest Releases; alignment to Latest Releases' left/right edges
    still applies.
*   With `cwCardsPerPage` at its default of **6**, the default shelf is exactly
    one row; higher values wrap onto a second row before `Show more` appears.

```mermaid
sequenceDiagram
    participant Browse as animepahe Pages (DOM)
    participant CW as continue-watching.js
    participant Store as chrome.storage.local
    participant Kwik as Kwik Iframe (iframe-player.js)

    Browse->>CW: MutationObserver harvests /snapshots/ URLs from /play/ links
    CW->>Store: Save LRU map to ape_cw_snaps (up to 300 episodes)
    Kwik->>CW: AP_CW_REQUEST_TIME (on player load)
    CW->>Kwik: AP_CW_RESTORE_TIME { time } (seeks video)
    loop Every 2s while playing (+ pause/ended)
        Kwik->>CW: AP_CW_UPDATE_TIME { time, duration }
        CW->>Store: Coalesced flush to ape_cw_v1 (every 5s, or immediately on seek/episode change/tab hide)
    end
```

## DUB Detector

Instantly see which anime and episodes have an English dub before opening
them. **DUB Detector** scans episode lists, the home-page **Latest
Releases** feed, and player pages in the background, overlaying badges with
custom SVG icons (`content/helpers/icons.js`) and reporting live scan
progress through a rich bottom-right status toast
(`content/helpers/pill.js`).

### On-page badges, summary bar and status toast

The visual design makes **DUB** a high-contrast positive signal (solid brand
pink `#d5015b` with the `micIcon` SVG) while keeping **SUB ONLY** quiet
(dark frosted glass with a neutral grey dot) so sub-only listings stay
clean.

*   **Episode Card — Dubbed** (`/anime/{session}`)
    *   Visual / icon: ![DUB](assets/badge-dub.svg)
    *   CSS class: `.ape-dub-badge-ep`
    *   Description: Solid brand-pink (`#d5015b`) chip in the top-right
        corner of the episode thumbnail, featuring the `micIcon` SVG and
        bold `DUB` label.

*   **Episode Card — Sub Only** (`/anime/{session}`)
    *   Visual / icon: ![• SUB ONLY](assets/badge-sub-only.svg)
    *   CSS class: `.ape-sub-badge-ep`
    *   Description: Dark frosted-glass chip (`rgba(0, 0, 0, 0.62)`,
        `backdrop-filter: blur(6px)`) with a `6px` grey dot (`#6b6e78`) and
        soft grey `SUB ONLY` label (`#b4b4bf`).

*   **Episode List Heading Summary** (`/anime/{session}`)
    *   Visual / icon: ![6 of 9 dubbed](assets/badge-dub-summary.svg)
    *   CSS class: `.ape-dub-summary`
    *   Description: Injected inline next to the `Episodes (N)` heading.
        Displays a pink `micIcon`, **`X of Y dubbed`** count, and a
        **segmented bar** (`.ape-dub-seg`, up to 30 segments lit in
        `#d5015b` for dubbed episodes and `#3a3a3e` for remaining).
        Deduplicates by `data-ape-ep` across the whole page so partial
        re-renders never miscount.

*   **Home Card — Dub Coverage** (`/`)
    *   Visual / icon: ![6/10](assets/badge-dub-home.svg)
    *   CSS class: `.ape-dub-badge-home`
    *   Description: Solid brand-pink (`#d5015b`) chip on Latest Releases
        cards showing `micIcon`, **`dubs/total`** count (e.g., `6/10`), and
        a **26×3 px coverage meter bar** (`.ape-dub-meter`) filled
        proportionally to `dubs / total`.

*   **Home Card — Sub Only** (`/`)
    *   Visual / icon: ![• SUB ONLY](assets/badge-sub-only.svg)
    *   CSS class: `.ape-sub-badge-home`
    *   Description: Dark frosted-glass chip with a grey dot (`• SUB ONLY`)
        when 0 episodes of that series are dubbed.

*   **Home Card — Scanning** (`/`)
    *   Visual / icon: ![◌ SCANNING](assets/badge-scanning.svg)
    *   CSS class: `.ape-dub-spin`
    *   Description: Temporary dark frosted-glass chip with an animated
        spinning ring (`.ape-dub-ring`) and `SCANNING` label shown on a home
        card while an uncached network check is in flight.

*   **Player Page Inline Badge** (`/play/{anime}/{ep}`)
    *   Visual / icon: ![DUB](assets/badge-dub.svg) /
        ![• SUB ONLY](assets/badge-sub-only.svg)
    *   CSS class: `.ape-dub-inline` / `.ape-sub-inline`
    *   Description: Appended inline next to the episode's `<h1>` title to
        confirm audio availability on the active player page.

*   **Status Toast — Scanning** (`showStatus` in `pill.js`)
    *   Visual / icon: ![Progress ring](assets/progress-ring.svg)
        `Scanning dubs 67%`
    *   CSS class: `.ape-pill-ring`
    *   Description: Bottom-right status toast with a conic-gradient pink
        progress ring (`#ff4d94`) and live percentage (`Scanning dubs`,
        `Scanning home cards`), or an indeterminate spinning ring
        (`Checking dub` on player pages). Appears on episode lists only
        after episode cards have loaded.

*   **Status Toast — Complete** (`showStatus` in `pill.js`)
    *   Visual / icon: ![Check](assets/check.svg) `6 episodes dubbed`
    *   CSS class: `.ape-pill-ok`
    *   Description: Pink circle (`#d5015b`) with white SVG `checkIcon`
        shown when dubs are found (`N episode(s) dubbed`, `Dub available`,
        `Home scan complete`).

*   **Status Toast — Sub Only / Paused** (`showStatus` in `pill.js`)
    *   Visual / icon: ![Grey dot](assets/neutral-dot.svg) `No dub found`
    *   CSS class: `.ape-pill-dot`
    *   Description: Neutral grey dot (`#6b6e78`) shown when a scan finds no
        dubs (`No dub found`, `Sub only`) or pauses on a rate limit
        (`Dub scan paused (rate limited)`).

### Two-tier detection and gallop-then-binary-search algorithm

Checking whether a single episode is dubbed (`_isEpisodeDubbed()`)
checks `chrome.storage.local` first (`d2_{epSession}`, default
**24-hour TTL**), deduplicates concurrent in-flight lookups via an
`_inFlight` map, and runs a two-method check:

1.  **Method A — Lightweight JSON API check (`_checkDubViaApi`)**: Requests
    `/api?m=links&id={animeSession}&session={epSession}&p=kwik` and
    recursively inspects the JSON payload (`_jsonSignalsDub`) for
    `audio: "eng" | "english" | "dub" | "dubbed"`, `dub`/`dubbed` keys, or
    track objects with `lang`/`language`/`code: "en"` or `label` matching
    `english`/`dub`.
2.  **Method B — HTML play-page fallback (`_checkDubViaHtml`)**: If the API
    check returns `null`, fetches `/play/{animeSession}/{epSession}` and
    parses the HTML DOM (`_htmlSignalsDub`) across
    `[data-audio],[data-lang],[data-dub]` attributes, `#pickDownload` /
    `#scrollArea` text, and inline `<script>` audio fields.

Because dubbed episodes on animepahe form a **contiguous block starting
from Episode 1** (`1 … K` dubbed, `K+1 … N` sub-only), scanning an
episode list or computing a home card's `dubs/total` ratio uses
`_findBoundaryConcurrent()` in **O(log n)** requests rather than
checking every episode:

```mermaid
flowchart TD
    A["Collect episode cards & reverse to chronological order (Ep 1 … Ep N)"] --> B["Check endpoints concurrently:
check(0) and check(N - 1)"]
    B --> C{"Ep 1 dubbed?"}
    C -->|No| Z0["Return 0 dubbed
(all episodes badged SUB ONLY)"]
    C -->|Yes| D{"Ep N dubbed?"}
    D -->|Yes| ZN["Return N dubbed
(all episodes badged DUB)"]
    D -->|No| E["Optional batch delay (2000 ms default)
if endpoints were not cached"]
    E --> F["Sequential Backward Gallop from Ep N - 1
(step = 1, 2, 4, 8… one request at a time)
until a dubbed episode is hit"]
    F --> G["Sequential Binary Search within bracket [dubbedIdx, notDubbedIdx]
(one request at a time) until right - left == 1"]
    G --> H["Apply DUB badges to [0 … boundary - 1],
SUB ONLY badges to [boundary … N - 1],
and render 'X of Y dubbed' header summary"]
```

*   **Rate-limit safety (never false `SUB ONLY` badges)**: If any API or HTML
    probe hits a rate limit (HTTP 429/403) or Cloudflare challenge,
    `_fetchDubStatus()` **re-throws** the rate-limit error rather than returning
    `false`. On episode list pages, the scan un-marks the cards
    (`delete el.dataset.apeDubDone`), displays `Dub scan paused (rate limited)`,
    and schedules an automatic retry after **90 seconds**. On the home page
    (home scan and the poster grid's Dubbed view) a failed lookup is simply
    left unbadged and is **not cached**, so the next visit retries it; there
    is no cooldown. `getStats()` resolves `null` instead of rejecting.
*   **Smart home-page batching (`_batchProcess`)**: Home-page cards are
    processed in batches of **2 cards** by default (`dubHomeBatchSize`,
    configurable 1–10) with a **2,000 ms** pause (`dubBatchDelay`, configurable
    0–10,000 ms) between batches. If every card in a batch was served from cache
    (`allCached`) or any card in the batch had no dub (`anyNoDub`), the
    inter-batch delay is skipped automatically.
*   **Popup Sub-Feature Toggle**: Scanning homepage cards can be toggled
    independently via **Scan homepage cards** (`dubHomeScanEnabled`, default
    **On**) directly inside the DUB Detector row in the popup's Features tab.
    Nested under it are **Choose cards to scan** (`dubHomePickerEnabled`,
    default **On**) and **Batch scan all cards** (`dubHomeBatchEnabled`,
    default **Off**); see [Choosing which homepage cards to
    scan](#choosing-which-homepage-cards-to-scan). The homepage **Poster
    grid** (`dubPosterGridEnabled`, default **On**) and its nested **Dubbed
    view** (`dubDubbedViewEnabled`, default **On**) live there too. See
    [Poster grid and Dubbed view](#poster-grid-and-dubbed-view).

    In the popup the nested options are drawn as a tree: **Choose cards to
    scan** and **Batch scan all cards** hang off **Scan homepage cards**, and
    **Dubbed view** hangs off **Poster grid**.

    ![The popup with the DUB Detector row expanded, showing Scan homepage cards, Choose cards to scan, Batch scan all cards, Poster grid and Dubbed view](../screenshots/sc12.png)

### Choosing which homepage cards to scan

A sub-feature of the DUB Detector (`content/features/js/home-scan-picker.js`,
`content/features/css/home-scan-picker.css`). Homepage cards are no longer
scanned automatically unless **Batch scan all cards** is on, so this is how
you pick the shows worth a lookup. It adds no detection of its own: finding
cards, badging, caching and pacing all come from the detector
(`collectHomeCards`, `scanHomeSession`, `runHomeQueue`).

*   **Choose cards to scan**: a button at the right edge of the **Latest
    Releases** heading (![Choose cards to scan](assets/pick-toggle.svg), and
    ![Choosing cards](assets/pick-toggle-on.svg) while it is on) puts a checkbox
    (![Not picked](assets/pick-box.svg) / ![Picked](assets/pick-box-on.svg)) on
    every card. Click cards (or press Space / Enter on a checkbox) to pick them;
    clicking a card while choosing ticks it instead of opening it, and a picked
    card gets a pink outline. The site's own list has two links per card (the
    thumbnail and the title), but a card still gets exactly one checkbox and
    one badge. A bar at the bottom
    (![Selection bar](assets/pick-bar.svg)) shows how many are picked, with
    **Select all new** (every card without a remembered result), **Clear** and
    **Scan N in queue**.
*   **Dubbed view is switched off while choosing**: with **Choose cards to
    scan** on, the **Dubbed** button is disabled
    (![Dubbed button disabled](assets/seg-dubbed-locked.svg)) and a saved
    Dubbed view falls back to Releases; the picker itself is hidden in the
    Dubbed view. With only **Batch scan all cards** on, the Dubbed view stays
    available.
*   **Queue**: picked shows are scanned in the order they were picked, using
    the same batch size (`dubHomeBatchSize`) and delay (`dubBatchDelay`) as the
    batch scan. A panel lists every show as *Queued*, *Checking episodes* or
    its result (`4 of 6 dubbed` / `Sub only`); waiting cards show `QUEUED #n`
    and the usual `SCANNING` chip while checked (![Queued marker](assets/pick-queued.svg)). **Cancel** stops after the
    round in flight, keeps the finished badges and leaves the rest picked.
    Shows with a remembered result resolve instantly.
*   **Defaults and dependencies**: both options need **Scan homepage cards**.
    While it is off they show as off and are locked; their saved values come
    back when it is turned on again. With batch scan off (the default) nothing
    is requested on page load; cards that already have a remembered result
    still get their badge. With batch scan on, every visible card is scanned
    automatically as before (and the choose button still lets you queue
    extras).

### Poster grid and Dubbed view

A sub-feature of the DUB Detector (`content/features/js/poster-grid.js`,
`content/features/css/poster-grid.css`) that swaps the homepage's **Latest
Releases** list for poster cards. It adds no detection of its own: dub results,
caching and request pacing all come from the detector, so the grid and the
badges can never disagree. If the release feed can't be loaded, the site's own
list is restored untouched.

*   **Releases view**: one 2:3 poster card per release with the title and
    episode number over the art. The detector's usual badges sit on top
    (![6/10](assets/badge-dub-home.svg) with the coverage meter, or `SUB ONLY`, plus the `SCANNING`
    chip on a cache miss), and a thin brand-pink bar along the bottom edge
    shows dub coverage. Shows that are fully dubbed get a light ring on the
    badge. The grid uses Continue Watching's 6 / 4 / 3 / 2 column rhythm and the
    heading takes the size of the site's own heading. Pagination shows a window
    of page numbers; changing page dims the current grid instead of collapsing
    it.
*   **Dubbed view**: the **Releases / Dubbed** switch (with a live count of
    dubbed shows) lists the newest *dubbed* episode of each show found in the
    most recent releases, newest first. While it is selected the heading reads
    **Latest Dub Releases** (and **Latest Releases** on the Releases view). Each card links straight to that
    episode in the player, with a hover play disc. When the sub is ahead of the
    dub, the card says so (`Sub is 2 ahead`). The first page of releases
    is checked on opening; **Check more releases** adds one page at a time.
    The footer shows pages checked, shows found, a thin progress line while
    scanning, and the same bottom-right status toast as every other scan.
*   **Polite by design**: posters are only fetched for cards near the viewport
    and cached for 30 days (`p2_`). Dubbed-view lookups use the detector's
    batch size and delay settings and the shared throttler. On a rate limit
    the affected shows stay "checking" (never reported as sub-only) and the scan
    resumes after 90 seconds.
*   **Popup sub-options**: `Poster grid` turns the whole sub-feature on or off.
    `Dubbed view` (the switch and the Dubbed tab) is nested under it and is
    dimmed unless both `Poster grid` and `Scan homepage cards` are on. The last
    selected view is remembered (`ape_pg_view`).

## Smart Search

Can't find an anime because you only know its English title, a common
abbreviation, or an alternate romanized spelling that doesn't match animepahe's
catalogue? **Smart Search** queries the
[AniList GraphQL API](https://anilist.co/) for synonyms and alternate titles
associated with your search term, then queries animepahe's search API for those
titles and injects matching shows directly into the native search dropdown.

### Dropdown UI and injected elements

*   **Did You Mean? Banner**
    *   Visual / style:
        ![Did you mean: Shingeki no Kyojin?](assets/ss-dym-badge.svg)
    *   CSS / selector: `li.ape-ss-dym`
    *   Description: Prepended at the very top of the dropdown when animepahe's
        native search returns **0 results** (`nativeItems.length === 0`) and
        AniList has a `bestMatch` different from your query. Clicking it
        replaces the search input value and triggers a new search.

*   **Injected Result Row**
    *   Visual / style: ![Injected search row](assets/ss-extra-row.svg)
    *   CSS / selector: `li[data-ape-ss-extra="1"]`
    *   Description: Appended below animepahe's native results with a **3 px
        pink left accent border** (`border-left: 3px solid #d92558`), `40×40px`
        circular poster thumbnail, bold title, grey metadata
        (`Type - N Eps - Season - Year`), and pink italic `also matching "…"`
        subtitle.

### Search and relevance pipeline

```mermaid
flowchart TD
    A["User types ≥ 2 chars in input[name='q']
(debounced 400 ms by default)"] --> B["Run in parallel:
apSearch(query) + getAltTitles(query)"]
    B --> C{"ape_ss_ cache hit?
(24h TTL default)"}
    C -->|Yes| D["Use cached allTitles, queryCandidates, bestMatch"]
    C -->|No| E["POST graphql.anilist.co (up to 15 media)
Select fuzzy-matching entry & extract English, Romaji, Synonyms"]
    E --> F["Cache in chrome.storage.local under ape_ss_{query}"]
    F --> D
    D --> G{"0 native results &
bestMatch != query?"}
    G -->|Yes| H["Include 'Did you mean: bestMatch?' banner"]
    G -->|No| I["Take up to 3 queryCandidates (ssMaxSynonyms)
excluding the original query"]
    H --> I
    I --> J["Query apSearch(candidate) sequentially
(250 ms delay, priority queue in RequestThrottler, 5-min in-memory cache)"]
    J --> K["Abort early if user kept typing (stale-query guard)
Filter results via isRelevant() & deduplicate against native rows"]
    K --> L["Inject rows into .search-results dropdown
(re-applied via MutationObserver if native UI re-renders)"]
```

*   **400 ms default debounce (`ssDebounceMs`)**: Waits **400 ms** after your
    last keystroke (configurable 0–1,000 ms; minimum query length **2
    characters** via `ssMinQueryLen`) before starting a lookup.
*   **Priority-queued & cached animepahe searches (`apSearch`)**:
    *   Every `/api?m=search&q=…` call goes through the shared
        **`RequestThrottler`** with `{ priority: true, maxRetries: 2 }` so
        interactive search queries jump ahead of background DUB scans and never
        trigger unhandled HTTP 429 errors.
    *   A **5-minute in-memory cache** (`apCache`,
        `AP_CACHE_MS = 5 * 60 * 1000`) stores recent animepahe search responses
        so backspacing or retyping a query never hits animepahe's search
        endpoint twice.
    *   Before each sequential synonym lookup (spaced by **250 ms** via
        `ssSynonymDelay`, up to **3 alternate titles** via `ssMaxSynonyms`),
        Smart Search checks `norm(this._lastQuery) !== nq` and immediately
        aborts if you have already typed past that query.
*   **Relevance filtering (`isRelevant`)**: An alternate-title search result is
    only injected if its normalized title matches the query or an AniList
    synonym via substring inclusion, Levenshtein fuzzy matching
    (`distance <= 25%` of length), or **≥ 70% word overlap** with an alternate
    title. Duplicate sessions already present in the native dropdown are
    automatically skipped.
*   **Persistent caching**: AniList title lookups are cached in
    `chrome.storage.local` under `ape_ss_{normalizedQuery}` for **24 hours** by
    default (sharing `cacheTtlHours` with DUB Detector) and can be cleared
    anytime from the Smart Search card in the popup.

## Intro / Outro Skip

Skip anime openings (OP) and endings (ED) automatically or with a single click,
and see non-story segments highlighted right on the video timeline. **Intro /
Outro Skip** resolves the current anime to its AniDB ID and looks up episode
timestamps in the community-maintained
[open-anime-timestamps](https://github.com/Ellivers/open-anime-timestamps)
dataset (~27 MB, cached locally in IndexedDB).

### Player UI, scrubber highlights and sub-features

*   **Manual Skip Button** (`.ape-is-skip-btn`)
    *   Visual / icon: ![Skip Intro](assets/badge-skip-intro.svg)
    *   Location / key: Bottom-right of Kwik video player
        (`bottom: 64px, right: 18px`)
    *   Behaviour and details: 36px dark-glass button with 4px corners (matching
        the DUB badge), a bold 13px Inter label and the skip glyph
        (`.ape-is-skip-icon`: triangle plus a single bar). Hover turns it brand
        pink (`#d5015b`) with a pink glow and a 1px lift, pressed is `#b00149`
        at 97% size, and keyboard focus shows a `#ff5c9d` ring. Appears with a
        smooth slide-up transition when playback enters an `intro` (**Skip
        Intro**) or `outro` (**Skip Outro**) range while auto-skip is off.
        Auto-hides after **8 seconds** by default (`introSkipButtonAutoHideMs`,
        `0` = stay visible) and reappears whenever you move the mouse.

*   **Auto-Skip Mode** (`introSkipAutoSkip`)
    *   Visual / icon:
        ![Auto-skip automatically toggle, off](assets/toggle-autoskip.svg) Off
        by default
    *   Location / key: Popup → Features → Intro / Outro Skip card
    *   Behaviour and details: When enabled, the player immediately seeks to the
        end of `intro` and `outro` segments with no button press required.
        Includes a **1-second manual-seek grace period**
        (`Math.abs(t - lastSeekTime) < 1.0`) so you can still scrub back into an
        OP/ED intentionally without fighting the player.

*   **Intro Scrubber Highlight** (`.ape-is-hl-intro`)
    *   Visual / icon: ![Blue intro bar](assets/scrubber-intro.svg) `#4f9dff`
    *   Location / key: Inside Kwik player progress bar (hover label
        `Intro 0:25 to 1:55`)
    *   Behaviour and details: Positioned directly inside the Kwik scrubber
        track from `start / duration` to `end / duration` when **Highlight on
        progress bar** (`introSkipShowHighlights`, default **On**) is enabled.
        Segments are 6px tall with rounded ends, a 2px gap ring and a 6px
        minimum width; the track and segments grow to 10px while the bar is
        hovered.

*   **Outro Scrubber Highlight** (`.ape-is-hl-outro`)
    *   Visual / icon: ![Amber outro bar](assets/scrubber-outro.svg) `#ff8a1f`
    *   Location / key: Inside Kwik player progress bar (hover label
        `Outro 21:10 to 22:40`)
    *   Behaviour and details: Highlights the ending (ED) segment in amber on
        the Kwik progress bar.

*   **Recap Scrubber Highlight** (`.ape-is-hl-recap`)
    *   Visual / icon: ![Violet recap bar](assets/scrubber-recap.svg) `#a98bff`
    *   Location / key: Inside Kwik player progress bar (hover label
        `Recap 0:00 to 0:30`)
    *   Behaviour and details: Highlights recap segments in violet on the Kwik
        progress bar for visual orientation (recaps are highlighted on the
        scrubber but not auto-skipped).

*   **Status Pill** (`showAction` in `pill.js`)
    *   Visual / icon:
        ![Skip data ready, Intro and outro](assets/pill-is-ready.svg)
        ![No skip data, not in database](assets/pill-is-none.svg)
    *   Location / key: Bottom-right of player page
    *   Behaviour and details: Shows step-by-step lookup status
        (`Resolving anime` → `Downloading skip database` /
        `Parsing skip database` → `Looking up timestamps`) with a spinner, then
        the result: `Skip data ready` (detail `Intro and outro`, `Intro` or
        `Outro`), `No skip data` (`not in database` / `none for this episode`)
        or `Skip data unavailable` (`database fetch failed`).

### Timestamp resolution and cross-frame pipeline

```mermaid
flowchart TD
    A["Player page (/play/{animeSession}/{epSession})
Extract animeSession, animeTitle, epNumber from DOM"] --> B{"ID cache hit?
ape_isid_v1_{animeSession}
(7-day TTL default)"}
    B -->|Yes| E["Use cached { anidbId, anilistId, idMal }"]
    B -->|No| C["Query AniList GraphQL (perPage: 8)
Pick best titleSimilarity >= 0.5 (English > Romaji > Synonym)"]
    C --> D["Resolve AniDB ID via relations.yuna.moe/api/ids
(try source=anilist first, fallback to source=myanimelist)
and cache in ape_isid_v1_{animeSession}"]
    D --> E
    E --> F{"anidbId found?"}
    F -->|No| G["Show pill: 'No skip data: not in database'"]
    F -->|Yes| H["Load open-anime-timestamps from IndexedDB (ape_intro_skip)
If missing or older than 168h, conditional GET with If-None-Match (ETag)"]
    H --> I["Look up db[anidbId] for matching episode_number
Normalize opening, ending, recap (extend start-only ranges by 90s default)"]
    I --> J{"Has intro or outro?"}
    J -->|No| K["Show pill: 'No skip data: none for this episode'"]
    J -->|Yes| L["Show pill: 'Skip data ready: Intro and outro'
Post AP_IS_SET_RANGES to Kwik iframe (and on AP_IS_READY)"]
```

*   **Start-only segment fallback**: In `open-anime-timestamps`, `-1` means
    unknown and `-2` means no segment exists. When an entry provides a valid
    `start` timestamp without an `end` (`end < 0`), `normalizeSegment()` extends
    the segment by a configurable default duration — **90 seconds** for openings
    (`introSkipDefaultOpDuration`) and **90 seconds** for endings
    (`introSkipDefaultEdDuration`).
*   **Dual storage architecture (`IndexedDB` + `chrome.storage.local`)**:
    *   Because the ~27 MB `timestamps.json` dataset exceeds
        `chrome.storage.local`'s default 10 MB quota (and deserializing 27 MB on
        every read would be slow), the raw JSON text and ETag live in
        **IndexedDB** (`ape_intro_skip` → object store `kv` → key
        `timestamps_blob`) and are parsed once per page load into an in-memory
        `_parsedCache`.
    *   Since the extension popup runs on the `chrome-extension://` origin and
        cannot directly read the content script's IndexedDB on `animepahe`, a
        small metadata record (`{ fetchedAt, sizeBytes, etag }`) is mirrored to
        `chrome.storage.local` under `ape_is_db_meta`. Clearing the cache from
        the popup removes `ape_is_db_meta` and all `ape_isid_` keys, signaling
        the content script to perform a fresh download on the next player visit.
*   **Fullscreen top-layer reparenting (`attachFullscreenWatcher`)**: When the
    Kwik player enters fullscreen, the browser promotes the fullscreen container
    to the top rendering layer, which would hide elements attached to
    `document.body`. `iframe-player.js` listens for `fullscreenchange` /
    `webkitfullscreenchange` / `mozfullscreenchange` and dynamically reparents
    `#ape-is-skip-btn` inside the active fullscreen element so the button always
    stays visible over fullscreen video.

## Binge Watch

Sit back and watch multiple episodes hands-free. **Binge Watch** automatically
loads the embedded video player on every episode page, detects when an episode
finishes playing inside the Kwik iframe, resolves the next episode via
animepahe's release API, and navigates to it after a cancelable countdown. It is
**Off by default** because it navigates the browser automatically.

### On-page status pills and interactions

*   **Player Page Load**
    *   Status pill / UI: Auto-clicks `.click-to-load` overlay
    *   Interactive?: Automatic
    *   Behaviour: Immediately clicks animepahe's `"Click to load"` placeholder
        (`div.click-to-load`, watching up to 8s via `MutationObserver`) on
        **every** player page you open while Binge Watch is enabled, then
        triggers `ensurePlayback()` inside the Kwik iframe.

*   **Episode Ends (`ended`)**
    *   Status pill / UI: ![Finding next episode](assets/pill-bw-finding.svg)
    *   Interactive?: No
    *   Behaviour: Shown as soon as the Kwik `<video>` element emits its native
        `ended` event and posts `AP_BW_ENDED` to the parent page.

*   **Countdown Active** (`bingeWatchCountdownMs > 0`)
    *   Status pill / UI:
        ![Next episode in 5s with a Cancel action](assets/pill-bw-countdown.svg)
    *   Interactive?: **Yes** (`.ape-pill-act`)
    *   Behaviour: Pill with a pink countdown ring, `Next episode in Ns` and a
        **Cancel** action separated by a divider. It re-renders every second
        from `Math.ceil(countdownMs / 1000)`; only the Cancel action is
        clickable and it stops auto-navigation.

*   **Countdown Cancelled**
    *   Status pill / UI: ![Binge Watch cancelled](assets/pill-bw-cancelled.svg)
    *   Interactive?: No
    *   Behaviour: Shown for 2.5 seconds after pressing Cancel; stays on the
        current episode page.

*   **Immediate Jump** (`bingeWatchCountdownMs === 0`)
    *   Status pill / UI: ![Playing next episode](assets/pill-bw-playing.svg)
    *   Interactive?: No
    *   Behaviour: When **Countdown before next episode** is set to `0` in
        Advanced Settings, skips the countdown pill and navigates straight to
        `/play/{animeSession}/{nextEpSession}`.

*   **Final Episode Reached**
    *   Status pill / UI: ![Last episode reached](assets/pill-bw-last.svg)
    *   Interactive?: No
    *   Behaviour: Shown for 4 seconds when you finish the latest available
        episode in the release list.

### Next-episode resolution and autoplay engine

```mermaid
sequenceDiagram
    participant Page as animepahe Player Page (binge-watch.js)
    participant API as animepahe Release API (/api?m=release)
    participant Kwik as Kwik Iframe (iframe-player.js)

    Page->>Page: Land on /play/{anime}/{ep} → auto-click .click-to-load
    Kwik->>Kwik: MutationObserver attaches to <video> → ensurePlayback()
    Kwik->>Page: Video finishes → postMessage({ type: "AP_BW_ENDED" })
    Page->>API: throttler.fetch("/api?m=release&id={anime}&sort=episode_asc&page=1..20")
    API-->>Page: Locate currentEpSession and return next episode's session ID
    Page->>Page: Show cancelable countdown pill (5s default, or 0s immediate)
    Page->>Page: Navigate location.href to /play/{anime}/{nextEpSession}
```

*   **Paginated release lookup (`_findNextEpisodeSession`)**: Walks animepahe's
    release listing
    (`/api?m=release&id={animeSession}&sort=episode_asc&page={page}`, up to 20
    pages via `RequestThrottler`) to locate `currentEpSession`. If
    `currentEpSession` is the last item on page `P` and `P < last_page`, it
    automatically fetches page `P + 1` and selects the first episode on that
    page.
*   **Resilient Kwik autoplay & unmute (`ensurePlayback` in
    `iframe-player.js`)**:
    *   Because Kwik's player (Plyr / Video.js + hls.js) can swap or rebuild its
        `<video>` DOM node during initialization, `iframe-player.js` keeps a
        persistent `MutationObserver` on `document.body` and re-runs `setup()`
        whenever a new `<video>` element appears.
    *   Script-driven navigations do not carry browser "user activation", so
        `ensurePlayback()` uses a 4-part strategy:
        1.  Calls `video.play()` immediately and on `loadeddata` / `canplay`.
        2.  If rejected by the browser's autoplay policy, sets
            `video.muted = true` (`autoMuted = true`) and retries
            `video.play()`.
        3.  Polls every **500 ms** (up to 30 attempts / 15 seconds) while
            paused, dispatching synthetic `click` events on the player's play
            overlay
            (`.vjs-big-play-button, .vjs-play-control, .jw-icon-display, .plyr__control--overlaid`)
            and retrying `play()`.
        4.  **Smart unmute**: If the video had to be auto-muted to start
            playing, `tryUnmute()` makes one automatic attempt to unmute as soon
            as `playing` fires (and retries on any real `pointerdown` or
            `keydown` gesture inside the iframe). If the browser's autoplay
            policy pauses the video upon unmuting, it detects `video.paused`
            after 60 ms and immediately restores `muted + play()` so playback
            never stalls.

## Skip Wait

Clicking a quality link in an episode page's **Download** menu opens the
`kwik.cx/f/…` download page right away — bypassing the 5-second `pahe.win`
ad/countdown intermediary page completely. You still click Kwik's own
**Download** button as usual. **On by default.**

### On-page status pills and click handling

*   **Left-click a `pahe.win` link**
    *   Status pill (`showAction`):
        ![Getting link, SubsPlease · 1080p](assets/pill-sw-getting.svg)
    *   Behaviour: Intercepts the click in the DOM **capture phase** on player
        pages (`PAGE.PLAYER`), prevents the `pahe.win` tab from opening, and
        sends `AP_SKIP_WAIT` to `background.js` with the link URL. Includes the
        clicked option's label text in the pill.

*   **Kwik URL resolved**
    *   Status pill (`showAction`): ![Opened kwik](assets/pill-sw-opened.svg)
    *   Behaviour: `background.js` opens `https://kwik.cx/f/{id}` in a new
        active tab immediately to the right of your episode tab
        (`senderTab.index + 1`). Pill auto-hides after 2.5s.

*   **Click while another is resolving**
    *   Status pill (`showAction`):
        ![Already working on a link](assets/pill-sw-busy.svg)
    *   Behaviour: Prevents duplicate concurrent background fetches while a link
        resolution is already in flight (`_busy` guard).

*   **Fallback on error / missing link**
    *   Status pill (`showAction`):
        ![Opened the normal page, link not found](assets/pill-sw-fallback.svg)
    *   Behaviour: If `pahe.win` times out (15s cap) or no Kwik URL is found in
        its HTML, `background.js` opens the original `pahe.win` URL in the new
        tab so your click never fails silently.

*   **Modifier-click (`Ctrl` / `Shift` / `Alt` / `Cmd` / middle-click)**
    *   Status pill (`showAction`): _(None — native browser action)_
    *   Behaviour: Ignored by `skip-wait.js` so you can always open the normal
        `pahe.win` page whenever you want.

### Background resolution flow

Because a content script running on `animepahe` cannot fetch
`https://pahe.win/…` across origins due to CORS, `skip-wait.js` delegates the
lookup to `background.js` (which holds the `*://*.pahe.win/*` host permission):

1.  **Strict URL validation**: `background.js` validates that the requested URL
    matches `/^https:\/\/(?:[\w-]+\.)*pahe\.win\/[\w-]+\/?$/i` — it only ever
    fetches `pahe.win` short links and cannot be used as a generic proxy.
2.  **15-second timeout & extraction**: Fetches the `pahe.win` page with
    `AbortController` (`FETCH_TIMEOUT_MS = 15000`), checks both `res.url` (in
    case of an HTTP redirect) and the HTML body (`res.text()`) against
    `/https?:(?:\\?\/){2}(kwik\.[a-z]{2,})(?:\\?\/)([fde])(?:\\?\/)([A-Za-z0-9]+)/i`
    (matching both plain URLs and slash-escaped `https:\/\/kwik.cx\/f\/…`
    strings inside inline `<script>` tags), and normalizes the target to
    `https://{host}/f/{id}`.

## Browse

animepahe's own filters only let you pick one genre, theme or season at a time.
**Browse** adds a **browse** tab to the site's menu that combines any number of
them, using the same approach as the AnimePahe Improvements userscript: each
selected filter is one of animepahe's real list pages (`/anime/genre/{x}`,
`/anime/theme/{x}`, `/anime/demographic/{x}`, `/anime/type/{x}`,
`/anime/season/{season}-{year}`, `/anime/airing`, `/anime/completed`). The lists
are downloaded once, cached, and combined locally. Nothing is guessed from
titles.

*   **—**
    *   Behavior: **Native menu tab**
    *   Details: The tab is a clone of the site's own "anime" menu item, placed
        right after it, and takes over the active highlight while open. It opens
        `/anime#browse`. Switching between **anime** and **browse** on that
        page, or using Back/Forward, swaps views instantly without reloading.

*   **—**
    *   Behavior: **No flash on load**
    *   Details: A tiny `document_start` script hides the site's index while
        `/anime#browse` loads, so you never see the original page flicker before
        Browse appears. It releases after at most 6 seconds, or immediately if
        the feature is off.

*   **![Search](assets/browse-search.svg)**
    *   Behavior: **Persistence**
    *   Details: Filters, sort, view (![Grid](assets/browse-grid.svg) /
        ![List](assets/browse-list.svg)) and title search live in the URL hash
        (`#browse?g=action,-adventure&t=school&s=fall-2024`) and are also saved,
        so reloading keeps the tab and filters, and opening a bare `#browse`
        restores your last search. Scroll position and "Show more" depth are
        restored after a reload or Back navigation.

*   **![Filter dropdown](assets/browse-chevron.svg)**
    *   Behavior: **Filters**
    *   Details: Genres (21), Themes (53), Demographic (5), Type (6), Status (2)
        and Season (year × season grid), as listed by the site. Tap once to
        include, again to exclude, again to clear. Genres and themes combine
        with **all** (AND, default) or **any** (OR); other groups use OR; groups
        combine with AND; excluded tags are removed.

*   **—**
    *   Behavior: **Request budget**
    *   Details: A filter list is fetched only when you select it, at most 2 at
        a time, and cached for `browseCacheTtlHours` (default 72h, Advanced
        tab). Re-selecting or reloading uses the cache. Chip counts only appear
        for lists already loaded.

*   **![Grid view](assets/browse-grid.svg)**
    *   Behavior: **Posters**
    *   Details: Looked up with a single `/api?m=search` request per title,
        **only for cards on screen**; cards that scroll away before their turn
        are dropped from the queue. Results (including "no poster") are cached
        for 14 days, so a second visit makes no poster requests. At most 2
        lookups run at once, spaced 250 ms apart, and lookups stop after
        repeated failures. The list view (![List view](assets/browse-list.svg))
        makes none.

*   **![Library](assets/browse-library.svg)**
    *   Behavior: **Library**
    *   Details: The bookmark icon on a card or row saves it to a Library you
        can filter to. Library entries are kept by title, so they survive
        animepahe session changes. "Clear cache" in the popup never deletes your
        Library.

## Schedule

**Schedule** adds a **schedule** tab to the site's menu with this week's airing
episodes, grouped by day and time in your own timezone. Airing times come from
AniList, which the extension already uses for Smart Search and Intro / Outro
Skip. Each show is matched against the anime index animepahe already serves on
`/anime`, so building the list costs no extra animepahe requests.

*   **—**
    *   Behavior: **Native menu tab**
    *   Details: Cloned from the site's own "anime" menu item like the Browse
        tab and placed after it, opening `/anime#schedule`. Switching between
        **anime**, **browse** and **schedule**, or using Back/Forward, swaps
        views without reloading. The `document_start` boot script that
        prevents a flash on `/anime#browse` covers this route too.

*   **![Schedule](assets/schedule.svg)**
    *   Behavior: **Week view**
    *   Details: A Monday-to-Sunday day strip with a release count per day;
        today is marked and the **Today** button jumps back to it. Releases are
        grouped by local air time. Each card shows the poster, episode number,
        a **NEW** badge for premieres, and a countdown ("In 4h 08m") that
        updates every 30 seconds and turns into **Aired** once the time passes.

*   **—**
    *   Behavior: **Title matching**
    *   Details: AniList English and romaji titles are compared with the titles
        on animepahe's index, first exactly and then ignoring punctuation and
        case. Matched cards link to the anime page. Anything not found on
        animepahe, such as a premiere the site has not listed yet, is left out
        of the schedule entirely. Only Japanese TV, TV short and ONA releases are shown,
        and adult titles are excluded.

*   **![Library](assets/browse-library.svg)**
    *   Behavior: **Filters and Library**
    *   Details: There is no "All" option: the schedule only ever lists shows
        that are on animepahe. **My library only** limits it further to shows
        saved in your Library, which it shares with Browse (the bookmark on a
        card saves to the same list). The day and Library toggle live in the
        URL hash (`#schedule?day=thu&lib=1`); the Library toggle is also
        remembered. When the Library filter leaves a day empty, an empty state
        offers **Show all releases**.

*   **—**
    *   Behavior: **New-episode notifications**
    *   Details: The bell on a schedule card follows that show. A bell in the
        site's menu, placed after the menu and styled like its other items,
        shows an unread count and opens a dropdown listing recent new episodes
        with how long ago each appeared; clicking one opens the episode and
        marks it read. The footer switches the dropdown to a **Following** list
        with an **Unfollow** button per show, and links back to the schedule.
        The dropdown never scrolls: it lists only as many items as fit on
        screen, and everything it showed is marked read when it closes. Only
        episodes that appear on animepahe after you follow count, so existing
        episodes never notify. When a check finds something, a pill offers a
        **View** button, unless another feature's pill is already showing. Up
        to 40 shows can be followed. Following is remembered by title, like the
        Library, and **Clear cache** never removes it. Notifications are part
        of the Schedule feature with no separate switch: turn Schedule off in
        the popup and the bell goes with it.

*   **—**
    *   Behavior: **How new episodes are found**
    *   Details: Followed shows are checked on any animepahe page, at most once
        per `scheduleNotifyCheckMinutes` (default 30, Advanced tab) across all
        open tabs, and again when a hidden tab becomes visible. Each check is
        one `/api?m=release` request per followed show, sent through the
        throttler, and nothing is sent when you follow no shows. If animepahe
        has rotated a show's session, it is looked up again by title with one
        `/api?m=search` request. A rate-limit or Cloudflare response ends that
        round and it is tried again at the next interval.

*   **—**
    *   Behavior: **Request budget**
    *   Details: One AniList request per 50 airing episodes, 800 ms apart, for
        the current week only, cached for `scheduleCacheTtlMinutes` (default 60,
        Advanced tab). Posters use the same lazy, cached `/api?m=search` lookup
        as Browse, only for matched cards on screen. A rate-limited or failed
        load shows a **Retry** button instead of an empty page. Notifications
        add the animepahe requests described above, only for followed shows.

*   **—**
    *   Behavior: **No DUB badge**
    *   Details: Schedule does not show or filter by DUB. AniList does not
        say which releases are dubbed, and checking per episode would need many
        extra animepahe requests. Use [DUB Detector](#dub-detector) on the
        episode list instead.

## Cloudflare and rate-limit protection

To keep animepahe fast, prevent accidental IP blocks, and avoid corrupting DUB
badges when the site is under load, the extension includes two shared
infrastructure layers: **`content/helpers/challenge.js`** and
**`content/helpers/throttler.js`**.

### 1. Cloudflare interstitial gate (`whenSiteReady` in `challenge.js`)

Cloudflare challenge pages (`"Just a moment…"`, `"Attention Required!"`,
`"Checking your browser…"`, `"Verify you are human"`, `"DDoS protection"`) are
served on the exact same URL as the real animepahe page. If features started
firing API requests while a challenge page was active, those requests would
receive challenge HTML and hammer the server while Cloudflare is verifying your
browser.

*   Before `content/main.js` loads or initializes **any** feature, it awaits
    `whenSiteReady()`:
    1.  Checks `isChallengePage()` (matching `document.title` and Cloudflare DOM
        selectors
        `#challenge-form, #challenge-running, #challenge-stage, #cf-challenge-running, .cf-browser-verification, #cf-error-details`).
        While a challenge is present, it stays completely idle, polling every
        500 ms (up to 5 minutes).
    2.  Waits for `document.readyState === "complete"` (`window.load`).
    3.  Waits an additional **800 ms settle delay** so animepahe's own page
        scripts and image requests finish first, then verifies
        `!isChallengePage()` one more time before starting features.
    4.  **Homepage exception:** steps 2 and 3 are skipped (`waitForLoad: false`,
        no settle) so the poster grid appears as soon as the DOM is ready. The
        DUB Detector's first automatic home scan (batch scan, when enabled)
        instead waits **1,500 ms** (`SCAN_STARTUP_DELAY_MS`) to give the site's
        own requests a head start.

### 2. shared request throttler (`RequestThrottler` in `throttler.js`)

Every request to animepahe's `/api` across **DUB Detector**, **Smart Search**
(`apSearch`), **Continue Watching** (`_lookupOne`), and **Binge Watch**
(`_findNextEpisodeSession`) flows through the shared `throttler` singleton:

*   **Concurrency & spacing**: Caps simultaneous in-flight requests
    (`maxConcurrent = 6` default) and enforces a minimum launch interval
    (`minInterval = 120` ms default) plus random `± jitter` (`jitter = 50` ms
    default) so requests never fire in robotic bursts.
*   **Priority queue jumping**: Interactive requests (`Smart Search` passes
    `{ priority: true, maxRetries: 2 }`) use `_queue.unshift()` to jump ahead of
    background DUB scans.
*   **Rate limits vs. Cloudflare challenges**:
    *   **HTTP 429 / 403 (Rate Limit)**: The request is re-queued (up to
        `maxRetries = 4` by default) and the entire drain loop pauses for
        `Math.max(Retry-After, baseBackoff * 2^retries + randomJitter)`, where
        `baseBackoff` defaults to **3,000 ms**.
    *   **Cloudflare Challenge (HTTP 503 with CF HTML, or HTTP 200 returning CF
        HTML instead of JSON)**: Retrying a Cloudflare challenge only adds load
        and cannot succeed on its own. The throttler **does not retry** the
        request — it rejects immediately with `isCfChallenge: true` and **pauses
        the entire queue for 60 seconds**.

## Advanced settings

Every timing, caching, batching, and rate-limiting threshold in the extension is
exposed in the popup's **Advanced** tab (`ADVANCED_SETTINGS_SCHEMA` in
`content/helpers/storage.js`) — no code editing required. Select a group chip at
the top of the tab (`Continue`, `DUB`, `Network`, `Search`, `Player`, `Skip`,
`Binge`) to view that group's controls; only one group is shown at a time so the
popup never scrolls.

| Group (Chip Label)                 | Setting Label                      | Key                          | Default  | Range (Step)      | What It Controls                                                                                                                               |
| :--------------------------------- | :--------------------------------- | :--------------------------- | :------: | :---------------: | :--------------------------------------------------------------------------------------------------------------------------------------------- |
| **Continue Watching** (`Continue`) | Max saved entries                  | `cwMaxEntries`               | **24**   | 5 – 100 (1)       | How many shows are kept in your Continue Watching list before the oldest is dropped.                                                           |
| **Continue Watching** (`Continue`) | Cards before "Show More"           | `cwCardsPerPage`             | **6**    | 2 – 20 (1)        | How many cards are visible on the homepage before the list collapses behind `Show more`. The default of 6 fills one row of the default layout. |
| **DUB Detector** (`DUB`)           | Cache duration (hours)             | `cacheTtlHours`              | **24**   | 1 – 168 (1)       | How long detected DUB/SUB results (`d2_`, `h3_`) and Smart Search AniList lookups (`ape_ss_`) stay cached before being re-checked.             |
| **DUB Detector** (`DUB`)           | Delay between batches (ms)         | `dubBatchDelay`              | **2000** | 0 – 10000 (100)   | Pause inserted between scan batches/rounds so the site isn't hammered.                                                                         |
| **DUB Detector** (`DUB`)           | Homepage scan batch size           | `dubHomeBatchSize`           | **2**    | 1 – 10 (1)        | How many homepage cards are checked for dubs at the same time.                                                                                 |
| **Network Throttler** (`Network`)  | Min interval between requests (ms) | `throttleMinInterval`        | **120**  | 0 – 2000 (10)     | Minimum spacing enforced between outgoing requests to animepahe.                                                                               |
| **Network Throttler** (`Network`)  | Jitter (ms)                        | `throttleJitter`             | **50**   | 0 – 1000 (10)     | Random `±` variation added on top of the minimum interval so requests don't go out at a robotic cadence.                                       |
| **Network Throttler** (`Network`)  | Max concurrent requests            | `throttleMaxConcurrent`      | **6**    | 1 – 20 (1)        | How many requests to animepahe may be in flight at the same time.                                                                              |
| **Network Throttler** (`Network`)  | Max retries on rate limit          | `throttleMaxRetries`         | **4**    | 0 – 10 (1)        | How many times a rate-limited (429/403) request is retried before giving up.                                                                   |
| **Network Throttler** (`Network`)  | Base backoff (ms)                  | `throttleBaseBackoff`        | **3000** | 500 – 30000 (500) | Starting wait time before retrying after a rate-limit response (doubles with each retry).                                                      |
| **Smart Search** (`Search`)        | Minimum query length               | `ssMinQueryLen`              | **2**    | 1 – 10 (1)        | Smallest number of typed characters before Smart Search starts looking things up.                                                              |
| **Smart Search** (`Search`)        | Debounce delay (ms)                | `ssDebounceMs`               | **400**  | 0 – 1000 (10)     | How long to wait after you stop typing before searching.                                                                                       |
| **Smart Search** (`Search`)        | Max alternate titles queried       | `ssMaxSynonyms`              | **3**    | 0 – 10 (1)        | How many AniList synonyms/alt-titles are searched against animepahe per query.                                                                 |
| **Smart Search** (`Search`)        | Delay between synonym queries (ms) | `ssSynonymDelay`             | **250**  | 0 – 2000 (50)     | Pause between each sequential alternate-title lookup against animepahe's search API.                                                           |
| **Player** (`Player`)              | Progress save interval (ms)        | `playerUpdateInterval`       | **2000** | 500 – 10000 (250) | How often the Kwik iframe reports playback position while a video is playing.                                                                  |
| **Intro / Outro Skip** (`Skip`)    | Skip button auto-hide (ms)         | `introSkipButtonAutoHideMs`  | **8000** | 0 – 30000 (500)   | How long the manual Skip button stays visible after appearing (`0` keeps it on screen for the whole segment).                                  |
| **Intro / Outro Skip** (`Skip`)    | Skip-range poll interval (ms)      | `introSkipPollMs`            | **250**  | 100 – 2000 (50)   | How often video position is checked against intro/outro timestamps during playback.                                                            |
| **Intro / Outro Skip** (`Skip`)    | Default OP duration (s)            | `introSkipDefaultOpDuration` | **90**   | 0 – 300 (5)       | Fallback length used when the database only provides an opening start time.                                                                    |
| **Intro / Outro Skip** (`Skip`)    | Default ED duration (s)            | `introSkipDefaultEdDuration` | **90**   | 0 – 300 (5)       | Fallback length used when the database only provides an ending start time.                                                                     |
| **Intro / Outro Skip** (`Skip`)    | Timestamp DB refresh (hours)       | `introSkipDbRefreshHours`    | **168**  | 1 – 720 (1)       | How often the `open-anime-timestamps` database in IndexedDB is checked for updates via ETag (`168h` = 1 week).                                 |
| **Intro / Outro Skip** (`Skip`)    | ID lookup cache (hours)            | `introSkipIdCacheHours`      | **168**  | 1 – 720 (1)       | How long `animeSession` → AniList/MAL/AniDB ID mappings (`ape_isid_`) stay cached (`168h` = 1 week).                                           |
| **Binge Watch** (`Binge`)          | Countdown before next episode (ms) | `bingeWatchCountdownMs`      | **5000** | 0 – 30000 (500)   | How long the cancelable countdown pill shows before auto-navigating (`0` skips the countdown and jumps immediately).                           |

*   **Everyday toggles live on the feature cards**: Sub-options like **Scan
    homepage cards** (DUB Detector), **Auto-skip automatically** (Intro / Outro
    Skip), and **Highlight on progress bar** (Intro / Outro Skip) live directly
    inside their expandable feature row in the **Features** tab
    (`FEATURE_SUBOPTIONS` in `storage.js`).
*   **Interactive help (`i`) & per-setting reset**: Click any setting's **`i`**
    button to display its plain-language explanation in the fixed help box below
    the list. When a value differs from its default, a pink **`Default N`** link
    appears next to the label for one-click reset.
*   **Staged edits with dirty indicators**: Changing a stepper marks both the
    setting row and its group chip with a pink dot (`.chip-dot` /
    `.setting-dot`) and updates the bottom bar (`N unsaved changes` +
    `Apply (N)`). Nothing is written to storage until you click **Apply**.
*   **Reset all**: Restores every tunable across all 7 groups to its default
    value (after a confirmation prompt) without altering your feature or
    sub-feature toggles in the Features tab.
