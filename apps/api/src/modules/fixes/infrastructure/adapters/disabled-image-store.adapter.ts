import type { IImageStorePort } from '@/modules/fixes/domain/ports/image-store.port';

export class DisabledImageStoreAdapter implements IImageStorePort {
  read(): Promise<null> {
    return Promise.resolve(null);
  }
}
