import type { ImageFormatType, ImageKindType } from '../constants/image.constants';

import type { StoredTitle } from './title-identity.entity';

export interface ImageSize {
  width: number;
  height: number;
}

export interface ImageArea extends ImageSize {
  left: number;
  top: number;
}

export interface MeasuredImage extends ImageSize {
  format: ImageFormatType | null;
  isAnimated: boolean;
}

export interface ImageRendition {
  size: string;
  maxWidth: number;
}

export interface ImageUpload extends ImageSize {
  id: string;
  path: string;
  isReady: boolean;
}

export interface NewImageUpload extends ImageSize {
  id: string;
  mediaItemId: string;
  kind: ImageKindType;
  path: string;
  contentHash: string;
  actorId: string;
  now: Date;
}

export interface UnusedImage extends StoredTitle {
  id: string;
  path: string;
}
