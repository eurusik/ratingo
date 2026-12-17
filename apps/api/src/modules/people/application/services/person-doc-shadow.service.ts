import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigType } from '@nestjs/config';

import { errorMessage } from '@/common/utils/error.utils';
import peopleDocsConfig from '@/config/people-docs.config';
import {
  PEOPLE_DOCS_READ_MODE,
  PERSON_DOC_SHADOW_MAX_RUNNING,
  PERSON_DOC_SHADOW_OUTCOME,
  type PersonDocShadowSurface,
} from '@/modules/people/domain/constants/person-document.constants';
import { firstShadowMismatch } from '@/modules/people/domain/policies/person-shadow.policy';
import {
  type IPersonDocumentMetrics,
  PERSON_DOCUMENT_METRICS_PORT,
} from '@/modules/people/domain/ports/person-document-metrics.port';

export const PERSON_DOC_SHADOW_RANDOM = Symbol('PERSON_DOC_SHADOW_RANDOM');

export type ShadowComparison = Readonly<Record<string, unknown>>;

export interface ShadowRun {
  surface: PersonDocShadowSurface;
  tmdbId: number;
  fromRows: ShadowComparison;
  fromDocument: () => Promise<ShadowComparison | null>;
}

@Injectable()
export class PersonDocShadowService {
  private readonly logger = new Logger(PersonDocShadowService.name);

  private running = 0;

  constructor(
    @Inject(peopleDocsConfig.KEY)
    private readonly config: ConfigType<typeof peopleDocsConfig>,
    @Inject(PERSON_DOCUMENT_METRICS_PORT)
    private readonly metrics: IPersonDocumentMetrics,
    @Inject(PERSON_DOC_SHADOW_RANDOM)
    private readonly random: () => number,
  ) {}

  compareInBackground(run: ShadowRun): void {
    if (!this.isSampled() || this.running >= PERSON_DOC_SHADOW_MAX_RUNNING) {
      return;
    }
    this.running += 1;
    void this.compare(run)
      .catch(() => undefined)
      .finally(() => {
        this.running -= 1;
      });
  }

  private isSampled(): boolean {
    return (
      this.config.readMode === PEOPLE_DOCS_READ_MODE.SHADOW &&
      this.random() < this.config.shadowSample
    );
  }

  private async compare({ surface, tmdbId, fromRows, fromDocument }: ShadowRun): Promise<void> {
    try {
      const document = await fromDocument();
      if (document === null) {
        this.metrics.recordShadow(surface, PERSON_DOC_SHADOW_OUTCOME.DOC_MISSING);
        return;
      }
      const mismatch = firstShadowMismatch(fromRows, document);
      if (mismatch === null) {
        this.metrics.recordShadow(surface, PERSON_DOC_SHADOW_OUTCOME.MATCH);
        return;
      }
      this.metrics.recordShadow(surface, PERSON_DOC_SHADOW_OUTCOME.MISMATCH);
      this.logger.warn({
        message: 'people.doc.shadow_mismatch',
        surface,
        tmdbId,
        field: mismatch.field,
        path: mismatch.path,
      });
    } catch (error) {
      this.metrics.recordShadow(surface, PERSON_DOC_SHADOW_OUTCOME.FAILED);
      this.logger.warn({
        message: 'people.doc.shadow_failed',
        surface,
        tmdbId,
        reason: errorMessage(error),
      });
    }
  }
}
