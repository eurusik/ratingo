'use client';

import { useState } from 'react';
import { interpolate, useTranslation } from '@/shared/i18n';
import { cn } from '@ratingo/web-core/lib';
import { usePendingWhileMoving, useRevealedRows, useSearchTerm } from '@/shared/lib';
import {
  CARD_LIST,
  EmptyState,
  HeadingCount,
  LateReveal,
  ListSearch,
  PHONE_CARD_LIST,
  Reveal,
  SectionError,
  SettingSwitch,
  ShowMore,
} from '@/shared/ui';
import { useAccountToggles } from '../model/account-toggles';
import { useFollowedTitles, useUnfollowTitle } from '../model/followed-queries';
import { PushDeviceCard } from './push-device-card';
import { SettingsGroup } from './settings-card';
import { FollowedRow } from './followed-row';
import { FollowedRowsSkeleton, FollowedSkeleton } from './followed-skeleton';

function FollowedTitles() {
  const { dict } = useTranslation();
  const copy = dict.settings.notifications;
  const unfollow = useUnfollowTitle();
  const [query, setQuery] = useState('');
  const term = useSearchTerm(query);
  const followed = useFollowedTitles(term);
  const isPending = usePendingWhileMoving(followed.isPending);
  const matching = followed.data ?? [];
  const reveal = useRevealedRows(matching, term ?? '');

  const failure = (
    <SectionError
      title={copy.failed}
      onRetry={() => void followed.refetch()}
      isRetrying={followed.isFetching}
      className="min-h-60"
    />
  );

  if (isPending) return <FollowedSkeleton />;
  if (term === undefined && !followed.data) return <Reveal>{failure}</Reveal>;
  if (term === undefined && matching.length === 0 && !followed.isPlaceholderData) {
    return (
      <Reveal>
        <EmptyState title={copy.empty.title} text={copy.empty.text} />
      </Reveal>
    );
  }

  const renderMatches = () => {
    if (!followed.data) return failure;
    if (matching.length === 0 && followed.isPlaceholderData) {
      return (
        <LateReveal>
          <FollowedRowsSkeleton />
        </LateReveal>
      );
    }
    if (matching.length === 0) {
      return (
        <p className="mx-1 my-2 text-[15px] text-muted">
          {interpolate(copy.noMatch, { query: term ?? '' })}
        </p>
      );
    }
    return (
      <ul
        aria-busy={followed.isPlaceholderData}
        className={cn(
          PHONE_CARD_LIST,
          'transition-opacity',
          followed.isPlaceholderData && 'opacity-60',
        )}
      >
        {reveal.shown.map((title) => (
          <li key={title.mediaItemId}>
            <FollowedRow title={title} onUnfollow={() => unfollow(title)} />
          </li>
        ))}
      </ul>
    );
  };

  return (
    <Reveal className="flex flex-col gap-2">
      <ListSearch
        label={copy.searchLabel}
        placeholder={copy.searchPlaceholder}
        value={query}
        onChange={setQuery}
      />
      {renderMatches()}
      <ShowMore
        key={term ?? ''}
        hasMore={reveal.hasMore}
        label={copy.showMore}
        loadingLabel={dict.common.loading}
        rearmKey={reveal.shownCount}
        onMore={reveal.showMore}
      />
    </Reveal>
  );
}

export function NotificationsSection() {
  const { dict } = useTranslation();
  const copy = dict.settings.notifications;
  const toggles = useAccountToggles();
  const followedCount = useFollowedTitles().data?.length;
  const hasReplies = toggles.isOn('notifyDiscussions');

  return (
    <div className="flex flex-col gap-6">
      <PushDeviceCard hasNothingToSend={!hasReplies && followedCount === 0} />
      <SettingsGroup titleId="settings-what-to-notify" title={copy.what}>
        <ul className={CARD_LIST}>
          <li>
            <SettingSwitch
              label={copy.replies}
              hint={copy.repliesHint}
              isSelected={hasReplies}
              onChange={(value) => toggles.set('notifyDiscussions', value)}
            />
          </li>
          <li>
            <SettingSwitch
              label={copy.reactions}
              hint={copy.reactionsHint}
              isSelected={toggles.isOn('notifyReactions')}
              onChange={(value) => toggles.set('notifyReactions', value)}
            />
          </li>
          <li>
            <SettingSwitch
              label={copy.autoSubscribe}
              hint={copy.autoSubscribeHint}
              isSelected={toggles.isOn('autoSubscribeOnWatch')}
              onChange={(value) => toggles.set('autoSubscribeOnWatch', value)}
            />
          </li>
        </ul>
      </SettingsGroup>
      <SettingsGroup
        titleId="settings-following"
        title={
          <>
            {copy.following}
            {followedCount ? <HeadingCount>{followedCount}</HeadingCount> : null}
          </>
        }
      >
        <FollowedTitles />
      </SettingsGroup>
    </div>
  );
}
