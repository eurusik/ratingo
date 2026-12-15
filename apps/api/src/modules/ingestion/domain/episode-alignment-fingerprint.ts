import { EPISODE_ALIGNMENT_VERSION } from './constants/episode-alignment.constants';
import { SPECIALS_SEASON_NUMBER } from './constants/episode-details.constants';
import {
  type ShowEpisodeAlignment,
  type TmdbSeasonFingerprints,
} from './models/episode-alignment.model';
import { type EpisodesBySeason } from './models/episode-sources.model';

const FNV_OFFSET_BASIS = 0x811c9dc5;
const FNV_PRIME = 0x01000193;
const SECOND_HASH_SEED = 0x9e3779b9;
const HEX_RADIX = 16;
const HASH_HEX_LENGTH = 8;
const DAY_ID_LENGTH = 10;

interface FingerprintedEpisode {
  season: number;
  number: number;
  airDate?: Date | null;
}

function fnv1a(text: string, seed: number): string {
  let hash = seed;
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, FNV_PRIME);
  }
  return (hash >>> 0).toString(HEX_RADIX).padStart(HASH_HEX_LENGTH, '0');
}

function hashOf(text: string): string {
  return fnv1a(text, FNV_OFFSET_BASIS) + fnv1a(text, SECOND_HASH_SEED);
}

function airDay(airDate: Date | null | undefined): string {
  return airDate ? airDate.toISOString().slice(0, DAY_ID_LENGTH) : '-';
}

export function oursFingerprint(episodes: readonly FingerprintedEpisode[]): string {
  return hashOf(
    episodes
      .filter(({ season }) => season > SPECIALS_SEASON_NUMBER)
      .map(({ season, number, airDate }) => `${season}:${number}:${airDay(airDate)}`)
      .sort()
      .join('|'),
  );
}

export function tmdbSeasonFingerprints(localized: EpisodesBySeason): TmdbSeasonFingerprints {
  const fingerprints: TmdbSeasonFingerprints = {};
  for (const [season, episodes] of localized) {
    if (season <= SPECIALS_SEASON_NUMBER) continue;
    fingerprints[String(season)] = hashOf(
      episodes
        .map(({ tmdbId, number, airDate }) => `${tmdbId ?? '-'}:${number}:${airDay(airDate)}`)
        .join('|'),
    );
  }
  return fingerprints;
}

function sameFingerprints(a: TmdbSeasonFingerprints, b: TmdbSeasonFingerprints): boolean {
  const seasons = Object.keys(a);
  return (
    seasons.length === Object.keys(b).length && seasons.every((season) => a[season] === b[season])
  );
}

export const UNALIGNED_FINGERPRINT = '';

export function isUnalignedMarker(stored: ShowEpisodeAlignment | null): boolean {
  return stored?.oursFingerprint === UNALIGNED_FINGERPRINT;
}

export function isTmdbAlignmentCurrent(
  stored: ShowEpisodeAlignment | null,
  tmdb: TmdbSeasonFingerprints,
): boolean {
  return (
    stored !== null &&
    stored.version === EPISODE_ALIGNMENT_VERSION &&
    sameFingerprints(stored.tmdbFingerprints, tmdb)
  );
}

export function isAlignmentCurrent(
  stored: ShowEpisodeAlignment | null,
  ours: string,
  tmdb: TmdbSeasonFingerprints,
): boolean {
  return isTmdbAlignmentCurrent(stored, tmdb) && stored?.oursFingerprint === ours;
}
