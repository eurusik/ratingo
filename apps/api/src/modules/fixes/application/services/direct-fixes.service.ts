import { Inject, Injectable, Logger } from '@nestjs/common';

import type { FixPlace, PlaceTexts } from '@/modules/fixes/domain/entities/fix-place.entity';
import { FixValueProblem } from '@/modules/fixes/domain/errors/fix.errors';
import {
  acceptFactValue,
  acceptFixValue,
  isFactField,
  isTextField,
} from '@/modules/fixes/domain/policies/fix-field.registry';
import { listFieldsOf } from '@/modules/fixes/domain/policies/fix-target.policy';
import {
  FIX_REPOSITORY,
  type DirectChange,
  type DirectFixCommand,
  type IFixRepository,
  type SavedChange,
} from '@/modules/fixes/domain/repositories/fix.repository.interface';
import { toDay } from '@/modules/fixes/domain/utils/air-day';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';

import { refuseBadValue, toInvalidValue } from '../errors/invalid-fix-value.exception';

import { ChangedPageService } from './changed-page.service';
import { TitleImagesService } from './title-images.service';

@Injectable()
export class DirectFixesService {
  private readonly logger = new Logger(DirectFixesService.name);

  constructor(
    @Inject(FIX_REPOSITORY)
    private readonly fixes: IFixRepository,
    private readonly titleImages: TitleImagesService,
    private readonly changedPage: ChangedPageService,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  describe(place: FixPlace): Promise<PlaceTexts> {
    return this.fixes.describePlace(place);
  }

  async publish(command: Omit<DirectFixCommand, 'now' | 'images'>): Promise<SavedChange[]> {
    const { place } = command;
    const now = this.clock.now();
    const accepted = acceptChanges(place, command.changes, toDay(now));
    const { title, changes, languageChanges } = await this.fixes.publishDirectly({
      ...command,
      changes: accepted,
      images: await this.titleImages.choose(place.mediaItemId, accepted),
      now,
    });
    for (const { path, before, after } of languageChanges) {
      if (before === null) continue;
      this.logger.log({
        message: 'images.language_changed',
        mediaItemId: place.mediaItemId,
        path,
        before,
        after,
        actorId: command.actorId,
      });
    }
    if (changes.length > 0) {
      this.logger.log({
        message: 'overrides.published',
        mediaItemId: place.mediaItemId,
        ...place.address,
        changes: changes.map(({ field, overrideId, seq }) => ({ field, overrideId, seq })),
      });
      await this.changedPage.refresh(title);
    }
    return changes;
  }
}

function acceptChanges(
  place: FixPlace,
  changes: readonly DirectChange[],
  today: string,
): DirectChange[] {
  const fields = listFieldsOf(place);
  return changes.map((change) => {
    const { field, seen, value } = change;
    if (!fields.includes(field)) {
      throw toInvalidValue(field, FixValueProblem.WRONG_PLACE);
    }
    if (isFactField(field)) {
      return { field, seen, value: refuseBadValue(() => acceptFactValue(field, value, today)) };
    }
    if (!isTextField(field)) return change;
    return { field, seen, value: refuseBadValue(() => acceptFixValue(field, value, seen)) };
  });
}
