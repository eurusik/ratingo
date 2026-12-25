'use client';

import { AvatarGroup } from '@heroui/react';
import {
  ratingCountLabel,
  useCommunity,
  type Community,
  type CommunityTitle,
} from '@/features/community-rating';
import { interpolate, useTranslation } from '@/shared/i18n';
import { formatCompactCount, formatScore } from '@/shared/lib';
import { ImageAvatar } from '@/shared/ui';

interface CommunityLineProps {
  title: CommunityTitle;
  fromPage: Community;
}

export function CommunityLine({ title, fromPage }: CommunityLineProps) {
  const { dict, locale } = useTranslation();
  const community = useCommunity(title, fromPage);
  const { raters } = community;
  const [firstRater] = raters;
  if (community.ratingCount === 0) return null;

  const othersCount = community.ratingCount - 1;
  const ratedBy = firstRater
    ? interpolate(
        othersCount > 0 ? dict.details.community.ratedByMany : dict.details.community.ratedByOne,
        { name: firstRater.username, count: formatCompactCount(locale, othersCount) },
      )
    : undefined;
  const audience =
    community.averageScore === undefined
      ? undefined
      : interpolate(dict.details.community.audience, {
          score: formatScore(locale, community.averageScore),
        });
  const summary = [ratedBy, audience].filter(Boolean).join(' · ');

  return (
    <div className="flex items-center gap-2.5 text-sm text-foreground/85 md:text-[15px]">
      {raters.length > 0 ? (
        <AvatarGroup size="sm" aria-hidden className="shrink-0">
          {raters.map((rater) => (
            <ImageAvatar
              key={rater.userId}
              name={rater.username}
              src={rater.avatarUrl}
              pixels={32}
            />
          ))}
        </AvatarGroup>
      ) : null}
      <p className="min-w-0">
        <span className="sr-only">{dict.details.community.label}: </span>
        {summary || ratingCountLabel(dict, locale, community.ratingCount)}
      </p>
    </div>
  );
}
