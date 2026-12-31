import { Inject, Injectable } from '@nestjs/common';
import { type ConfigType } from '@nestjs/config';

import { FeatureDisabledException } from '@/common/exceptions';
import fixesConfig from '@/config/fixes.config';
import {
  type RefreshTitleJobData,
  type RefreshTitleJobResult,
  TitleRefreshOutcome,
} from '@/modules/shared/contracts';

import { MediaPageCacheService } from '../services/media-page-cache.service';
import { SyncMediaService } from '../services/sync-media.service';

@Injectable()
export class TitleRefreshPipeline {
  constructor(
    private readonly syncService: SyncMediaService,
    private readonly mediaPageCache: MediaPageCacheService,
    @Inject(fixesConfig.KEY)
    private readonly fixes: ConfigType<typeof fixesConfig>,
  ) {}

  async refresh(
    { type, tmdbId }: RefreshTitleJobData,
    jobId?: string,
  ): Promise<RefreshTitleJobResult> {
    if (!this.fixes.keepsOurTexts) {
      throw new FeatureDisabledException(
        'A refresh would overwrite the changes of moderators while FIXES_APPLY_ENABLED is false',
      );
    }
    const previousSlug = await this.syncService.getSlugByTmdbId(tmdbId, type);
    const outcome = await this.syncService.refreshMedia(tmdbId, type, jobId);
    if (outcome === TitleRefreshOutcome.UPDATED) {
      await this.mediaPageCache.invalidateAfterSync(tmdbId, type, previousSlug);
    }
    return { outcome };
  }
}
