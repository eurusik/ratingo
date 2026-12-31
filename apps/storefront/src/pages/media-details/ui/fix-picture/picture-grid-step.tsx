'use client';

import type { ReactNode } from 'react';
import { NO_TEXT_LANGUAGE } from '@/entities/fix';
import type { FixablePicture, ImageKind, TitleImage, TitleImages } from '@/shared/api';
import { isOwnImagePath } from '@/shared/config';
import { useTranslation } from '@/shared/i18n';
import { SectionError, SegmentedFilterSkeleton } from '@/shared/ui';
import {
  OWN_PICTURES,
  countInFilter,
  imagesInFilter,
  isLanguage,
  type LanguageFilter as Filter,
  type LanguageOption,
} from '@/pages/media-details/model/fix-picture/picture-languages';
import { LanguageFilter } from './language-filter';
import { PictureGrid, PictureGridSkeleton } from './picture-grid';
import { PictureUpload, type PictureUploadProps } from './picture-upload';

const FILTER_WIDTHS = ['w-20', 'w-24', 'w-32'] as const;

interface NoPicturesProps {
  kind: ImageKind;
  isLanguagePicked: boolean;
  upload: ReactNode;
}

function NoPictures({ kind, isLanguagePicked, upload }: NoPicturesProps) {
  const { title, text } = useTranslation().dict.fixPicture.empty;

  return (
    <>
      <div className="flex flex-col gap-1 pt-2">
        <h3 className="text-lg font-bold">{isLanguagePicked ? title.language : title[kind]}</h3>
        {upload ? <p className="text-[15px] leading-snug text-muted">{text[kind]}</p> : null}
      </div>
      {upload}
    </>
  );
}

interface PictureGridStepProps {
  kind: ImageKind;
  images: TitleImages | undefined;
  pictures: readonly TitleImage[];
  hasFailed: boolean;
  isRetrying: boolean;
  current: FixablePicture | undefined;
  picked: TitleImage | undefined;
  languages: {
    options: LanguageOption[];
    total: number;
    filter: Filter;
    onChange: (filter: Filter) => void;
  };
  shown: number;
  upload: PictureUploadProps | null;
  onOpenLanguages?: () => void;
  onRetry: () => void;
  onShowMore: () => void;
  onPick: (picture: TitleImage) => void;
}

export function PictureGridStep({
  kind,
  images,
  pictures,
  hasFailed,
  isRetrying,
  current,
  picked,
  languages,
  shown,
  upload,
  onOpenLanguages,
  onRetry,
  onShowMore,
  onPick,
}: PictureGridStepProps) {
  const { dict } = useTranslation();
  const { filter } = languages;
  const failure = hasFailed ? (
    <SectionError
      title={dict.fixPicture.loadFailed[kind]}
      onRetry={onRetry}
      isRetrying={isRetrying}
    />
  ) : null;

  if (!images) {
    return (
      failure ?? (
        <>
          {kind === 'poster' ? <SegmentedFilterSkeleton widths={FILTER_WIDTHS} /> : null}
          <PictureGridSkeleton kind={kind} />
        </>
      )
    );
  }

  const inFilter = imagesInFilter(pictures, filter);
  const listedCurrent = pictures.find(({ path }) => path === current?.path);
  const isCurrentInFilter =
    filter === null || (listedCurrent !== undefined && inFilter.includes(listedCurrent));
  const choices = inFilter.filter((picture) => picture !== listedCurrent);
  const hasNothing = choices.length === 0 && !(isCurrentInFilter && current?.image);
  const canEditCurrent =
    kind === 'poster' && listedCurrent !== undefined && isOwnImagePath(listedCurrent.path);
  const wideUpload = upload ? <PictureUpload {...upload} isWide /> : null;

  return (
    <>
      {kind === 'poster' && pictures.length > 0 ? (
        <LanguageFilter
          {...languages}
          withoutText={countInFilter(pictures, NO_TEXT_LANGUAGE)}
          own={countInFilter(pictures, OWN_PICTURES)}
          onOpenStep={onOpenLanguages}
        />
      ) : null}
      {hasNothing && failure ? wideUpload : null}
      {hasNothing && !failure ? (
        <NoPictures kind={kind} isLanguagePicked={isLanguage(filter)} upload={wideUpload} />
      ) : null}
      {hasNothing ? null : (
        <PictureGrid
          key={filter}
          kind={kind}
          upload={upload ? <PictureUpload {...upload} /> : null}
          current={isCurrentInFilter ? (current ?? null) : null}
          currentLanguage={listedCurrent?.language ?? null}
          pictures={choices}
          picked={picked}
          shown={shown}
          onShowMore={onShowMore}
          onPick={onPick}
          onEditCurrent={canEditCurrent ? () => onPick(listedCurrent) : undefined}
        />
      )}
      {failure}
    </>
  );
}
