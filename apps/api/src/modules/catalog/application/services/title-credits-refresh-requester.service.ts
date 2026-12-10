import { Inject, Injectable, Logger } from '@nestjs/common';

import { errorMessage } from '@/common/utils/error.utils';
import {
  TITLE_CREDITS_REFRESH_COOLDOWN_KEY_PREFIX,
  TITLE_CREDITS_REFRESH_COOLDOWN_SECONDS,
} from '@/modules/catalog/domain/constants/title-credits-refresh.constants';
import {
  COOLDOWN_GATE_PORT,
  type ICooldownGate,
} from '@/modules/catalog/domain/ports/cooldown-gate.port';
import {
  type ITitleCreditsRefreshQueuePort,
  TITLE_CREDITS_REFRESH_QUEUE_PORT,
} from '@/modules/catalog/domain/ports/title-credits-refresh-queue.port';

export interface TitleCreditsState {
  mediaItemId: string;
  fullCreditsStored: boolean;
}

@Injectable()
export class TitleCreditsRefreshRequester {
  private readonly logger = new Logger(TitleCreditsRefreshRequester.name);

  constructor(
    @Inject(COOLDOWN_GATE_PORT)
    private readonly cooldownGate: ICooldownGate,
    @Inject(TITLE_CREDITS_REFRESH_QUEUE_PORT)
    private readonly refreshQueue: ITitleCreditsRefreshQueuePort,
  ) {}

  async requestWhenMissing(title: TitleCreditsState): Promise<void> {
    if (title.fullCreditsStored) {
      return;
    }
    const key = `${TITLE_CREDITS_REFRESH_COOLDOWN_KEY_PREFIX}${title.mediaItemId}`;
    try {
      const cooldown = await this.cooldownGate.tryAcquire(
        key,
        TITLE_CREDITS_REFRESH_COOLDOWN_SECONDS,
      );
      if (!cooldown.acquired) {
        return;
      }
      await this.enqueueOrReleaseCooldown(title.mediaItemId, key, cooldown.token);
    } catch (error) {
      this.logger.warn({
        message: 'catalog.credits_refresh.request_failed',
        mediaItemId: title.mediaItemId,
        reason: errorMessage(error),
      });
    }
  }

  private async enqueueOrReleaseCooldown(
    mediaItemId: string,
    key: string,
    token: string,
  ): Promise<void> {
    try {
      await this.refreshQueue.enqueueOnView(mediaItemId);
    } catch (error) {
      await this.cooldownGate.release(key, token).catch((releaseError: unknown) =>
        this.logger.warn({
          message: 'catalog.credits_refresh.cooldown_release_failed',
          mediaItemId,
          reason: errorMessage(releaseError),
        }),
      );
      throw error;
    }
  }
}
