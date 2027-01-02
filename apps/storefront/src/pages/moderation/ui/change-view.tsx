'use client';

import { useState } from 'react';
import { Button, Skeleton, buttonVariants } from '@heroui/react';
import { RotateCw, Undo2 } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import { UserCardTrigger } from '@/entities/user';
import { TextCard, isPictureField, type WrittenField } from '@/entities/fix';
import type { Revision, RevisionDetails, RevisionReason } from '@/shared/api';
import { MODERATION_ROUTE, mediaRoute, showSeasonRoute } from '@/shared/config';
import { interpolate, useTranslation } from '@/shared/i18n';
import {
  SHARED_ART_TARGET,
  formatMoment,
  useClientNow,
  useCloseOnHide,
  usePendingWhileMoving,
} from '@/shared/lib';
import {
  BackLink,
  EmptyPage,
  ForwardLink,
  ImageAvatar,
  MASCOT_CARD_ACTION,
  MEDIA_ROW_POSTER,
  MediaRowPoster,
  AppearingReveal,
  Reveal,
  RowStatus,
  SectionError,
} from '@/shared/ui';
import { useRevision } from '../model/revision-queries';
import {
  emptyTextOf,
  isKnownField,
  isWrittenField,
  reasonLabel,
  revisionAuthor,
  shownText,
  writtenFieldTitle,
} from '../model/revision-texts';
import { useRevertRevision } from '../model/use-revert-revision';
import { ChangePictures, RestoredPictureNote } from './change-pictures';
import { ChangeStill } from './change-still';
import { ChangeTrailer, RestoredTrailerNote } from './change-trailer';
import { ModerationShell } from './moderation-shell';
import { RevertDialog } from './revert-dialog';

const AVATAR_PIXELS = 40;

const AUTHOR_NAME = 'block max-w-full truncate text-[15px] font-bold';

const WIDE_ACTION =
  'h-12 w-full gap-2 rounded-full text-[15px] font-bold text-foreground md:w-auto md:self-start md:px-6';

const CARD_HEIGHTS = ['h-24', 'h-28'] as const;

function ChangeSkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-4">
      <div className="flex items-center gap-3.5 py-1.5 md:gap-4.5 md:py-2">
        <Skeleton className={cn('shrink-0', MEDIA_ROW_POSTER)} />
        <span className="flex flex-1 flex-col gap-2">
          <Skeleton className="h-5 w-3/5 rounded-md" />
          <Skeleton className="h-3.5 w-2/5 rounded-md" />
        </span>
      </div>
      <div className="flex items-center gap-3">
        <Skeleton className="size-10 shrink-0 rounded-full" />
        <span className="flex flex-1 flex-col gap-1.5">
          <Skeleton className="h-4 w-28 rounded-md" />
          <Skeleton className="h-3.5 w-36 rounded-md" />
        </span>
      </div>
      <Skeleton className="h-5 w-20 rounded-md" />
      {CARD_HEIGHTS.map((height) => (
        <Skeleton key={height} className={cn('w-full rounded-[20px]', height)} />
      ))}
    </div>
  );
}

function siteHrefOf({ title, seasonNumber }: Revision): string {
  return seasonNumber === null
    ? mediaRoute(title.type, title.slug)
    : showSeasonRoute(title.slug, seasonNumber);
}

function ChangedTitle({ revision }: { revision: Revision }) {
  const { dict } = useTranslation();
  const copy = dict.moderation.change;
  const { title, seasonNumber, episodeNumber } = revision;

  return (
    <div className="flex items-center gap-3.5 py-1.5 md:gap-4.5 md:py-2">
      <MediaRowPoster imageUrl={title.poster?.medium} isEager artMarker={SHARED_ART_TARGET} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h2 className="line-clamp-3 text-lg leading-tight font-bold break-words">{title.title}</h2>
        {seasonNumber === null || episodeNumber === null ? null : (
          <p className="text-sm text-muted tabular-nums">
            {interpolate(copy.place, { season: seasonNumber, episode: episodeNumber })}
          </p>
        )}
        <ForwardLink
          href={siteHrefOf(revision)}
          className="inline-flex min-h-tap items-center self-start text-sm font-semibold text-accent no-underline outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-focus"
        >
          {copy.open}
        </ForwardLink>
      </div>
    </div>
  );
}

