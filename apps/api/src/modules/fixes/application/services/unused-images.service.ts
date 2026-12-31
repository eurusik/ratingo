import { Inject, Injectable, Logger } from '@nestjs/common';

import { errorMessage } from '@/common/utils/error.utils';
import { UNUSED_IMAGE_LIFETIME_MS } from '@/modules/fixes/domain/constants/image.constants';
import type { UnusedImage } from '@/modules/fixes/domain/entities/uploaded-image.entity';
import { listOwnImageFiles } from '@/modules/fixes/domain/policies/own-image-file.policy';
import {
  IMAGE_STORE_PORT,
  type IImageStorePort,
} from '@/modules/fixes/domain/ports/image-store.port';
import {
  type IImageUploadRepository,
  IMAGE_UPLOAD_REPOSITORY,
} from '@/modules/fixes/domain/repositories/image-upload.repository.interface';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';

const IMAGES_PER_RUN = 200;

interface CleanupSummary {
  found: number;
  removed: number;
  kept: number;
  failed: number;
  lastFailure: string | null;
}

@Injectable()
export class UnusedImagesService {
  private readonly logger = new Logger(UnusedImagesService.name);

  constructor(
    @Inject(IMAGE_UPLOAD_REPOSITORY)
    private readonly uploads: IImageUploadRepository,
    @Inject(IMAGE_STORE_PORT)
    private readonly store: IImageStorePort,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  async clean(): Promise<void> {
    if (!this.store.isEnabled) {
      this.logger.log({ message: 'images.cleanup_skipped', reason: 'store_disabled' });
      return;
    }
    const now = this.clock.now();
    const touchedBefore = new Date(now.getTime() - UNUSED_IMAGE_LIFETIME_MS);
    const found = await this.uploads.findUnused({ touchedBefore, limit: IMAGES_PER_RUN });
    const summary: CleanupSummary = {
      found: found.length,
      removed: 0,
      kept: 0,
      failed: 0,
      lastFailure: null,
    };
    for (const image of found) await this.remove(image, { touchedBefore, now }, summary);
    this.logger[summary.failed > 0 ? 'error' : 'log']({ message: 'images.cleaned', ...summary });
  }

  private async remove(
    image: UnusedImage,
    moment: { touchedBefore: Date; now: Date },
    summary: CleanupSummary,
  ): Promise<void> {
    try {
      if (!(await this.uploads.claimUnused(image, moment))) {
        summary.kept += 1;
        return;
      }
      await Promise.all(listOwnImageFiles(image.path).map((file) => this.store.remove(file)));
      await this.uploads.deleteClaimed(image.id);
      summary.removed += 1;
    } catch (error) {
      summary.failed += 1;
      summary.lastFailure = `image ${image.id}: ${errorMessage(error)}`;
    }
  }
}
