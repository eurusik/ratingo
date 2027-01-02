'use client';

import { useState, type ReactNode } from 'react';
import { Button, Skeleton } from '@heroui/react';
import { ChevronRight } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import {
  PictureFrame,
  textNameOf,
  useFixContext,
  useUndoToast,
  type FixPlace,
  type PublishedFix,
  type SiteContext,
} from '@/entities/fix';
import { FixTitleTextDialog, titleTextSummary, type TitleText } from '@/features/fix-text';
import type {
  FixablePicture,
  ImageKind,
  ImageUrls,
  MediaType,
  PictureFixField,
} from '@/shared/api';
import { DESKTOP_MEDIA_QUERY, titleChangesRoute } from '@/shared/config';
import { formatCount, interpolate, useTranslation } from '@/shared/i18n';
import { formatMoment, useClientNow, useContentReveal, useMediaQuery } from '@/shared/lib';
import { ForwardLink, ResponsiveDialog, ROW_HOVER, SectionError } from '@/shared/ui';
import { factsSummary } from '../model/fix-facts/fact-fields';
import { useModeratedStills } from '../model/fix-stills/use-moderated-stills';
import { useTitleTrailers } from '../model/fix-trailers/use-title-trailers';
import { FixBackdropDialog } from './fix-backdrop/preloaded-dialog';
import { FixFactsDialog } from './fix-facts/preloaded-dialog';
import { FixPosterDialog } from './fix-picture/preloaded-dialog';
import { FixStillsDialog } from './fix-stills/preloaded-dialog';
import { FixTrailersDialog } from './fix-trailers/preloaded-dialog';
import { usePageHero } from './page-hero-context';

const TEXTS = ['media.title', 'media.overview'] as const satisfies TitleText[];

type Picked =
  | { kind: 'text'; field: TitleText }
  | { kind: 'facts' }
  | { kind: ImageKind }
  | { kind: 'trailers' }
  | { kind: 'stills' };

const PICK_ROW = cn(
  'flex h-auto min-h-16 items-center justify-start gap-3 rounded-none px-0 py-2.5 text-start font-normal disabled:opacity-100 md:w-[calc(100%+1.5rem)]',
  ROW_HOVER,
);

const PICK_BUTTON = cn(
  PICK_ROW,
  'md:data-[focus-visible=true]:ring-inset md:data-[focus-visible=true]:ring-offset-0',
);

const THUMB: Record<ImageKind, string> = {
  poster: 'h-12 w-8 rounded-md',
  backdrop: 'h-10 w-18 rounded-md',
};

const PHONE_THUMB = 'aspect-auto h-10 w-7 rounded-md';

const PICTURE_FIELD: Record<ImageKind, PictureFixField> = {
  poster: 'media.posterPath',
  backdrop: 'media.backdropPath',
};

const THUMB_SIZES: Record<ImageKind, string> = { poster: '32px', backdrop: '72px' };

function RowText({ children }: { children: string }) {
  const ref = useContentReveal<HTMLSpanElement>();
  return (
    <span ref={ref} className="truncate text-sm text-muted">
      {children}
    </span>
  );
}

function RowTextSkeleton() {
  return (
    <span className="flex h-5 items-center">
      <Skeleton className="h-3.5 w-3/5 rounded-full" />
    </span>
  );
}

interface RowLabelProps {
  title: string;
  art?: ReactNode;
  children: ReactNode;
}

function RowLabel({ title, art, children }: RowLabelProps) {
  return (
    <>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-base font-semibold">{title}</span>
        {children}
      </span>
      {art}
      <ChevronRight aria-hidden className="mx-0! size-4.5 shrink-0 text-muted" />
    </>
  );
}

function ChangesRow({ mediaItemId, onOpen }: { mediaItemId: string; onOpen: () => void }) {
  const { title, text } = useTranslation().dict.fixText.changes;

  return (
    <ForwardLink
      href={titleChangesRoute(mediaItemId)}
      onClick={onOpen}
      className={cn(
        PICK_ROW,
        'text-foreground no-underline outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-focus md:focus-visible:-outline-offset-2',
      )}
    >
      <RowLabel title={title}>
        <span className="truncate text-sm text-muted">{text}</span>
      </RowLabel>
    </ForwardLink>
  );
}

interface WrittenRowProps {
  title: string;
  summary?: string;
  onPick: () => void;
}

