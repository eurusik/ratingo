'use client';

import { useRef } from 'react';
import { cn } from '@ratingo/web-core/lib';
import { ReleaseTile } from '@/entities/media';
import { PersonAvatar, useFollowedPeopleCount } from '@/entities/person';
import { SaveButton } from '@/features/save-to-library';
import type { FollowedUpcomingTitle } from '@/shared/api';
import { BROWSE_ROUTE } from '@/shared/config';
import { useTranslation } from '@/shared/i18n';
import { PERSON_ART_SOURCE, useRevealedRows } from '@/shared/lib';
import {
  MediaRow,
  PHONE_CARD_LIST,
  Rail,
  RailItem,
  RailPager,
  SwitchedReveal,
  RowStatus,
  SECTION_COUNT,
  SectionHeader,
  ShowMore,
} from '@/shared/ui';
import { useFollowedPeople, useFollowedUpcoming } from '../model/people-queries';
import { toPersonRow, toUpcomingTile, type PersonRow } from '../model/people-rows';
import { EmptyList, LibraryListSkeleton, ListFailure } from './list-states';
import { UpcomingRailSkeleton } from './people-skeleton';

const UPCOMING_HEADING_ID = 'my-people-upcoming';
const FOLLOWING_HEADING_ID = 'my-people-following';

function UpcomingRail() {
  const upcoming = useFollowedUpcoming();

  if (!upcoming || upcoming.isPending) return <UpcomingRailSkeleton />;
  if (!upcoming.data?.length) return null;
  return <UpcomingTitles titles={upcoming.data} />;
}

function UpcomingTitles({ titles }: { titles: FollowedUpcomingTitle[] }) {
  const { dict } = useTranslation();
  const scroller = useRef<HTMLDivElement>(null);

  const title = dict.myPeople.upcoming;
  return (
    <div className="-mx-4 flex flex-col gap-2 md:mx-0 md:[--page-gutter:0px]">
      <SectionHeader
        id={UPCOMING_HEADING_ID}
        title={title}
        level={3}
        trailing={<RailPager scrollerRef={scroller} />}
      />
      <Rail label={title} itemSize="tile" scrollerRef={scroller} memoryKey={UPCOMING_HEADING_ID}>
        {titles.map(toUpcomingTile).map(({ key, saveMedia, ...tile }) => (
          <RailItem key={key}>
            <ReleaseTile
              {...tile}
              dateLabel={dict.myPeople.releaseDate}
              actions={saveMedia ? <SaveButton media={saveMedia} tone="overlay" /> : undefined}
            />
          </RailItem>
        ))}
      </Rail>
    </div>
  );
}

function PersonRowItem({ row }: { row: PersonRow }) {
  return (
    <MediaRow
      href={row.href}
      title={row.name}
      identity={row.identity}
      art={
        <span {...PERSON_ART_SOURCE} className="block shrink-0 rounded-full">
          <PersonAvatar
            name={row.name}
            photoUrl={row.photoUrl}
            pixels={64}
            className="size-15 shrink-0 text-xl font-bold md:size-16 md:text-[22px]"
          />
        </span>
      }
      status={
        row.next ? (
          <RowStatus tone="new">
            <span className="block truncate md:whitespace-normal">{row.next}</span>
          </RowStatus>
        ) : undefined
      }
      progress={row.progress}
    />
  );
}

function FollowingSection({ rows }: { rows: PersonRow[] }) {
  const { dict } = useTranslation();
  const reveal = useRevealedRows(rows, 'people');

  return (
    <section aria-labelledby={FOLLOWING_HEADING_ID} className="flex flex-col gap-2">
      <div className="-mx-4 md:mx-0">
        <SectionHeader
          id={FOLLOWING_HEADING_ID}
          level={3}
          title={
            <>
              {dict.myPeople.following}
              <span className={cn(SECTION_COUNT, 'md:hidden')}>{rows.length}</span>
            </>
          }
        />
      </div>
      <ul className={PHONE_CARD_LIST}>
        {reveal.shown.map((row) => (
          <li key={row.key}>
            <PersonRowItem row={row} />
          </li>
        ))}
      </ul>
      <ShowMore
        hasMore={reveal.hasMore}
        label={dict.my.loadMore}
        loadingLabel={dict.common.loading}
        rearmKey={reveal.shownCount}
        onMore={reveal.showMore}
      />
    </section>
  );
}

export function PeopleList() {
  const { dict, locale } = useTranslation();
  const people = useFollowedPeople();
  const peopleCount = useFollowedPeopleCount();
  const emptyList = <EmptyList mascot="star" {...dict.myPeople.empty} href={BROWSE_ROUTE} />;

  if (!people || people.isPending)
    return peopleCount === 0 ? emptyList : <LibraryListSkeleton list="people" />;
  if (people.isError)
    return <ListFailure onRetry={() => void people.refetch()} isRetrying={people.isFetching} />;
  if (people.data.length === 0) return emptyList;

  const rows = people.data.map((person) => toPersonRow(person, dict, locale));
  return (
    <SwitchedReveal className="flex flex-col gap-6 md:gap-7">
      <UpcomingRail />
      <FollowingSection rows={rows} />
    </SwitchedReveal>
  );
}
