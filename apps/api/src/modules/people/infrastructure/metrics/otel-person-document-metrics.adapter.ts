import { Injectable } from '@nestjs/common';

import { type Counter, metrics } from '@opentelemetry/api';

import {
  PERSON_DOC_BACKFILL_OUTCOME,
  PERSON_DOCUMENT_WRITE_OUTCOME,
  type PersonDocBackfillOutcome,
  type PersonDocumentWriteOutcome,
} from '@/modules/people/domain/constants/person-document.constants';
import { type IPersonDocumentMetrics } from '@/modules/people/domain/ports/person-document-metrics.port';
import {
  METER_NAME,
  PEOPLE_DOC_BACKFILL_METRIC,
  PEOPLE_DOC_WRITE_METRIC,
} from '@/telemetry/telemetry.constants';

@Injectable()
export class OtelPersonDocumentMetricsAdapter implements IPersonDocumentMetrics {
  private readonly writes: Counter = metrics
    .getMeter(METER_NAME)
    .createCounter(PEOPLE_DOC_WRITE_METRIC, {
      description:
        'Person documents written by syncs, by outcome: saved, unchanged (same content), too_large (over the size guard, rows kept instead) or failed',
    });

  private readonly backfill: Counter = metrics
    .getMeter(METER_NAME)
    .createCounter(PEOPLE_DOC_BACKFILL_METRIC, {
      description:
        'Person documents built from stored rows by the one-time backfill, by outcome: written or too_large',
    });

  constructor() {
    for (const outcome of Object.values(PERSON_DOCUMENT_WRITE_OUTCOME)) {
      this.writes.add(0, { outcome });
    }
    for (const outcome of Object.values(PERSON_DOC_BACKFILL_OUTCOME)) {
      this.backfill.add(0, { outcome });
    }
  }

  recordWrite(outcome: PersonDocumentWriteOutcome): void {
    this.writes.add(1, { outcome });
  }

  recordBackfill(outcome: PersonDocBackfillOutcome, documents: number): void {
    this.backfill.add(documents, { outcome });
  }
}
