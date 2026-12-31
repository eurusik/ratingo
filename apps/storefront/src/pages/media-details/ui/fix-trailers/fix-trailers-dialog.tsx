'use client';

import { useMemo, useRef, useState, type FormEvent } from 'react';
import { Form, toast } from '@heroui/react';
import { Plus } from 'lucide-react';
import { useAuth } from '@ratingo/web-core/auth';
import { FixDialog, LostAccessNotice, type FixPlace, type OfferUndo } from '@/entities/fix';
import type { ModeratedTrailer } from '@/shared/api';
import { DESKTOP_MEDIA_QUERY } from '@/shared/config';
import { useTranslation } from '@/shared/i18n';
import { useMediaQuery } from '@/shared/lib';
import { Reveal, SectionError, SheetAction } from '@/shared/ui';
import { useDialogSteps } from '@/pages/media-details/model/fix-steps/use-dialog-steps';
import { languageChoices } from '@/pages/media-details/model/fix-language/language-choices';
import { useSwitchTrailer } from '@/pages/media-details/model/fix-trailers/use-switch-trailer';
import { useTitleTrailers } from '@/pages/media-details/model/fix-trailers/use-title-trailers';
import { useTrailerForm } from '@/pages/media-details/model/fix-trailers/use-trailer-form';
import { StepBar } from '../fix-steps/step-bar';
import { StepScreen } from '../fix-steps/step-screen';
import { LanguagePopoverField, LanguageStepField } from '../fix-language/language-field';
import { LanguageStep } from '../fix-language/language-step';
import { LinkField, LookupState, TrailerFields } from './trailer-fields';
import { TrailerList, TrailerListSkeleton } from './trailer-list';

type TrailerStep = 'list' | 'add' | 'edit' | 'languages';

export interface FixTrailersDialogProps {
  place: FixPlace;
  isOpen: boolean;
  offerUndo: OfferUndo;
  onSheetSettledOpen?: () => void;
  onBack: () => void;
  onClose: () => void;
}

