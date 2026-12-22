import {
  BRAND_MARK_COLORS,
  BRAND_MARK_SHAPES,
  BRAND_MARK_VIEW_SIZE,
  type BrandMarkShape,
} from '@ratingo/ui/brand';
import { APP_THEME_COLOR } from '@/shared/lib';
import { TILE_RING_OPACITY, TILE_RING_WIDTH } from './launch-screen-style';
import { INTRO_MS, introFrameAt, type IntroFrame } from './launch-intro-timeline';

const MAX_PIXEL_RATIO = 2;
const LONGEST_FRAME_MS = 50;
const SKIP_RATE = 4;
const STEM = { x: 33.4, y: 50, width: 14, height: 58 };
const MARK_BOUNDS = { left: 25, top: 17, width: 57, height: 66 };
const POSTER_FOCUS_Y = 0.32;
const FULL_SCREEN_SHADE = 0.25;
const FLOOD_EDGE = 0.18;
const PAGE_SHADOW = 0.35;

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface Stage {
  width: number;
  height: number;
  mark: Box;
  tileColor: string;
  tileRadius: number;
  ringColor: string;
}

interface Camera {
  scale: number;
  shiftX: number;
  shiftY: number;
}

interface Layer {
  canvas: HTMLCanvasElement;
  paint: CanvasRenderingContext2D;
}

type MarkPaths = Record<BrandMarkShape, Path2D>;

function mix(from: number, to: number, amount: number): number {
  return from + (to - from) * amount;
}

function mixBox(from: Box, to: Box, amount: number): Box {
  return {
    left: mix(from.left, to.left, amount),
    top: mix(from.top, to.top, amount),
    width: mix(from.width, to.width, amount),
    height: mix(from.height, to.height, amount),
  };
}

function createLayer({ width, height }: Stage, pixelRatio: number): Layer {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * pixelRatio);
  canvas.height = Math.round(height * pixelRatio);
  const paint = canvas.getContext('2d');
  if (!paint) throw new Error('Canvas is not available for the launch intro');
  paint.scale(pixelRatio, pixelRatio);
  return { canvas, paint };
}

function measureStage(screen: HTMLElement, tile: HTMLElement): Stage {
  const screenBox = screen.getBoundingClientRect();
  const tileBox = tile.getBoundingClientRect();
  const tileStyle = getComputedStyle(tile);
  const { backgroundColor, borderTopLeftRadius } = tileStyle;
  const radius = Number.parseFloat(borderTopLeftRadius);
  return {
    width: screenBox.width,
    height: screenBox.height,
    mark: {
      left: tileBox.left - screenBox.left,
      top: tileBox.top - screenBox.top,
      width: tileBox.width,
      height: tileBox.height,
    },
    tileColor: backgroundColor,
    tileRadius: borderTopLeftRadius.endsWith('%') ? (radius / 100) * tileBox.width : radius,
    ringColor: tileStyle.getPropertyValue('--foreground').trim(),
  };
}

function cameraAt({ width, height, mark }: Stage, zoom: number): Camera {
  const unit = mark.width / BRAND_MARK_VIEW_SIZE;
  const stemX = mark.left + STEM.x * unit;
  const stemY = mark.top + STEM.y * unit;
  const closest = Math.max(width / (STEM.width * unit), height / (STEM.height * unit));
  const scale = closest ** zoom;
  return {
    scale,
    shiftX: mix(stemX, width / 2, zoom) - stemX * scale,
    shiftY: mix(stemY, height / 2, zoom) - stemY * scale,
  };
}

function lookThrough(paint: CanvasRenderingContext2D, { scale, shiftX, shiftY }: Camera) {
  paint.translate(shiftX, shiftY);
  paint.scale(scale, scale);
}

function enterMark(paint: CanvasRenderingContext2D, { mark }: Stage) {
  const unit = mark.width / BRAND_MARK_VIEW_SIZE;
  paint.translate(mark.left, mark.top);
  paint.scale(unit, unit);
}

function paintTileRing(paint: CanvasRenderingContext2D, color: string) {
  paint.save();
  paint.clip();
  paint.globalAlpha = TILE_RING_OPACITY;
  paint.strokeStyle = color;
  paint.lineWidth = TILE_RING_WIDTH * 2;
  paint.stroke();
  paint.restore();
}

