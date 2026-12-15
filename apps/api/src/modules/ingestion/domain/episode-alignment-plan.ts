import { EPISODE_ALIGNMENT_VERSION } from './constants/episode-alignment.constants';
import { episodeKey } from './episode-key';
import { type AlignmentCoverage, changedEpisodeKeys } from './episode-pair-records';
import {
  type EpisodePairRecord,
  type ShowEpisodeAlignment,
  type TmdbSeasonFingerprints,
} from './models/episode-alignment.model';
import { type EpisodesBySeason } from './models/episode-sources.model';
import { type NormalizedEpisode } from './models/normalized-media.model';

export interface NextPairsInput {
  stored: readonly EpisodePairRecord[] | null;
  aligned: readonly EpisodePairRecord[];
  realign: boolean;
}

export interface NextPairs {
  records: EpisodePairRecord[];
  changedEpisodes: Set<string>;
  persistable: boolean;
}

export function nextPairs({ stored, aligned, realign }: NextPairsInput): NextPairs {
  const changedEpisodes =
    realign || !stored ? new Set<string>() : changedEpisodeKeys(stored, aligned);
  if (changedEpisodes.size === 0) {
    return { records: [...aligned], changedEpisodes, persistable: true };
  }
  return {
    records: aligned.filter((record) => !changedEpisodes.has(episodeKey(record))),
    changedEpisodes,
    persistable: false,
  };
}

export interface AlignmentFingerprints {
  oursFingerprint: string;
  tmdbFingerprints: TmdbSeasonFingerprints;
}

export function showEpisodeAlignment(
  fingerprints: AlignmentFingerprints,
  coverage: AlignmentCoverage,
): ShowEpisodeAlignment {
  return { ...fingerprints, version: EPISODE_ALIGNMENT_VERSION, ...coverage };
}

function numberedInStep(record: EpisodePairRecord): boolean {
  return record.tmdbSeason === record.seasonNumber && record.tmdbNumber === record.number;
}

export function tmdbEpisodesAfterLastPair(
  records: readonly EpisodePairRecord[],
  localized: EpisodesBySeason,
): Map<number, NormalizedEpisode[]> {
  const last = [...records]
    .sort((a, b) => a.tmdbSeason - b.tmdbSeason || a.tmdbNumber - b.tmdbNumber)
    .at(-1);
  if (!last || !numberedInStep(last)) return new Map<number, NormalizedEpisode[]>();

  const paired = new Set(records.map(({ tmdbEpisodeId }) => tmdbEpisodeId));
  const after = (localized.get(last.tmdbSeason) ?? []).filter(
    ({ tmdbId, number }) => tmdbId !== undefined && !paired.has(tmdbId) && number > last.tmdbNumber,
  );
  return new Map(after.length > 0 ? [[last.tmdbSeason, after]] : []);
}
