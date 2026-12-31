import type { OwnImageFile } from '@/modules/fixes/domain/entities/own-image-file.entity';

export function toImageKey({ size, name }: OwnImageFile): string {
  return `media-images/${size}/${name}`;
}
