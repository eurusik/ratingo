'use client';

import { AvatarGroup } from '@heroui/react';
import { interpolate, useTranslation } from '@/shared/i18n';
import { formatCompactCount, formatScore } from '@/shared/lib';
import { ImageAvatar } from '@/shared/ui';
import type { Community } from '../model/details-view';

export function CommunityLine({ community }: { community: Community }) {
  const { dict, locale } = useTranslation();
  const { raters } = community;
  const [firstRater] = raters;
  if (!firstRater && community.averageScore === undefined) return null;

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
        {[ratedBy, audience].filter(Boolean).join(' · ')}
      </p>
    </div>
  );
}
