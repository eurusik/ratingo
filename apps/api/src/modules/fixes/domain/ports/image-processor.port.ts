import type { ImageArea, ImageRendition, MeasuredImage } from '../entities/uploaded-image.entity';

export const IMAGE_PROCESSOR_PORT = Symbol('IMAGE_PROCESSOR_PORT');

export interface RenderedImage {
  size: string;
  content: Buffer;
}

export interface IImageProcessorPort {
  isAvailable(): boolean;
  measure(file: Buffer): Promise<MeasuredImage | null>;
  render(
    file: Buffer,
    options: { area: ImageArea; renditions: readonly ImageRendition[] },
  ): Promise<RenderedImage[] | null>;
}
