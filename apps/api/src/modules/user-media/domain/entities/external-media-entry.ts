import {
  type ImportedEpisode,
  type ImportState,
  YEAR_SOURCE,
  type YearSource,
} from '../constants/import.constants';

/**
 * A single entry from an external import source (e.g. Kinobaza CSV row).
 */
export interface ExternalMediaEntry {
  /** IMDB identifier, globally unique (e.g. "tt1234567"). */
  imdbId?: string;
  /** TMDB integer identifier. Unique per type, not globally. */
  tmdbId?: number;
  /**
   * Raw rating from the source on a 1-10 scale, already normalized
   * to internal 0-100 scale before being placed in this structure,
   * or null when no rating is present.
   */
  rating?: number | null;
  state: ImportState;
  /** Human-readable title from the source (for logging/reporting only). */
  title?: string;
  /** Release year from the source (used to resolve TMDB ambiguity). */
  year?: number;
  originalTitle?: string;
  mediaType?: 'movie' | 'show';
  notes?: string;
  episodes?: ImportedEpisode[];
  yearSource?: YearSource;
}

export interface TitleSearch {
  title: string;
  year: number;
  type: 'movie' | 'show';
  yearSource: YearSource;
}

export function titleSearchFor(
  entry: Pick<ExternalMediaEntry, 'originalTitle' | 'title' | 'year' | 'mediaType' | 'yearSource'>,
): TitleSearch | null {
  const title = (entry.originalTitle || entry.title)?.trim();
  if (!title || !entry.year || !entry.mediaType) return null;
  return {
    title,
    year: entry.year,
    type: entry.mediaType,
    yearSource: entry.yearSource ?? YEAR_SOURCE.RELEASE,
  };
}

export function canResolveInBackground(entry: ExternalMediaEntry): boolean {
  return Boolean(entry.imdbId || entry.tmdbId || titleSearchFor(entry));
}

export function canBeReviewed(entry: ExternalMediaEntry): boolean {
  return canResolveInBackground(entry) || Boolean(entry.title?.trim());
}

export function importedEpisodeKey({
  season,
  episode,
}: Pick<ImportedEpisode, 'season' | 'episode'>): string {
  return `${season}x${episode}`;
}

export function mergeDuplicateEntries(
  earlier: ExternalMediaEntry,
  later: ExternalMediaEntry,
): ExternalMediaEntry {
  const episodes = unionEpisodes([...(earlier.episodes ?? []), ...(later.episodes ?? [])]);
  return {
    ...later,
    notes: later.notes ?? earlier.notes,
    episodes: episodes.length > 0 ? episodes : undefined,
  };
}

function unionEpisodes(episodes: readonly ImportedEpisode[]): ImportedEpisode[] {
  const byKey = new Map<string, ImportedEpisode>();
  for (const episode of episodes) {
    const key = importedEpisodeKey(episode);
    const watchedAt = episode.watchedAt ?? byKey.get(key)?.watchedAt;
    byKey.set(key, watchedAt ? { ...episode, watchedAt } : episode);
  }
  return [...byKey.values()];
}

export interface ImportCommand {
  userId: string;
  source: string;
  items: ExternalMediaEntry[];
  /** When true, existing entries are overwritten (with no-downgrade rule). */
  overwriteExisting: boolean;
}

export interface ImportOutcome {
  imported: number;
  skipped: number;
  notFound: number;
  durationMs: number;
  details: {
    imported: Array<{
      title?: string;
      mediaItemId: string;
      state: string;
      rating: number | null;
    }>;
    skipped: Array<{ title?: string; reason: string }>;
    notFound: Array<{ title?: string; imdbId?: string; tmdbId?: number }>;
  };
  /**
   * Present when not-found items were submitted for background auto-ingestion.
   * Clients can poll GET /user-media/import/status for progress updates.
   */
  pendingBatch?: {
    batchId: string;
    batchIds: string[];
    totalItems: number;
  };
}
