import { Inject, Injectable } from '@nestjs/common';

import { toOwnImageFile } from '@/modules/fixes/domain/policies/own-image-file.policy';
import {
  IMAGE_STORE_PORT,
  type IImageStorePort,
} from '@/modules/fixes/domain/ports/image-store.port';

@Injectable()
export class OwnImagesService {
  constructor(@Inject(IMAGE_STORE_PORT) private readonly store: IImageStorePort) {}

  async read(size: string, name: string): Promise<Buffer | null> {
    const file = toOwnImageFile(size, name);
    return file && this.store.read(file);
  }
}
