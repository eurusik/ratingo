import { addUtcDays, startOfUtcDay } from '@/common/utils/date.util';
import { PERSON_WORK_NOTIFY_WINDOW_DAYS } from '@/modules/shared/contracts';

import { CATALOG_PRESENCE } from '../constants/catalog-presence';
import { WORK_EVENT_KIND } from '../constants/work-event-kind';
import {
  ANNOUNCED_EVENT_DEDUPE_KEY,
  UNKNOWN_TITLE_ASSUMED_STATUS,
} from '../constants/work-event.constants';
import { type PersonCredit } from '../entities/person-credit';
import {
  type ImportableCredit,
  type NotifiableTitle,
  type PersonWorkEvent,
  type TitleCatalogFacts,
  type WorkEventAuthor,
} from '../entities/person-work-event';
import {
  comparePersonCreditKeys,
  personCreditKeyOf,
  type PersonCreditKey,
} from '../utils/person-credit-key';

import { isNewWork, newWorkReleaseDate, type NewWorkInput } from './new-work.policy';

const UNKNOWN_POPULARITY = -1;

const ISO_CALENDAR_DATE_LENGTH = 10;

export interface AnnouncedEventsInput {
  person: WorkEventAuthor;
  credits: readonly PersonCredit[];
  catalog: TitleCatalogFacts;
  now: Date;
  occurredAt: Date;
}

export function announcedEventsOf({
  person,
  credits,
  catalog,
  now,
  occurredAt,
}: AnnouncedEventsInput): PersonWorkEvent[] {
  return credits.flatMap((credit) => {
    const key = personCreditKeyOf(credit);
    const input: NewWorkInput = {
      credit,
      isAdult: person.isAdult,
      catalogStatus: catalog.statuses.get(key) ?? null,
      nextAiring: catalog.nextAirings.get(key) ?? null,
      now,
    };
    return isNewWork(input) ? [announcedEventOf(person.id, credit, input, occurredAt)] : [];
  });
}

export function isTitleImportCandidate(credit: PersonCredit, isAdult: boolean, now: Date): boolean {
  return isNewWork({
    credit,
    isAdult,
    catalogStatus: credit.releaseDate === null ? UNKNOWN_TITLE_ASSUMED_STATUS : null,
    nextAiring: startOfUtcDay(now).toISOString().slice(0, ISO_CALENDAR_DATE_LENGTH),
    now,
  });
}

export function notifyWindowStart(now: Date): Date {
  return addUtcDays(now, -PERSON_WORK_NOTIFY_WINDOW_DAYS);
}

export function pickTitleImports(
  eventTitles: readonly NotifiableTitle[],
  openCredits: readonly ImportableCredit[],
  limit: number,
): PersonCreditKey[] {
  const newestEventTitles = eventTitles
    .filter(isOutsideCatalog)
    .sort(
      (a, b) =>
        b.lastOccurredAt.getTime() - a.lastOccurredAt.getTime() || comparePersonCreditKeys(a, b),
    );
  const newestCredits = openCredits
    .filter(isOutsideCatalog)
    .sort(
      (a, b) =>
        b.firstSeenAt.getTime() - a.firstSeenAt.getTime() ||
        (b.credit.popularity ?? UNKNOWN_POPULARITY) - (a.credit.popularity ?? UNKNOWN_POPULARITY) ||
        comparePersonCreditKeys(a.credit, b.credit),
    )
    .map(({ credit }) => credit);
  const picked = new Map<string, PersonCreditKey>();
  for (const { mediaType, titleTmdbId } of [...newestEventTitles, ...newestCredits]) {
    if (picked.size >= limit) {
      break;
    }
    picked.set(personCreditKeyOf({ mediaType, titleTmdbId }), { mediaType, titleTmdbId });
  }
  return [...picked.values()];
}

function isOutsideCatalog({ catalogPresence }: Pick<ImportableCredit, 'catalogPresence'>): boolean {
  return catalogPresence === CATALOG_PRESENCE.ABSENT;
}

function announcedEventOf(
  personId: string,
  credit: PersonCredit,
  decision: NewWorkInput,
  occurredAt: Date,
): PersonWorkEvent {
  return {
    personId,
    mediaType: credit.mediaType,
    titleTmdbId: credit.titleTmdbId,
    kind: WORK_EVENT_KIND.ANNOUNCED,
    dedupeKey: ANNOUNCED_EVENT_DEDUPE_KEY,
    creditGroups: credit.creditGroups,
    jobs: credit.jobs,
    character: credit.character,
    title: credit.title,
    posterPath: credit.posterPath,
    releaseDate: newWorkReleaseDate(decision),
    titleStatus: decision.catalogStatus,
    occurredAt,
  };
}
