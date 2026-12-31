import type { ImageKindType } from '../constants/image.constants';
import type { IllustratedTitle, TitleImage } from '../entities/title-image.entity';

export interface IImageRepository {
  findTitle(mediaItemId: string): Promise<IllustratedTitle | null>;
  findImage(image: {
    mediaItemId: string;
    kind: ImageKindType;
    path: string;
  }): Promise<TitleImage | null>;
}

export const IMAGE_REPOSITORY = Symbol('IMAGE_REPOSITORY');
