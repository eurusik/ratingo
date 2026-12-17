import { Injectable } from '@nestjs/common';

import { type Counter, metrics } from '@opentelemetry/api';

import {
  PERSON_DOC_BACKFILL_OUTCOME,
  PERSON_DOC_SHADOW_OUTCOME,
  PERSON_DOC_SHADOW_SURFACE,
  PERSON_DOCUMENT_WRITE_OUTCOME,
  type PersonDocBackfillOutcome,
  type PersonDocShadowOutcome,
  type PersonDocShadowSurface,
  type PersonDocumentWriteOutcome,
} from '@/modules/people/domain/constants/person-document.constants';
import { type IPersonDocumentMetrics } from '@/modules/people/domain/ports/person-document-metrics.port';
import {
  METER_NAME,
  PEOPLE_DOC_BACKFILL_METRIC,
  PEOPLE_DOC_SHADOW_METRIC,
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

  private readonly shadow: Counter = metrics
    .getMeter(METER_NAME)
    .createCounter(PEOPLE_DOC_SHADOW_METRIC, {
      description:
        'Sampled person reads answered from rows and compared with the document path, by surface (page, credits, progress) and outcome: match, mismatch, doc_missing or failed',
    });

  constructor() {
    for (const outcome of Object.values(PERSON_DOCUMENT_WRITE_OUTCOME)) {
      this.writes.add(0, { outcome });
    }
    for (const outcome of Object.values(PERSON_DOC_BACKFILL_OUTCOME)) {
      this.backfill.add(0, { outcome });
    }
    for (const surface of Object.values(PERSON_DOC_SHADOW_SURFACE)) {
      for (const outcome of Object.values(PERSON_DOC_SHADOW_OUTCOME)) {
        this.shadow.add(0, { surface, outcome });
      }
    }
  }

  recordWrite(outcome: PersonDocumentWriteOutcome): void {
    this.writes.add(1, { outcome });
  }

  recordBackfill(outcome: PersonDocBackfillOutcome, documents: number): void {
    this.backfill.add(documents, { outcome });
  }

  recordShadow(surface: PersonDocShadowSurface, outcome: PersonDocShadowOutcome): void {
    this.shadow.add(1, { surface, outcome });
  }
}
