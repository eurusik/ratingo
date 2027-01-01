import { Inject, Injectable, Logger } from '@nestjs/common';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { NotFoundException } from '@/common/exceptions';
import { errorMessage } from '@/common/utils/error.utils';
import { withTimeout } from '@/common/utils/with-timeout.util';
import { CATALOG_LANGUAGES_PORT, type ICatalogLanguages } from '@/modules/catalog-policy/public';
import type { PictureFixField } from '@/modules/fixes/domain/constants/fix.constants';
import {
  ImageKind,
  ImageOrigin,
  type ImageKindType,
} from '@/modules/fixes/domain/constants/image.constants';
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

const REPLACED_IMAGES_TIMEOUT_MS = 2_000;

type TitleReader = () => Promise<IllustratedTitle>;
type SourceReader = () => Promise<TitleImages>;

interface SourceChoice {
  path: string;
  readTitle: TitleReader;
  readSource: SourceReader;
}

export interface ImageChoice {
  current: string | null;
  currentMobile: string | null;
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
    const { originalLanguage, mobileBackdrop } = title;
    return {
      current: title.shown[kind],
      currentMobile: kind === ImageKind.BACKDROP ? mobileBackdrop : null,
      own: own.filter(({ language }) => !isBlockedLanguage(language, blockedLanguages)),
      images: found ? arrangeImages(found[kind], { kind, originalLanguage, blockedLanguages }) : [],
      hasSourceFailed: found === null,
      originalLanguage,
      blockedLanguages: [...blockedLanguages],
    };
  }

  async choose(mediaItemId: string, changes: readonly DirectChange[]): Promise<ChosenImage[]> {
    const readTitle = this.openTitle(mediaItemId);
    const readSource = this.openSource(readTitle);
    const chosen: (ChosenImage | null)[] = [];
    for (const { field, value, language } of changes) {
      if (value === null || !isPictureField(field)) continue;
      chosen.push(
        isOwnImagePath(value)
          ? await this.chooseUpload(mediaItemId, field, { path: value, language })
          : await this.chooseImage(mediaItemId, field, { path: value, readTitle, readSource }),
      );
    }
    return [
      ...chosen.filter((image) => image !== null),
      ...(await this.findReplaced(mediaItemId, changes, readSource)),
    ];
  }

  private openTitle(mediaItemId: string): TitleReader {
    let title: Promise<IllustratedTitle> | undefined;
    return () => (title ??= this.findTitle(mediaItemId));
  }

  private openSource(readTitle: TitleReader): SourceReader {
    let answer: Promise<TitleImages> | undefined;
    const ask: SourceReader = async () => this.source.listImages(await readTitle());
    return () => (answer ??= ask());
  }

  private async findReplaced(
    mediaItemId: string,
    changes: readonly DirectChange[],
    readSource: SourceReader,
  ): Promise<ChosenImage[]> {
    const unknown: Pick<ChosenImage, 'kind' | 'path'>[] = [];
    for (const { field, seen, value } of changes) {
      if (!isPictureField(field) || value === null || seen === null) continue;
      if (seen === value || isOwnImagePath(seen)) continue;
      const kind = PICTURE_FIELDS[field].imageKind;
      const known = await this.images.findImage({ mediaItemId, kind, path: seen });
      if (!known) unknown.push({ kind, path: seen });
    }
    if (unknown.length === 0) return [];
    try {
      const found = await withTimeout(
        readSource(),
        REPLACED_IMAGES_TIMEOUT_MS,
        `no answer in ${REPLACED_IMAGES_TIMEOUT_MS} ms`,
      );
      return unknown.flatMap(({ kind, path }) => {
        const image = found[kind].find((candidate) => candidate.path === path);
        return image ? toSourceImage(kind, image) : [];
      });
    } catch (error) {
      this.logger.warn({
        message: 'fixes.replaced_images_failed',
        mediaItemId,
        reason: errorMessage(error),
      });
      return [];
    }
  }

  private async chooseImage(
    mediaItemId: string,
    field: PictureFixField,
    { path, readTitle, readSource }: SourceChoice,
  ): Promise<ChosenImage | null> {
    const kind = PICTURE_FIELDS[field].imageKind;
    const known = await this.images.findImage({ mediaItemId, kind, path });
    if (!known && isShownNow(await readTitle(), kind, path)) return null;
    const image = known ?? (await readSource())[kind].find((candidate) => candidate.path === path);
    if (!image) throw toInvalidValue(field, FixValueProblem.IMAGE_UNKNOWN);
    if (isBlockedLanguage(image.language, await this.languages.listBlockedLanguages())) {
      throw toInvalidValue(field, FixValueProblem.LANGUAGE_BLOCKED);
    }
    return toSourceImage(kind, image);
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

function isShownNow(
  { shown, mobileBackdrop }: IllustratedTitle,
  kind: ImageKindType,
  path: string,
): boolean {
  return shown[kind] === path || (kind === ImageKind.BACKDROP && mobileBackdrop === path);
}

function toSourceImage(
  kind: ImageKindType,
  { path, language, width, height }: TitleImage,
): ChosenImage {
  return { kind, origin: ImageOrigin.TMDB, path, language, width, height };
}
