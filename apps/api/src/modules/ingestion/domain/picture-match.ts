export interface GrayPicture {
  width: number;
  height: number;
  luma: Float32Array;
}

export interface SceneShape {
  probes: readonly Patch[];
  tiles: readonly Patch[];
}

export interface ReferenceShape {
  levels: readonly ReferenceLevel[];
}

interface Patch {
  x: number;
  y: number;
  width: number;
  height: number;
  values: Float32Array;
}

interface Size {
  width: number;
  height: number;
}

interface ReferenceLevel {
  coarse: GrayPicture;
  fine: GrayPicture;
  probeWeights: Float32Array;
}

interface Offset {
  x: number;
  y: number;
}

const COARSE_WIDTH = 24;
const COARSE_HEIGHT = 14;
const COARSE_BLUR_RADIUS = 3;
const FINE_FACTOR = 4;
const FINE_BLUR_RADIUS = 5;
const PROBE = { width: 9, height: 7 } as const;
const PROBE_CORNERS = [
  { x: 7, y: 1 },
  { x: 1, y: 4 },
  { x: 14, y: 4 },
  { x: 7, y: 6 },
] as const;
const TILE = { width: 16, height: 14 } as const;
const MIN_VARIANCE = 8;
const MIN_PROBE_LIKENESS = 0.75;
const MIN_TILE_LIKENESS = 0.7;
const NUDGE_RADIUS = 3;
const NUDGES = Array.from({ length: 2 * NUDGE_RADIUS + 1 }, (_, index) => index - NUDGE_RADIUS);
const NUDGE_OFFSETS: readonly Offset[] = NUDGES.flatMap((y) => NUDGES.map((x) => ({ x, y })));

export function toSceneShape(picture: GrayPicture): SceneShape {
  const coarse = toCoarse(picture, { width: COARSE_WIDTH, height: COARSE_HEIGHT });
  const fine = toFine(picture, { width: COARSE_WIDTH, height: COARSE_HEIGHT });
  return {
    probes: PROBE_CORNERS.map((corner) => toPatch(coarse, corner, PROBE)),
    tiles: gridOf(fine).map((corner) => toPatch(fine, corner, TILE)),
  };
}

export function toReferenceShape(picture: GrayPicture, scales: readonly number[]): ReferenceShape {
  const levels = scales
    .map((scale) => ({
      width: Math.round(COARSE_WIDTH * scale),
      height: Math.round((COARSE_WIDTH * scale * picture.height) / picture.width),
    }))
    .filter(({ width, height }) => width >= PROBE.width && height >= PROBE.height)
    .map((size) => {
      const coarse = toCoarse(picture, size);
      return { coarse, fine: toFine(picture, size), probeWeights: probeWeightsOf(coarse) };
    });
  return { levels };
}

export function countSharedTiles(scene: SceneShape, reference: ReferenceShape): number {
  let most = 0;
  for (const level of reference.levels) {
    for (const probe of scene.probes) {
      const found = findProbe(probe, level);
      if (found) most = Math.max(most, countTilesNear(scene.tiles, level.fine, found));
    }
  }
  return most;
}

function countTilesNear(tiles: readonly Patch[], fine: GrayPicture, { x, y }: Offset): number {
  return Math.max(
    ...NUDGE_OFFSETS.map((nudge) => countTilesAt(tiles, fine, { x: x + nudge.x, y: y + nudge.y })),
  );
}

function toCoarse(picture: GrayPicture, { width, height }: Size): GrayPicture {
  return keepDetail(resize(picture, width, height), COARSE_BLUR_RADIUS);
}

function toFine(picture: GrayPicture, { width, height }: Size): GrayPicture {
  return keepDetail(resize(picture, width * FINE_FACTOR, height * FINE_FACTOR), FINE_BLUR_RADIUS);
}

function findProbe(
  { values, ...corner }: Patch,
  { coarse, probeWeights }: ReferenceLevel,
): Offset | null {
  const columns = coarse.width - PROBE.width + 1;
  let best = MIN_PROBE_LIKENESS;
  let found: Offset | null = null;
  for (let index = 0; index < probeWeights.length; index += 1) {
    const weight = probeWeights[index];
    if (weight === 0) continue;
    const x = index % columns;
    const y = (index - x) / columns;
    const likeness = dotAt(values, coarse, { x, y }, PROBE) * weight;
    if (likeness >= best) {
      best = likeness;
      found = { x, y };
    }
  }
  return found && { x: (found.x - corner.x) * FINE_FACTOR, y: (found.y - corner.y) * FINE_FACTOR };
}

function countTilesAt(tiles: readonly Patch[], fine: GrayPicture, shift: Offset): number {
  let shared = 0;
  for (const tile of tiles) {
    const corner = { x: tile.x + shift.x, y: tile.y + shift.y };
    if (!fits(fine, corner, TILE)) continue;
    const weight = weightAt(fine, corner, TILE);
    if (dotAt(tile.values, fine, corner, TILE) * weight > MIN_TILE_LIKENESS) shared += 1;
  }
  return shared;
}

