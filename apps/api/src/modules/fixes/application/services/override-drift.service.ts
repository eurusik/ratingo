import { Inject, Injectable, Logger } from '@nestjs/common';
import { type ConfigType } from '@nestjs/config';

import { errorMessage } from '@/common/utils/error.utils';
import fixesConfig from '@/config/fixes.config';
import type { StoredTitle } from '@/modules/fixes/domain/entities/title-identity.entity';
import {
  type IOverrideMetrics,
  OVERRIDE_METRICS_PORT,
} from '@/modules/fixes/domain/ports/override-metrics.port';
import {
  type ITitleResyncPort,
  TITLE_RESYNC_PORT,
} from '@/modules/fixes/domain/ports/title-resync.port';
import {
  type IOverrideRepository,
  OVERRIDE_REPOSITORY,
} from '@/modules/fixes/domain/repositories/override.repository.interface';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';

const TITLES_PAGE_SIZE = 500;

interface DriftSummary {
  titles: number;
  failed: number;
  healed: number;
  sourceChanged: number;
  leftForSync: number;
  lastFailure: string | null;
}

function pickLevel({ failed, healed }: DriftSummary): 'error' | 'warn' | 'log' {
  if (failed > 0) return 'error';
  return healed > 0 ? 'warn' : 'log';
}

@Injectable()
export class OverrideDriftService {
  private readonly logger = new Logger(OverrideDriftService.name);

  constructor(
    @Inject(OVERRIDE_REPOSITORY)
    private readonly overrides: IOverrideRepository,
    @Inject(OVERRIDE_METRICS_PORT)
    private readonly metrics: IOverrideMetrics,
    @Inject(TITLE_RESYNC_PORT)
    private readonly resync: ITitleResyncPort,
    @Inject(fixesConfig.KEY)
    private readonly config: ConfigType<typeof fixesConfig>,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  async healAll(): Promise<void> {
    if (!this.config.keepsOurTexts) {
      this.logger.log({ message: 'overrides.drift_check_skipped', reason: 'keeping_is_off' });
      return;
    }
    const summary: DriftSummary = {
      titles: 0,
      failed: 0,
      healed: 0,
      sourceChanged: 0,
      leftForSync: 0,
      lastFailure: null,
    };
    let after: string | null = null;
    for (;;) {
      const page: StoredTitle[] = await this.overrides.findTitlesWithOurTexts({
        after,
        limit: TITLES_PAGE_SIZE,
      });
      for (const title of page) await this.healTitle(title, summary);
      if (page.length < TITLES_PAGE_SIZE) break;
      after = page[page.length - 1].mediaItemId;
    }
    if (summary.healed > 0) this.metrics.recordDrift(summary.healed);
    this.logger[pickLevel(summary)]({ message: 'overrides.drift_checked', ...summary });
  }

  private async healTitle(title: StoredTitle, summary: DriftSummary): Promise<void> {
    const { mediaItemId } = title;
    summary.titles += 1;
    try {
      const { healedIds, sourceChangedIds, leftForSync, needsResync } =
        await this.overrides.healTitle(title, this.clock.now());
      summary.healed += healedIds.length;
      summary.sourceChanged += sourceChangedIds.length;
      summary.leftForSync += leftForSync;
      if (healedIds.length > 0) {
        this.logger.debug({
          message: 'overrides.drift_healed',
          mediaItemId,
          overrideIds: healedIds,
        });
      }
      if (needsResync) await this.resync.requestResync(title);
    } catch (error) {
      summary.failed += 1;
      summary.lastFailure = `media ${mediaItemId}: ${errorMessage(error)}`;
    }
  }
}