export function FixTrailersDialog({
  place,
  isOpen,
  offerUndo,
  onSheetSettledOpen,
  onBack,
  onClose,
}: FixTrailersDialogProps) {
  const { dict, locale } = useTranslation();
  const copy = dict.fixTrailer;
  const { isAuthenticated, canModerate } = useAuth();
  const hasLostAccess = isAuthenticated && !canModerate;
  const isDesktop = useMediaQuery(DESKTOP_MEDIA_QUERY);
  const list = useTitleTrailers(place.mediaItemId, isOpen && !hasLostAccess);
  const trailers = list.data;
  const { step, openedSteps, motion, goForward, goBack, goToFirst } =
    useDialogSteps<TrailerStep>('list');
  const [lastEditedKey, setLastEditedKey] = useState<string>();
  const listScroll = useRef(0);
  const formScroll = useRef(0);
  const { isSwitching, switchTrailer } = useSwitchTrailer(place, offerUndo);
  const form = useTrailerForm({
    place,
    trailers,
    offerUndo,
    onPublished: goToFirst,
    onGone: () => {
      toast.danger(copy.gone);
      goToFirst();
    },
  });
  const choices = useMemo(
    () =>
      trailers ? languageChoices(trailers, 'trailer', dict, locale) : { frequent: [], all: [] },
    [trailers, dict, locale],
  );
  const isFull = trailers !== undefined && trailers.shown.length >= trailers.limit;
  const isForm = step === 'add' || step === 'edit';
  const hiddenVideo = form.lookup.found?.status === 'hidden' ? form.lookup.found : undefined;
  const lostAccess = hasLostAccess ? <LostAccessNotice text={dict.fixPicture.lostAccess} /> : null;
  const titles: Record<TrailerStep, string> = {
    list: copy.title,
    add: copy.newTitle,
    edit: copy.editTitle,
    languages: copy.languages.label,
  };
  const title = titles[step];

  const startAdding = () => {
    formScroll.current = 0;
    setLastEditedKey(undefined);
    form.startNew();
    goForward('add');
  };
  const startEditing = (trailer: ModeratedTrailer) => {
    formScroll.current = 0;
    setLastEditedKey(trailer.key);
    form.startEdit(trailer);
    goForward('edit');
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (hiddenVideo) {
      const { key, headSeq } = hiddenVideo;
      switchTrailer({ key, headSeq, action: 'show' });
      goToFirst();
    } else if (form.canPublish) {
      form.publish();
    }
  };

  const listContent = () => {
    if (!trailers && list.isError) {
      return (
        lostAccess ?? (
          <SectionError
            title={copy.loadFailed}
            onRetry={() => void list.refetch()}
            isRetrying={list.isFetching}
          />
        )
      );
    }
    if (!trailers) return lostAccess ?? <TrailerListSkeleton />;
    return (
      <Reveal>
        {lostAccess}
        <TrailerList
          trailers={trailers}
          lastEditedKey={lastEditedKey}
          isReadOnly={hasLostAccess}
          isSwitching={isSwitching}
          onSwitch={switchTrailer}
          onEdit={startEditing}
        />
      </Reveal>
    );
  };

  const publishError = () => {
    if (hasLostAccess) return null;
    if (form.wasChangedByOther) return copy.changedByOtherInForm;
    if (form.problem === 'trailer_limit') return copy.full;
    return form.hasFailed ? dict.fixText.failed : null;
  };
  const languageField = {
    use: 'trailer' as const,
    label: copy.languages.label,
    hint: copy.languages.hint,
    value: form.language,
    error: form.problem === 'language_blocked' ? copy.languages.blocked : null,
    isReadOnly: form.isPublishing,
  };

  return (
    <FixDialog
      title={title}
      isOpen={isOpen}
      hasSteps
      openedSteps={openedSteps}
      isBusy={form.isPublishing}
      hasUnsaved={step !== 'list' && form.hasChanges}
      keepsUnsavedOnBack={step === 'languages'}
      leaveCopy={copy.leave}
      onSheetSettledOpen={onSheetSettledOpen}
      onBack={step === 'list' ? onBack : goBack}
      onClose={onClose}
    >
      <div className="-mx-4 flex flex-1 flex-col overflow-x-clip px-4 md:-mx-1 md:px-1">
        {step === 'list' ? (
          <StepScreen key="list" label={title} motion={motion} keptScroll={listScroll}>
            {listContent()}
            <StepBar>
              {isFull ? <p className="text-sm leading-snug text-muted">{copy.full}</p> : null}
              <SheetAction isDisabled={!trailers || isFull || hasLostAccess} onPress={startAdding}>
                <Plus aria-hidden className="size-5" />
                {copy.add}
              </SheetAction>
            </StepBar>
          </StepScreen>
        ) : null}
        {isForm ? (
          <StepScreen key={step} label={title} motion={motion} keptScroll={formScroll}>
            <Form
              onSubmit={submit}
              validationBehavior="aria"
              className="flex flex-1 flex-col gap-4.5"
            >
              {lostAccess}
              {step === 'add' ? (
                <>
                  <LinkField form={form} hasFocus={isDesktop} />
                  <LookupState form={form} />
                </>
              ) : null}
              <TrailerFields form={form}>
                {isDesktop ? (
                  <LanguagePopoverField
                    {...languageField}
                    choices={choices}
                    onPick={form.changeLanguage}
                  />
                ) : (
                  <LanguageStepField
                    {...languageField}
                    isReturning={motion === 'back'}
                    onOpen={() => goForward('languages')}
                  />
                )}
              </TrailerFields>
              <StepBar error={publishError()}>
                <SheetAction
                  type="submit"
                  isPending={form.isPublishing}
                  isDisabled={hasLostAccess || !(hiddenVideo ? !isFull : form.canPublish)}
                >
                  {hiddenVideo
                    ? copy.showOnPage
                    : form.isPublishing
                      ? dict.fixText.publishing
                      : dict.fixText.publish}
                </SheetAction>
              </StepBar>
            </Form>
          </StepScreen>
        ) : null}
        {step === 'languages' ? (
          <StepScreen key="languages" label={title} motion={motion}>
            <LanguageStep
              choices={choices}
              value={form.language}
              onPick={(language) => {
                form.changeLanguage(language);
                goBack();
              }}
            />
          </StepScreen>
        ) : null}
      </div>
    </FixDialog>
  );
}
