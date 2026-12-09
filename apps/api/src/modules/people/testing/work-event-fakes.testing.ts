import { type IClockPort } from '@/modules/shared/clock';

import { PersonWorkEventService } from '../application/services/person-work-event.service';
import { WORK_EVENT_KIND } from '../domain/constants/work-event-kind';
import { type PersonCredit } from '../domain/entities/person-credit';
import { type PersonWorkEvent } from '../domain/entities/person-work-event';
import { type CatalogStatuses } from '../domain/entities/person-work-event';
import { type IPersonWorkNotifierPort } from '../domain/ports/person-work-notifier.port';
import { type ITitleImportPort } from '../domain/ports/title-import.port';
import {
  type IPersonWorkEventRepository,
  type NotifiableTitle,
  type OpenTitleCredit,
} from '../domain/repositories/person-work-event.repository.interface';
import { personCreditKeyOf, type PersonCreditKey } from '../domain/utils/person-credit-key';

import {
  type InMemoryPersonCreditRepository,
  type InMemoryPersonRepository,
} from './people-fakes.testing';
import { type InMemoryWorkEventLedger, type LedgerEvent } from './work-event-ledger.testing';

interface FollowRecord {
  personId: string;
  createdAt: Date;
}

export class InMemoryPersonWorkEventRepository implements IPersonWorkEventRepository {
  readonly catalog = new Map<string, string | null>();

  readonly follows: FollowRecord[] = [];

  constructor(
    private readonly people: InMemoryPersonRepository,
    private readonly credits: InMemoryPersonCreditRepository,
    private readonly ledger: InMemoryWorkEventLedger,
  ) {}

  addCatalogTitle(title: PersonCreditKey, status: string | null): void {
    this.catalog.set(personCreditKeyOf(title), status);
  }

  follow(personId: string, createdAt: Date): void {
    this.follows.push({ personId, createdAt });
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
        })),
    );
    return Promise.resolve(open);
  }

  findFollowedOpenCreditsOutsideCatalog(personId: string): Promise<PersonCredit[]> {
    if (!this.follows.some((follow) => follow.personId === personId)) {
      return Promise.resolve([]);
    }
    return Promise.resolve(
      (this.credits.credits.get(personId) ?? []).filter(
        (credit) => this.isOpen(personId, credit) && !this.catalog.has(personCreditKeyOf(credit)),
      ),
    );
  }

  findNotifiableTitles(personId: string): Promise<NotifiableTitle[]> {
    const titles = new Map<string, NotifiableTitle>();
    for (const event of this.notifiable().filter((item) => item.personId === personId)) {
      const key = personCreditKeyOf(event);
      titles.set(key, {
        mediaType: event.mediaType,
        titleTmdbId: event.titleTmdbId,
        inCatalog: this.catalog.has(key),
      });
    }
    return Promise.resolve([...titles.values()]);
  }

  hasNotifiableEvents(title: PersonCreditKey): Promise<boolean> {
    const key = personCreditKeyOf(title);
    return Promise.resolve(this.notifiable().some((event) => personCreditKeyOf(event) === key));
  }

  private isOpen(personId: string, credit: PersonCredit): boolean {
    return !credit.isBaseline && !this.ledger.hasEvent(personId, credit, WORK_EVENT_KIND.ANNOUNCED);
  }

  private notifiable(): LedgerEvent[] {
    return this.ledger.events.filter(
      (event) =>
        event.notifiedAt === null &&
        this.follows.some(
          (follow) => follow.personId === event.personId && follow.createdAt < event.occurredAt,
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
