import { Inject, Injectable, Logger } from '@nestjs/common';

import { acceptFixValue } from '@/modules/fixes/domain/policies/fix-field.registry';
import {
  type IOverrideRepository,
  OVERRIDE_REPOSITORY,
  type PublishCommand,
  type PublishedOverride,
} from '@/modules/fixes/domain/repositories/override.repository.interface';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';

@Injectable()
export class OverridePublishingService {
  private readonly logger = new Logger(OverridePublishingService.name);

  constructor(
    @Inject(OVERRIDE_REPOSITORY)
    private readonly overrides: IOverrideRepository,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  async publish({
    target,
    value,
    actorId,
  }: Omit<PublishCommand, 'now'>): Promise<PublishedOverride | null> {
    const published = await this.overrides.publish({
      target,
      value: acceptFixValue(target.field, value),
      actorId,
      now: this.clock.now(),
    });
    if (published !== null) {
      this.logger.log({
        message: 'overrides.published',
        mediaItemId: target.mediaItemId,
        ...published,
      });
    }
    return published;
  }
}
