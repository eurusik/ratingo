import type { OwnImageFile } from '../entities/own-image-file.entity';

export const IMAGE_STORE_PORT = Symbol('IMAGE_STORE_PORT');

export interface IImageStorePort {
  read(file: OwnImageFile): Promise<Buffer | null>;
}
