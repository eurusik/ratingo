'use client';

import { useMemo, useRef, useState } from 'react';
import { toast } from '@heroui/react';
import {
  FixDialog,
  FixRules,
  LostAccessNotice,
  fixableValueIn,
  type FixPlace,
  type PublishedFix,
  type SiteContext,
} from '@/entities/fix';
import { DESKTOP_MEDIA_QUERY } from '@/shared/config';
import { useTranslation } from '@/shared/i18n';
import { useMediaQuery } from '@/shared/lib';
import { SheetAction } from '@/shared/ui';
import {
  SCREENS,
  canBringBackNew,
  hasOwnPhoneBackdrop,
  isNewOn,
  isPickedEverywhere,
  pictureToShow,
  type BackdropPicture,
  type Screen,
} from '@/pages/media-details/model/fix-backdrop/backdrop-plan';
import { useFixBackdrop } from '@/pages/media-details/model/fix-backdrop/use-fix-backdrop';
import {
  isRefused,
  useOwnPicture,
  type OwnPicture,
} from '@/pages/media-details/model/fix-picture/use-own-picture';
import { usePictureIntake } from '@/pages/media-details/model/fix-picture/use-picture-intake';
import { useTitleImages } from '@/pages/media-details/model/fix-picture/use-title-images';
import { useDialogSteps } from '@/pages/media-details/model/fix-steps/use-dialog-steps';
import type { HeroView } from '@/pages/media-details/model/hero-view';
import { PICTURES_AT_ONCE } from '../fix-picture/picture-grid';
import { PictureGridStep, type SiteTile } from '../fix-picture/picture-grid-step';
import { PictureUpload, usePictureInput } from '../fix-picture/picture-upload';
import { StepBar } from '../fix-steps/step-bar';
import { StepRule } from '../fix-steps/step-rule';
import { StepScreen } from '../fix-steps/step-screen';
import { BackdropConflict } from './backdrop-conflict';
import { BackdropPreviews } from './backdrop-previews';
import { OwnBackdropView } from './own-backdrop-view';
import { ScreenSlot } from './screen-slot';

type GridStep = 'grid' | 'phoneGrid' | 'desktopGrid';
type BackdropStep = GridStep | 'preview' | 'own' | 'conflict';

const GRID_OF: Record<Screen, GridStep> = { phone: 'phoneGrid', desktop: 'desktopGrid' };

const SCREENS_OF: Record<GridStep, readonly Screen[]> = {
  grid: SCREENS,
  phoneGrid: ['phone'],
  desktopGrid: ['desktop'],
};

function isGridStep(step: BackdropStep): step is GridStep {
  return Object.hasOwn(SCREENS_OF, step);
}

function useGridPlaces() {
  const everywhere = useRef(0);
  const onPhone = useRef(0);
  const onDesktop = useRef(0);
  const [shown, setShown] = useState<Partial<Record<GridStep, number>>>({});
  const scrolls = { grid: everywhere, phoneGrid: onPhone, desktopGrid: onDesktop };
  const shownIn = (grid: GridStep) => shown[grid] ?? PICTURES_AT_ONCE;

  return {
    shownIn,
    scrollOf: (grid: GridStep) => scrolls[grid],
    showMore: (grid: GridStep) =>
      setShown((current) => ({
        ...current,
        [grid]: (current[grid] ?? PICTURES_AT_ONCE) + PICTURES_AT_ONCE,
      })),
  };
}

export interface FixBackdropDialogProps {
  place: FixPlace;
  context: SiteContext;
  hero: HeroView | null;
  firstPick?: BackdropPicture;
  isOpen: boolean;
  onSheetSettledOpen?: () => void;
  onPublished: (published: PublishedFix[], isFirstEver: boolean) => void;
  onBack: () => void;
  onClose: () => void;
}

