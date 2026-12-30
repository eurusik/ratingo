import { Inject, Injectable, Logger } from '@nestjs/common';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { NotFoundException } from '@/common/exceptions';
import { errorMessage } from '@/common/utils/error.utils';
import { CATALOG_LANGUAGES_PORT, type ICatalogLanguages } from '@/modules/catalog-policy/public';
import type { PictureFixField } from '@/modules/fixes/domain/constants/fix.constants';
import { ImageOrigin, type ImageKindType } from '@/modules/fixes/domain/constants/image.constants';
import type {
  ChosenImage,
  IllustratedTitle,
  RatedImage,
  TitleImage,
  TitleImages,
} from '@/modules/fixes/domain/entities/title-image.entity';
import { FixValueProblem } from '@/modules/fixes/domain/errors/fix.errors';
import { isPictureField, PICTURE_FIELDS } from '@/modules/fixes/domain/policies/fix-field.registry';
import { acceptLanguage } from '@/modules/fixes/domain/policies/language-choice.policy';
import { isOwnImagePath } from '@/modules/fixes/domain/policies/own-image-file.policy';
import {
  arrangeImages,
  isBlockedLanguage,
} from '@/modules/fixes/domain/policies/title-image-list.policy';
import {
  type ITitleImagesPort,
  TITLE_IMAGES_PORT,
} from '@/modules/fixes/domain/ports/title-images.port';
import type { DirectChange } from '@/modules/fixes/domain/repositories/fix.repository.interface';
import {
  type IImageRepository,
  IMAGE_REPOSITORY,
} from '@/modules/fixes/domain/repositories/image.repository.interface';

import { refuseBadValue, toInvalidValue } from '../errors/invalid-fix-value.exception';

export interface ImageChoice {
  current: string | null;
  own: TitleImage[];
  images: RatedImage[];
  hasSourceFailed: boolean;
  originalLanguage: string | null;
  blockedLanguages: string[];
}

@Injectable()
export class TitleImagesService {
  private readonly logger = new Logger(TitleImagesService.name);

  constructor(
    @Inject(IMAGE_REPOSITORY)
    private readonly images: IImageRepository,
    @Inject(TITLE_IMAGES_PORT)
    private readonly source: ITitleImagesPort,
    @Inject(CATALOG_LANGUAGES_PORT)
    private readonly languages: ICatalogLanguages,
  ) {}

  async list(mediaItemId: string, kind: ImageKindType): Promise<ImageChoice> {
    const title = await this.findTitle(mediaItemId);
    const [found, own, blockedLanguages] = await Promise.all([
      this.listFromSource(mediaItemId, title),
      this.images.listUploads(mediaItemId, kind),
      this.languages.listBlockedLanguages(),
    ]);
    const { originalLanguage } = title;
    return {
      current: title.shown[kind],
      own: own.filter(({ language }) => !isBlockedLanguage(language, blockedLanguages)),
      images: found ? arrangeImages(found[kind], { kind, originalLanguage, blockedLanguages }) : [],
      hasSourceFailed: found === null,
      originalLanguage,
      blockedLanguages: [...blockedLanguages],
    };
  }

  async choose(mediaItemId: string, changes: readonly DirectChange[]): Promise<ChosenImage[]> {
    const chosen: ChosenImage[] = [];
    for (const { field, value, language } of changes) {
      if (value === null || !isPictureField(field)) continue;
      chosen.push(
        isOwnImagePath(value)
          ? await this.chooseUpload(mediaItemId, field, { path: value, language })
          : await this.chooseImage(mediaItemId, field, value),
      );
    }
    return chosen;
  }

  private async chooseImage(
    mediaItemId: string,
    field: PictureFixField,
    path: string,
  ): Promise<ChosenImage> {
    const kind = PICTURE_FIELDS[field].imageKind;
    const image =
      (await this.images.findImage({ mediaItemId, kind, path })) ??
      (await this.findInSource(mediaItemId, kind, path));
    if (!image) throw toInvalidValue(field, FixValueProblem.IMAGE_UNKNOWN);
    if (isBlockedLanguage(image.language, await this.languages.listBlockedLanguages())) {
      throw toInvalidValue(field, FixValueProblem.LANGUAGE_BLOCKED);
    }
    const { language, width, height } = image;
    return { kind, origin: ImageOrigin.TMDB, path, language, width, height };
  }

  private async chooseUpload(
    mediaItemId: string,
    field: PictureFixField,
    { path, language }: { path: string; language: string | undefined },
  ): Promise<ChosenImage> {
    const kind = PICTURE_FIELDS[field].imageKind;
    const image = await this.images.findImage({ mediaItemId, kind, path });
    if (!image) throw toInvalidValue(field, FixValueProblem.IMAGE_NOT_READY);
    const { width, height } = image;
    const blockedLanguages = await this.languages.listBlockedLanguages();
    return {
      kind,
      origin: ImageOrigin.UPLOAD,
      path,
      language: refuseBadValue(() => acceptLanguage(field, language, blockedLanguages)),
      width,
      height,
    };
  }

  private async findInSource(
    mediaItemId: string,
    kind: ImageKindType,
    path: string,
  ): Promise<TitleImage | null> {
    const found = await this.source.listImages(await this.findTitle(mediaItemId));
    return found[kind].find((image) => image.path === path) ?? null;
  }

  private async listFromSource(
    mediaItemId: string,
    title: IllustratedTitle,
  ): Promise<TitleImages | null> {
    try {
      return await this.source.listImages(title);
    } catch (error) {
      this.logger.warn({
        message: 'fixes.title_images_failed',
        mediaItemId,
        reason: errorMessage(error),
      });
      return null;
    }
  }

  private async findTitle(mediaItemId: string): Promise<IllustratedTitle> {
    const title = await this.images.findTitle(mediaItemId);
    if (!title) {
      throw new NotFoundException(ErrorCode.MEDIA_NOT_FOUND, 'Media not found', { mediaItemId });
    }
    return title;
  }
}