function Author({ revision }: { revision: Revision }) {
  const { dict, locale } = useTranslation();
  const now = useClientNow();
  const name = revisionAuthor(revision, dict.moderation);
  const avatar = (
    <ImageAvatar
      size="md"
      name={name}
      src={revision.actor?.avatarUrl}
      pixels={AVATAR_PIXELS}
      className="shrink-0"
    />
  );

  return (
    <div className="flex items-center gap-3">
      {revision.actor ? (
        <UserCardTrigger
          person={revision.actor}
          mediaItemId={revision.title.id}
          isDecorative
          className="shrink-0 rounded-full"
        >
          {avatar}
        </UserCardTrigger>
      ) : (
        avatar
      )}
      <div className="flex min-w-0 flex-1 flex-col items-start">
        {revision.actor ? (
          <UserCardTrigger
            person={revision.actor}
            mediaItemId={revision.title.id}
            className={cn(AUTHOR_NAME, 'rounded hover:underline hover:underline-offset-3')}
          >
            {name}
          </UserCardTrigger>
        ) : (
          <span className={AUTHOR_NAME}>{name}</span>
        )}
        <p className="min-h-5 text-[13px] text-muted">
          {formatMoment(revision.createdAt, now, locale)}
        </p>
      </div>
    </div>
  );
}

function Reason({ reason, field }: { reason: RevisionReason; field: string }) {
  const { dict } = useTranslation();
  const { change } = dict.moderation;
  const text = [reason.code ? reasonLabel(reason.code, field, dict.moderation) : null, reason.note]
    .filter(Boolean)
    .join('. ');
  if (!text) return null;

  return (
    <div className="flex flex-col gap-1">
      <h3 className="text-[13px] font-semibold text-muted">{change.reason}</h3>
      <p className="text-[15px] leading-normal break-words">{text}</p>
    </div>
  );
}

function UnknownChange() {
  const { dict } = useTranslation();
  const { text, reload } = dict.moderation.change.unknown;

  return (
    <div className="flex flex-col gap-4">
      <p className="text-[15px] leading-normal text-muted">{text}</p>
      <Button variant="secondary" onPress={() => window.location.reload()} className={WIDE_ACTION}>
        <RotateCw aria-hidden className="size-4.5" />
        {reload}
      </Button>
    </div>
  );
}

function ChangeTexts({ revision, field }: { revision: Revision; field: WrittenField }) {
  const { dict, locale } = useTranslation();
  const copy = dict.moderation.change;
  const emptyText = emptyTextOf(field, dict);

  return (
    <section aria-labelledby="changed-field" className="flex flex-col gap-3">
      <h3 id="changed-field" className="text-[15px] font-bold">
        {writtenFieldTitle(field, revision.title.type, dict)}
      </h3>
      <TextCard
        label={revision.isBeforeOurs || !revision.textBefore ? copy.before : copy.beforeFromSource}
        text={shownText(field, revision.textBefore, dict, locale)}
        emptyText={emptyText}
      />
      <TextCard
        label={revision.isAfterOurs || !revision.textAfter ? copy.after : copy.afterFromSource}
        tone="accent"
        text={shownText(field, revision.textAfter, dict, locale)}
        emptyText={emptyText}
      />
    </section>
  );
}

function ChangedValues({ revision }: { revision: Revision }) {
  const { field, trailer, still } = revision;
  if (trailer) return <ChangeTrailer trailer={trailer} />;
  if (still) return <ChangeStill still={still} />;
  if (isWrittenField(field)) return <ChangeTexts revision={revision} field={field} />;
  if (isPictureField(field)) return <ChangePictures revision={revision} field={field} />;
  return <UnknownChange />;
}

