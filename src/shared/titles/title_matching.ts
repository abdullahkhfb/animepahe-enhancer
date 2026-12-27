/**
 * @fileoverview The ways titles are compared. The three keys differ on purpose
 * and must not be merged: saved data and caches depend on each.
 */

function collapseSpaces(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/** Lowercases and drops punctuation. Names Smart Search cache entries. */
export function toSearchKey(title: string): string {
  return collapseSpaces(title.toLowerCase().replace(/[^\w\s]/g, ''));
}

/** Lowercases and turns punctuation into spaces. Matches timestamp titles. */
export function toTimestampKey(title: string): string {
  return collapseSpaces(title.toLowerCase().replace(/[^\w\s]/g, ' '));
}

/**
 * Lowercases and unifies quote marks, keeping other punctuation. The saved
 * library and followed shows are stored under this key.
 */
export function toLibraryKey(title: string): string {
  return title
    .trim()
    .toLowerCase()
    .replace(/[\u2018\u2019\u201c\u201d`´]/g, "'")
    .replace(/\s+/g, ' ');
}

/** The Levenshtein distance between two strings. */
export function editDistance(first: string, second: string): number {
  let previous = Array.from({length: second.length + 1}, (_, i) => i);
  for (let i = 1; i <= first.length; i++) {
    const current = [i];
    for (let j = 1; j <= second.length; j++) {
      current[j] =
        first[i - 1] === second[j - 1]
          ? previous[j - 1]!
          : 1 + Math.min(previous[j]!, current[j - 1]!, previous[j - 1]!);
    }
    previous = current;
  }
  return previous[second.length]!;
}

/** A stable number for a title, used to pick placeholder colors. */
export function hashTitle(title: string): number {
  let hash = 0;
  for (let i = 0; i < title.length; i++) {
    hash = (hash * 31 + title.charCodeAt(i)) >>> 0;
  }
  return hash;
}
