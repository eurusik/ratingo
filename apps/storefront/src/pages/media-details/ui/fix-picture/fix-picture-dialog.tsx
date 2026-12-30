'use client';

import { useRef, useState, type ReactNode } from 'react';
import {
  FixDialog,
  FixRules,
  LostAccessNotice,
  NO_TEXT_LANGUAGE,
  pictureKindOf,
  type FixPlace,
  type PublishedFix,
  type SiteContext,
} from '@/entities/fix';
import type { ImageKind, ImageUrls, PictureFixField, TitleImage } from '@/shared/api';
import { DESKTOP_MEDIA_QUERY } from '@/shared/config';
import { useTranslation } from '@/shared/i18n';
import { useMediaQuery } from '@/shared/lib';
import { SectionError, SegmentedFilterSkeleton, SheetAction } from '@/shared/ui';
import {
  countInLanguage,
  imagesInLanguage,
  languageOptions,
  type LanguageFilter as Filter,
} from '@/pages/media-details/model/fix-picture/picture-languages';
import { useDialogSteps } from '@/pages/media-details/model/fix-steps/use-dialog-steps';
import { useFixPicture } from '@/pages/media-details/model/fix-picture/use-fix-picture';
import { useTitleImages } from '@/pages/media-details/model/fix-picture/use-title-images';
import { StepBar } from '../fix-steps/step-bar';
import { StepScreen } from '../fix-steps/step-screen';
import { LanguageFilter, LanguageStep } from './language-filter';
import { PICTURES_AT_ONCE, PictureGrid, PictureGridSkeleton } from './picture-grid';
import { PictureConflict } from './picture-conflict';
import { PosterPreview } from './poster-preview';

type PictureStep = 'grid' | 'languages' | 'preview' | 'conflict';

const FILTER_WIDTHS = ['w-20', 'w-24', 'w-32'] as const;

function Rule({ children }: { children: string }) {
  return <p className="text-[15px] leading-snug text-muted">{children}</p>;
}

function NoPictures({ kind, hasFilter }: { kind: ImageKind; hasFilter: boolean }) {
  const { dict } = useTranslation();
  const { empty } = dict.fixPicture;

  return <h3 className="pt-2 text-lg font-bold">{hasFilter ? empty.language : empty[kind]}</h3>;
}

export interface FixPictureDialogProps {
  place: FixPlace;
  field: PictureFixField;
  context: SiteContext;
  isOpen: boolean;
  renderPagePreview: (image: ImageUrls) => ReactNode;
  onSheetSettledOpen?: () => void;
  onPublished: (published: PublishedFix[], isFirstEver: boolean) => void;
  onBack: () => void;
  onClose: () => void;
}

