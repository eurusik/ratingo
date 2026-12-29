'use client';

import { useId } from 'react';
import { Button, CloseButton } from '@heroui/react';
import { Search } from 'lucide-react';
import { finishGuideStep, useGuideStep } from '@/entities/team-role';
import { openSearch } from '@/features/search';
import { useTranslation } from '@/shared/i18n';
import { GrowingSlot } from '@/shared/ui';

const STEPS = ['open', 'menu', 'publish'] as const;

export function StartCard() {
  const { dict } = useTranslation();
  const headingId = useId();
  const isDue = useGuideStep('start');
  const copy = dict.moderation.start;

  return (
    <GrowingSlot isOpen={isDue} className="-mb-3">
      <section
        aria-labelledby={headingId}
        className="relative mb-3 flex flex-col gap-4 rounded-[32px] bg-surface p-5 md:p-6"
      >
        <CloseButton
          aria-label={copy.hide}
          onPress={() => finishGuideStep('start')}
          className="absolute end-2.5 top-2.5 size-tap bg-transparent"
        />
        <div className="flex flex-col gap-1 pe-10">
          <h2 id={headingId} className="text-xl font-extrabold tracking-tight">
            {copy.title}
          </h2>
          <p className="text-sm leading-snug text-muted">{copy.text}</p>
        </div>
        <ol className="flex flex-col gap-4 md:grid md:grid-cols-3 md:gap-6">
          {STEPS.map((step, index) => (
            <li key={step} className="flex gap-3.5 md:flex-col md:gap-2.5">
              <span
                aria-hidden
                className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[15px] font-bold text-accent-soft-foreground"
              >
                {index + 1}
              </span>
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="text-base font-bold">{copy.steps[step].title}</span>
                <span className="text-sm leading-snug text-muted">{copy.steps[step].text}</span>
              </span>
            </li>
          ))}
        </ol>
        <Button
          onPress={openSearch}
          className="h-12 w-full gap-2 rounded-full text-[15px] font-bold md:w-fit md:px-6"
        >
          <Search aria-hidden className="size-4.5" />
          {copy.find}
        </Button>
      </section>
    </GrowingSlot>
  );
}
