import { MediaType } from '@/common/enums/media-type.enum';
import { type TitleStill } from '@/modules/shared/contracts';

import { ENTITY_DOC_KIND } from '../constants/entity-doc.constants';
import { type EntityDocKey } from '../entities/entity-doc';

export const TITLE_STILLS_SCHEMA_VERSION = 1;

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

export function readStillsDocument(schemaVersion: number, body: unknown): TitleStill[] | null {
  if (schemaVersion !== TITLE_STILLS_SCHEMA_VERSION || !Array.isArray(body)) return null;
  return body.every(isTitleStill) ? body : null;
}

function isTitleStill(value: unknown): value is TitleStill {
  if (typeof value !== 'object' || value === null) return false;
  const { path, width, height } = value as Partial<TitleStill>;
  return typeof path === 'string' && typeof width === 'number' && typeof height === 'number';
}
