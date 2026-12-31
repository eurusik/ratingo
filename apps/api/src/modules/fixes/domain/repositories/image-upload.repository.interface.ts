import type { ImageUpload, NewImageUpload, UnusedImage } from '../entities/uploaded-image.entity';

export interface IImageUploadRepository {
  registerUpload(upload: NewImageUpload): Promise<ImageUpload>;
  markReady(id: string, now: Date): Promise<boolean>;
  findUnused(options: { touchedBefore: Date; limit: number }): Promise<UnusedImage[]>;
  claimUnused(image: UnusedImage, options: { touchedBefore: Date; now: Date }): Promise<boolean>;
  deleteClaimed(id: string): Promise<void>;
}

export const IMAGE_UPLOAD_REPOSITORY = Symbol('IMAGE_UPLOAD_REPOSITORY');
