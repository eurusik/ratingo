import { type StillEpisode, type TitleStill } from '@/modules/shared/contracts';
import { episodeAiredFrom } from '@/modules/shared/episode-airing';

import { SPECIALS_SEASON_NUMBER } from './constants/episode-details.constants';
import { MAX_SHOW_STILLS } from './constants/title-stills.constants';
import { type EpisodePairRecord } from './models/episode-alignment.model';
import { type EpisodesBySeason } from './models/episode-sources.model';
import { type NormalizedEpisode } from './models/normalized-media.model';

interface ShowStillsSource {
  seasons: EpisodesBySeason;
  pairs: readonly EpisodePairRecord[];
  now: Date;
}

function hasAired({ airDate, airDateDayOnly }: NormalizedEpisode, now: Date): boolean {
  const airedFrom = episodeAiredFrom({
    airDate: airDate ?? null,
    airDateDayOnly: airDateDayOnly ?? null,
  });
  return airedFrom !== null && airedFrom <= now;
}

function ourEpisodesByTmdbId(pairs: readonly EpisodePairRecord[]): Map<number, StillEpisode> {
  const ours = new Map<number, StillEpisode>();
  for (const { tmdbEpisodeId, seasonNumber, number } of pairs) {
    if (!ours.has(tmdbEpisodeId)) ours.set(tmdbEpisodeId, { seasonNumber, number });
  }
  return ours;
}

function spreadEvenly<T>(items: readonly T[], limit: number): T[] {
  if (items.length <= limit) return [...items];
  return Array.from(
    { length: limit },
    (_, index) => items[Math.floor((index * items.length) / limit)],
  );
}

export function toShowStills({ seasons, pairs, now }: ShowStillsSource): TitleStill[] {
  const ours = ourEpisodesByTmdbId(pairs);
  const byPath = new Map<string, TitleStill>();
  const regularSeasons = [...seasons]
    .filter(([seasonNumber]) => seasonNumber > SPECIALS_SEASON_NUMBER)
    .sort(([a], [b]) => a - b);

  for (const [seasonNumber, episodes] of regularSeasons) {
    let isNumberedAsOurs = pairs.length === 0;
    for (const episode of [...episodes].sort((a, b) => a.number - b.number)) {
      const { stillPath: path, tmdbId, number } = episode;
      const paired = tmdbId === undefined ? undefined : ours.get(tmdbId);
      if (paired) {
        isNumberedAsOurs = paired.seasonNumber === seasonNumber && paired.number === number;
      }
      if (!path || byPath.has(path) || !hasAired(episode, now)) continue;
      const unpaired = isNumberedAsOurs ? { seasonNumber, number } : null;
      byPath.set(path, { path, width: null, height: null, episode: paired ?? unpaired });
    }
  }
  return spreadEvenly([...byPath.values()], MAX_SHOW_STILLS);
}
