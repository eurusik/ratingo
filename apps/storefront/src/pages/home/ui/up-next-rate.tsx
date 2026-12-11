'use client';

import { Dropdown, Label, type Key } from '@heroui/react';
import { Star } from 'lucide-react';
import { RATING_PRESETS } from '@/entities/library';
import { useTranslation } from '@/shared/i18n';
import { formatScore, scoreFromRating } from '@/shared/lib';

interface UpNextRateProps {
  label: string;
  onRate: (rating: number) => void;
}

export function UpNextRate({ label, onRate }: UpNextRateProps) {
  const { locale } = useTranslation();

  return (
    <Dropdown>
      <Dropdown.Trigger
        aria-label={label}
        className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground outline-none hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus motion-safe:animate-rate-button-in motion-reduce:animate-fade-in"
      >
        <span className="inline-flex motion-safe:animate-check-star">
          <Star aria-hidden className="size-5 fill-current" />
        </span>
      </Dropdown.Trigger>
      <Dropdown.Popover placement="bottom end">
        <Dropdown.Menu
          aria-label={label}
          onAction={(key: Key) => {
            const picked = RATING_PRESETS.find((option) => option.id === key);
            if (picked) onRate(picked.score);
          }}
        >
          {RATING_PRESETS.map((option) => {
            const score = formatScore(locale, scoreFromRating(option.score));
            return (
              <Dropdown.Item key={option.id} id={option.id} textValue={score}>
                <Label className="flex items-center gap-2 tabular-nums">
                  <span aria-hidden className="text-lg">
                    {option.emoji}
                  </span>
                  {score}
                </Label>
              </Dropdown.Item>
            );
          })}
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>
  );
}
