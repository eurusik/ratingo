import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { AppException } from '@/common/exceptions';
import type { FixPlace, PlaceTexts } from '@/modules/fixes/domain/entities/fix-place.entity';
import { InvalidFixValueError } from '@/modules/fixes/domain/errors/fix.errors';
import { acceptFixValue } from '@/modules/fixes/domain/policies/fix-field.registry';
import { listFieldsOf } from '@/modules/fixes/domain/policies/fix-target.policy';
import {
  FIX_REPOSITORY,
  type DirectChange,
  type DirectFixCommand,
  type IFixRepository,
  type SavedChange,
} from '@/modules/fixes/domain/repositories/fix.repository.interface';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';

import { ChangedPageService } from './changed-page.service';

@Injectable()
export class DirectFixesService {
  private readonly logger = new Logger(DirectFixesService.name);

  constructor(
    @Inject(FIX_REPOSITORY)
    private readonly fixes: IFixRepository,
    private readonly changedPage: ChangedPageService,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  describe(place: FixPlace): Promise<PlaceTexts> {
    return this.fixes.describePlace(place);
  }

  async publish(command: Omit<DirectFixCommand, 'now'>): Promise<SavedChange[]> {
    const { place } = command;
    const { title, changes } = await this.fixes.publishDirectly({
      ...command,
      changes: acceptChanges(place, command.changes),
      now: this.clock.now(),
    });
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

function acceptChanges(place: FixPlace, changes: readonly DirectChange[]): DirectChange[] {
  const fields = listFieldsOf(place);
  return changes.map(({ field, seen, value }) => {
    if (!fields.includes(field)) {
      throw toInvalidValue(field, 'wrong_place');
    }
    try {
      return { field, seen, value: acceptFixValue(field, value, seen) };
    } catch (error) {
      if (error instanceof InvalidFixValueError) throw toInvalidValue(field, error.problem);
      throw error;
    }
  });
}

function toInvalidValue(field: string, problem: string): AppException {
  return new AppException(
    ErrorCode.INVALID_FIX_VALUE,
    `Value of ${field} is not accepted: ${problem}`,
    HttpStatus.BAD_REQUEST,
    { field, problem },
  );
}
