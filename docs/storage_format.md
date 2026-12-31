# Saved data format

What the released extension stores. The TypeScript version must keep every
name and format here.

## chrome.storage.local

| Key | Value |
| --- | --- |
| `ape_settings` | Settings object |
| `ape_cw_v1` | JSON **string**: watch entries, newest first. `firstEpisode` is optional |
| `ape_cw_snaps` | `{<episode session>: <image URL>}` |
| `ape_pg_view` | Poster grid view name |
| `ape_sc_notify_v1` | `{v: 1, follow, feed, checkedAt}` |
| `ape_sc_state_v1` | `{lib: boolean}` |
| `ape_br_posters_v1` | `{v: 1, d: {<library key>: [url, time]}}` |
| `ape_br_lib_v1` | Array of library keys |
| `ape_br_state_v1` | `{qs: string}` |
| `ape_is_db_meta` | `fetchedAt`, `etag`, and related details |

A library key is the output of `toLibraryKey`. The exact shapes are in
`src/shared/storage/saved_data.ts`.

## Caches

Entries read `<time in ms>|v1|<JSON>`.

| Prefix | Holds |
| --- | --- |
| `d2_` | Dub result for an episode |
| `h3_` | Dub result for a show (`h2_` is obsolete) |
| `p2_` | Poster URL |
| `ape_ss_` | Smart Search results |
| `bl2_` | Browse filter lists |
| `ape_sc_week_` | A week of the schedule |
| `ape_isid_` | AniList and AniDB IDs |

## Elsewhere

* Old keys to import or remove: `ape_bm_v1`, `ape_bw_lib_v2`,
  `ape_bw_lib_v1`, `bi_library_v1`. Importing the library is Browse's job.
* `sessionStorage`: `ape_br_scroll`.
* IndexedDB: database `ape_intro_skip`, store `kv`, key `timestamps_blob`.
