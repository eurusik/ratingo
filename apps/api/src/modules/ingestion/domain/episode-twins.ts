import { pickUkrainianEpisodeTitle, pickUkrainianText } from '@/modules/shared/episode-text';

import { SEGMENT_SEPARATOR } from './constants/episode-alignment.constants';
import { episodeKey } from './episode-key';
import { recordsByEpisode } from './episode-pair-records';
import { type EpisodePairRecord } from './models/episode-alignment.model';
import { type StoredEpisode } from './models/episode-details.model';
import { type EpisodesBySeason } from './models/episode-sources.model';
import { type NormalizedEpisode } from './models/normalized-media.model';

const JOINED_OVERVIEW_SEPARATOR = '\n\n';

function joinedIfAll(texts: readonly (string | null)[], separator: string): string | null {
  return texts.every((text) => text !== null) ? texts.join(separator) : null;
}

function sumIfAll(values: readonly (number | null | undefined)[]): number | null {
  return values.every((value): value is number => typeof value === 'number')
    ? values.reduce((sum, value) => sum + value, 0)
    : null;
}

export function combinedSegments(segments: readonly NormalizedEpisode[]): NormalizedEpisode {
  const [first] = segments;
  return {
    ...first,
    title:
      joinedIfAll(
        segments.map(({ title }) => pickUkrainianEpisodeTitle(title)),
        SEGMENT_SEPARATOR,
      ) ?? '',
    overview: joinedIfAll(
      segments.map(({ overview }) => pickUkrainianText(overview)),
      JOINED_OVERVIEW_SEPARATOR,
    ),
    runtime: sumIfAll(segments.map(({ runtime }) => runtime)),
    stillPath: segments.find(({ stillPath }) => stillPath)?.stillPath ?? null,
  };
}

export function tmdbEpisodesById(localized: EpisodesBySeason): Map<number, NormalizedEpisode> {
  const byId = new Map<number, NormalizedEpisode>();
  for (const episodes of localized.values()) {
    for (const episode of episodes)
      if (episode.tmdbId !== undefined) byId.set(episode.tmdbId, episode);
  }
  return byId;
}

export function twinsByEpisode(
  records: readonly EpisodePairRecord[],
  localized: EpisodesBySeason,
): Map<string, NormalizedEpisode> {
  const byId = tmdbEpisodesById(localized);
  const twins = new Map<string, NormalizedEpisode>();
  for (const [key, parts] of recordsByEpisode(records)) {
    const segments = parts.map(({ tmdbEpisodeId }) => byId.get(tmdbEpisodeId));
    if (!segments.every((segment): segment is NormalizedEpisode => segment !== undefined)) continue;
    twins.set(key, segments.length === 1 ? segments[0] : combinedSegments(segments));
  }
  return twins;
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
