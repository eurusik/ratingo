'use client';

import { useMemo, useRef, useState } from 'react';
import { toast } from '@heroui/react';
import {
  FixDialog,
  FixRules,
  LostAccessNotice,
  type FixPlace,
  type PublishedFix,
  type SiteContext,
} from '@/entities/fix';
import type { ImageKind, TitleImage } from '@/shared/api';
import { DESKTOP_MEDIA_QUERY, isOwnImagePath } from '@/shared/config';
import { interpolate, useTranslation } from '@/shared/i18n';
import { useMediaQuery } from '@/shared/lib';
import { SheetAction } from '@/shared/ui';
import { languageChoices } from '@/pages/media-details/model/fix-language/language-choices';
import {
  languageOptions,
  type LanguageFilter as Filter,
} from '@/pages/media-details/model/fix-picture/picture-languages';
import { useDialogSteps } from '@/pages/media-details/model/fix-steps/use-dialog-steps';
import { useFixPoster } from '@/pages/media-details/model/fix-picture/use-fix-poster';
import { isRefused, useOwnPicture } from '@/pages/media-details/model/fix-picture/use-own-picture';
import { usePictureIntake } from '@/pages/media-details/model/fix-picture/use-picture-intake';
import { useTitleImages } from '@/pages/media-details/model/fix-picture/use-title-images';
import { LanguagePopoverField, LanguageStepField } from '../fix-language/language-field';
import { LanguageStep } from '../fix-language/language-step';
import { StepBar } from '../fix-steps/step-bar';
import { StepRule } from '../fix-steps/step-rule';
import { StepScreen } from '../fix-steps/step-screen';
import { LanguageFilterStep } from './language-filter';
import { OwnPosterView } from './own-poster-view';
import { PICTURES_AT_ONCE } from './picture-grid';
import { PictureGridStep } from './picture-grid-step';
import { PosterConflict } from './poster-conflict';
import { PictureUpload, usePictureInput } from './picture-upload';
import { PosterPreview } from './poster-preview';
import { SendingProgress } from './sending-progress';

const KIND = 'poster' as const satisfies ImageKind;

type PictureStep = 'grid' | 'filter' | 'preview' | 'own' | 'language' | 'conflict';

export interface FixPosterDialogProps {
  place: FixPlace;
  context: SiteContext;
  isOpen: boolean;
  onSheetSettledOpen?: () => void;
  onPublished: (published: PublishedFix[], isFirstEver: boolean) => void;
  onBack: () => void;
  onClose: () => void;
}

