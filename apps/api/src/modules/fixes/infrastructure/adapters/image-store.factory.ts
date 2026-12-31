import type { MediaUploadsConfig } from '@/config/media-uploads.config';
import type { IImageStorePort } from '@/modules/fixes/domain/ports/image-store.port';

import { DisabledImageStoreAdapter } from './disabled-image-store.adapter';
import { DiskImageStoreAdapter } from './disk-image-store.adapter';
import { S3ImageStoreAdapter } from './s3-image-store.adapter';

export function createImageStore(config: MediaUploadsConfig): IImageStorePort {
  switch (config.store) {
    case 'disk':
      return new DiskImageStoreAdapter(config.directory);
    case 's3':
      return new S3ImageStoreAdapter(config.settings);
    case 'disabled':
      return new DisabledImageStoreAdapter();
  }
}
