/**
 * @fileoverview Finds an episode number in page text. A season or part number
 * in a show's name ("2nd Season", "Part 2") is not mistaken for it.
 */

const SEASON_TOKENS =
  /\b(?:\d+(?:st|nd|rd|th)\s+season|season\s*\d+|s\d+|part\s*\d+|cour\s*\d+)\b/gi;
const EXPLICIT_PATTERN = /\bep(?:isode)?\.?\s*(\d+(?:\.\d+)?)/i;
const SEPARATOR_PATTERN = /[-–—:|]\s*(\d+(?:\.\d+)?)\b/;

function removeSeasons(text: string): string {
  return text.replace(SEASON_TOKENS, ' ');
}

/** A number labeled as an episode, or following a separator. */
function markedNumber(text: string): string | undefined {
  const cleaned = removeSeasons(text);
  return (
    EXPLICIT_PATTERN.exec(cleaned)?.[1] ?? SEPARATOR_PATTERN.exec(cleaned)?.[1]
  );
}

function lastNumber(text: string): string | undefined {
  return removeSeasons(text)
    .match(/\d+(?:\.\d+)?/g)
    ?.pop();
}

/**
 * Returns the episode number. The page title counts only if the number is
 * marked. Each of `otherTexts`, in order, may also give its last number.
 */
export function findEpisodeNumber(
  pageTitle: string,
  ...otherTexts: string[]
): string | undefined {
  const fromTitle = markedNumber(pageTitle);
  if (fromTitle) return fromTitle;
  for (const text of otherTexts) {
    const found = markedNumber(text) ?? lastNumber(text);
    if (found) return found;
  }
  return undefined;
}
