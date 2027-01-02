import { FixEntityKind, FixField, type FixFieldType } from '../constants/fix.constants';
import type { EpisodeAnchor } from '../entities/episode-anchor.entity';
import type { FixPlace } from '../entities/fix-place.entity';
import { FixValueProblem, InvalidFixValueError } from '../errors/fix.errors';

import { FIX_FIELDS, isStillField, isTrailerField } from './fix-field.registry';
import type { PublicationTarget } from './publication.policy';

export function listFieldsOf({ address }: Pick<FixPlace, 'address'>): FixFieldType[] {
  const entityKind = address === null ? FixEntityKind.MEDIA : FixEntityKind.EPISODE;
  return Object.values(FixField).filter(
    (field) =>
      FIX_FIELDS[field].entityKind === entityKind && !isTrailerField(field) && !isStillField(field),
  );
}

export function toFixTarget(
  { mediaItemId, address }: FixPlace,
  field: FixFieldType,
  { id, anchor }: { id: string; anchor: EpisodeAnchor | null },
): PublicationTarget {
  const isEpisodeField = field === FixField.EPISODE_TITLE || field === FixField.EPISODE_OVERVIEW;
  if (isEpisodeField && address !== null && anchor !== null) {
    return { id, mediaItemId, entityKind: FixEntityKind.EPISODE, field, address, anchor };
  }
  if (!isEpisodeField && !isTrailerField(field) && !isStillField(field) && address === null) {
    return { id, mediaItemId, entityKind: FixEntityKind.MEDIA, field, address, anchor: null };
  }
  throw new InvalidFixValueError(field, FixValueProblem.WRONG_PLACE);
}
