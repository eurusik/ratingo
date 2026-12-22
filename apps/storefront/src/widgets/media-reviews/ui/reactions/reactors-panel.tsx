'use client';

import { useState } from 'react';
import { useAuth } from '@ratingo/web-core/auth';
import { pluralize } from '@ratingo/web-core/lib';
import { REACTIONS } from '@/entities/review';
import type { ReactionState, Reactor } from '@/shared/api';
import { interpolate, useTranslation } from '@/shared/i18n';
import { SectionError, SegmentedFilter, ShowMore } from '@/shared/ui';
import type { ReactionSubject } from '@/widgets/media-reviews/model/reactions/reaction-subject';
import { useReactors } from '@/widgets/media-reviews/model/reactions/use-reactors';
import { ReviewAvatar } from '../review-avatar';
import { REACTION_EMOJI } from './reaction-emoji';
import { ReactorsSkeleton } from './reactors-skeleton';
import { EVERY_REACTION, type ReactorsTab } from './reactors-tab';

function ReactorRow({ reactor, isViewer }: { reactor: Reactor; isViewer: boolean }) {
  const { dict } = useTranslation();
  const { user, reactions } = reactor;
  const names = reactions.map((reaction) => dict.reviews.reactions.names[reaction]).join(', ');

  return (
    <li className="flex min-h-tap items-center gap-2.5">
      <ReviewAvatar username={user.username} avatarUrl={user.avatarUrl} size="sm" />
      <span className="min-w-0 flex-1 truncate text-sm font-semibold">
        {isViewer ? dict.reviews.card.you : user.username}
      </span>
      <span role="img" aria-label={names} className="shrink-0 tracking-widest">
        {reactions.map((reaction) => REACTION_EMOJI[reaction]).join('')}
      </span>
    </li>
  );
}

interface ReactorsPanelProps {
  subject: ReactionSubject;
  state: ReactionState;
  initialTab: ReactorsTab;
}

export function ReactorsPanel({ subject, state, initialTab }: ReactorsPanelProps) {
  const { dict, locale } = useTranslation();
  const { user } = useAuth();
  const copy = dict.reviews.reactions;
  const [tab, setTab] = useState(initialTab);
  const { query, reactors, hiddenCount } = useReactors(
    subject,
    tab === EVERY_REACTION ? null : tab,
  );
  const expected = tab === EVERY_REACTION ? state.reactorsCount : state.reactions[tab];
  const tabs = [
    { id: EVERY_REACTION, label: copy.everyone, count: state.reactorsCount },
    ...REACTIONS.filter((kind) => state.reactions[kind] > 0 || kind === tab).map((kind) => ({
      id: kind,
      label: REACTION_EMOJI[kind],
      count: state.reactions[kind],
    })),
  ] satisfies { id: ReactorsTab; label: string; count: number }[];

  const renderPeople = () => {
    if (query.isPending) return <ReactorsSkeleton label={dict.common.loading} rows={expected} />;
    if (query.isError && reactors.length === 0) {
      return (
        <SectionError
          title={copy.whoFailed}
          onRetry={() => void query.refetch()}
          className="min-h-32"
        />
      );
    }
    if (reactors.length === 0 && hiddenCount === 0) {
      return <p className="py-3 text-sm text-muted">{copy.nobody}</p>;
    }
    return (
      <>
        <ul aria-label={copy.who} className="flex flex-col">
          {reactors.map((reactor) => (
            <ReactorRow
              key={reactor.user.id}
              reactor={reactor}
              isViewer={reactor.user.id === user?.id}
            />
          ))}
        </ul>
        {hiddenCount > 0 && !query.hasNextPage ? (
          <p className="py-2 text-[13px] text-muted">
            {interpolate(pluralize(hiddenCount, copy.hidden, locale), { count: hiddenCount })}
          </p>
        ) : null}
        <ShowMore
          hasMore={query.hasNextPage}
          isLoading={query.isFetchingNextPage}
          label={dict.reviews.loadMore}
          loadingLabel={dict.common.loading}
          rearmKey={reactors.length}
          hasBackToTop={false}
          onMore={() => void query.fetchNextPage()}
        />
      </>
    );
  };

  return (
    <div className="flex flex-col gap-2">
      <SegmentedFilter
        label={copy.group}
        options={tabs}
        value={tab}
        onChange={setTab}
        className="flex-wrap justify-start px-0"
      />
      {renderPeople()}
    </div>
  );
}