export function FixPosterDialog({
  place,
  context,
  isOpen,
  onSheetSettledOpen,
  onPublished,
  onBack,
  onClose,
}: FixPosterDialogProps) {
  const { dict, locale } = useTranslation();
  const copy = dict.fixPicture;
  const isDesktop = useMediaQuery(DESKTOP_MEDIA_QUERY);
  const images = useTitleImages(place.mediaItemId, KIND, isOpen);
  const {
    step,
    openedSteps,
    motion,
    goForward,
    goBack,
    goToFirst: goToGrid,
  } = useDialogSteps<PictureStep>('grid');
  const [filter, setFilter] = useState<Filter>(null);
  const [shown, setShown] = useState(PICTURES_AT_ONCE);
  const gridScroll = useRef(0);
  const ownScroll = useRef(0);
  const fix = useFixPoster({
    place,
    context,
    onPublished,
    onConflict: () => {
      goForward('conflict');
      void images.refetch();
    },
    onPictureGone: () => void images.refetch(),
    onLanguageChanged: () => toast.success(copy.own.languageChanged),
  });
  const ownPicture = useOwnPicture({ mediaItemId: place.mediaItemId, kind: KIND });
  const { own, language, sentPercent } = ownPicture;
  const { current, picked } = fix;
  const { data } = images;
  const pictures = useMemo(() => (data ? [...data.own, ...data.tmdb] : []), [data]);
  const currentLanguage = pictures.find(({ path }) => path === current?.path)?.language ?? null;
  const currentPicture = current?.image
    ? { image: current.image, language: currentLanguage }
    : null;
  const choices = useMemo(
    () => (data ? languageChoices(data, 'picture', dict, locale) : { frequent: [], all: [] }),
    [data, dict, locale],
  );

  const pickFile = (file: File) => {
    fix.pick(undefined);
    ownScroll.current = 0;
    void ownPicture.choose(file);
    if (step === 'grid') goForward('own');
  };
  const canUpload = data?.canUpload === true;
  const canTakeFile =
    canUpload && !fix.hasLostAccess && !fix.isPublishing && (step === 'grid' || step === 'own');
  const fileInput = usePictureInput(pickFile);
  const { isDragging } = usePictureIntake({
    isListening: isOpen && canUpload,
    canTake: canTakeFile,
    onFile: pickFile,
    onNothingPasted: () => toast.danger(copy.own.nothingPasted),
  });
  const upload = {
    kind: KIND,
    canDrop: isDesktop,
    isDragging,
    isReturning: own !== undefined && picked === undefined,
    onPress: fileInput.open,
  };

  const listedCurrent = pictures.find(({ path }) => path === current?.path);
  const onSite = current
    ? [
        {
          label: copy.onSite,
          name: `${copy.onSite}. ${copy.own.title}`,
          picture: current,
          onPress:
            listedCurrent && isOwnImagePath(listedCurrent.path)
              ? () => pick(listedCurrent)
              : undefined,
        },
      ]
    : [];

  const changeFilter = (next: Filter) => {
    setFilter(next);
    setShown(PICTURES_AT_ONCE);
    gridScroll.current = 0;
  };
  const pick = (picture: TitleImage) => {
    fix.pick(picture);
    if (isOwnImagePath(picture.path)) {
      ownScroll.current = 0;
      ownPicture.open(picture);
      goForward('own');
    } else {
      goForward('preview');
    }
  };
  const changeLanguage = (next: string) => {
    ownPicture.changeLanguage(next);
    fix.forgetResult();
  };

  const languages = {
    options: languageOptions(pictures, locale),
    total: pictures.length,
    filter,
    onChange: changeFilter,
  };
  const languageField = {
    use: 'picture' as const,
    label: copy.own.language,
    value: language,
    error: null,
    isReadOnly: fix.isPublishing,
  };
  const error = () => {
    if (fix.problem) return copy.problems[fix.problem];
    if (!fix.hasFailed || fix.hasLostAccess) return null;
    return step === 'own' && ownPicture.hasUploadFailed
      ? copy.own.sendFailed[KIND]
      : dict.fixText.failed;
  };
  const isUnchanged =
    own?.status === 'saved' &&
    own.picture.path === current?.path &&
    own.picture.language === language;
  const isOwnShown = own?.status === 'ready' || own?.status === 'saved';
  const isPublishDisabled = fix.hasLostAccess || fix.problem !== undefined;
  const lostAccess = fix.hasLostAccess ? <LostAccessNotice text={copy.lostAccess} /> : null;
  const pictureAction = () => {
    if (sentPercent !== undefined) {
      return { label: copy.own.cancel, onPress: ownPicture.cancelSending };
    }
    return canTakeFile && own?.status !== 'saved'
      ? { label: isDragging ? copy.own.release : copy.own.pickAnother, onPress: fileInput.open }
      : undefined;
  };
  const publishLabel = () => {
    if (sentPercent !== undefined) return interpolate(copy.own.sending, { percent: sentPercent });
    return fix.isPublishing ? dict.fixText.publishing : dict.fixText.publish;
  };
  const titles: Partial<Record<PictureStep, string>> = {
    filter: copy.filter.pickLanguage,
    language: copy.own.language,
  };
  const title = titles[step] ?? copy.title[KIND];

  return (
    <FixDialog
      title={title}
      isOpen={isOpen}
      isWide
      hasSteps
      openedSteps={openedSteps}
      isBusy={fix.isPublishing}
      hasUnsaved={
        step === 'preview' ||
        step === 'conflict' ||
        ((step === 'own' || step === 'language') && isOwnShown && !isUnchanged)
      }
      keepsUnsavedOnBack
      leaveCopy={copy.leave}
      onSheetSettledOpen={onSheetSettledOpen}
      onBack={step === 'grid' ? onBack : step === 'language' ? goBack : goToGrid}
      onClose={onClose}
    >
      <div className="-mx-4 flex flex-1 flex-col overflow-x-clip px-4 md:mx-0 md:px-0">
        {fileInput.input}
        {step === 'grid' ? (
          <StepScreen key="grid" label={title} motion={motion} keptScroll={gridScroll}>
            <div className="flex items-start justify-between gap-3 md:items-center">
              <StepRule>{copy.rule[KIND]}</StepRule>
              <FixRules topic={KIND} />
            </div>
            {lostAccess}
            {fix.hasLostAccess && !data ? null : (
              <PictureGridStep
                kind={KIND}
                images={data}
                pictures={pictures}
                hasFailed={data ? data.hasTmdbFailed && !fix.hasLostAccess : images.isError}
                isRetrying={images.isFetching}
                onSite={onSite}
                pickedPath={picked?.path}
                languages={languages}
                shown={shown}
                upload={canTakeFile ? upload : null}
                onOpenLanguages={isDesktop ? undefined : () => goForward('filter')}
                onRetry={() => void images.refetch()}
                onShowMore={() => setShown((count) => count + PICTURES_AT_ONCE)}
                onPick={pick}
              />
            )}
          </StepScreen>
        ) : null}
        {step === 'filter' ? (
          <StepScreen key="filter" label={title} motion={motion}>
            <LanguageFilterStep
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
            <PosterPreview picture={picked} current={currentPicture} />
            <StepBar error={error()}>
              <SheetAction
                isPending={fix.isPublishing}
                isDisabled={isPublishDisabled}
                onPress={() => fix.publish()}
              >
                {publishLabel()}
              </SheetAction>
            </StepBar>
          </StepScreen>
        ) : null}
        {step === 'own' && own ? (
          <StepScreen key="own" label={title} motion={motion} keptScroll={ownScroll}>
            {lostAccess}
            <OwnPosterView
              own={own}
              current={own.status === 'saved' && isUnchanged ? null : currentPicture}
              upload={<PictureUpload {...upload} isWide label={copy.own.pickAnother} />}
              languageField={
                isDesktop ? (
                  <LanguagePopoverField
                    {...languageField}
                    choices={choices}
                    onPick={changeLanguage}
                  />
                ) : (
                  <LanguageStepField
                    {...languageField}
                    isReturning={motion === 'back'}
                    onOpen={() => goForward('language')}
                  />
                )
              }
              action={pictureAction()}
            />
            {own.status === 'wrongFile' ? null : (
              <StepBar error={error()}>
                {sentPercent === undefined ? null : <SendingProgress percent={sentPercent} />}
                {isRefused(own) ? (
                  <SheetAction onPress={fileInput.open}>
                    {isDragging ? copy.own.release : copy.own.pickAnotherPicture}
                  </SheetAction>
                ) : (
                  <SheetAction
                    isPending={fix.isPublishing}
                    isDisabled={isPublishDisabled || !isOwnShown || !language || isUnchanged}
                    onPress={() => fix.publish(ownPicture.prepare)}
                  >
                    {publishLabel()}
                  </SheetAction>
                )}
              </StepBar>
            )}
          </StepScreen>
        ) : null}
        {step === 'language' ? (
          <StepScreen key="language" label={title} motion={motion}>
            <LanguageStep
              choices={choices}
              value={language}
              onPick={(next) => {
                changeLanguage(next);
                goBack();
              }}
            />
          </StepScreen>
        ) : null}
        {step === 'conflict' && picked && current ? (
          <StepScreen key="conflict" label={title} motion={motion}>
            {lostAccess}
            <PosterConflict
              current={current}
              currentLanguage={currentLanguage}
              picked={picked}
              error={error()}
              isPublishing={fix.isPublishing}
              isDisabled={isPublishDisabled}
              onPublish={() => fix.publish()}
              onKeepSite={onClose}
              onPickAnother={goToGrid}
            />
          </StepScreen>
        ) : null}
      </div>
    </FixDialog>
  );
}
