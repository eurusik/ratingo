import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigType } from '@nestjs/config';

import peopleDocsConfig from '@/config/people-docs.config';
import {
  PEOPLE_DOCS_READ_MODE,
  PERSON_DOC_BACKFILL_BATCH_SIZE,
  PERSON_DOC_BACKFILL_OUTCOME,
  PERSON_DOC_BACKFILL_PROGRESS_EVERY_BATCHES,
} from '@/modules/people/domain/constants/person-document.constants';
import {
  type PersonDocBackfillResult,
  type PersonDocumentSource,
  type PersonDocumentToSave,
} from '@/modules/people/domain/entities/person-document';
import {
  personDocumentOf,
  personDocumentProfileOf,
} from '@/modules/people/domain/policies/person-document.policy';
import {
  type IPersonDocumentMetrics,
  PERSON_DOCUMENT_METRICS_PORT,
} from '@/modules/people/domain/ports/person-document-metrics.port';
import {
  type IPersonCreditRepository,
  PERSON_CREDIT_REPOSITORY,
} from '@/modules/people/domain/repositories/person-credit.repository.interface';
import {
  type IPersonDocumentRepository,
  PERSON_DOCUMENT_REPOSITORY,
} from '@/modules/people/domain/repositories/person-document.repository.interface';

export interface PersonDocBackfillCursor {
  afterPersonId: string | null;
  saveCursor(afterPersonId: string): Promise<void>;
}

@Injectable()
export class PersonDocumentBackfillService {
  private readonly logger = new Logger(PersonDocumentBackfillService.name);

  constructor(
    @Inject(PERSON_CREDIT_REPOSITORY)
    private readonly credits: IPersonCreditRepository,
    @Inject(PERSON_DOCUMENT_REPOSITORY)
    private readonly documents: IPersonDocumentRepository,
    @Inject(PERSON_DOCUMENT_METRICS_PORT)
    private readonly metrics: IPersonDocumentMetrics,
    @Inject(peopleDocsConfig.KEY)
    private readonly docsConfig: ConfigType<typeof peopleDocsConfig>,
  ) {}

  async backfill(cursor: PersonDocBackfillCursor): Promise<PersonDocBackfillResult> {
    const result: PersonDocBackfillResult = { people: 0, written: 0, tooLarge: 0 };
    if (this.docsConfig.readMode === PEOPLE_DOCS_READ_MODE.ON) {
      this.logger.log({ message: 'people.doc_backfill.skipped_while_reading_documents' });
      return result;
    }
    let { afterPersonId } = cursor;
    let batches = 0;
    let batch: PersonDocumentSource[];
    do {
      batch = await this.credits.findDocumentSources(afterPersonId, PERSON_DOC_BACKFILL_BATCH_SIZE);
      const lastPersonId = batch.at(-1)?.person.id;
      if (lastPersonId === undefined) {
        break;
      }
      const saved = await this.documents.saveMissing(batch.map(documentToSaveOf));
      this.count(result, batch.length, saved.saved, saved.tooLarge);
      afterPersonId = lastPersonId;
      await cursor.saveCursor(lastPersonId);
      batches += 1;
      if (batches % PERSON_DOC_BACKFILL_PROGRESS_EVERY_BATCHES === 0) {
        this.logger.log({ message: 'people.doc_backfill.progress', ...result, afterPersonId });
      }
    } while (batch.length === PERSON_DOC_BACKFILL_BATCH_SIZE);
    this.logger.log({ message: 'people.doc_backfill.finished', ...result });
    return result;
  }

  private count(
    result: PersonDocBackfillResult,
    people: number,
    written: number,
    tooLarge: readonly number[],
  ): void {
    result.people += people;
    result.written += written;
    result.tooLarge += tooLarge.length;
    this.metrics.recordBackfill(PERSON_DOC_BACKFILL_OUTCOME.WRITTEN, written);
    if (tooLarge.length > 0) {
      this.metrics.recordBackfill(PERSON_DOC_BACKFILL_OUTCOME.TOO_LARGE, tooLarge.length);
      this.logger.warn({ message: 'people.doc_backfill.too_large', tmdbIds: tooLarge });
    }
  }
}

function documentToSaveOf({
  person,
  credits,
  creditsSyncedAt,
}: PersonDocumentSource): PersonDocumentToSave {
  return {
    tmdbId: person.tmdbId,
    document: personDocumentOf(personDocumentProfileOf(person), credits),
    fetchedAt: creditsSyncedAt,
  };
}
