import { Inject, Injectable, Logger } from '@nestjs/common';

import { errorMessage } from '@/common/utils/error.utils';
import { withTimeout } from '@/common/utils/with-timeout.util';
import type { ChangedTitle } from '@/modules/fixes/domain/repositories/fix.repository.interface';
import { WEB_PAGE_CACHE_PORT, type WebPageCachePort } from '@/modules/shared/web-page-cache';

export const PAGE_REFRESH_WAIT_MS = 2_000;

@Injectable()
export class ChangedPageService {
  private readonly logger = new Logger(ChangedPageService.name);

  constructor(
    @Inject(WEB_PAGE_CACHE_PORT)
    private readonly pages: WebPageCachePort,
  ) {}

  async refresh({ type, slug }: ChangedTitle): Promise<void> {
    try {
      await withTimeout(
        this.pages.invalidateMediaPage(type, slug),
        PAGE_REFRESH_WAIT_MS,
        `no answer in ${PAGE_REFRESH_WAIT_MS} ms`,
      );
    } catch (error) {
      this.logger.warn({
        message: 'fixes.page_refresh_failed',
        type,
        slug,
        reason: errorMessage(error),
      });
    }
  }
}