function paintShape(
  paint: CanvasRenderingContext2D,
  paths: MarkPaths,
  shape: BrandMarkShape,
  color: string | CanvasGradient,
) {
  paint.fillStyle = color;
  paint.strokeStyle = color;
  paint.lineJoin = 'round';
  paint.lineWidth = BRAND_MARK_SHAPES[shape].strokeWidth;
  paint.fill(paths[shape]);
  paint.stroke(paths[shape]);
}

function paintPoster(paint: CanvasRenderingContext2D, poster: HTMLImageElement, box: Box) {
  const scale = Math.max(box.width / poster.width, box.height / poster.height);
  const sourceWidth = box.width / scale;
  const sourceHeight = box.height / scale;
  paint.drawImage(
    poster,
    (poster.width - sourceWidth) / 2,
    (poster.height - sourceHeight) * POSTER_FOCUS_Y,
    sourceWidth,
    sourceHeight,
    box.left,
    box.top,
    box.width,
    box.height,
  );
}

function paintPageShadow(paint: CanvasRenderingContext2D, box: Box, pageWidth: number) {
  const shadowWidth = Math.min(box.width * PAGE_SHADOW, box.width - pageWidth);
  if (shadowWidth <= 0) return;
  const edge = box.left + pageWidth;
  const shadow = paint.createLinearGradient(edge, 0, edge + shadowWidth, 0);
  shadow.addColorStop(0, 'rgba(0, 0, 0, 0.65)');
  shadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  paint.fillStyle = shadow;
  paint.fillRect(edge, box.top, shadowWidth, box.height);
}

function paintPages(
  paint: CanvasRenderingContext2D,
  posters: readonly HTMLImageElement[],
  page: number,
  box: Box,
) {
  const index = Math.min(Math.floor(page), posters.length - 1);
  const turn = page - index;
  const next = posters[index + 1];
  if (!next || turn <= 0) return paintPoster(paint, posters[index], box);

  const visible = Math.cos((turn * Math.PI) / 2);
  paintPoster(paint, next, box);
  paintPageShadow(paint, box, box.width * visible);
  paint.save();
  paint.translate(box.left, 0);
  paint.scale(visible, 1);
  paintPoster(paint, posters[index], { ...box, left: 0 });
  paint.fillStyle = `rgba(0, 0, 0, ${0.3 * turn})`;
  paint.fillRect(0, box.top, box.width, box.height);
  paint.restore();
}

function markBoundsThrough({ mark }: Stage, { scale, shiftX, shiftY }: Camera): Box {
  const unit = mark.width / BRAND_MARK_VIEW_SIZE;
  return {
    left: (mark.left + MARK_BOUNDS.left * unit) * scale + shiftX,
    top: (mark.top + MARK_BOUNDS.top * unit) * scale + shiftY,
    width: MARK_BOUNDS.width * unit * scale,
    height: MARK_BOUNDS.height * unit * scale,
  };
}

function risingColor(
  paint: CanvasRenderingContext2D,
  color: string,
  flood: number,
): CanvasGradient {
  const edge = MARK_BOUNDS.height * FLOOD_EDGE;
  const line = MARK_BOUNDS.top + MARK_BOUNDS.height - flood * (MARK_BOUNDS.height + edge);
  const water = paint.createLinearGradient(0, line, 0, line + edge);
  water.addColorStop(0, `${color}00`);
  water.addColorStop(1, color);
  return water;
}

class IntroFilm {
  readonly canvas: HTMLCanvasElement;
  private readonly paint: CanvasRenderingContext2D;
  private readonly paths: MarkPaths;

