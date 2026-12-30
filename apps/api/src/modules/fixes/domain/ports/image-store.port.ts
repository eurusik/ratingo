import type { OwnImageFile } from '../entities/own-image-file.entity';

export const IMAGE_STORE_PORT = Symbol('IMAGE_STORE_PORT');

export interface IImageStorePort {
  readonly isEnabled: boolean;
  read(file: OwnImageFile): Promise<Buffer | null>;
  put(file: OwnImageFile, content: Buffer): Promise<void>;
  remove(file: OwnImageFile): Promise<void>;
}
