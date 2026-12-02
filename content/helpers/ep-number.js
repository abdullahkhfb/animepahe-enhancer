/**
 * Reads the episode number from a play page. A season or part number in the
 * show's name ("2nd Season", "Season 2", "Part 2") is never mistaken for it.
 */

const SEASON_TOKENS =
  /\b(?:\d+(?:st|nd|rd|th)\s+season|season\s*\d+|s\d+|part\s*\d+|cour\s*\d+)\b/gi;
const NUM = "(\\d+(?:\\.\\d+)?)";
const EXPLICIT = new RegExp(`\\bep(?:isode)?\\.?\\s*${NUM}`, "i");
const AFTER_SEPARATOR = new RegExp(`[-–—:|]\\s*${NUM}\\b`);

const clean = (text) => String(text ?? "").replace(SEASON_TOKENS, " ");

/** The episode number in a piece of text, or null. */
function fromText(text) {
  const t = clean(text);
  const explicit = t.match(EXPLICIT);
  if (explicit) return explicit[1];
  const sep = t.match(AFTER_SEPARATOR);
  if (sep) return sep[1];
  return null;
}

/** The last number in a piece of text, or null. */
function lastNumber(text) {
  const all = [...clean(text).matchAll(/\d+(?:\.\d+)?/g)];
  return all.length ? all[all.length - 1][0] : null;
}

/** @returns {string} the episode number, or "?" when none can be found. */
export function readEpisodeNumber(animeTitle, headingText) {
  const fromTitle = fromText(document.title);
  if (fromTitle) return fromTitle;

  const el =
    document.querySelector(".dropdown-menu .dropdown-item.active") ||
    document.querySelector(".episode-title") ||
    document.querySelector(".theatre-info .episode") ||
    document.querySelector(".theatre-info [class*='ep']") ||
    document.querySelector(".theatre-episodes .active") ||
    document.querySelector(".episode-list .active");
  if (el) {
    const n = fromText(el.textContent) ?? lastNumber(el.textContent);
    if (n) return n;
  }

  const afterName = String(headingText ?? "")
    .slice(String(animeTitle ?? "").length)
    .replace(/^[\s\-–—:]+/, "");
  return fromText(afterName) ?? lastNumber(afterName) ?? "?";
}
