# Store listing description

The text below is what goes in the "description" field when submitting or
updating the listing on Firefox Add-ons (AMO), the Chrome Web Store, and Edge
Add-ons. Copy everything between the `---` markers as-is.

Firefox AMO renders this Markdown properly (bold text, bullet lists, and links
all show up formatted, not as raw symbols). Chrome Web Store and Edge Add-ons
may not — if either shows the `**`/`-`/`[text](url)` syntax literally instead of
rendering it, drop the bold markers and swap each `[label](url)` for the bare
URL on a line under its label; both stores auto-link plain URLs on their own.

Update this file whenever the feature list or links below change, so the next
store submission stays in sync.

animepahe Enhancer makes watching anime on animepahe nicer.

**Features**

- **Continue Watching** — resume exactly where you left off
- **DUB Detector** — see which episodes have English dubs, with a poster grid and a Dubbed view of the newest dubs on the home page
- **Smart Search** — find shows by romaji, English, or alternate titles
- **Intro / Outro Skip** — skip automatically or with one click
- **Binge Watch** — auto-play the next episode, with a short cancel window
- **Skip Wait** — skip the pahe.win countdown and go straight to kwik
- **Browse** — filter by genre, theme, demographic, type, status, and season
- **Schedule** — weekly local-time airings with countdowns and follow notifications

Every feature can be toggled individually.

**Privacy**
No account, analytics, or telemetry. Watch history and settings stay on your device. Smart Search and Intro/Outro Skip send search terms or anime titles/IDs to public services when enabled; both can be turned off in the popup. See the [Privacy policy](https://github.com/abdullahkhfb/animepahe-enhancer/blob/main/PRIVACY.md).

- [Feature documentation](https://github.com/abdullahkhfb/animepahe-enhancer/blob/main/docs/FEATURES.md)
- [Source code, issues & release notes](https://github.com/abdullahkhfb/animepahe-enhancer)

## Store screenshots

Every store wants 1280 × 800 images. The ready-sized copies live in
[`screenshots/`](/screenshots) next to the full-size originals, named
`scN_1280x800.png`:

| File                    | Shows                                                      |
| ----------------------- | ---------------------------------------------------------- |
| `sc1_1280x800.png`      | Home page with DUB coverage meters and SUB ONLY badges     |
| `sc2_1280x800.png`      | Episode list with the dubbed summary bar                   |
| `sc3_1280x800.png`      | Player page with the inline DUB badge                      |
| `sc4_1280x800.png`      | Continue Watching shelf                                    |
| `sc5_1280x800.png`      | The popup: Features, Advanced and Links tabs               |
| `sc6_1280x800.png`      | Skip Intro button and progress bar highlights              |
| `sc7_1280x800.png`      | Browse with combined filters                               |
| `sc8_1280x800.png`      | Schedule by day                                            |
| `sc9_1280x800.png`      | Schedule with the new-episode bell open                    |
| `sc10_1280x800.png`     | Home page in the Dubbed view (Latest Dub Releases)         |
| `sc12_1280x800.png`     | The popup with the DUB Detector sub-options expanded       |

Use up to five (Chrome Web Store, Edge) or as many as the store accepts
(Firefox). Make a new one by scaling the full-size screenshot onto a black
1280 × 800 canvas.
