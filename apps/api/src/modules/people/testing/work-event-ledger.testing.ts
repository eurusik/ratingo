import { type PersonWorkEvent } from '../domain/entities/person-work-event';
import { personCreditKeyOf, type PersonCreditKey } from '../domain/utils/person-credit-key';

export interface LedgerEvent extends PersonWorkEvent {
  notifiedAt: Date | null;
}

function eventKeyOf(event: PersonWorkEvent): string {
  return [event.personId, personCreditKeyOf(event), event.kind, event.dedupeKey].join('|');
}

export class InMemoryWorkEventLedger {
  readonly events: LedgerEvent[] = [];

  insert(events: readonly PersonWorkEvent[]): number {
    const known = new Set(this.events.map(eventKeyOf));
    let written = 0;
    for (const event of events) {
      if (!known.has(eventKeyOf(event))) {
        known.add(eventKeyOf(event));
        this.events.push({ ...event, notifiedAt: null });
        written += 1;
      }
    }
    return written;
  }

  hasEvent(personId: string, title: PersonCreditKey, kind: string): boolean {
    const key = personCreditKeyOf(title);
    return this.events.some(
      (event) =>
        event.personId === personId && personCreditKeyOf(event) === key && event.kind === kind,
    );
  }

  markAllNotified(at: Date): void {
    for (const event of this.events) {
      event.notifiedAt = at;
    }
  }
}
