import { ErrorCode } from '@/common/enums/error-code.enum';
import { NotFoundException } from '@/common/exceptions';

export class PersonNotFoundException extends NotFoundException {
  constructor(tmdbId: number) {
    super(ErrorCode.PERSON_NOT_FOUND, `Person ${tmdbId} not found`, { tmdbId });
  }
}
