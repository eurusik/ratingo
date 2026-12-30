import { isKnownField, textKindOf, textNameOf } from '@/features/fix-text';
import type { Revision } from '@/shared/api';
import { interpolate, type Dictionary } from '@/shared/i18n';

type ModerationDictionary = Dictionary['moderation'];
type SiteOrigin = keyof ModerationDictionary['changes']['site'];

function siteOriginOf({ origin }: Revision): SiteOrigin | null {
  return origin === 'relocate' || origin === 'detach' || origin === 'reattach' ? origin : null;
}

export function revisionPlace(
  { title, seasonNumber, episodeNumber }: Revision,
  { changes }: ModerationDictionary,
): string {
  if (seasonNumber === null || episodeNumber === null) return title.title;
  return interpolate(changes.episodePlace, {
    title: title.title,
    season: seasonNumber,
    episode: episodeNumber,
  });
}

export function revisionSummary(revision: Revision, { changes }: ModerationDictionary): string {
  const { field, origin, textBefore, textAfter, isAfterOurs } = revision;
  if (!isKnownField(field)) return changes.unknown;
  const siteOrigin = siteOriginOf(revision);
  if (siteOrigin) return changes.site[siteOrigin][textKindOf(field)];
  const name = textNameOf(field);
  if (!textAfter) return changes.removed[name];
  if (origin === 'revert') return interpolate(changes.restored[name], { after: textAfter });
  if (!isAfterOurs) return changes.cleared[name];
  if (!textBefore) return interpolate(changes.added[name], { after: textAfter });
  return interpolate(changes.changed[name], { before: textBefore, after: textAfter });
}

export function revisionAuthor(revision: Revision, { changes }: ModerationDictionary): string {
  if (revision.actor) return revision.actor.username;
  return siteOriginOf(revision) ? changes.bySite : changes.unknownAuthor;
}