  constructor(
    private readonly stage: Stage,
    private readonly posters: readonly HTMLImageElement[],
  ) {
    const { canvas, paint } = createLayer(
      stage,
      Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO),
    );
    this.canvas = canvas;
    this.paint = paint;
    this.paths = {
      leg: new Path2D(BRAND_MARK_SHAPES.leg.d),
      body: new Path2D(BRAND_MARK_SHAPES.body.d),
      cutout: new Path2D(BRAND_MARK_SHAPES.cutout.d),
    };
  }

  paintAt(elapsed: number) {
    const frame = introFrameAt(elapsed, this.posters.length);
    const camera = cameraAt(this.stage, frame.zoom);
    this.paint.clearRect(0, 0, this.stage.width, this.stage.height);
    this.paintMark(camera);
    this.paint.globalCompositeOperation = 'source-atop';
    if (frame.postersOpacity > 0) this.paintPosters(frame, camera);
    if (frame.flood > 0) this.floodMark(frame.flood, camera);
    this.paint.globalCompositeOperation = 'source-over';
    this.paintCutout(camera);
    this.paint.globalCompositeOperation = 'destination-over';
    this.paintSurroundings(camera);
    this.paint.globalCompositeOperation = 'source-over';
  }

  private insideMark(camera: Camera, paintInside: () => void) {
    this.paint.save();
    lookThrough(this.paint, camera);
    enterMark(this.paint, this.stage);
    paintInside();
    this.paint.restore();
  }

  private paintMark(camera: Camera) {
    this.insideMark(camera, () => {
      paintShape(this.paint, this.paths, 'leg', BRAND_MARK_COLORS.leg);
      paintShape(this.paint, this.paths, 'body', BRAND_MARK_COLORS.body);
    });
  }

  private paintPosters({ zoom, page, postersOpacity }: IntroFrame, camera: Camera) {
    const { paint } = this;
    const { width, height } = this.stage;
    const fullScreen = { left: 0, top: 0, width, height };
    paint.save();
    paint.globalAlpha = postersOpacity;
    paintPages(
      paint,
      this.posters,
      page,
      mixBox(markBoundsThrough(this.stage, camera), fullScreen, zoom),
    );
    paint.fillStyle = `rgba(6, 6, 7, ${FULL_SCREEN_SHADE * zoom})`;
    paint.fillRect(0, 0, width, height);
    paint.restore();
  }

  private floodMark(flood: number, camera: Camera) {
    this.insideMark(camera, () => {
      for (const shape of ['leg', 'body'] as const) {
        const water = risingColor(this.paint, BRAND_MARK_COLORS[shape], flood);
        paintShape(this.paint, this.paths, shape, water);
      }
    });
  }

  private paintCutout(camera: Camera) {
    this.insideMark(camera, () => {
      paintShape(this.paint, this.paths, 'cutout', this.stage.tileColor);
    });
  }

  private paintSurroundings(camera: Camera) {
    const { paint } = this;
    const { width, height, mark, tileColor, tileRadius, ringColor } = this.stage;
    paint.save();
    lookThrough(paint, camera);
    paint.beginPath();
    paint.roundRect(mark.left, mark.top, mark.width, mark.height, tileRadius);
    paintTileRing(paint, ringColor);
    paint.fillStyle = tileColor;
    paint.fill();
    paint.restore();
    paint.fillStyle = APP_THEME_COLOR;
    paint.fillRect(0, 0, width, height);
  }
}

function runFrames(film: IntroFilm, screen: HTMLElement, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    let elapsed = 0;
    let rate = 1;
    let previousFrameAt = performance.now();
    const hurry = () => {
      rate = SKIP_RATE;
    };
    const finish = () => {
      screen.removeEventListener('pointerdown', hurry);
      resolve();
    };
    const showFrame = (frameAt: number) => {
      if (signal.aborted) return finish();
      elapsed += Math.min(Math.max(0, frameAt - previousFrameAt), LONGEST_FRAME_MS) * rate;
      previousFrameAt = frameAt;
      try {
        film.paintAt(elapsed);
      } catch (error) {
        screen.removeEventListener('pointerdown', hurry);
        return reject(error);
      }
      if (elapsed >= INTRO_MS) finish();
      else requestAnimationFrame(showFrame);
    };
    screen.addEventListener('pointerdown', hurry);
    requestAnimationFrame(showFrame);
  });
}

async function loadPoster(url: string): Promise<HTMLImageElement> {
  const poster = new Image();
  poster.src = url;
  await poster.decode();
  return poster;
}

export async function playIntroFilm(
  screen: HTMLElement,
  tile: HTMLElement,
  posterFiles: readonly Blob[],
  signal: AbortSignal,
): Promise<void> {
  const posterUrls = posterFiles.map((file) => URL.createObjectURL(file));
  try {
    const posters = await Promise.all(posterUrls.map(loadPoster));
    if (signal.aborted) return;
    const film = new IntroFilm(measureStage(screen, tile), posters);
    film.canvas.dataset.launchFilm = '';
    film.paintAt(0);
    screen.append(film.canvas);
    try {
      await runFrames(film, screen, signal);
    } finally {
      film.canvas.remove();
    }
  } finally {
    posterUrls.forEach((url) => URL.revokeObjectURL(url));
  }
}
