import { Inject, Injectable } from '@nestjs/common';

import { FixField } from '@/modules/fixes/domain/constants/fix.constants';
import {
  type IOverrideRepository,
  OVERRIDE_REPOSITORY,
} from '@/modules/fixes/domain/repositories/override.repository.interface';

@Injectable()
export class SourceValuesService {
  constructor(
    @Inject(OVERRIDE_REPOSITORY)
    private readonly overrides: IOverrideRepository,
  ) {}

  findOriginalTitles(mediaItemIds: readonly string[]): Promise<ReadonlyMap<string, string>> {
    return this.overrides.findSourceValues(mediaItemIds, FixField.MEDIA_ORIGINAL_TITLE);
  }
}
