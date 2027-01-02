'use client';

import type { ReactNode } from 'react';
import { Skeleton } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import { PictureFrame, TrailerFrame, isPictureField, pictureKindOf } from '@/entities/fix';
import { useUserCard } from '@/entities/user';
import type { ImageUrls, Revision } from '@/shared/api';
import { moderationChangeRoute } from '@/shared/config';
import { interpolateNodes, useTranslation } from '@/shared/i18n';
import { formatMoment, useClientNow, usePendingWhileMoving } from '@/shared/lib';
import {
  MEDIA_ROW_POSTER,
  MediaRow,
  Reveal,
  ROW_FRAME,
  RowStatus,
  SectionError,
  ShowMore,
} from '@/shared/ui';
import { PullToRefresh } from '@/shared/ui/gestures';
import type { RevisionPages } from '../model/revision-queries';
import { revisionAuthor, revisionPlace, revisionSummary } from '../model/revision-texts';

const SKELETON_ROWS = 8;

export function RevisionListSkeleton() {
  return (
    <ul aria-hidden className="flex flex-col">
      {Array.from({ length: SKELETON_ROWS }, (_, index) => (
        <li key={index} className={ROW_FRAME}>
          <span className="flex min-w-0 flex-1 items-center gap-3.5 md:gap-4.5">
            <Skeleton className={cn('shrink-0', MEDIA_ROW_POSTER)} />
            <span className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-4 w-3/5 rounded-md" />
              <Skeleton className="h-3.5 w-2/5 rounded-md" />
              <Skeleton className="h-3.5 w-1/2 rounded-md" />
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function wideImageOf({ field, pictureAfter, still }: Revision): ImageUrls | undefined {
  if (still) return still.image;
  const isBackdrop = isPictureField(field) && pictureKindOf(field) === 'backdrop';
  return isBackdrop ? pictureAfter?.image : undefined;
}

function ChangedArt({ revision }: { revision: Revision }) {
  const { trailer } = revision;
  if (trailer) {
    return <TrailerFrame videoKey={trailer.key} sizes="72px" className="w-18 rounded-lg" />;
  }
  const image = wideImageOf(revision);
  if (!image) return null;

  return (
    <PictureFrame
      key={image.medium}
      kind="backdrop"
      image={image}
      sizes="72px"
      className="w-18 rounded-lg"
    />
  );
}

function RevisionRow({ revision, now }: { revision: Revision; now: number }) {
  const { dict, locale } = useTranslation();
  const copy = dict.moderation;
  const { hasCard, hoverProps, overlay } = useUserCard<HTMLSpanElement>(
    revision.actor,
    revision.title.id,
  );
  const author = (
    <span
      {...hoverProps}
      className={hasCard ? 'hover:underline hover:underline-offset-3' : undefined}
    >
      {revisionAuthor(revision, copy)}
    </span>
  );
  const time = formatMoment(revision.createdAt, now, locale);

  return (
    <>
      <MediaRow
        href={moderationChangeRoute(revision.id)}
        title={revisionPlace(revision, copy)}
        identity={<span className="line-clamp-2">{revisionSummary(revision, dict, locale)}</span>}
        note={time ? interpolateNodes(copy.changes.byLine, { author, time }) : author}
        imageUrl={revision.title.poster?.medium}
        trailingArt={<ChangedArt revision={revision} />}
        status={revision.isReverted ? <RowStatus>{copy.changes.reverted}</RowStatus> : undefined}
      />
      {overlay}
    </>
  );
}

function RevisionRows({ pages, empty }: Pick<RevisionListProps, 'pages' | 'empty'>) {
  const { dict } = useTranslation();
  const now = useClientNow();
  const isPending = usePendingWhileMoving(pages.isPending);

  if (isPending) return <RevisionListSkeleton />;
  if (!pages.data) {
    return (
      <Reveal>
        <SectionError
          title={dict.moderation.changes.failed}
          onRetry={() => void pages.refetch()}
          isRetrying={pages.isFetching}
          className="min-h-80"
        />
      </Reveal>
    );
  }

  const revisions = pages.data.pages.flatMap((page) => page.data);
  return (
    <Reveal
      className={cn(
        'flex flex-1 flex-col gap-3 transition-opacity motion-reduce:transition-none',
        pages.isPlaceholderData && 'opacity-60',
      )}
    >
      {revisions.length === 0 ? (
        empty
      ) : (
        <ul className="flex flex-col">
          {revisions.map((revision) => (
            <li key={revision.id}>
              <RevisionRow revision={revision} now={now} />
            </li>
          ))}
        </ul>
      )}
    </Reveal>
  );
}

interface RevisionListProps {
  listKey?: string;
  pages: RevisionPages;
  empty: ReactNode;
}

export function RevisionList({ listKey, pages, empty }: RevisionListProps) {
  const { dict } = useTranslation();

  return (
    <PullToRefresh fillsHeight onRefresh={() => pages.refetch()}>
      <div aria-busy={pages.isFetching} className="flex flex-1 flex-col gap-3">
        <RevisionRows pages={pages} empty={empty} />
        <ShowMore
          key={listKey}
          hasMore={pages.hasNextPage && !pages.isPlaceholderData}
          isLoading={pages.isFetchingNextPage}
          label={dict.moderation.changes.loadMore}
          loadingLabel={dict.common.loading}
          rearmKey={pages.data?.pages.length ?? 0}
          onMore={() => void pages.fetchNextPage({ cancelRefetch: false })}
        />
      </div>
    </PullToRefresh>
  );
}
