import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';

import { FeatureDisabledException } from '@/common/exceptions';
import { errorMessage } from '@/common/utils/error.utils';
import { loadSharp, type SharpLibrary } from '@/common/utils/load-sharp';
import {
  ImageFormat,
  type ImageFormatType,
} from '@/modules/fixes/domain/constants/image.constants';
import type {
  ImageArea,
  ImageRendition,
  MeasuredImage,
} from '@/modules/fixes/domain/entities/uploaded-image.entity';
import type {
  IImageProcessorPort,
  RenderedImage,
} from '@/modules/fixes/domain/ports/image-processor.port';

const MAX_INPUT_PIXELS = 40_000_000;
const READ_OPTIONS = { limitInputPixels: MAX_INPUT_PIXELS, failOn: 'error' } as const;
const JPEG_OPTIONS = { quality: 85, mozjpeg: true } as const;
const TRANSPARENT_PARTS_COLOR = '#000000';
const KNOWN_FORMATS: readonly string[] = Object.values(ImageFormat);

@Injectable()
export class SharpImageProcessorAdapter implements IImageProcessorPort, OnModuleInit {
  private readonly logger = new Logger(SharpImageProcessorAdapter.name);
  private sharp: SharpLibrary | null = null;

  async onModuleInit(): Promise<void> {
    try {
      const sharp = await loadSharp();
      sharp.concurrency(1);
      sharp.cache(false);
      this.sharp = sharp;
    } catch (error) {
      this.logger.error({ message: 'images.processor_unavailable', reason: errorMessage(error) });
    }
  }

  isAvailable(): boolean {
    return this.sharp !== null;
  }

  measure(file: Buffer): Promise<MeasuredImage | null> {
    return this.decode('measure', async (sharp) => {
      const { format, pages, autoOrient } = await sharp(file, READ_OPTIONS).metadata();
      return {
        width: autoOrient.width,
        height: autoOrient.height,
        format: isKnownFormat(format) ? format : null,
        isAnimated: (pages ?? 1) > 1,
      };
    });
  }

  render(
    file: Buffer,
    { area, renditions }: { area: ImageArea; renditions: readonly ImageRendition[] },
  ): Promise<RenderedImage[] | null> {
    return this.decode('render', async (sharp) => {
      const { data, info } = await sharp(file, READ_OPTIONS)
        .autoOrient()
        .extract(area)
        .resize({
          width: Math.max(...renditions.map(({ maxWidth }) => maxWidth)),
          withoutEnlargement: true,
        })
        .flatten({ background: TRANSPARENT_PARTS_COLOR })
        .toColourspace('srgb')
        .raw({ depth: 'uchar' })
        .toBuffer({ resolveWithObject: true });
      const raw = { width: info.width, height: info.height, channels: info.channels };
      const rendered: RenderedImage[] = [];
      for (const { size, maxWidth } of renditions) {
        const content = await sharp(data, { raw })
          .resize({ width: maxWidth, withoutEnlargement: true })
          .jpeg(JPEG_OPTIONS)
          .toBuffer();
        rendered.push({ size, content });
      }
      return rendered;
    });
  }

  private async decode<Result>(
    action: string,
    work: (sharp: SharpLibrary) => Promise<Result>,
  ): Promise<Result | null> {
    if (!this.sharp) throw new FeatureDisabledException('Image processor is not loaded');
    try {
      return await work(this.sharp);
    } catch (error) {
      this.logger.warn({ message: 'images.unreadable', action, reason: errorMessage(error) });
      return null;
    }
  }
}

function isKnownFormat(format: string | undefined): format is ImageFormatType {
  return format !== undefined && KNOWN_FORMATS.includes(format);
}
