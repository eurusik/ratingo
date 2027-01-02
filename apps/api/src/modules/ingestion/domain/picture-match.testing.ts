import { type GrayPicture } from './picture-match';

const BACKDROP = { width: 160, height: 90 } as const;
const POSTER = { width: 120, height: 180, artTop: 20, artBottom: 150, artLeft: 35, zoom: 0.7 };
const TITLE = { left: 50, right: 110, top: 60, bottom: 80 } as const;
const CROP = { left: 12, top: 6, zoom: 0.87 } as const;
const SPOTS = { count: 90, minRadius: 4, radiusSpread: 12 } as const;
const COLOR = { white: 255, background: 100, border: 20, noise: 10 } as const;
const RANDOM = { factor: 48_271, modulus: 2_147_483_647 } as const;

export function drawScene(seed: number): GrayPicture {
  const random = randomFrom(seed);
  const radius = (): number => SPOTS.minRadius + random() * SPOTS.radiusSpread;
  const spots = Array.from({ length: SPOTS.count }, () => ({
    x: random() * BACKDROP.width,
    y: random() * BACKDROP.height,
    radiusX: radius(),
    radiusY: radius(),
    color: random() * COLOR.white,
  }));
  return paint(BACKDROP, (x, y) => {
    const spot = spots.find(
      (item) => ((x - item.x) / item.radiusX) ** 2 + ((y - item.y) / item.radiusY) ** 2 < 1,
    );
    return spot?.color ?? COLOR.background;
  });
}

export function flat(color: number): GrayPicture {
  return paint(BACKDROP, () => color);
}

export function withTitle(picture: GrayPicture, brightness: number): GrayPicture {
  return paint(BACKDROP, (x, y) => {
    const isTitle = x > TITLE.left && x < TITLE.right && y > TITLE.top && y < TITLE.bottom;
    return isTitle ? COLOR.white : colorAt(picture, x, y) * brightness;
  });
}

export function cropped(picture: GrayPicture): GrayPicture {
  return paint(BACKDROP, (x, y) =>
    colorAt(picture, CROP.left + x * CROP.zoom, CROP.top + y * CROP.zoom),
  );
}

export function onPoster(picture: GrayPicture): GrayPicture {
  return paint(POSTER, (x, y) =>
    y < POSTER.artTop || y > POSTER.artBottom
      ? COLOR.border
      : colorAt(picture, POSTER.artLeft + x * POSTER.zoom, (y - POSTER.artTop) * POSTER.zoom),
  );
}

export function withNoise(picture: GrayPicture, seed: number): GrayPicture {
  const random = randomFrom(seed);
  return paint(BACKDROP, (x, y) => colorAt(picture, x, y) + (random() - 1 / 2) * COLOR.noise);
}

function randomFrom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * RANDOM.factor) % RANDOM.modulus;
    return state / RANDOM.modulus;
  };
}

function paint(
  { width, height }: { width: number; height: number },
  toColor: (x: number, y: number) => number,
): GrayPicture {
  const luma = Float32Array.from({ length: width * height }, (_, index) =>
    toColor(index % width, Math.floor(index / width)),
  );
  return { width, height, luma };
}

function colorAt({ width, height, luma }: GrayPicture, x: number, y: number): number {
  const column = Math.min(width - 1, Math.max(0, Math.round(x)));
  const row = Math.min(height - 1, Math.max(0, Math.round(y)));
  return luma[row * width + column];
}
