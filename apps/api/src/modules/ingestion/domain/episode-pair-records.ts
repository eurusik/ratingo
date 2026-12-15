import { episodeKey } from './episode-key';
import {
  type AlignableEpisode,
  type AlignableTmdbEpisode,
  type AlignedPair,
  type EpisodePairRecord,
} from './models/episode-alignment.model';

const TMDB_IDS_SEPARATOR = ',';

export function pairRecordsOf(
  pairs: readonly AlignedPair<AlignableEpisode, AlignableTmdbEpisode>[],
): EpisodePairRecord[] {
  return pairs.flatMap(({ ours, tmdb, method, confidence }) =>
    ours.flatMap((episode) =>
      tmdb.map((twin, part) => ({
        seasonNumber: episode.season,
        number: episode.number,
        tmdbEpisodeId: twin.tmdbEpisodeId,
        tmdbSeason: twin.season,
        tmdbNumber: twin.number,
        part,
        method,
        confidence,
      })),
    ),
  );
}

export function recordsByEpisode(
  records: readonly EpisodePairRecord[],
): Map<string, EpisodePairRecord[]> {
  const byEpisode = new Map<string, EpisodePairRecord[]>();
  for (const record of records) {
    const key = episodeKey(record);
    byEpisode.set(key, [...(byEpisode.get(key) ?? []), record]);
  }
  for (const parts of byEpisode.values()) parts.sort((a, b) => a.part - b.part);
  return byEpisode;
}

function twinIdsByEpisode(records: readonly EpisodePairRecord[]): Map<string, string> {
  return new Map(
    [...recordsByEpisode(records)].map(([key, parts]) => [
      key,
      parts.map(({ tmdbEpisodeId }) => tmdbEpisodeId).join(TMDB_IDS_SEPARATOR),
    ]),
  );
}

export function changedEpisodeKeys(
  previous: readonly EpisodePairRecord[],
  next: readonly EpisodePairRecord[],
): Set<string> {
  const nextIds = twinIdsByEpisode(next);
  return new Set(
    [...twinIdsByEpisode(previous)]
      .filter(([key, ids]) => nextIds.get(key) !== ids)
      .map(([key]) => key),
  );
}

export interface AlignmentCoverage {
  aired: number;
  paired: number;
}

export function alignmentCoverage(
  ours: readonly AlignableEpisode[],
  records: readonly EpisodePairRecord[],
  nowMs: number,
): AlignmentCoverage {
  const pairedKeys = new Set(records.map(episodeKey));
  const airedEpisodes = ours.filter(({ airDate }) => airDate && airDate.getTime() <= nowMs);
  return {
    aired: airedEpisodes.length,
    paired: airedEpisodes.filter(({ season, number }) =>
      pairedKeys.has(episodeKey({ seasonNumber: season, number })),
    ).length,
  };
}

export function coverageRatio({ aired, paired }: AlignmentCoverage): number | null {
  return aired > 0 ? paired / aired : null;
}
