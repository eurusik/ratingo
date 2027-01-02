import { countSharedTiles, type ReferenceShape, type SceneShape } from './picture-match';

const PROMO_MIN_SHARED_TILES = 5;
const COPY_MIN_SHARED_TILES = 8;

export interface MoviePicture {
  path: string;
  scene: SceneShape;
  reference: ReferenceShape;
}

export function isOnPromoArt(scene: SceneShape, promoArt: readonly ReferenceShape[]): boolean {
  return promoArt.some((art) => countSharedTiles(scene, art) >= PROMO_MIN_SHARED_TILES);
}

export function isCopyOfAny(picture: MoviePicture, others: readonly MoviePicture[]): boolean {
  return others.some(
    (other) => countSharedTiles(picture.scene, other.reference) >= COPY_MIN_SHARED_TILES,
  );
}
