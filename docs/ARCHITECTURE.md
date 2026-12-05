# Architecture

> How the codebase is put together. For a plain-language overview, see the
> [main README](/README.md), or see the [feature reference](FEATURES.md) for
> feature-by-feature behaviour.

## Contents

*   [File structure](#file-structure)
*   [How it works](#how-it-works)
*   [Adding a new feature](#adding-a-new-feature)
*   [Adding an advanced setting](#adding-an-advanced-setting)
*   [Adding a sub-feature](#adding-a-sub-feature)

## File structure

```text
📦 animepahe-enhancer/
├── ⚙️  manifest.json              # Extension manifest (Manifest V3) — Firefox build
├── ⚙️  manifest.chromium.json     # Same manifest for Chrome / Edge: only `background` differs
├── 📄 background.js               # Background script (service worker / event page) —
│                                  #   Skip Wait: resolves pahe.win → kwik and opens the tab
│
├── 📁 content/
│   ├── 📄 browse-boot.js          # document_start: hides the site index on /anime#browse and #schedule (no flash)
│   ├── 📄 main.js                 # Entry point — waits for whenSiteReady(), loads settings,
│   │                              #   detects page, dynamically imports and initializes features
│   ├── 🎨 main.css                # Shared base styles (status toast and action pill)
│   ├── 📄 iframe-player.js        # Kwik iframe script — ensurePlayback() + postMessage bridge for
│   │                              #   Continue Watching, Intro/Outro Skip, and Binge Watch (ended)
│   │
│   ├── 📁 features/               # Feature modules, with optional stylesheets,
│   │   │                          #   kept in separate css/ and js/ folders
│   │   ├── 📁 js/
│   │   │   ├── 📄 continue-watching.js  # Continue Watching — home shelf, snapshot harvester, player bridge
│   │   │   ├── 📄 dub-detector.js       # DUB Detector — badges, summary bar, listed audio, cache
│   │   │   ├── 📄 smart-search.js       # Smart Search — AniList alt-title lookup + dropdown injection
│   │   │   ├── 📄 intro-skip.js         # Intro/Outro Skip — timestamp lookup + range orchestration
│   │   │   ├── 📄 binge-watch.js        # Binge Watch — auto-loads embed + auto-plays next episode
│   │   │   ├── 📄 skip-wait.js          # Skip Wait — download links bypass the pahe.win countdown page
│   │   │   ├── 📄 browse.js             # Browse — "browse" menu tab + /anime#browse multi-filter page
│   │   │   ├── 📄 schedule.js           # Schedule — "schedule" menu tab + /anime#schedule weekly airing page
│   │   │   └── 📄 schedule-notifier.js  # Schedule notifications — menu bell, unread badge, dropdown, check loop
│   │   └── 📁 css/
│   │       ├── 🎨 continue-watching.css # Shelf styles; classic style scoped to .ape-cw-classic
│   │       ├── 🎨 dub-detector.css
│   │       ├── 🎨 poster-grid.css       # DUB Detector sub-feature; every rule scoped under .ape-pg-root
│   │       ├── 🎨 intro-skip.css        # Also loaded inside the kwik iframe (see iframe-player.js)
│   │       ├── 🎨 browse.css            # Browse page; every rule scoped under .ape-br-root
│   │       ├── 🎨 schedule.css          # Schedule page; every rule scoped under .ape-sc-root
│   │       └── 🎨 schedule-notify.css   # Notification bell and dropdown; every rule namespaced .ape-nf-*
│   │
│   └── 📁 helpers/                # Shared helpers imported by any feature
│       ├── 📄 storage.js          # chrome.storage.local wrapper + KEYS + DEFAULT_SETTINGS
│       │                          #   + ADVANCED_SETTINGS_SCHEMA + FEATURE_SUBOPTIONS
│       ├── 📄 router.js           # Page-type and session ID detection from the current URL
│       ├── 📄 challenge.js        # isChallengePage() + whenSiteReady() — stays idle on Cloudflare
│       │                          #   interstitials and waits for page load before starting features
│       ├── 📄 cache.js            # Shared TTL cache read/write/GC (d2_, h3_, p2_, ape_ss_, ape_isid_)
│       ├── 📄 persist.js          # keepMounted() — re-adds injected menu items (tabs, bell) if the site rebuilds its DOM
│       ├── 📄 throttler.js        # RequestThrottler — concurrency, interval+jitter, priority queue,
│       │                          #   exponential backoff on 429/403, 60s pause on CF challenges
│       ├── 📄 site-cache.js       # readSiteResponse() — reuses a response the site itself just fetched
│       │                          #   (browser cache, only-if-cached) instead of requesting it again
│       ├── 📄 browse-data.js      # Browse: filter definitions, list-page parser, cached filter lists,
│       │                          #   budgeted poster lookups, Library, remembered view state
│       ├── 📄 schedule-data.js    # Schedule: AniList weekly airing fetch, cache, animepahe-only title matching
│       ├── 📄 schedule-notify.js  # Schedule notifications: follow list + feed storage (ape_sc_notify_v1),
│       │                          #   cross-tab-safe check for new episodes via /api?m=release, session recovery
│       ├── 📄 icons.js            # Shared inline-SVG factory (micIcon, checkIcon, playIcon, bellIcon, closeIcon, skipIcon, bingeIcon, waitIcon, countdownRing)
│       ├── 📄 styles.js           # injectStylesheet() — one-line CSS loading, shared by every feature
│       ├── 📄 pill.js             # showPill() (plain text), showStatus() (DUB Detector toast) and
│       │                          #   showAction() (icon chip, label, detail, optional action; used by Intro Skip, Binge Watch, Skip Wait)
│       └── 📄 timestamps-db.js    # open-anime-timestamps dataset access (IndexedDB cache, ETag refresh,
│                                  #   AniList → relations.yuna.moe → AniDB ID resolution, episode lookup)
│
├── 📁 popup/                      # The toolbar popup — built from small components
│   ├── 🌐 popup.html              # Empty shell: stylesheets + <div class="app">
│   ├── 📄 popup.js                # Entry point — mounts the header, timeline strip,
│   │                              #   tab bar and the three tab panels
│   ├── 📁 components/             # One file per component, grouped by role
│   │   ├── 📄 dom.js              #   h() element builder shared by every component
│   │   ├── 📁 icons/              #   One file per icon (and per real logo image)
│   │   │   ├── 📄 ContinueWatchingIcon.js, DubDetectorIcon.js, SmartSearchIcon.js,
│   │   │   │      IntroSkipIcon.js, BingeWatchIcon.js,
│   │   │   │      SkipWaitIcon.js                         # the six feature icons
│   │   │   ├── 📄 SourceCodeIcon.js, ReportIssueIcon.js, ExternalLinkIcon.js
│   │   │   ├── 📄 ApMark.js       #   The extension's logo tile
│   │   │   ├── 📄 SiteLogo.js     #   Real animepahe wordmark (icons/animepahe-wordmark.svg)
│   │   │   ├── 📄 MalSyncLogo.js  #   Real MalSync logo (icons/malsync.svg)
│   │   │   ├── 📄 svg.js          #   SVG helpers (line-icon frame, path/circle)
│   │   │   └── 📄 index.js        #   Single import point for all icons
│   │   ├── 📁 ui/                 #   Toggle, Button, StatChip, Stepper
│   │   ├── 📁 layout/             #   Header, Timeline (status strip), Tabs
│   │   ├── 📁 features/           #   FeatureRow + feature-config.js (name, icon, weight)
│   │   ├── 📁 advanced/           #   SettingRow, GroupChips
│   │   └── 📁 links/              #   LinkRow, SiteCard
│   ├── 📁 scripts/                # Data wiring — connects components to storage
│   │   ├── 📄 common.js           #   Button feedback shared by every tab (DRY)
│   │   ├── 📄 features.js         #   Features tab: toggles, stats, clear actions
│   │   ├── 📄 advanced.js         #   Advanced tab: staged edits, Apply, Reset all
│   │   └── 📄 links.js            #   Links tab
│   ├── 📁 styles/                 # Design tokens + one stylesheet per concern
│   │   ├── 🎨 tokens.css          #   Fonts, colour tokens, reset, base
│   │   ├── 🎨 components.css      #   Toggle, buttons, stepper
│   │   ├── 🎨 layout.css          #   Header, timeline strip, tabs, panels
│   │   ├── 🎨 features.css
│   │   ├── 🎨 advanced.css
│   │   └── 🎨 links.css
│   └── 📁 fonts/                  # Inter + DM Mono (OFL), bundled offline; licence .txt files stay in the repo but are left out of builds
│
├── 📁 icons/
│   ├── 🖼️  icon16.png             # Toolbar / store icons (the "ap" mark)
│   ├── 🖼️  icon48.png
│   ├── 🖼️  icon128.png
│   ├── 🖼️  animepahe-wordmark.svg # The real animepahe site logo (Links tab)
│   └── 🖼️  malsync.svg            # The real MalSync logo (Links tab)
│
├── 📁 docs/                       # Detailed documentation (this file lives here)
│   ├── 📁 assets/                 # Feature & UI badge SVGs used across Markdown docs
│
├── 📁 scripts/                   # update-toc.py: keeps each doc\'s Contents list in sync
└── 📁 .github/
    ├── 📁 actions/
    │   └── 📁 build-zip/             # Composite action: single source of truth
    │       └── ⚙️  action.yml        #   for the store-zip exclusion list
    └── 📁 workflows/
        ├── ⚙️  check.yml             # PR checks: manifest versions, JS parses, CSS rules
        ├── ⚙️  deploy-firefox.yml    # Auto-deploys to Firefox on release publish
        └── ⚙️  deploy-edge.yml       # Manual-only deploy to Edge (workflow_dispatch)
```

## How it works

### Module loading — no bundler required

`content/main.js` is the sole content-script entry point for animepahe pages
registered in `manifest.json` (the only other scripts are
`content/browse-boot.js`, a tiny `document_start` script that hides the site
index on `/anime#browse` and `/anime#schedule` until the page mounts, `content/iframe-player.js` for the
Kwik iframe and `background.js`, described under
[Skip Wait](#skip-wait--background-flow)). It uses the browser's native dynamic
`import()` with `chrome.runtime.getURL()` to load helper and feature modules at
runtime — after verifying via `helpers/challenge.js` (`whenSiteReady()`) that
the page is not a Cloudflare interstitial and has finished loading:

```mermaid
flowchart TD
    MF["📄 manifest.json"] --> CM["content/main.js
(entry point)"]
    CM --> CH["helpers/challenge.js
(await whenSiteReady())"]
    CH -->|Ready| HS["helpers/storage.js
(getSettings)"]
    CM --> HR["helpers/router.js"]
    CM --> HCache["helpers/cache.js
(gcDubCache after 3s)"]
    CM --> TH["helpers/throttler.js
throttler.updateOptions(settings)"]
    HS -->|cwEnabled| CW["features/js/continue-watching.js"]
    HS -->|dubEnabled| DD["features/js/dub-detector.js"]
    HS -->|smartSearchEnabled| SS["features/js/smart-search.js"]
    HS -->|introSkipEnabled| IS["features/js/intro-skip.js"]
    HS -->|bingeWatchEnabled| BW["features/js/binge-watch.js"]
    HS -->|skipWaitEnabled| SW["features/js/skip-wait.js"]
    CW --> CWI["new ContinueWatching(storage, settings)
.init(pageType)"]
    DD --> DDI["new DubDetector(storage, settings)
.init(pageType)"]
    SS --> SSI["new SmartSearch(storage, settings)
.init(pageType)"]
    IS --> ISI["new IntroSkip(storage, settings)
.init(pageType)"]
    BW --> BWI["new BingeWatch(storage, settings)
.init(pageType)"]
    SW --> SWI["new SkipWait(storage, settings)
.init(pageType)"]
```

Feature files are listed in `web_accessible_resources` so the extension runtime
can import them. No bundler, no build step — plain ES2020+ modules. Every
feature constructor receives the same `settings` object (loaded once via
`storage.getSettings()`), so reading a user-tuned value is just
`settings.someKey ?? someDefault`.

### Skip Wait — background flow

Skip Wait is the one feature that needs a background script, because a content
script on animepahe can't read another origin's page (`pahe.win`) — the
extension's own background context can, via the `*://*.pahe.win/*` host
permission.

```mermaid
sequenceDiagram
    participant U as You (episode page)
    participant S as skip-wait.js (content script)
    participant B as background.js
    participant P as pahe.win
    U->>S: click a Download-menu link (capture phase)
    S->>S: preventDefault — no pahe.win tab
    S->>B: runtime message AP_SKIP_WAIT { url }
    B->>P: fetch pahe.win/XXXX (15s timeout)
    P-->>B: HTML (or redirect) containing the kwik link
    B->>U: open kwik.cx/f/YYYY in a new tab next to the episode
```

*   `background.js` is a classic script (no ES modules). Firefox only runs it
    from `background.scripts` (`manifest.json`); Chrome and Edge only accept
    `background.service_worker` in Manifest V3 and warn about `scripts`
    (`manifest.chromium.json`). That's why there are two manifests — everything
    else in them is identical, and the release build picks the right one.
*   It only accepts `https://*.pahe.win/<id>` URLs — it is deliberately not a
    generic "fetch any URL" proxy.
*   If no kwik link is found in the page (or the fetch times out after 15
    seconds), it opens the original `pahe.win` URL so the click still does
    something.
*   Ctrl / Shift / Alt / Cmd-clicks and middle-clicks are ignored by
    `skip-wait.js`, so the original behaviour is always one modifier key away.

### Cross-frame player communication (`iframe-player.js`)

animepahe embeds the actual video player in a sandboxed `<iframe>` served from a
separate domain (`kwik.cx`). Because the iframe and the parent page are on
different origins, direct DOM access is impossible. The extension bridges the
parent page (`continue-watching.js`, `intro-skip.js`, `binge-watch.js`) and the
Kwik iframe (`iframe-player.js`) with `window.postMessage`:

```mermaid
sequenceDiagram
    participant P as animepahe page (CW / IntroSkip / BingeWatch)
    participant K as Kwik iframe (iframe-player.js)

    K->>P: AP_CW_REQUEST_TIME
    Note over K,P: Iframe asks parent for saved timestamp
    P->>K: AP_CW_RESTORE_TIME { time }
    Note over K,P: Parent sends saved position — iframe seeks
    K->>P: AP_IS_READY
    P->>K: AP_IS_SET_RANGES { ranges, autoSkip, pollMs, buttonAutoHideMs, showHighlights }
    loop Every 2 seconds while playing (+ pause/ended)
        K->>P: AP_CW_UPDATE_TIME { time, duration }
        Note over P: Coalesced & flushed to chrome.storage.local (at most every 5s, or immediately on seek/hide)
    end
    K->>P: AP_BW_ENDED (when video emits 'ended')
    Note over P: Binge Watch resolves next episode & starts countdown
```

**Message types:**

| Type                 | Direction       | Payload                                                          | Description                                                                 |
| -------------------- | --------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `AP_CW_REQUEST_TIME` | iframe → parent | —                                                                | Iframe asks parent for saved timestamp on player load                       |
| `AP_CW_RESTORE_TIME` | parent → iframe | `{ time: number }`                                               | Parent sends saved position; iframe seeks `<video>`                         |
| `AP_CW_UPDATE_TIME`  | iframe → parent | `{ time, duration }`                                             | Iframe reports current playback position every `playerUpdateInterval` ms    |
| `AP_IS_SET_RANGES`   | parent → iframe | `{ ranges, autoSkip, pollMs, buttonAutoHideMs, showHighlights }` | Parent sends intro/outro/recap skip ranges and settings to iframe           |
| `AP_IS_SEEK`         | parent → iframe | `{ time: number }`                                               | Parent instructs iframe to seek (reserved)                                  |
| `AP_IS_READY`        | iframe → parent | —                                                                | Iframe signals it is ready to receive skip ranges                           |
| `AP_BW_ENDED`        | iframe → parent | —                                                                | Fired on every `<video>` `ended` event; `binge-watch.js` handles navigation |

### DUB Detector — listed audio

Episode-list and homepage scans read the show's release list
(`/api?m=release`, every page), where each episode carries an `audio` field.
`_loadShowAudio()` collects the sessions the list marks as English dubs, so a
show costs one request per page of the list and no per-episode probes. On the
anime's own page, page 1 comes from the browser cache copy of the site's own
request (`_readSiteRelease()`, `only-if-cached`), so only the remaining pages
are fetched; fetching every page is the fallback when no cached copy exists.

The player page checks a single episode with two methods tried in sequence:

```mermaid
flowchart TD
    A["isEpisodeDubbed(animeSession, epSession)"] --> B{Cache hit?}
    B -->|Yes| C["✓ Return cached result immediately"]
    B -->|No| D["Method A
GET /api?m=links&id=…&session=…&p=kwik
Parse JSON for 'eng' / 'english' / 'dub'
✓ Fast, minimal data transfer"]
    D -->|Conclusive| E["✓ Write to d2_ cache & return"]
    D -->|Inconclusive| F["Method B — fallback
GET /play/{animeSession}/{epSession}
Parse HTML: data attributes, download area, inline scripts
✓ More thorough, handles edge cases"]
    F --> E
    D -->|Rate limited / CF challenge| R["✗ Throw rateLimited error (never cache false SUB ONLY)
Pause scan & retry after 90s"]
    F -->|Rate limited / CF challenge| R
```

### Storage schema

All settings and cache data are stored in `chrome.storage.local`. The large
`open-anime-timestamps` database is stored in **IndexedDB** (see the
[Intro / Outro Skip](FEATURES.md#intro--outro-skip) section).

*   **`ape_settings`**
    *   Type: `object`
    *   Description: Feature toggles, feature sub-options, and Advanced Settings
        values (cache TTL, throttling, batch sizes, debounce timings, skip
        durations, etc.). The full list of keys, labels, bounds, and defaults
        lives in `ADVANCED_SETTINGS_SCHEMA` and `FEATURE_SUBOPTIONS` in
        `content/helpers/storage.js`.

*   **`ape_cw_v1`**
    *   Type: `string` (JSON array)
    *   Description: Continue Watching list — one entry per anime series in
        most-recently-watched order, up to 24 entries by default
        (`cwMaxEntries`). Writes are coalesced to at most every 5 seconds (or
        immediately on seek, episode change, or tab hide/close).

*   **`ape_cw_snaps`**
    *   Type: `object`
    *   Description: LRU map of up to 300 `{ [epSession]: snapshotUrl }` pairs
        harvested passively from `/play/` links as you browse animepahe
        listings, allowing Continue Watching cards to display episode stills
        with zero extra network requests.

*   **`d2_{epSession}`**
    *   Type: `string`
    *   Description: DUB result cache for a single episode. Format:
        `"{timestamp}|v1|{JSON payload}"`

*   **`h3_{animeSession}`**
    *   Type: `string`
    *   Description: DUB stats cache (`{ dubs, total, ep }`, where `ep` is the
        newest dubbed episode `{ session, episode }` or `null`) for a home card
        and the poster grid's Dubbed view. Format:
        `"{timestamp}|v1|{JSON payload}"`. The older `h2_` entries have no `ep`
        and are deleted by `gcDubCache`.

*   **`p2_{animeSession}`**
    *   Type: `string`
    *   Description: Poster URL for the poster grid. Format:
        `"{timestamp}|v1|{url}"`. Kept for 30 days, independent of
        `cacheTtlHours`.

*   **`ape_pg_view`**
    *   Type: `"releases" | "dubbed"`
    *   Description: The poster grid's last selected view.

*   **`ape_ss_{query}`**
    *   Type: `string`
    *   Description: Smart Search AniList cache for a normalised query. Format:
        `"{timestamp}|v1|{JSON payload}"` storing
        `{ allTitles, queryCandidates, bestMatch }`.

*   **`ape_isid_v1_{session}`**
    *   Type: `string`
    *   Description: Intro Skip ID resolution cache — maps an animepahe
        `animeSession` to its resolved `{ anidbId, anilistId, idMal }`. Format:
        `"{timestamp}|v1|{JSON payload}"`. TTL is configurable
        (`introSkipIdCacheHours`, default 168 hours / 7 days).

*   **`ape_is_db_meta`**
    *   Type: `object`
    *   Description: Metadata for the `open-anime-timestamps` database cached in
        IndexedDB (`ape_intro_skip`): `{ fetchedAt, sizeBytes, etag }`. Shared
        between the content script and popup so the popup can display cache
        status and trigger invalidation across origins.

Entries prefixed `d2_`, `h3_`, and `ape_ss_` use the same configurable 24-hour
default TTL (`cacheTtlHours`). Expired DUB entries (`d2_` and `h3_`) are
garbage-collected 3 seconds after page startup (`gcDubCache`); expired Smart
Search entries are ignored on lookup and removed when cleared from the popup.
The Intro Skip ID cache (`ape_isid_`) has its own independent TTL (7 days by
default), and the timestamps database in IndexedDB is refreshed via conditional
GET (`If-None-Match` ETag) on a separate configurable schedule
(`introSkipDbRefreshHours`, 7 days by default).

### Smart Search — AniList alt-title lookup

Smart Search enriches the native animepahe dropdown by resolving alternative
titles through the AniList GraphQL API:

```mermaid
flowchart TD
    A["User types in search bar (debounced 400 ms by default)"] --> B["Parallel: apSearch(query) + getAltTitles(query)"]
    B --> C{AniList cache hit?}
    C -->|Yes| D["✓ Return cached allTitles + queryCandidates + bestMatch"]
    C -->|No| E["POST graphql.anilist.co
Query up to 15 media, extract romaji/english/synonyms"]
    E --> F["Write to ape_ss_ cache (24h TTL by default)"]
    F --> D
    D --> G["Filter candidates: remove query itself, keep up to 3 by default"]
    G --> H["apSearch(candidate) one at a time via RequestThrottler
(priority: true, maxRetries: 2, 5-min in-memory cache, 250 ms pause)"]
    H --> I["Relevance filter: substring + fuzzy Levenshtein + ≥70% word overlap"]
    I --> J["Prepend 'Did you mean?' (if 0 native hits) and append extra rows
(deduplicated against native results)"]
```

Key design decisions:

*   **Debounce (400 ms by default, configurable via `ssDebounceMs`)** prevents
    API calls while the user is actively typing.
*   **Throttled + cached animepahe search (`apSearch`)** routes `/api?m=search`
    requests through `throttler.fetch(..., { priority: true, maxRetries: 2 })`
    and caches responses in memory (`apCache`) for 5 minutes so backspacing or
    retyping never re-queries the server.
*   **Normalisation** (`norm()`) strips punctuation and lowercases before any
    comparison.
*   **Relevance filter** (`isRelevant()`) uses title substring inclusion,
    Levenshtein fuzzy similarity (`<= 25%` edit distance), and requires at least
    70% overlap of alternate-title words for its word-overlap match.
*   **Deduplication** suppresses any result whose normalised title or session
    already appears in the native dropdown.
*   **Stale-query guard** — if the input changes while awaiting AniList or
    between synonym lookups, the stale run aborts immediately without making
    further requests.

### RequestThrottler

All outbound extension requests to animepahe's `/api` — across **DUB Detector**,
**Smart Search** (`apSearch`), **Continue Watching** (`_lookupOne`), and **Binge
Watch** (`_findNextEpisodeSession`) — are routed through `helpers/throttler.js`,
which exports a shared `throttler` singleton (and the `RequestThrottler` class).
It provides:

*   **Concurrency cap** — limits simultaneous in-flight fetches
    (`maxConcurrent`, default 6)
*   **Interval + jitter** — enforces a minimum gap (`minInterval`, default 120
    ms) between request launches with `± jitter` (default 50 ms) random
    variation to avoid burst patterns
*   **Priority queue support** —
    `throttler.fetch(url, wantJson, { priority: true, maxRetries: 2 })` lets
    interactive user actions (like Smart Search) jump to the front of `_queue`
    ahead of background DUB scans
*   **Exponential back-off on rate limits (HTTP 429/403)** — re-queues the
    request (up to `maxRetries`, default 4) and pauses the drain loop for
    `Math.max(retryAfterMs, baseBackoff × 2ⁿ + jitter)` (where `baseBackoff`
    defaults to 3,000 ms)
*   **Cloudflare challenge pause (no retry)** — when a response is a Cloudflare
    challenge (HTTP 503 with Cloudflare HTML, or HTTP 200 returning Cloudflare
    HTML when JSON was expected), the request is **not** retried (which would
    only add load); it rejects immediately with `isCfChallenge: true` and pauses
    the entire queue for **60 seconds**
*   **`pendingCount` getter** — used by the DUB Detector's status toast to
    display live scan progress
*   **`updateOptions(opts)`** — applies new values to the live singleton without
    dropping anything already queued or in-flight; `main.js` calls this once on
    startup with the user's Advanced Settings → Network Throttler values

## Adding a new feature

1.  Create `content/features/js/my-feature.js` and export a class that satisfies
    the feature contract:

    ```js
    export class MyFeature {
      constructor(storage, settings) {
        /* settings is the fully-merged object from storage.getSettings() */
      }
      async init(pageType) {
        /* ... */
      }
      destroy({ disabling }) {
        /* undo everything init() added: listeners, observers, timers, DOM */
      }
      // optional: return true if a settings change was applied in place
      applySettings(nextSettings, changedKeys) {}
    }
    ```

    Settings apply **without a page reload**: `content/main.js` watches
    `chrome.storage.onChanged` and, when a feature is switched off, calls
    `destroy()`; when one of its settings changes it calls `applySettings()`
    (if the class has it and returns `true`) or else `destroy()` followed by a
    fresh `new MyFeature(...).init()`. So `destroy()` must leave nothing
    behind. The `Lifecycle` helper (`content/helpers/lifecycle.js`) does the
    bookkeeping: register listeners, observers and timers through
    `this._life.listen / observe / timeout / interval` and `destroy()` is a
    single `this._life.dispose()` (it also ignores anything registered after
    that, so a late `await` cannot leave a listener behind).

2.  If it needs any styling, give it its own
    `content/features/css/my-feature.css` and inject it from `init()` using the
    shared helper (don't hand-roll a `<style>` tag or reuse another feature's
    CSS file):

    ```js
    import { injectStylesheet } from "../../helpers/styles.js";
    // ...
    injectStylesheet("ape-mf-styles", "content/features/css/my-feature.css");
    ```

    The existing `web_accessible_resources` globs already cover files in these
    feature and helper folders; check that both manifests continue to expose any new
    module or stylesheet. Anything the new feature's CSS has in common with another
    feature's belongs in `content/main.css` instead (loaded once by `main.js`), not
    copy-pasted — same goes for the shared status pill (`content/helpers/pill.js`)
    and shared on-page SVG icons (`content/helpers/icons.js`).

3.  Add a settings key and default in `content/helpers/storage.js`:

    ```js
    export const DEFAULT_SETTINGS = {
      cwEnabled: true,
      dubEnabled: true,
      smartSearchEnabled: true,
      introSkipEnabled: true,
      bingeWatchEnabled: false,
      skipWaitEnabled: true,
      myFeatureEnabled: true, // ← add here
      ...FEATURE_SUBOPTIONS_DEFAULTS,
      ...ADVANCED_DEFAULTS,
    };
    ```

4.  Register the feature in `content/main.js`:

    ```js
    const FEATURES = [
      // ...existing entries...
      {
        id: "mf",
        module: "content/features/js/my-feature.js",
        export: "MyFeature",
        enabledKey: "myFeatureEnabled",
        keys: [/* every other setting it reads, so a change restarts it */],
      },
    ];
    ```

5.  Give it a row in the popup, with no markup to write:
    *   Add an icon component, e.g. `popup/components/icons/MyFeatureIcon.js`
        (copy `BingeWatchIcon.js`; they are all a few lines) and export it from
        `popup/components/icons/index.js`.
    *   Add an entry to `FEATURES` in
        `popup/components/features/feature-config.js` — `id`, `settingKey`,
        `name`, `desc`, timeline `weight` and the `Icon`. The row, its switch
        and its segment in the status strip are generated from that.
    *   If it has a cache to show or clear, add a `read()`/`clear()` pair for
        its `id` in `STATS` in `popup/scripts/features.js`.

If any of the feature's toggleable options are everyday options rather than
tuning knobs, give it entries in `FEATURE_SUBOPTIONS` (see below) instead of
`ADVANCED_SETTINGS_SCHEMA` — they'll render right on the feature's own card.

## Adding an advanced setting

The Advanced tab in the popup isn't hand-written markup — it's generated
entirely from one schema, so adding a new tunable doesn't touch `popup.html` or
any popup CSS/JS.

1.  Add an entry to `ADVANCED_SETTINGS_SCHEMA` in `content/helpers/storage.js`,
    under an existing `group` or a new one:

    ```js
    {
      key: "myNewTunable",
      label: "My new tunable",
      desc: "What this controls, in plain language.",
      min: 0,
      max: 100,
      step: 1,
      default: 10,
    }
    ```

2.  Read it wherever it's needed, with a fallback to that same default:

```js
this._myValue = settings.myNewTunable ?? 10;
```

The popup automatically renders a labeled stepper, an info button for the
description, and its own **Default N** reset button for the new setting, and
folds it into **Reset all** — for free.

## Adding a sub-feature

Sub-features are toggleable options that belong to a specific feature but aren't
"advanced" (no timing/caching/request tuning) — they render directly on that
feature's own card in the popup instead of the Advanced Settings tab. Add an
entry to `FEATURE_SUBOPTIONS` in `content/helpers/storage.js`, keyed by the
feature card's id (`cw`, `dub`, `is`, `bw`, ...):

```js
export const FEATURE_SUBOPTIONS = {
  cw: [
    {
      key: "cwClassicLayout",
      label: "Classic style",
      note: "Brings back the old look: poster cards with the title underneath.",
      default: false,
    },
  ],
  dub: [
    {
      key: "dubHomeScanEnabled",
      label: "Scan homepage cards",
      note: "Also checks homepage cards for dub status, not just episode lists. Off = fewer requests.",
      default: true,
    },
    {
      key: "dubDubbedViewEnabled",
      label: "Dubbed view",
      note: "Switch to the newest dub of each show.",
      default: true,
      child: true, // indented under the option above it
      requires: ["dubHomeScanEnabled", "dubPosterGridEnabled"], // dimmed unless all are on
    },
  ],
};
```

`popup/scripts/features.js` renders every row's list generically (through
`FeatureRow`), so no popup markup or JS needs to change. Two optional fields
shape the list: `child: true` indents an option under the one above it, and
`requires: [keys]` dims, disables and shows it as off while any of those
settings is off (its saved value is kept). A third, `compact: true`, renders
the row on one line with its note as a tooltip; the popup is capped at 600px
and cannot scroll, so keep every expanded row set within that (the DUB Detector
row, the tallest, is 564px with all five sub-options on one line each). Read the setting in the
feature module the same way as any other:
`settings.dubHomeScanEnabled !== false`.

If the option only changes presentation, you can make it apply live:
`continue-watching.js` does this for `cwClassicLayout` by listening to
`chrome.storage.onChanged` for the `ape_settings` key and toggling an
`ape-cw-classic` CSS class on its shelf (see `_listenForLayoutChange()`), with
all classic styles scoped to that class in `continue-watching.css`.
