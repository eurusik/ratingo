import type { ImageKindType } from '../constants/image.constants';
import type { IllustratedTitle, TitleImage } from '../entities/title-image.entity';

export interface IImageRepository {
  findTitle(mediaItemId: string): Promise<IllustratedTitle | null>;
  findImage(image: {
    mediaItemId: string;
    kind: ImageKindType;
    path: string;
  }): Promise<TitleImage | null>;
  listUploads(mediaItemId: string, kind: ImageKindType): Promise<TitleImage[]>;
}

export const IMAGE_REPOSITORY = Symbol('IMAGE_REPOSITORY');