function WrittenRow({ title, summary, onPick }: WrittenRowProps) {
  return (
    <li>
      <Button
        variant="ghost"
        fullWidth
        isDisabled={summary === undefined}
        onPress={onPick}
        className={PICK_BUTTON}
      >
        <RowLabel title={title}>
          {summary === undefined ? <RowTextSkeleton /> : <RowText>{summary}</RowText>}
        </RowLabel>
      </Button>
    </li>
  );
}

function usePictureSummary(): (picture: FixablePicture) => string {
  const { dict, locale } = useTranslation();
  const now = useClientNow();
  const copy = dict.fixPicture.row;

  return ({ image, isOurs, changedBy }) => {
    if (isOurs && changedBy) {
      const time = formatMoment(changedBy.changedAt, now, locale);
      return changedBy.username
        ? interpolate(copy.changedBy, { time, author: changedBy.username })
        : interpolate(copy.changed, { time });
    }
    return image ? copy.fromTmdb : copy.none;
  };
}

interface ThumbProps {
  kind: ImageKind;
  image: ImageUrls;
  className?: string;
}

function Thumb({ kind, image, className }: ThumbProps) {
  return (
    <PictureFrame
      key={image.medium}
      kind={kind}
      image={image}
      sizes={THUMB_SIZES[kind]}
      className={className ?? THUMB[kind]}
    />
  );
}

interface PictureRowProps {
  kind: ImageKind;
  context: SiteContext;
  onPick: () => void;
}

function PictureRow({ kind, context, onPick }: PictureRowProps) {
  const { dict } = useTranslation();
  const summaryOf = usePictureSummary();
  const pictureOf = (field: PictureFixField) =>
    context.data?.pictures.find((candidate) => candidate.field === field);
  const picture = pictureOf(PICTURE_FIELD[kind]);
  const phoneImage = kind === 'backdrop' ? pictureOf('media.mobileBackdropPath')?.image : null;
  if (context.data && !picture) return null;
  const image = picture?.image;
  const summary = phoneImage ? dict.fixBackdrop.ownForPhone : picture && summaryOf(picture);

  return (
    <li>
      <Button
        variant="ghost"
        fullWidth
        isDisabled={!picture}
        onPress={onPick}
        className={PICK_BUTTON}
      >
        <RowLabel
          title={dict.fixPicture.title[kind]}
          art={
            picture ? (
              <span className="flex shrink-0 items-center gap-1.5">
                {phoneImage ? (
                  <Thumb kind={kind} image={phoneImage} className={PHONE_THUMB} />
                ) : null}
                {image ? <Thumb kind={kind} image={image} /> : null}
              </span>
            ) : (
              <Skeleton className={cn('shrink-0', THUMB[kind])} />
            )
          }
        >
          {summary === undefined ? <RowTextSkeleton /> : <RowText>{summary}</RowText>}
        </RowLabel>
      </Button>
    </li>
  );
}

interface TrailersRowProps {
  mediaItemId: string;
  context: SiteContext;
  onPick: () => void;
}

function TrailersRow({ mediaItemId, context, onPick }: TrailersRowProps) {
  const { dict, locale } = useTranslation();
  const { title, count: forms, none } = dict.fixTrailer;
  const { data: trailers } = useTitleTrailers(mediaItemId, false);
  const count = trailers?.shown.length ?? context.data?.trailerCount;
  if (context.data && count == null) return null;

  const summary = count && formatCount(count, forms, locale);

  return (
    <WrittenRow
      title={title}
      summary={context.data && count != null ? summary || none : undefined}
      onPick={onPick}
    />
  );
}

function StillsRow({ mediaItemId, onPick }: { mediaItemId: string; onPick: () => void }) {
  const { dict, locale } = useTranslation();
  const { count: forms, none, onlyHidden } = dict.fixStills;
  const { data: stills, isError } = useModeratedStills(mediaItemId, true);
  const summary = () => {
    if (!stills) return isError ? dict.details.stills.loadFailed : undefined;
    if (stills.shown.length > 0) return formatCount(stills.shown.length, forms, locale);
    return stills.hidden.length > 0 ? onlyHidden : none;
  };

  return <WrittenRow title={dict.details.stills.title} summary={summary()} onPick={onPick} />;
}

