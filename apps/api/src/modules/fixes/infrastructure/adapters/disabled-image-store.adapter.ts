import { FeatureDisabledException } from '@/common/exceptions';
import type { IImageStorePort } from '@/modules/fixes/domain/ports/image-store.port';

export class DisabledImageStoreAdapter implements IImageStorePort {
  readonly isEnabled = false;

  read(): Promise<null> {
    return Promise.resolve(null);
  }

  put(): Promise<never> {
    return Promise.reject(new FeatureDisabledException('Image uploads are not configured'));
  }

  remove(): Promise<never> {
    return Promise.reject(new FeatureDisabledException('Image uploads are not configured'));
  }
}