export function FixBackdropDialog({
  place,
  context,
  hero,
  firstPick,
  isOpen,
  onSheetSettledOpen,
  onPublished,
  onBack,
  onClose,
}: FixBackdropDialogProps) {
  const { dict } = useTranslation();
  const copy = dict.fixBackdrop;
  const pictureCopy = dict.fixPicture;
  const isDesktop = useMediaQuery(DESKTOP_MEDIA_QUERY);
  const images = useTitleImages(place.mediaItemId, 'backdrop', isOpen);
  const { data } = images;
  const pictures = useMemo(() => (data ? [...data.own, ...data.tmdb] : []), [data]);
  const steps = useDialogSteps<BackdropStep>(firstPick ? 'preview' : 'grid');
  const { step, previousStep, openedSteps, motion, goForward, goBack, arriveAt } = steps;
  const gridPlaces = useGridPlaces();
  const [lastScreen, setLastScreen] = useState<Screen>();
  const fix = useFixBackdrop({
    place,
    context,
    firstPick,
    listed: pictures,
    onPublished,
    onConflict: () => {
      goForward('conflict');
      void images.refetch();
    },
    onPictureGone: () => void images.refetch(),
  });
  const { site, slots, conflicts } = fix;
  const ownPicture = useOwnPicture({ mediaItemId: place.mediaItemId, kind: 'backdrop' });
  const { own, sentPercent } = ownPicture;
  const gridStep = step === 'own' ? previousStep : step;
  const pickingFor = isGridStep(gridStep) ? SCREENS_OF[gridStep] : SCREENS;

  const pick = (screens: readonly Screen[], picture: BackdropPicture) => {
    fix.pick(screens, picture);
    arriveAt('preview', 'own');
  };
  const upload = async (chosen: OwnPicture | undefined, screens: readonly Screen[]) => {
    if (chosen?.status !== 'ready') return;
    const image = await ownPicture.send(chosen).catch(() => null);
    if (image) pick(screens, image);
  };
  const takeFile = async (file: File) => {
    if (step !== 'own') goForward('own');
    await upload(await ownPicture.choose(file), pickingFor);
  };
  const leaveOwnPicture = () => {
    ownPicture.forget();
    goBack();
  };
  const openGridFor = (screen: Screen) => {
    setLastScreen(screen);
    goForward(GRID_OF[screen]);
  };

  const canUpload = data?.canUpload === true;
  const isSending = sentPercent !== undefined || own?.status === 'checking';
  const canTakeFile =
    canUpload && !fix.hasLostAccess && !isSending && (step === 'own' || isGridStep(step));
  const fileInput = usePictureInput((file) => void takeFile(file));
  const { isDragging } = usePictureIntake({
    isListening: isOpen && canUpload,
    canTake: canTakeFile,
    onFile: (file) => void takeFile(file),
    onNothingPasted: () => toast.danger(pictureCopy.own.nothingPasted),
  });
  const uploadTile = {
    kind: 'backdrop' as const,
    canDrop: isDesktop,
    isDragging,
    onPress: fileInput.open,
  };

  const siteTilesIn = (grid: GridStep): SiteTile[] => {
    const isSplit = grid === 'grid' && hasOwnPhoneBackdrop(site);
    return SCREENS_OF[grid].flatMap((screen) => {
      const picture = site[screen];
      if (!picture?.path || !picture.image) return [];
      if (isSplit) {
        const { path, image } = picture;
        const label = copy.screens[screen];
        const name = `${pictureCopy.title.backdrop}. ${label}`;
        const onPress = () => pick(SCREENS, { path, image });
        return [{ label, name, picture, onPress }];
      }
      if (grid === 'grid') {
        return screen === 'desktop' ? [{ label: pictureCopy.onSite, picture }] : [];
      }
      const keep = () => {
        fix.keepSite(screen);
        arriveAt('preview');
      };
      return [{ label: pictureCopy.onSite, picture, onPress: keep }];
    });
  };

  const error = () => {
    if (fix.problem) return pictureCopy.problems[fix.problem];
    return fix.hasFailed && !fix.hasLostAccess ? dict.fixText.failed : null;
  };
  const titles: Partial<Record<BackdropStep, string>> = {
    phoneGrid: copy.title.phone,
    desktopGrid: copy.title.desktop,
  };
  const title = titles[gridStep] ?? pictureCopy.title.backdrop;
  const lostAccess = fix.hasLostAccess ? <LostAccessNotice text={pictureCopy.lostAccess} /> : null;
  const isAsOpened = firstPick !== undefined && isPickedEverywhere(slots, firstPick);
  const isPublishDisabled = fix.hasLostAccess || fix.problem !== undefined;
  const isUploading = step === 'own' && own !== undefined && !isRefused(own);
  const overview = fixableValueIn(context.data, 'media.overview')?.text ?? undefined;
  const onDialogBack = () => {
    if (openedSteps === 0) onBack();
    else if (step === 'own') leaveOwnPicture();
    else goBack();
  };
  const ownActions = () => {
    if (!own || own.status === 'wrongFile') return null;
    if (isRefused(own)) {
      return (
        <SheetAction onPress={fileInput.open}>
          {isDragging ? pictureCopy.own.release : pictureCopy.own.pickAnotherPicture}
        </SheetAction>
      );
    }
    if (ownPicture.hasUploadFailed) {
      return (
        <SheetAction isDisabled={fix.hasLostAccess} onPress={() => void upload(own, pickingFor)}>
          {copy.tryUploadAgain}
        </SheetAction>
      );
    }
    return (
      <SheetAction variant="secondary" className="text-foreground" onPress={leaveOwnPicture}>
        {pictureCopy.own.cancel}
      </SheetAction>
    );
  };

  return (
    <FixDialog
      title={title}
      isOpen={isOpen}
      isWide
      isOverDialog={!firstPick}
      hasSteps
      openedSteps={openedSteps}
      isBusy={fix.isPublishing}
      hasUnsaved={isUploading || (step !== 'grid' && fix.hasChanges && !isAsOpened)}
      keepsUnsavedOnBack={openedSteps > 0}
      leaveCopy={pictureCopy.leave}
      onSheetSettledOpen={onSheetSettledOpen}
      onBack={onDialogBack}
      onClose={() => {
        ownPicture.forget();
        onClose();
      }}
    >
      <div className="-mx-4 flex flex-1 flex-col overflow-x-clip px-4 md:mx-0 md:px-0">
        {fileInput.input}
        {isGridStep(step) ? (
          <StepScreen
            key={step}
            label={title}
            motion={motion}
            keptScroll={gridPlaces.scrollOf(step)}
          >
            <div className="flex items-start justify-between gap-3 md:items-center">
              <StepRule>
                {step === 'phoneGrid' ? copy.phoneRule : pictureCopy.rule.backdrop}
              </StepRule>
              <FixRules topic="backdrop" />
            </div>
            {lostAccess}
            {fix.hasLostAccess && !data ? null : (
              <PictureGridStep
                kind="backdrop"
                images={data}
                pictures={pictures}
                hasFailed={data ? data.hasTmdbFailed && !fix.hasLostAccess : images.isError}
                isRetrying={images.isFetching}
                onSite={siteTilesIn(step)}
                pickedPath={slots[step === 'phoneGrid' ? 'phone' : 'desktop'].picked?.path}
                shown={gridPlaces.shownIn(step)}
                upload={canTakeFile ? uploadTile : null}
                onRetry={() => void images.refetch()}
                onShowMore={() => gridPlaces.showMore(step)}
                onPick={(picture) => pick(SCREENS_OF[step], picture)}
              />
            )}
          </StepScreen>
        ) : null}
        {step === 'preview' ? (
          <StepScreen key="preview" label={title} motion={motion}>
            <StepRule>{copy.previewRule}</StepRule>
            {lostAccess}
            <div className="flex flex-col gap-6 md:grid md:grid-cols-[22rem_minmax(0,1fr)] md:items-start md:gap-7">
              {SCREENS.map((screen) => {
                const image = pictureToShow(site, slots, screen)?.image;
                const isNew = isNewOn(site, slots, screen);
                return (
                  <ScreenSlot
                    key={screen}
                    screen={screen}
                    isNew={isNew}
                    isReturning={lastScreen === screen}
                    isDisabled={fix.isPublishing || fix.hasLostAccess}
                    onPickAnother={() => openGridFor(screen)}
                    onKeepSite={
                      isNew && site[screen]?.image ? () => fix.keepSite(screen) : undefined
                    }
                    onBringBackNew={
                      canBringBackNew(site, slots, screen)
                        ? () => fix.bringBackNew(screen)
                        : undefined
                    }
                  >
                    {hero && image ? (
                      <BackdropPreviews
                        screen={screen}
                        view={hero}
                        image={image}
                        overview={overview}
                      />
                    ) : null}
                  </ScreenSlot>
                );
              })}
            </div>
            <StepBar error={error()}>
              <SheetAction
                isPending={fix.isPublishing}
                isDisabled={isPublishDisabled || !fix.hasChanges}
                onPress={fix.publish}
              >
                {fix.isPublishing ? dict.fixText.publishing : dict.fixText.publish}
              </SheetAction>
            </StepBar>
          </StepScreen>
        ) : null}
        {step === 'own' && own ? (
          <StepScreen key="own" label={title} motion={motion}>
            {lostAccess}
            <OwnBackdropView
              own={own}
              sentPercent={sentPercent}
              upload={<PictureUpload {...uploadTile} isWide label={pictureCopy.own.pickAnother} />}
            />
            {own.status === 'wrongFile' ? null : (
              <StepBar
                error={ownPicture.hasUploadFailed ? pictureCopy.own.sendFailed.backdrop : null}
              >
                {ownActions()}
              </StepBar>
            )}
          </StepScreen>
        ) : null}
        {step === 'conflict' ? (
          <StepScreen key="conflict" label={title} motion={motion}>
            {lostAccess}
            <BackdropConflict
              conflicts={conflicts}
              site={site}
              slots={slots}
              error={error()}
              isPublishing={fix.isPublishing}
              isDisabled={isPublishDisabled}
              onPublish={fix.publish}
              onKeepSite={() => fix.keepConflictsOnSite(onClose)}
              onPickAnother={() => {
                const [only] = conflicts;
                if (conflicts.length === 1 && only) openGridFor(only);
                else arriveAt('grid');
              }}
            />
          </StepScreen>
        ) : null}
      </div>
    </FixDialog>
  );
}