export interface FixTitleDialogProps {
  media: { mediaItemId: string; type: MediaType; title: string };
  isOpen: boolean;
  onClose: () => void;
  onFixMore: () => void;
}

export function FixTitleDialog({ media, isOpen, onClose, onFixMore }: FixTitleDialogProps) {
  const { dict, locale } = useTranslation();
  const isDesktop = useMediaQuery(DESKTOP_MEDIA_QUERY);
  const hero = usePageHero();
  const [place] = useState<FixPlace>({ mediaItemId: media.mediaItemId });
  const context = useFixContext(place);
  const offerUndo = useUndoToast(place);
  const [form, setForm] = useState<{ id: number; picked: Picked }>();
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isFormSettled, setIsFormSettled] = useState(false);

  const open = (picked: Picked) => {
    setForm((current) => ({ id: (current?.id ?? 0) + 1, picked }));
    setIsFormOpen(true);
  };
  const surface = {
    place,
    isOpen: isOpen && isFormOpen,
    onSheetSettledOpen: () => setIsFormSettled(true),
    onBack: () => {
      setIsFormOpen(false);
      setIsFormSettled(false);
    },
    onClose,
  };
  const closeAndOfferUndo = (published: PublishedFix[], isFirstEver: boolean) => {
    onClose();
    offerUndo(published, { isFirstEver, onFixMore });
  };

  return (
    <>
      <ResponsiveDialog
        isOpen={isOpen}
        onOpenChange={(next) => {
          if (!next) onClose();
        }}
        isCovered={isFormOpen && (isDesktop || isFormSettled)}
        title={dict.fixText.pickTitle}
        backSteps={1}
      >
        {context.isError && !context.data ? (
          <SectionError
            title={dict.fixText.loadFailed}
            onRetry={() => void context.refetch()}
            isRetrying={context.isFetching}
          />
        ) : (
          <ul className="divide-y divide-separator md:divide-y-0">
            {TEXTS.map((field) => (
              <WrittenRow
                key={field}
                title={dict.fixText.fields[textNameOf(field)]}
                summary={
                  context.data &&
                  (titleTextSummary(field, context.data, locale) ?? dict.fixText.noText)
                }
                onPick={() => open({ kind: 'text', field })}
              />
            ))}
            {context.data?.facts.length === 0 ? null : (
              <WrittenRow
                title={dict.fixFacts.title}
                summary={
                  context.data && (factsSummary(context.data, dict, locale) ?? dict.fixFacts.none)
                }
                onPick={() => open({ kind: 'facts' })}
              />
            )}
            <PictureRow kind="poster" context={context} onPick={() => open({ kind: 'poster' })} />
            <PictureRow
              kind="backdrop"
              context={context}
              onPick={() => open({ kind: 'backdrop' })}
            />
            <TrailersRow
              mediaItemId={media.mediaItemId}
              context={context}
              onPick={() => open({ kind: 'trailers' })}
            />
            <StillsRow mediaItemId={media.mediaItemId} onPick={() => open({ kind: 'stills' })} />
            <li>
              <ChangesRow mediaItemId={media.mediaItemId} onOpen={onClose} />
            </li>
          </ul>
        )}
      </ResponsiveDialog>
      {form?.picked.kind === 'text' ? (
        <FixTitleTextDialog
          key={form.id}
          text={form.picked.field}
          context={context}
          onPublished={closeAndOfferUndo}
          {...surface}
        />
      ) : null}
      {form?.picked.kind === 'facts' ? (
        <FixFactsDialog
          key={form.id}
          type={media.type}
          context={context}
          onPublished={closeAndOfferUndo}
          {...surface}
        />
      ) : null}
      {form?.picked.kind === 'poster' ? (
        <FixPosterDialog
          key={form.id}
          context={context}
          onPublished={closeAndOfferUndo}
          {...surface}
        />
      ) : null}
      {form?.picked.kind === 'backdrop' ? (
        <FixBackdropDialog
          key={form.id}
          hero={hero}
          context={context}
          onPublished={closeAndOfferUndo}
          {...surface}
        />
      ) : null}
      {form?.picked.kind === 'trailers' ? (
        <FixTrailersDialog key={form.id} offerUndo={offerUndo} {...surface} />
      ) : null}
      {form?.picked.kind === 'stills' ? (
        <FixStillsDialog key={form.id} title={media.title} {...surface} />
      ) : null}
    </>
  );
}
