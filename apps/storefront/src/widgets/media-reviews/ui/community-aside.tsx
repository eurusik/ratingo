'use client';

import {
  ratingCountLabel,
  useCommunity,
  type Community,
  type CommunityTitle,
} from '@/features/community-rating';
import { useTranslation } from '@/shared/i18n';
import { formatScore } from '@/shared/lib';

const ASIDE_HEADING_ID = 'reviews-community';

interface CommunityAsideProps {
  title: CommunityTitle;
  fromPage: Community;
  headingLevel: 'h2' | 'h3';
}

function CommunitySummary({ ratingCount, averageScore }: Community) {
  const { dict, locale } = useTranslation();
  if (ratingCount === 0) return <p className="text-sm text-muted">{dict.reviews.community.none}</p>;

  const count = ratingCountLabel(dict, locale, ratingCount);
  if (averageScore === undefined) return <p className="text-lg font-bold">{count}</p>;

  return (
    <p className="text-4xl font-extrabold tabular-nums">
      {formatScore(locale, averageScore)}{' '}
      <span className="text-sm font-semibold text-muted">· {count}</span>
    </p>
  );
}

export function CommunityAside({ title, fromPage, headingLevel }: CommunityAsideProps) {
  const Heading = headingLevel;
  const { dict } = useTranslation();
  const community = useCommunity(title, fromPage);

  return (
    <aside
      aria-labelledby={ASIDE_HEADING_ID}
      className="hidden flex-col gap-2 self-start rounded-3xl bg-surface p-4.5 md:flex"
    >
      <Heading id={ASIDE_HEADING_ID} className="text-base font-extrabold">
        {dict.reviews.community.title}
      </Heading>
      <CommunitySummary {...community} />
    </aside>
  );
}
