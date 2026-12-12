import { Buffer } from 'node:buffer';
import { mkdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const APP_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BACKGROUND = '#060607';
const TILE_COLOR = '#18181b';
const TILE_RADIUS_PERCENT = 31;
const HEADER_ICON_SIZE = 32;
const TILE_RING_COLOR = 'rgba(253, 253, 253, 0.1)';

const { markSize, devices } = JSON.parse(
  await readFile(join(APP_ROOT, 'src/shared/lib/pwa/launch-screens.json'), 'utf8'),
);
const favicon = await readFile(join(APP_ROOT, 'public/icons/favicon.svg'), 'utf8');
const ringWidth = 100 / HEADER_ICON_SIZE;
const ring = `<rect x="${ringWidth / 2}" y="${ringWidth / 2}" width="${100 - ringWidth}" height="${100 - ringWidth}" rx="${TILE_RADIUS_PERCENT - ringWidth / 2}" fill="none" stroke="${TILE_RING_COLOR}" stroke-width="${ringWidth}"/>`;
const tile = favicon
  .replace(/<style>.*?<\/style>/s, '')
  .replaceAll('#121214', TILE_COLOR)
  .replace('rx="25"', `rx="${TILE_RADIUS_PERCENT}"`)
  .replace('</svg>', `${ring}</svg>`);
const outputDirectory = join(APP_ROOT, 'public/launch');
await mkdir(outputDirectory, { recursive: true });

function renderTile(tileSize) {
  return sharp(Buffer.from(tile), { density: 72 * (tileSize / 32) })
    .resize(tileSize, tileSize)
    .png()
    .toBuffer();
}

for (const { width, height, pixelRatio } of devices) {
  const canvasWidth = width * pixelRatio;
  const canvasHeight = height * pixelRatio;
  const tileSize = markSize * pixelRatio;
  const tileImage = await renderTile(tileSize);
  await sharp({
    create: { width: canvasWidth, height: canvasHeight, channels: 3, background: BACKGROUND },
  })
    .composite([
      {
        input: tileImage,
        left: Math.round((canvasWidth - tileSize) / 2),
        top: Math.round((canvasHeight - tileSize) / 2),
      },
    ])
    .png({ compressionLevel: 9, palette: true })
    .toFile(join(outputDirectory, `${canvasWidth}x${canvasHeight}.png`));
}
