import {
  NOTIFICATION_RELEASE_KIND,
  NOTIFICATION_TRIGGER,
} from '../entities/user-notification.entity';

import { newestOf, PUSH_RELEASE, type PushRelease } from './push-banner';
import type { PushCandidate } from './push-candidate.entity';

const EPISODE_KEY = /^S(\d+)E(\d+)$/i;
const HOME_COUNTRY = 'UA';
const US_COUNTRY = 'US';

interface EpisodeNumbers {
  season: number;
  episode: number;
}

function parseEpisodeKey(episodeKey: string | undefined): EpisodeNumbers | null {
  const match = episodeKey ? EPISODE_KEY.exec(episodeKey) : null;
  return match ? { season: Number(match[1]), episode: Number(match[2]) } : null;
}

function movieRelease({ trigger, payload }: PushCandidate): PushRelease {
  const kind = payload?.releaseKind;
  const country = payload?.releaseCountry;
  const isDigital = kind
    ? kind === NOTIFICATION_RELEASE_KIND.DIGITAL
    : trigger === NOTIFICATION_TRIGGER.ON_STREAMING;
  if (isDigital) {
    return { kind: country === US_COUNTRY ? PUSH_RELEASE.DIGITAL_US : PUSH_RELEASE.DIGITAL };
  }
  if (!kind || country === HOME_COUNTRY) return { kind: PUSH_RELEASE.CINEMA };
  return { kind: country === US_COUNTRY ? PUSH_RELEASE.CINEMA_US : PUSH_RELEASE.CINEMA_WORLD };
}

function premiereRelease(premiere: PushCandidate): PushRelease {
  const last = parseEpisodeKey(premiere.payload?.episodeKey)?.episode ?? 1;
  return last > 1 ? { kind: PUSH_RELEASE.PREMIERE_BATCH, last } : { kind: PUSH_RELEASE.PREMIERE };
}

function episodesOf(candidates: readonly PushCandidate[]): EpisodeNumbers[] {
  return candidates
    .filter(({ trigger }) => trigger === NOTIFICATION_TRIGGER.NEW_EPISODE)
    .map(({ payload }) => parseEpisodeKey(payload?.episodeKey))
    .filter((numbers): numbers is EpisodeNumbers => numbers !== null);
}

function seasonRelease(newSeason: PushCandidate, aired: readonly EpisodeNumbers[]): PushRelease {
  const season = newSeason.payload?.seasonNumber;
  if (season === undefined) return { kind: PUSH_RELEASE.SEASON_UNKNOWN };
  const last = Math.max(
    0,
    ...aired.filter((numbers) => numbers.season === season).map(({ episode }) => episode),
  );
  return last > 1
    ? { kind: PUSH_RELEASE.EPISODES, season, first: 1, last }
    : { kind: PUSH_RELEASE.SEASON, season };
}

function episodeRelease(aired: readonly EpisodeNumbers[]): PushRelease {
  if (aired.length === 0) return { kind: PUSH_RELEASE.EPISODE_UNKNOWN };
  const season = Math.max(...aired.map((numbers) => numbers.season));
  const episodes = aired
    .filter((numbers) => numbers.season === season)
    .map(({ episode }) => episode);
  const first = Math.min(...episodes);
  const last = Math.max(...episodes);
  return first === last
    ? { kind: PUSH_RELEASE.EPISODE, season, episode: last }
    : { kind: PUSH_RELEASE.EPISODES, season, first, last };
}

export function releaseOfTitle(candidates: readonly PushCandidate[]): PushRelease {
  const newestWith = (trigger: PushCandidate['trigger']): PushCandidate | null => {
    const matching = candidates.filter((candidate) => candidate.trigger === trigger);
    return matching.length > 0 ? newestOf(matching) : null;
  };

  const movie =
    newestWith(NOTIFICATION_TRIGGER.ON_STREAMING) ?? newestWith(NOTIFICATION_TRIGGER.RELEASE);
  if (movie) return movieRelease(movie);

  const premiere = newestWith(NOTIFICATION_TRIGGER.PREMIERE);
  if (premiere) return premiereRelease(premiere);

  const aired = episodesOf(candidates);
  const newSeason = newestWith(NOTIFICATION_TRIGGER.NEW_SEASON);
  return newSeason ? seasonRelease(newSeason, aired) : episodeRelease(aired);
}
