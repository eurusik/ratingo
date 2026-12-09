import { type IClockPort } from '@/modules/shared/clock';

import { PersonWorkEventService } from '../application/services/person-work-event.service';
import { CATALOG_PRESENCE, type CatalogPresence } from '../domain/constants/catalog-presence';
import { type CreditGroup } from '../domain/constants/credit-group';
import { WORK_EVENT_KIND } from '../domain/constants/work-event-kind';
import { type PersonCredit } from '../domain/entities/person-credit';
import {
  type CatalogStatuses,
  type ImportableCredit,
  type NextAirings,
  type NotifiableTitle,
  type PersonWorkEvent,
} from '../domain/entities/person-work-event';
import { type IPersonWorkNotifierPort } from '../domain/ports/person-work-notifier.port';
import { type ITitleImportPort } from '../domain/ports/title-import.port';
import {
  type IPersonWorkEventRepository,
  type OpenTitleCredit,
} from '../domain/repositories/person-work-event.repository.interface';
import { personCreditKeyOf, type PersonCreditKey } from '../domain/utils/person-credit-key';

import {
  type InMemoryPersonCreditRepository,
  type InMemoryPersonRepository,
} from './people-fakes.testing';
import { type InMemoryWorkEventLedger, type LedgerEvent } from './work-event-ledger.testing';

const ISO_CALENDAR_DATE_LENGTH = 10;

interface FollowRecord {
  personId: string;
  createdAt: Date;
  notifyGroups: readonly CreditGroup[] | null;
}

function wantsGroups(follow: FollowRecord, creditGroups: readonly CreditGroup[]): boolean {
  return (
    follow.notifyGroups === null ||
    follow.notifyGroups.some((group) => creditGroups.includes(group))
  );
}

export class InMemoryPersonWorkEventRepository implements IPersonWorkEventRepository {
  readonly catalog = new Map<string, string | null>();

  readonly unavailableTitles = new Set<string>();

  readonly nextAirings = new Map<string, Date>();

  readonly follows: FollowRecord[] = [];

  constructor(
    private readonly people: InMemoryPersonRepository,
    private readonly credits: InMemoryPersonCreditRepository,
    private readonly ledger: InMemoryWorkEventLedger,
  ) {}

  addCatalogTitle(title: PersonCreditKey, status: string | null): void {
    this.catalog.set(personCreditKeyOf(title), status);
  }

  addUnavailableTitle(title: PersonCreditKey): void {
    this.unavailableTitles.add(personCreditKeyOf(title));
  }

  setNextAiring(title: PersonCreditKey, airsAt: Date): void {
    this.nextAirings.set(personCreditKeyOf(title), airsAt);
  }

  follow(
    personId: string,
    createdAt: Date,
    notifyGroups: readonly CreditGroup[] | null = null,
  ): void {
    this.follows.push({ personId, createdAt, notifyGroups });
  }

  findCatalogStatuses(titles: readonly PersonCreditKey[]): Promise<CatalogStatuses> {
    const statuses = new Map<string, string | null>();
    for (const title of titles) {
      const key = personCreditKeyOf(title);
      if (this.catalog.has(key)) {
        statuses.set(key, this.catalog.get(key) ?? null);
      }
    }
    return Promise.resolve(statuses);
  }

  findNextAirings(titles: readonly PersonCreditKey[], after: Date): Promise<NextAirings> {
    const airings = new Map<string, string>();
    for (const title of titles) {
      const key = personCreditKeyOf(title);
      const airsAt = this.nextAirings.get(key);
      if (this.catalog.has(key) && airsAt !== undefined && airsAt > after) {
        airings.set(key, airsAt.toISOString().slice(0, ISO_CALENDAR_DATE_LENGTH));
      }
    }
    return Promise.resolve(airings);
  }

  insertEvents(events: readonly PersonWorkEvent[]): Promise<number> {
    return Promise.resolve(this.ledger.insert(events));
  }

  findOpenCreditsOfTitle(title: PersonCreditKey): Promise<OpenTitleCredit[]> {
    const key = personCreditKeyOf(title);
    const open = [...this.credits.credits].flatMap(([personId, credits]) =>
      credits
        .filter((credit) => personCreditKeyOf(credit) === key && this.isOpen(personId, credit))
        .map((credit) => ({
          person: { id: personId, isAdult: this.people.byId(personId).isAdult },
          credit,
          firstSeenAt: this.credits.firstSeenAt(personId, credit),
        })),
    );
    return Promise.resolve(open);
  }