export function FixPictureDialog({
  place,
  field,
  context,
  isOpen,
  renderPagePreview,
  onSheetSettledOpen,
  onPublished,
  onBack,
  onClose,
}: FixPictureDialogProps) {
  const { dict, locale } = useTranslation();
  const copy = dict.fixPicture;
  const kind = pictureKindOf(field);
  const isDesktop = useMediaQuery(DESKTOP_MEDIA_QUERY);
  const images = useTitleImages(place.mediaItemId, kind, isOpen);
  const { step, motion, goForward, goToFirst: goToGrid } = useDialogSteps<PictureStep>('grid');
  const [filter, setFilter] = useState<Filter>(null);
  const [shown, setShown] = useState(PICTURES_AT_ONCE);
  const gridScroll = useRef(0);
  const fix = useFixPicture({
    place,
    field,
    context,
    onPublished,
    onConflict: () => goForward('conflict'),
    onPictureGone: () => void images.refetch(),
  });
  const { current, picked } = fix;
  const found = images.data?.tmdb ?? [];
  const inFilter = imagesInLanguage(found, filter);
  const isCurrentInFilter = filter === null || inFilter.some(({ path }) => path === current?.path);
  const choices = inFilter.filter(({ path }) => path !== current?.path);
  const hasNothing = choices.length === 0 && !(isCurrentInFilter && current?.image);
  const hasFailed = images.data ? images.data.hasTmdbFailed && found.length === 0 : images.isError;
  const error = fix.problem
    ? copy.problems[fix.problem]
    : fix.hasFailed && !fix.hasLostAccess
      ? dict.fixText.failed
      : null;

  const changeFilter = (next: Filter) => {
    setFilter(next);
    setShown(PICTURES_AT_ONCE);
    gridScroll.current = 0;
  };
  const pick = (picture: TitleImage) => {
    fix.pick(picture);
    goForward('preview');
  };
  const languages = {
    options: languageOptions(found, locale),
    total: found.length,
    filter,
    onChange: changeFilter,
  };
  const lostAccess = fix.hasLostAccess ? <LostAccessNotice text={copy.lostAccess} /> : null;

  const grid = () => {
    if (hasFailed) {
      return (
        lostAccess ?? (
          <SectionError
            title={copy.loadFailed[kind]}
            onRetry={() => void images.refetch()}
            isRetrying={images.isFetching}
          />
        )
      );
    }
    if (!images.data) {
      return (
        <>
          {kind === 'poster' ? <SegmentedFilterSkeleton widths={FILTER_WIDTHS} /> : null}
          <PictureGridSkeleton kind={kind} />
        </>
      );
    }
    return (
      <>
        {lostAccess}
        {kind === 'poster' && found.length > 0 ? (
          <LanguageFilter
            {...languages}
            withoutText={countInLanguage(found, NO_TEXT_LANGUAGE)}
            onOpenStep={isDesktop ? undefined : () => goForward('languages')}
          />
        ) : null}
        {hasNothing ? (
          <NoPictures kind={kind} hasFilter={filter !== null} />
        ) : (
          <PictureGrid
            key={filter}
            kind={kind}
            current={isCurrentInFilter ? (current ?? null) : null}
            pictures={choices}
            picked={picked}
            shown={shown}
            onShowMore={() => setShown((count) => count + PICTURES_AT_ONCE)}
            onPick={pick}
          />
        )}
      </>
    );
  };

  const title = step === 'languages' ? copy.filter.pickLanguage : copy.title[kind];

  return (
    <FixDialog
      title={title}
      isOpen={isOpen}
      isWide
      hasSteps
      isBusy={fix.isPublishing}
      hasUnsaved={step === 'preview' || step === 'conflict'}
      keepsUnsavedOnBack
      leaveCopy={copy.leave}
      onSheetSettledOpen={onSheetSettledOpen}
      onBack={step === 'grid' ? onBack : goToGrid}
      onClose={onClose}
    >
      <div className="-mx-4 flex flex-1 flex-col overflow-x-clip px-4 md:mx-0 md:px-0">
        {step === 'grid' ? (
          <StepScreen key="grid" label={title} motion={motion} keptScroll={gridScroll}>
            <div className="flex items-start justify-between gap-3 md:items-center">
              <Rule>{copy.rule[kind]}</Rule>
              <FixRules topic={kind} />
            </div>
            {grid()}
          </StepScreen>
        ) : null}
        {step === 'languages' ? (
          <StepScreen key="languages" label={title} motion={motion}>
            <LanguageStep
              {...languages}
              onChange={(next) => {
                changeFilter(next);
                goToGrid();
              }}
            />
          </StepScreen>
        ) : null}
        {step === 'preview' && picked ? (
          <StepScreen key="preview" label={title} motion={motion}>
            {lostAccess}
            {kind === 'poster' ? (
              <PosterPreview picture={picked} current={current?.image ?? null} />
            ) : (
              <>
                <Rule>{copy.preview.pageRule}</Rule>
                {renderPagePreview(picked.image)}
              </>
            )}
            <StepBar error={error}>
              <SheetAction
                isPending={fix.isPublishing}
                isDisabled={fix.hasLostAccess || fix.problem !== undefined}
                onPress={fix.publish}
              >
                {fix.isPublishing ? dict.fixText.publishing : dict.fixText.publish}
              </SheetAction>
            </StepBar>
          </StepScreen>
        ) : null}
        {step === 'conflict' && picked && current ? (
          <StepScreen key="conflict" label={title} motion={motion}>
            {lostAccess}
            <PictureConflict
              kind={kind}
              current={current}
              picked={picked}
              error={error}
              isPublishing={fix.isPublishing}
              isDisabled={fix.hasLostAccess || fix.problem !== undefined}
              onPublish={fix.publish}
              onKeepSite={onClose}
              onPickAnother={goToGrid}
            />
          </StepScreen>
        ) : null}
      </div>
    </FixDialog>
  );
}
