import { ErrorCode } from '@/common/enums/error-code.enum';
import { NotFoundException } from '@/common/exceptions';

export class TitleNotFoundException extends NotFoundException {
  constructor(mediaItemId: string) {
    super(ErrorCode.MEDIA_NOT_FOUND, `Title ${mediaItemId} not found`, { mediaItemId });
  }
}
