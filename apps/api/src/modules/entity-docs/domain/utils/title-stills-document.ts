import { MediaType } from '@/common/enums/media-type.enum';
import { type CheckedStill, type StillEpisode, type TitleStill } from '@/modules/shared/contracts';

import { ENTITY_DOC_KIND } from '../constants/entity-doc.constants';
import { type EntityDocKey } from '../entities/entity-doc';

export const TITLE_STILLS_SCHEMA_VERSION = {
  [MediaType.MOVIE]: 3,
  [MediaType.SHOW]: 2,
} as const satisfies Record<MediaType, number>;

export function toTitleStillsKey({
  type,
  tmdbId,
}: {
  type: MediaType;
  tmdbId: number;
}): EntityDocKey {
  const kind =
    type === MediaType.MOVIE ? ENTITY_DOC_KIND.MOVIE_STILLS : ENTITY_DOC_KIND.SHOW_STILLS;
  return { kind, tmdbId };
}

export function readCheckedStills(
  type: MediaType,
  { schemaVersion, body }: { schemaVersion: number; body: unknown },
): CheckedStill[] | null {
  if (schemaVersion !== TITLE_STILLS_SCHEMA_VERSION[type] || !Array.isArray(body)) return null;
  return body.every(isCheckedStill) ? body : null;
}

export function withoutExcluded(stills: readonly CheckedStill[]): TitleStill[] {
  return stills.filter(({ excluded }) => !excluded);
}

function isCheckedStill(value: unknown): value is CheckedStill {
  if (typeof value !== 'object' || value === null) return false;
  const { path, width, height, episode, excluded } = value as Record<keyof CheckedStill, unknown>;
  return (
    typeof path === 'string' &&
    isSize(width) &&
    isSize(height) &&
    isStillEpisode(episode) &&
    (excluded === undefined || excluded === true)
  );
}

function isSize(value: unknown): value is number | null {
  return value === null || typeof value === 'number';
}

function isStillEpisode(value: unknown): value is StillEpisode | null {
  if (value === null) return true;
  if (typeof value !== 'object') return false;
  const { seasonNumber, number } = value as Partial<StillEpisode>;
  return typeof seasonNumber === 'number' && typeof number === 'number';
}
