import { createHash, randomUUID } from 'node:crypto';

import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { AppException, FeatureDisabledException, NotFoundException } from '@/common/exceptions';
import type { ImageKindType } from '@/modules/fixes/domain/constants/image.constants';
import type { ImageArea, ImageSize } from '@/modules/fixes/domain/entities/uploaded-image.entity';
import {
  FixValueProblem,
  type FixValueProblemType,
} from '@/modules/fixes/domain/errors/fix.errors';
import { toPictureField } from '@/modules/fixes/domain/policies/fix-field.registry';
import {
  isAcceptedFormat,
  sniffImageFormat,
} from '@/modules/fixes/domain/policies/image-format.policy';
import { decideImageShape } from '@/modules/fixes/domain/policies/image-shape.policy';
import {
  listRenditions,
  toOwnImageName,
  toOwnImagePath,
  toStoredSize,
} from '@/modules/fixes/domain/policies/own-image-file.policy';
import {
  type IImageProcessorPort,
  IMAGE_PROCESSOR_PORT,
} from '@/modules/fixes/domain/ports/image-processor.port';
import {
  IMAGE_STORE_PORT,
  type IImageStorePort,
} from '@/modules/fixes/domain/ports/image-store.port';
import {
  type IImageUploadRepository,
  IMAGE_UPLOAD_REPOSITORY,
} from '@/modules/fixes/domain/repositories/image-upload.repository.interface';
import {
  type IImageRepository,
  IMAGE_REPOSITORY,
} from '@/modules/fixes/domain/repositories/image.repository.interface';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';

import { toInvalidValue } from '../errors/invalid-fix-value.exception';

const MAX_PARALLEL_UPLOADS = 2;

export interface ImageUploadCommand {
  mediaItemId: string;
  kind: ImageKindType;
  file: Buffer;
  actorId: string;
}

export interface SavedUpload extends ImageSize {
  path: string;
  wasCropped: boolean;
}

@Injectable()
export class ImageUploadsService {
  private readonly logger = new Logger(ImageUploadsService.name);
  private running = 0;

  constructor(
    @Inject(IMAGE_REPOSITORY)
    private readonly images: IImageRepository,
    @Inject(IMAGE_UPLOAD_REPOSITORY)
    private readonly uploads: IImageUploadRepository,
    @Inject(IMAGE_STORE_PORT)
    private readonly store: IImageStorePort,
    @Inject(IMAGE_PROCESSOR_PORT)
    private readonly processor: IImageProcessorPort,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  isAvailable(): boolean {
    return this.store.isEnabled && this.processor.isAvailable();
  }

  async upload(command: ImageUploadCommand): Promise<SavedUpload> {
    if (!this.isAvailable()) {
      throw new FeatureDisabledException('Image uploads are not available');
    }
    if (this.running >= MAX_PARALLEL_UPLOADS) {
      throw new AppException(
        ErrorCode.RATE_LIMITED,
        'Other pictures are being processed',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    this.running += 1;
    try {
      return await this.save(command);
    } finally {
      this.running -= 1;
    }
  }

  refuse(
    { mediaItemId, kind }: Pick<ImageUploadCommand, 'mediaItemId' | 'kind'>,
    problem: FixValueProblemType,
    details: Record<string, unknown> = {},
  ): AppException {
    this.logger.warn({ message: 'images.upload_refused', mediaItemId, kind, problem, ...details });
    return toInvalidValue(toPictureField(kind), problem, details);
  }

  private async save(command: ImageUploadCommand): Promise<SavedUpload> {
    const { mediaItemId, kind, file, actorId } = command;
    if (!(await this.images.findTitle(mediaItemId))) {
      throw new NotFoundException(ErrorCode.MEDIA_NOT_FOUND, 'Media not found', { mediaItemId });
    }
    const { area, isCropped } = await this.examine(command);
    const id = randomUUID();
    const upload = await this.uploads.registerUpload({
      id,
      mediaItemId,
      kind,
      path: toOwnImagePath(kind, id),
      contentHash: createHash('sha256').update(file).digest('hex'),
      ...toStoredSize(kind, area),
      actorId,
      now: this.clock.now(),
    });
    const { path, width, height } = upload;
    if (!upload.isReady) await this.storeFiles(command, upload, area);
    return { path, width, height, wasCropped: isCropped };
  }

  private async examine(
    command: ImageUploadCommand,
  ): Promise<{ area: ImageArea; isCropped: boolean }> {
    const { file, kind } = command;
    const sniffed = sniffImageFormat(file);
    if (sniffed !== null && !isAcceptedFormat(sniffed)) {
      throw this.refuse(command, FixValueProblem.UNSUPPORTED_FORMAT, { format: sniffed });
    }
    const measured = sniffed && (await this.processor.measure(file));
    if (!measured) throw this.refuse(command, FixValueProblem.NOT_IMAGE);
    const { width, height, format, isAnimated } = measured;
    if (isAnimated || !isAcceptedFormat(format)) {
      throw this.refuse(command, FixValueProblem.UNSUPPORTED_FORMAT, { format, isAnimated });
    }
    const shape = decideImageShape(kind, measured);
    if (shape.problem !== null) throw this.refuse(command, shape.problem, { width, height });
    return shape;
  }

  private async storeFiles(
    command: ImageUploadCommand,
    { id, path }: { id: string; path: string },
    area: ImageArea,
  ): Promise<void> {
    const rendered = await this.processor.render(command.file, {
      area,
      renditions: listRenditions(command.kind),
    });
    if (!rendered) throw this.refuse(command, FixValueProblem.NOT_IMAGE);
    const name = toOwnImageName(path);
    await Promise.all(rendered.map(({ size, content }) => this.store.put({ size, name }, content)));
    if (!(await this.uploads.markReady(id, this.clock.now()))) {
      throw this.refuse(command, FixValueProblem.IMAGE_NOT_READY);
    }
  }
}
