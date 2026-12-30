import { ImageFormat, type ImageFormatType } from '../constants/image.constants';

const ACCEPTED_FORMATS: readonly ImageFormatType[] = [
  ImageFormat.JPEG,
  ImageFormat.PNG,
  ImageFormat.WEBP,
];

const FORMAT_BY_BRAND: Readonly<Record<string, ImageFormatType>> = {
  avif: ImageFormat.AVIF,
  avis: ImageFormat.AVIF,
  heic: ImageFormat.HEIC,
  heix: ImageFormat.HEIC,
  heim: ImageFormat.HEIC,
  heis: ImageFormat.HEIC,
  hevc: ImageFormat.HEIC,
  hevx: ImageFormat.HEIC,
  mif1: ImageFormat.HEIC,
  msf1: ImageFormat.HEIC,
};

const SIGNATURES: readonly (readonly [signature: string, format: ImageFormatType])[] = [
  ['\xff\xd8\xff', ImageFormat.JPEG],
  ['\x89PNG\r\n\x1a\n', ImageFormat.PNG],
  ['GIF8', ImageFormat.GIF],
  ['II*\0', ImageFormat.TIFF],
  ['MM\0*', ImageFormat.TIFF],
];

const CONTAINER = { start: 4, end: 8 } as const;
const BRAND = { start: 8, end: 12 } as const;

export function isAcceptedFormat(format: ImageFormatType | null): boolean {
  return format !== null && ACCEPTED_FORMATS.includes(format);
}

export function sniffImageFormat(file: Uint8Array): ImageFormatType | null {
  const head = String.fromCharCode(...file.subarray(0, BRAND.end));
  const container = head.slice(CONTAINER.start, CONTAINER.end);
  const brand = head.slice(BRAND.start, BRAND.end);
  if (container === 'ftyp') return FORMAT_BY_BRAND[brand] ?? null;
  if (head.startsWith('RIFF') && brand === 'WEBP') return ImageFormat.WEBP;
  return SIGNATURES.find(([signature]) => head.startsWith(signature))?.[1] ?? null;
}
