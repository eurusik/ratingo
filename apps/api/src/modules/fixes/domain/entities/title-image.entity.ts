import type { ImageKindType, ImageOriginType } from '../constants/image.constants';

import type { TitleIdentity } from './title-identity.entity';

export interface TitleImage {
  path: string;
  language: string | null;
  width: number;
  height: number;
}

export interface RatedImage extends TitleImage {
  rating: number;
}

export interface ChosenImage extends TitleImage {
  kind: ImageKindType;
  origin: ImageOriginType;
}

export interface ImageLanguageChange {
  path: string;
  before: string | null;
  after: string | null;
}

export type TitleImages = Readonly<Record<ImageKindType, readonly RatedImage[]>>;

export interface IllustratedTitle extends TitleIdentity {
  originalLanguage: string | null;
  shown: Readonly<Record<ImageKindType, string | null>>;
  mobileBackdrop: string | null;
}
