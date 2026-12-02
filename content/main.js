(async () => {
  function extUrl(path) {
    return chrome.runtime.getURL(path);
  }

  const [
    { PAGE, getPageType },
    { storage },
    { gcDubCache, hydrateCache },
    { throttler },
    { injectStylesheet },
  ] = await Promise.all([
    import(extUrl("content/helpers/router.js")),
    import(extUrl("content/helpers/storage.js")),
    import(extUrl("content/helpers/cache.js")),
    import(extUrl("content/helpers/throttler.js")),
    import(extUrl("content/helpers/styles.js")),
  ]);

  // One storage read fills the dub / poster caches, in parallel with startup.
  void hydrateCache();

  // Stay idle on Cloudflare challenge pages so we never compete with the site's own load.
  const { whenSiteReady } = await import(extUrl("content/helpers/challenge.js"));
  const pageType = getPageType();
  const takeoverRoute = /^\/anime\/?$/i.test(location.pathname) && /^#(browse|schedule)/.test(location.hash);
  // The homepage starts at once (the poster grid only needs the DOM); the dub
  // scan applies its own startup delay. Other pages still wait for the load event.
  const isHome = pageType === PAGE.HOME;
  if (
    !(await whenSiteReady({
      settleMs: takeoverRoute || isHome ? 0 : 800,
      waitForLoad: !isHome,
    }))
  ) {
    return;
  }

  const { KEYS, resolveSettings } = await import(extUrl("content/helpers/storage.js"));
  let settings = await storage.getSettings();

  const applyThrottler = (s) =>
    throttler.updateOptions({
      minInterval: s.throttleMinInterval,
      jitter: s.throttleJitter,
      maxConcurrent: s.throttleMaxConcurrent,
      maxRetries: s.throttleMaxRetries,
      baseBackoff: s.throttleBaseBackoff,
    });
  applyThrottler(settings);

  const cacheTtlMs = (settings.cacheTtlHours ?? 24) * 60 * 60 * 1_000;

  injectStylesheet("ape-main-styles", "content/main.css");

  setTimeout(() => gcDubCache(cacheTtlMs), 3_000);

  // `enabledKey` switches the feature on and off; `keys` is every setting the
  // feature reads (its own sub-options and the advanced values it uses). When
  // one of them changes the feature is applied in place or started again, so
  // nothing needs a page reload.
  const FEATURES = [
    {
      id: "cw",
      module: "content/features/js/continue-watching.js",
      export: "ContinueWatching",
      enabledKey: "cwEnabled",
      keys: ["cwClassicLayout", "cwCardsPerPage", "cwMaxEntries"],
    },
    {
      id: "dub",
      module: "content/features/js/dub-detector.js",
      export: "DubDetector",
      enabledKey: "dubEnabled",
      keys: [
        "dubHomeScanEnabled",
        "dubPosterGridEnabled",
        "dubDubbedViewEnabled",
        "dubHomeBatchSize",
        "cacheTtlHours",
      ],
    },
    {
      id: "ss",
      module: "content/features/js/smart-search.js",
      export: "SmartSearch",
      enabledKey: "smartSearchEnabled",
      keys: ["ssMinQueryLen", "ssDebounceMs", "ssMaxSynonyms", "ssSynonymDelay", "cacheTtlHours"],
    },
    {
      id: "is",
      module: "content/features/js/intro-skip.js",
      export: "IntroSkip",
      enabledKey: "introSkipEnabled",
      keys: [
        "introSkipAutoSkip",
        "introSkipShowHighlights",
        "introSkipButtonAutoHideMs",
        "introSkipPollMs",
        "introSkipDefaultOpDuration",
        "introSkipDefaultEdDuration",
        "introSkipDbRefreshHours",
        "introSkipIdCacheHours",
      ],
    },
    {
      id: "bw",
      module: "content/features/js/binge-watch.js",
      export: "BingeWatch",
      enabledKey: "bingeWatchEnabled",
      keys: ["bingeWatchCountdownMs"],
    },
    {
      id: "sw",
      module: "content/features/js/skip-wait.js",
      export: "SkipWait",
      enabledKey: "skipWaitEnabled",
      keys: [],
    },
    {
      id: "br",
      module: "content/features/js/browse.js",
      export: "Browse",
      enabledKey: "browseEnabled",
      keys: ["browseCacheTtlHours"],
    },
    {
      id: "sc",
      module: "content/features/js/schedule.js",
      export: "Schedule",
      enabledKey: "scheduleEnabled",
      keys: ["scheduleCacheTtlMinutes", "scheduleNotifyCheckMinutes"],
    },
  ];

  const THROTTLE_KEYS = [
    "throttleMinInterval",
    "throttleJitter",
    "throttleMaxConcurrent",
    "throttleMaxRetries",
    "throttleBaseBackoff",
  ];

  /** Running feature instances, by feature id. */
  const running = new Map();

  async function startFeature(f) {
    try {
      const mod = await import(extUrl(f.module));
      const FeatureClass = mod[f.export];
      const instance = new FeatureClass(storage, settings);
      running.set(f.id, instance);
      await instance.init(getPageType());
    } catch (err) {
      console.error(`[animepahe-enhancer] Failed to initialize ${f.export}:`, err);
    }
  }

  async function stopFeature(f, { disabling = false } = {}) {
    const instance = running.get(f.id);
    if (!instance) return;
    running.delete(f.id);
    try {
      await instance.destroy?.({ disabling });
    } catch (err) {
      console.error(`[animepahe-enhancer] Failed to stop ${f.export}:`, err);
    }
  }

  // Changes are applied one at a time, in the order they were made.
  let queue = Promise.resolve();
  const enqueue = (fn) => {
    queue = queue.then(fn).catch((err) => {
      console.error("[animepahe-enhancer] Applying settings failed:", err);
    });
    return queue;
  };

  async function applyChange(next) {
    const prev = settings;
    const differs = (key) => prev[key] !== next[key];
    settings = next;

    if (THROTTLE_KEYS.some(differs)) applyThrottler(next);

    for (const f of FEATURES) {
      const wasOn = !!prev[f.enabledKey];
      const isOn = !!next[f.enabledKey];

      if (wasOn && !isOn) {
        await stopFeature(f, { disabling: true });
        continue;
      }
      if (!wasOn && isOn) {
        await startFeature(f);
        continue;
      }
      if (!isOn) continue;

      const changed = f.keys.filter(differs);
      if (!changed.length) continue;

      const instance = running.get(f.id);
      if (instance?.applySettings?.(next, changed) === true) continue;
      await stopFeature(f);
      await startFeature(f);
    }
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !changes[KEYS.SETTINGS]) return;
    const next = resolveSettings(changes[KEYS.SETTINGS].newValue);
    enqueue(() => applyChange(next));
  });

  await enqueue(async () => {
    await Promise.all(FEATURES.filter((f) => settings[f.enabledKey]).map(startFeature));
  });
})();
