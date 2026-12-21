'use client';

import { Description } from '@heroui/react';
import { interpolate, useTranslation, type Dictionary } from '@/shared/i18n';
import {
  MAX_REVIEW_TEXT_LENGTH,
  isAtReviewTextLimit,
  isNearReviewTextLimit,
} from '../model/review-limits';

function limitAnnouncement(copy: Dictionary['reviews']['compose'], length: number): string {
  const values = { max: MAX_REVIEW_TEXT_LENGTH };
  if (isAtReviewTextLimit(length)) return interpolate(copy.limitReached, values);
  if (isNearReviewTextLimit(length)) return interpolate(copy.limitNear, values);
  return '';
}

export function LengthCounter({ length }: { length: number }) {
  const { dict } = useTranslation();
  const copy = dict.reviews.compose;

  return (
    <>
      {isNearReviewTextLimit(length) ? (
        <Description className="self-end text-xs text-muted tabular-nums">
          {interpolate(copy.counter, { count: length, max: MAX_REVIEW_TEXT_LENGTH })}
        </Description>
      ) : null}
      <span aria-live="polite" className="sr-only">
        {limitAnnouncement(copy, length)}
      </span>
    </>
  );
}
