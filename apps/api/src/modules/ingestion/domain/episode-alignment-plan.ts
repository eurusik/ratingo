import { changedEpisodeKeys, episodeKey, twinsByEpisode } from './episode-pair-records';
import { type EpisodePairRecord } from './models/episode-alignment.model';
import { type StoredEpisode } from './models/episode-details.model';
import { type EpisodesBySeason } from './models/episode-sources.model';
import { type NormalizedEpisode } from './models/normalized-media.model';

export interface NextPairsInput {
  stored: readonly EpisodePairRecord[] | null;
  aligned: readonly EpisodePairRecord[];
  realign: boolean;
}

export interface NextPairs {
  records: EpisodePairRecord[];
  changed: Set<string>;
  save: boolean;
}

export function nextPairs({ stored, aligned, realign }: NextPairsInput): NextPairs {
  const changed = realign || !stored ? new Set<string>() : changedEpisodeKeys(stored, aligned);
  if (changed.size === 0) return { records: [...aligned], changed, save: true };
  return {
    records: aligned.filter((record) => !changed.has(episodeKey(record))),
    changed,
    save: false,
  };
}

export function alignedTmdbTails(
  records: readonly EpisodePairRecord[],
  localized: EpisodesBySeason,
): Map<number, NormalizedEpisode[]> {
  const last = [...records]
    .sort((a, b) => a.tmdbSeason - b.tmdbSeason || a.tmdbNumber - b.tmdbNumber)
    .at(-1);
  if (!last || last.tmdbSeason !== last.seasonNumber || last.tmdbNumber !== last.number) {
    return new Map<number, NormalizedEpisode[]>();
  }
  const paired = new Set(records.map(({ tmdbEpisodeId }) => tmdbEpisodeId));
  const tail = (localized.get(last.tmdbSeason) ?? []).filter(
    ({ tmdbId, number }) => tmdbId !== undefined && !paired.has(tmdbId) && number > last.tmdbNumber,
  );
  return new Map(tail.length > 0 ? [[last.tmdbSeason, tail]] : []);
}

export function twinsForStoredEpisodes(
  stored: readonly StoredEpisode[],
  records: readonly EpisodePairRecord[],
  localized: EpisodesBySeason,
): Map<string, NormalizedEpisode> {
  const twins = twinsByEpisode(records, localized);
  const tmdbById = new Map(
    [...localized.values()]
      .flat()
      .flatMap((episode) =>
        episode.tmdbId === undefined ? [] : [[episode.tmdbId, episode] as const],
      ),
  );
  for (const episode of stored) {
    const twin = episode.tmdbId === null ? undefined : tmdbById.get(episode.tmdbId);
    if (twin) twins.set(episodeKey(episode), twin);
  }
  return twins;
}