  findFollowedOpenCreditsNotReady(
    personId: string,
    firstSeenSince: Date,
  ): Promise<ImportableCredit[]> {
    const follows = this.follows.filter((follow) => follow.personId === personId);
    return Promise.resolve(
      (this.credits.credits.get(personId) ?? [])
        .filter((credit) => follows.some((follow) => wantsGroups(follow, credit.creditGroups)))
        .map((credit) => ({
          credit,
          firstSeenAt: this.credits.firstSeenAt(personId, credit),
          catalogPresence: this.presenceOf(credit),
        }))
        .filter(
          ({ credit, firstSeenAt, catalogPresence }) =>
            this.isOpen(personId, credit) &&
            firstSeenAt >= firstSeenSince &&
            catalogPresence !== CATALOG_PRESENCE.READY,
        ),
    );
  }

  findNotifiableTitles(personId: string, occurredSince: Date): Promise<NotifiableTitle[]> {
    const titles = new Map<string, NotifiableTitle>();
    for (const event of this.notifiable(occurredSince)) {
      if (event.personId !== personId) {
        continue;
      }
      const key = personCreditKeyOf(event);
      const known = titles.get(key);
      titles.set(key, {
        mediaType: event.mediaType,
        titleTmdbId: event.titleTmdbId,
        catalogPresence: this.presenceOf(event),
        lastOccurredAt:
          known !== undefined && known.lastOccurredAt > event.occurredAt
            ? known.lastOccurredAt
            : event.occurredAt,
      });
    }
    return Promise.resolve([...titles.values()]);
  }

  hasNotifiableEvents(title: PersonCreditKey, occurredSince: Date): Promise<boolean> {
    const key = personCreditKeyOf(title);
    return Promise.resolve(
      this.notifiable(occurredSince).some((event) => personCreditKeyOf(event) === key),
    );
  }

  private presenceOf(title: PersonCreditKey): CatalogPresence {
    const key = personCreditKeyOf(title);
    if (this.unavailableTitles.has(key)) {
      return CATALOG_PRESENCE.UNAVAILABLE;
    }
    return this.catalog.has(key) ? CATALOG_PRESENCE.READY : CATALOG_PRESENCE.ABSENT;
  }

  private isOpen(personId: string, credit: PersonCredit): boolean {
    return !credit.isBaseline && !this.ledger.hasEvent(personId, credit, WORK_EVENT_KIND.ANNOUNCED);
  }

  private notifiable(occurredSince: Date): LedgerEvent[] {
    return this.ledger.events.filter(
      (event) =>
        event.notifiedAt === null &&
        event.occurredAt >= occurredSince &&
        this.follows.some(
          (follow) =>
            follow.personId === event.personId &&
            follow.createdAt < event.occurredAt &&
            wantsGroups(follow, event.creditGroups),
        ),
    );
  }
}

export class RecordingPersonWorkNotifier implements IPersonWorkNotifierPort {
  readonly requests: PersonCreditKey[] = [];

  requestNotification(title: PersonCreditKey): Promise<void> {
    this.requests.push({ mediaType: title.mediaType, titleTmdbId: title.titleTmdbId });
    return Promise.resolve();
  }
}

export class RecordingTitleImports implements ITitleImportPort {
  readonly requests: PersonCreditKey[][] = [];

  requestImports(titles: readonly PersonCreditKey[]): Promise<void> {
    this.requests.push([...titles]);
    return Promise.resolve();
  }

  all(): PersonCreditKey[] {
    return this.requests.flat();
  }
}

export interface WorkEventHarness {
  repository: InMemoryPersonWorkEventRepository;
  notifier: RecordingPersonWorkNotifier;
  imports: RecordingTitleImports;
  service: PersonWorkEventService;
}

export function workEventHarnessOf(
  people: InMemoryPersonRepository,
  credits: InMemoryPersonCreditRepository,
  clock: IClockPort,
): WorkEventHarness {
  const repository = new InMemoryPersonWorkEventRepository(people, credits, credits.ledger);
  const notifier = new RecordingPersonWorkNotifier();
  const imports = new RecordingTitleImports();
  const service = new PersonWorkEventService(repository, imports, notifier, clock);
  return { repository, notifier, imports, service };
}