function gridOf({ width, height }: GrayPicture): Offset[] {
  const corners: Offset[] = [];
  for (let y = 0; y + TILE.height <= height; y += TILE.height) {
    for (let x = 0; x + TILE.width <= width; x += TILE.width) corners.push({ x, y });
  }
  return corners;
}

function probeWeightsOf(picture: GrayPicture): Float32Array {
  const columns = picture.width - PROBE.width + 1;
  const rows = picture.height - PROBE.height + 1;
  const weights = new Float32Array(columns * rows);
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < columns; x += 1) {
      weights[y * columns + x] = weightAt(picture, { x, y }, PROBE);
    }
  }
  return weights;
}

function toPatch(picture: GrayPicture, corner: Offset, size: Size): Patch {
  const { mean, weight } = measureAt(picture, corner, size);
  const values = new Float32Array(size.width * size.height);
  for (let y = 0; y < size.height; y += 1) {
    for (let x = 0; x < size.width; x += 1) {
      const luma = picture.luma[(corner.y + y) * picture.width + corner.x + x];
      values[y * size.width + x] = (luma - mean) * weight;
    }
  }
  return { ...corner, ...size, values };
}

function weightAt(picture: GrayPicture, corner: Offset, size: Size): number {
  return measureAt(picture, corner, size).weight;
}

function measureAt(
  { width: stride, luma }: GrayPicture,
  corner: Offset,
  { width, height }: Size,
): { mean: number; weight: number } {
  let sum = 0;
  let squares = 0;
  for (let y = 0; y < height; y += 1) {
    const row = (corner.y + y) * stride + corner.x;
    for (let x = 0; x < width; x += 1) {
      const value = luma[row + x];
      sum += value;
      squares += value * value;
    }
  }
  const area = width * height;
  const mean = sum / area;
  const variance = squares / area - mean * mean;
  return { mean, weight: variance < MIN_VARIANCE ? 0 : 1 / Math.sqrt(variance * area) };
}

function dotAt(
  values: Float32Array,
  { width: stride, luma }: GrayPicture,
  corner: Offset,
  { width, height }: Size,
): number {
  let dot = 0;
  let index = 0;
  for (let y = 0; y < height; y += 1) {
    const row = (corner.y + y) * stride + corner.x;
    for (let x = 0; x < width; x += 1) {
      dot += values[index] * luma[row + x];
      index += 1;
    }
  }
  return dot;
}

function fits(picture: GrayPicture, { x, y }: Offset, { width, height }: Size): boolean {
  return x >= 0 && y >= 0 && x + width <= picture.width && y + height <= picture.height;
}

function keepDetail({ width, height, luma }: GrayPicture, radius: number): GrayPicture {
  const sums = sumsOf({ width, height, luma });
  const stride = width + 1;
  const detail = new Float32Array(luma.length);
  for (let y = 0; y < height; y += 1) {
    const top = Math.max(0, y - radius) * stride;
    const bottom = Math.min(height, y + radius + 1) * stride;
    for (let x = 0; x < width; x += 1) {
      const left = Math.max(0, x - radius);
      const right = Math.min(width, x + radius + 1);
      const sum = sums[bottom + right] - sums[top + right] - sums[bottom + left] + sums[top + left];
      const area = ((bottom - top) / stride) * (right - left);
      detail[y * width + x] = luma[y * width + x] - sum / area;
    }
  }
  return { width, height, luma: detail };
}

function sumsOf({ width, height, luma }: GrayPicture): Float64Array {
  const stride = width + 1;
  const sums = new Float64Array(stride * (height + 1));
  for (let y = 0; y < height; y += 1) {
    let rowSum = 0;
    for (let x = 0; x < width; x += 1) {
      rowSum += luma[y * width + x];
      sums[(y + 1) * stride + x + 1] = sums[y * stride + x + 1] + rowSum;
    }
  }
  return sums;
}

function resize(picture: GrayPicture, width: number, height: number): GrayPicture {
  const columns = spansOf(picture.width, width);
  const rows = spansOf(picture.height, height);
  const luma = new Float32Array(width * height);
  rows.forEach((row, y) => {
    columns.forEach((column, x) => {
      let sum = 0;
      for (let fromY = row.start; fromY < row.end; fromY += 1) {
        for (let fromX = column.start; fromX < column.end; fromX += 1) {
          sum += picture.luma[fromY * picture.width + fromX];
        }
      }
      luma[y * width + x] = sum / ((row.end - row.start) * (column.end - column.start));
    });
  });
  return { width, height, luma };
}

function spansOf(from: number, to: number): Array<{ start: number; end: number }> {
  return Array.from({ length: to }, (_, index) => {
    const start = Math.floor((index * from) / to);
    return { start, end: Math.max(start + 1, Math.ceil(((index + 1) * from) / to)) };
  });
}