function ChangeGone() {
  const { dict } = useTranslation();
  const { title, text, action } = dict.moderation.change.gone;

  return (
    <Reveal className="flex flex-1 flex-col">
      <EmptyPage mascot="stamp" title={title} text={text}>
        <BackLink
          fallbackHref={MODERATION_ROUTE}
          className={cn(buttonVariants({ variant: 'primary' }), MASCOT_CARD_ACTION)}
        >
          {action}
        </BackLink>
      </EmptyPage>
    </Reveal>
  );
}

function Change({ revisionId }: { revisionId: string }) {
  const { dict } = useTranslation();
  const copy = dict.moderation.change;
  const [asked, setAsked] = useState<RevisionDetails>();
  const [isAsking, setIsAsking] = useState(false);
  useCloseOnHide(setIsAsking);
  const { query, details, revision } = useRevision(revisionId);
  const revert = useRevertRevision(() => setIsAsking(false));
  const isPending = usePendingWhileMoving(!revision && query.isPending);

  if (isPending) return <ChangeSkeleton />;
  if (query.isError && !revision) {
    return (
      <Reveal>
        <SectionError
          title={copy.failed}
          onRetry={() => void query.refetch()}
          isRetrying={query.isFetching}
          className="min-h-80"
        />
      </Reveal>
    );
  }
  if (query.data === null) return <ChangeGone />;
  if (!revision) return <ChangeSkeleton />;

  const startRevert = () => {
    if (!details) return;
    if (details.needsReason || details.laterChanges.length > 0) {
      setAsked(details);
      setIsAsking(true);
    } else {
      revert.send({ details });
    }
  };

  return (
    <Reveal className="flex flex-col gap-4 pb-6">
      <ChangedTitle revision={revision} />
      <Author revision={revision} />
      {revision.reason ? <Reason reason={revision.reason} field={revision.field} /> : null}
      <ChangedValues revision={revision} />
      {revision.isReverted ? <RowStatus>{copy.isReverted}</RowStatus> : null}
      {details && isKnownField(details.field) && revert.canRevert(details) ? (
        <AppearingReveal className="flex flex-col gap-2">
          <Button
            variant="secondary"
            isPending={revert.isPending && !isAsking}
            onPress={startRevert}
            className={WIDE_ACTION}
          >
            <Undo2 aria-hidden className="size-4.5" />
            {revert.isPending && !isAsking ? copy.reverting : copy.revert}
          </Button>
          <RestoredPictureNote details={details} />
          <RestoredTrailerNote {...details} />
        </AppearingReveal>
      ) : null}
      {asked && isKnownField(asked.field) ? (
        <RevertDialog
          key={asked.headSeq}
          details={asked}
          field={asked.field}
          isOpen={isAsking}
          isPending={revert.isPending}
          onConfirm={(reason) => revert.send({ details: asked, reason })}
          onClose={() => setIsAsking(false)}
        />
      ) : null}
    </Reveal>
  );
}

function useChangeHeader() {
  const { dict } = useTranslation();
  const { title, backToChanges } = dict.moderation.change;
  return { title, backHref: MODERATION_ROUTE, backLabel: backToChanges, isBackOnDesktop: true };
}

export function ChangeView({ revisionId }: { revisionId: string }) {
  return (
    <ModerationShell section="changes" header={useChangeHeader()} skeleton={<ChangeSkeleton />}>
      <Change revisionId={revisionId} />
    </ModerationShell>
  );
}

export function ChangeViewSkeleton() {
  return (
    <ModerationShell section="changes" header={useChangeHeader()} skeleton={<ChangeSkeleton />}>
      <ChangeSkeleton />
    </ModerationShell>
  );
}
