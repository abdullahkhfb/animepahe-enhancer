/**
 * @fileoverview The site's API responses. Property names are the site's.
 */

/** The envelope around every list. */
export interface ApiPage<T> {
  total: number;
  per_page: number;
  current_page: number;
  last_page: number;
  data: T[];
}

interface Episode {
  id: number;
  anime_id: number;
  episode: number;
  episode2: number;
  edition: string;
  snapshot: string;
  disc: string;
  session: string;
  filler: number;
  created_at: string;
}

/** An item in the latest releases. */
export interface AiringEpisode extends Episode {
  anime_title: string;
  anime_session: string;
  fansub: string;
  completed: number;
}

/** An item in an anime's episode list. */
export interface Release extends Episode {
  title: string;
  /** `jpn`, `eng`, `chi`, or a value not yet seen. */
  audio: string;
  duration: string;
}

/** A title search match. `session` is the anime's. */
export interface SearchResult {
  id: number;
  title: string;
  type: string;
  episodes: number;
  status: string;
  season: string;
  year: number;
  /** Out of ten; the site shows it out of five. */
  score: number;
  poster: string;
  session: string;
}
