import { storage, FEATURE_SUBOPTIONS } from "../../content/helpers/storage.js";
import {
  clearTimestampsCache,
  getTimestampsCacheInfo,
} from "../../content/helpers/timestamps-db.js";
import { getBrowseCacheInfo, clearBrowseCache } from "../../content/helpers/browse-data.js";
import { getScheduleCacheInfo, clearScheduleCache } from "../../content/helpers/schedule-data.js";
import { h } from "../components/dom.js";
import { FEATURES } from "../components/features/feature-config.js";
import { FeatureRow } from "../components/features/FeatureRow.js";

const CW_KEY = "ape_cw_v1";
// Must match CACHE_PFX in smart-search.js.
const SS_CACHE_PREFIX = "ape_ss_";

const DUB_CACHE_PREFIXES = ["d2_", "h3_", "h2_", "p2_"];

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

const STATS = {
  cw: {
    async read() {
      const raw = (await chrome.storage.local.get([CW_KEY]))[CW_KEY];
      let n = 0;
      try {
        n = typeof raw === "string" ? JSON.parse(raw).length : 0;
      } catch {
        n = 0;
      }
      return { text: plural(n, "item"), canClear: n > 0 };
    },
    clear: () => chrome.storage.local.remove(CW_KEY),
  },
  dub: {
    // d2_ episodes, h3_ show stats, p2_ poster URLs (h2_ is the pre-poster-grid format).
    read: () => countPrefixed(["d2_", "h3_", "p2_"]),
    clear: () => removePrefixed(DUB_CACHE_PREFIXES),
  },
  ss: {
    read: () => countPrefixed([SS_CACHE_PREFIX]),
    clear: () => removePrefixed([SS_CACHE_PREFIX]),
  },
  br: {
    async read() {
      const { lists, posters } = await getBrowseCacheInfo();
      return { text: `${plural(lists, "list")} · ${plural(posters, "poster")}`, canClear: lists + posters > 0 };
    },
    clear: () => clearBrowseCache(),
  },
  sc: {
    async read() {
      const { weeks } = await getScheduleCacheInfo();
      return { text: `${plural(weeks, "week")} cached`, canClear: weeks > 0 };
    },
    clear: () => clearScheduleCache(),
  },
  is: {
    async read() {
      try {
        const info = await getTimestampsCacheInfo();
        if (info.hasDb) return { text: "Database cached", canClear: true };
        if (info.idEntries > 0)
          return { text: `${plural(info.idEntries, "ID")} cached`, canClear: true };
      } catch {
      }
      return { text: "Not cached", canClear: false };
    },
    clear: () => clearTimestampsCache(),
  },
};

async function keysWithPrefixes(prefixes) {
  const all = await chrome.storage.local.get(null);
  return Object.keys(all).filter((k) => prefixes.some((p) => k.startsWith(p)));
}
async function countPrefixed(prefixes) {
  const n = (await keysWithPrefixes(prefixes)).length;
  return { text: `${n} cached`, canClear: n > 0 };
}
async function removePrefixed(prefixes) {
  await chrome.storage.local.remove(await keysWithPrefixes(prefixes));
}

export async function initFeaturesTab({ panel, timeline }) {
  let settings = await storage.getSettings();

  const states = () =>
    Object.fromEntries(FEATURES.map((f) => [f.id, !!settings[f.settingKey]]));
  timeline.update(states());

  async function save(patch) {
    settings = await storage.setSettings(patch);
    timeline.update(states());
    syncSubDependencies();
    // Open pages pick the change up on their own (see content/main.js).
  }

  // A sub-option that needs other options (e.g. the Dubbed view needs
  // homepage scanning) is dimmed, inert and shown as off while they are off.
  // Its stored value is kept, so it comes back as it was.
  function syncSubDependencies() {
    for (const feature of FEATURES) {
      for (const item of FEATURE_SUBOPTIONS[feature.id] ?? []) {
        if (!item.requires) continue;
        const met = item.requires.every((key) => settings[key] ?? true);
        const row = rows.get(feature.id);
        row?.setSubDisabled(item.key, !met);
        row?.setSubChecked(item.key, met && (settings[item.key] ?? item.default));
      }
    }
  }

  const rows = new Map();
  const list = h("div", { class: "feature-list" });

  for (const feature of FEATURES) {
    const stats = STATS[feature.id];
    const subopts = (FEATURE_SUBOPTIONS[feature.id] ?? []).map((item) => ({
      key: item.key,
      label: item.label,
      note: item.note,
      child: item.child,
      compact: item.compact,
      checked: settings[item.key] ?? item.default,
      onChange: (checked) => save({ [item.key]: checked }),
    }));

    const row = FeatureRow({
      feature,
      enabled: !!settings[feature.settingKey],
      subopts,
      onToggle: (enabled) => save({ [feature.settingKey]: enabled }),
      onOpen: () => {
        for (const [id, other] of rows) if (id !== feature.id) other.setOpen(false);
      },
      onClear: stats
        ? async () => {
            await stats.clear();
            await refresh(feature.id);
          }
        : undefined,
    });
    rows.set(feature.id, row);
    list.append(row.el);
  }
  panel.append(list);
  syncSubDependencies();

  async function refresh(id) {
    const { text, canClear } = await STATS[id].read();
    rows.get(id).setStat(text, canClear);
  }
  await Promise.all(Object.keys(STATS).map(refresh));
}
