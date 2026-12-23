'use client';

import { buttonVariants } from '@heroui/react';
import { Check, Clock } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import { libraryListRoute } from '@/entities/library';
import { interpolate, useTranslation } from '@/shared/i18n';
import { EmptyPage, ForwardLink, MASCOT_CARD_ACTION } from '@/shared/ui';
import type { ReviewFlow } from '@/pages/settings/model/import/review/use-review-flow';
import { StepHeading, STEP_TITLE } from '../step-heading';
import { WizardActions } from '../wizard-actions';

type DoneCopy = ReturnType<typeof useTranslation>['dict']['settings']['import']['review']['done'];

interface ReviewDoneProps {
  flow: ReviewFlow;
  isDesktop: boolean;
  onShowAll: () => void;
}

export function ReviewDone({ flow, isDesktop, onShowAll }: ReviewDoneProps) {
  const { dict } = useTranslation();
  const copy = dict.settings.import.review.done;
  const isPartial = flow.later > 0;
  const isPostponed = isPartial && flow.reviewed === 0;
  const { title, text } = doneCopy(copy, flow, isPartial, isPostponed);
  const Icon = isPostponed ? Clock : Check;

  if (!isPartial) {
    return (
      <EmptyPage mascot="joy" title={title} titleAs={StepHeading} text={text}>
        <ForwardLink
          href={libraryListRoute('history')}
          className={cn(buttonVariants({ variant: 'primary' }), MASCOT_CARD_ACTION)}
        >
          {copy.open}
        </ForwardLink>
      </EmptyPage>
    );
  }

  return (
    <>
      <div className="flex flex-col items-center gap-2.5 pt-2 text-center md:flex-row md:gap-3.5 md:pt-0 md:text-start">
        <span
          aria-hidden
          className={cn(
            'flex size-16 items-center justify-center rounded-full md:size-13',
            isPostponed ? 'bg-default text-muted' : 'bg-success/15 text-success',
          )}
        >
          <Icon className="size-7.5 md:size-6.5" strokeWidth={2.6} />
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
        secondary={{
          label: interpolate(dict.settings.import.review.all, { count: flow.later }),
          onPress: onShowAll,
        }}
        isPinned={false}
      />
    </>
  );
}

function doneCopy(
  copy: DoneCopy,
  flow: ReviewFlow,
  isPartial: boolean,
  isPostponed: boolean,
): { title: string; text: string } {
  if (isPostponed) return { title: copy.postponedTitle, text: copy.postponedText };
  if (isPartial) {
    return {
      title: interpolate(copy.partialTitle, { done: flow.reviewed, total: flow.total }),
      text: copy.partialText,
    };
  }
  return { title: copy.title, text: copy.text };
}
