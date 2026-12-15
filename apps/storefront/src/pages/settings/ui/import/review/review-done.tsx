'use client';

import { Check } from 'lucide-react';
import { libraryListRoute } from '@/entities/library';
import { formatCount, interpolate, useTranslation } from '@/shared/i18n';
import type { ReviewFlow } from '@/pages/settings/model/import/review/use-review-flow';
import { StepHeading, STEP_TITLE } from '../step-heading';
import { WizardActions } from '../wizard-actions';

interface ReviewDoneProps {
  flow: ReviewFlow;
  isDesktop: boolean;
  onShowAll: () => void;
}

export function ReviewDone({ flow, isDesktop, onShowAll }: ReviewDoneProps) {
  const { dict, locale } = useTranslation();
  const copy = dict.settings.import.review.done;
  const isPartial = flow.later > 0;
  const title = isPartial
    ? interpolate(copy.partialTitle, { done: flow.reviewed, total: flow.total })
    : copy.title;
  const text = isPartial
    ? interpolate(copy.partialText, {
        later: formatCount(flow.later, dict.settings.import.review.laterCount, locale),
      })
    : copy.text;

  return (
    <>
      <div className="flex flex-col items-center gap-2.5 pt-2 text-center md:flex-row md:gap-3.5 md:pt-0 md:text-start">
        <span
          aria-hidden
          className="flex size-16 items-center justify-center rounded-full bg-success/15 text-success md:size-13"
        >
          <Check className="size-7.5 md:size-6.5" strokeWidth={2.6} />
        </span>
        <div className="flex flex-col gap-1">
          <StepHeading className={isDesktop ? 'text-2xl font-extrabold' : STEP_TITLE}>
            {title}
          </StepHeading>
          <p className="text-[15px] text-muted">{text}</p>
        </div>
      </div>
      <WizardActions
        primary={{ label: copy.open, href: libraryListRoute('history') }}
        secondary={
          isPartial
            ? {
                label: interpolate(dict.settings.import.review.all, { count: flow.later }),
                onPress: onShowAll,
              }
            : undefined
        }
        isPinned={false}
      />
    </>
  );
}
