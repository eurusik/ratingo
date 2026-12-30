import type { TitleIdentity } from '../entities/title-identity.entity';
import type { TitleImages } from '../entities/title-image.entity';

export interface ITitleImagesPort {
  listImages(title: TitleIdentity): Promise<TitleImages>;
}

export const TITLE_IMAGES_PORT = Symbol('TITLE_IMAGES_PORT');
