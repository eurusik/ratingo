import { Inject, Injectable, Logger } from '@nestjs/common';

import { IngestionStatus } from '@/common/enums/ingestion-status.enum';
import { errorMessage } from '@/common/utils/error.utils';
import {
  RECOVER_STUCK_IMPORTS_BATCH_SIZE,
  RECOVER_STUCK_IMPORTS_MIN_AGE_MS,
} from '@/modules/catalog/domain/constants/stuck-imports.constants';
import {
  IMPORT_JOB_PORT,
  IMPORT_JOB_STATE,
  type IImportJobPort,
} from '@/modules/catalog/domain/ports/import-job.port';
import {
  type IStuckImportsSweep,
  type StuckImportsSweepResult,
} from '@/modules/catalog/domain/ports/stuck-imports-sweep.port';
import {
  type IMediaRepository,
  MEDIA_REPOSITORY,
  type MediaSyncItem,
} from '@/modules/catalog/domain/repositories/media.repository.interface';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';

type Recovery = 'requeued' | 'failed' | 'active';

@Injectable()
export class StuckImportsSweep implements IStuckImportsSweep {
  private readonly logger = new Logger(StuckImportsSweep.name);

  constructor(
    @Inject(MEDIA_REPOSITORY)
    private readonly mediaRepository: IMediaRepository,
    @Inject(IMPORT_JOB_PORT)
    private readonly importJobs: IImportJobPort,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  async execute(): Promise<StuckImportsSweepResult> {
    const untouchedSince = new Date(this.clock.now().getTime() - RECOVER_STUCK_IMPORTS_MIN_AGE_MS);
    const stuck = await this.mediaRepository.findStuckImports({
      untouchedSince,
      limit: RECOVER_STUCK_IMPORTS_BATCH_SIZE,
    });
    const result: StuckImportsSweepResult = {
      checked: stuck.length,
      requeued: 0,
      failed: 0,
      errors: 0,
    };

    for (const item of stuck) {
      try {
        const recovery = await this.recover(item);
        if (recovery !== 'active') result[recovery] += 1;
        this.logger.debug({ message: 'catalog.stuck_imports.item', ...item, recovery });
      } catch (error) {
        result.errors += 1;
        this.logger.debug({
          message: 'catalog.stuck_imports.item_failed',
          ...item,
          error_message: errorMessage(error),
        });
      }
    }

    if (result.requeued > 0 || result.failed > 0 || result.errors > 0) {
      this.logger.warn({ message: 'catalog.stuck_imports.recovered', ...result });
    }
    return result;
  }

  private async recover(item: MediaSyncItem): Promise<Recovery> {
    const state = await this.importJobs.getImportJobState(item.tmdbId, item.type);
    if (state === IMPORT_JOB_STATE.ACTIVE) return 'active';
    if (state === IMPORT_JOB_STATE.NONE) {
      await this.importJobs.queueImport(item.tmdbId, item.type);
      return 'requeued';
    }

    const stateBeforeWrite = await this.importJobs.getImportJobState(item.tmdbId, item.type);
    if (stateBeforeWrite !== IMPORT_JOB_STATE.FAILED) return 'active';
    await this.mediaRepository.updateIngestionStatus(
      item.tmdbId,
      item.type,
      IngestionStatus.FAILED,
      {
        preserveReady: true,
      },
    );
    return 'failed';
  }
}
