'use client';

import { useId } from 'react';
import { Description, Label, Skeleton, Spinner, Switch } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';

const ROW = 'flex w-full items-center gap-3 md:gap-4';

const HINTED_ROW = `${ROW} min-h-16 py-2.5 md:min-h-17 md:py-3`;

const SHORT_ROW = `${ROW} min-h-tap`;

const HINT_TEXT = 'text-[13px] leading-snug text-muted md:text-sm';

interface SettingSwitchProps {
  label: string;
  hint?: string;
  isSelected: boolean;
  isDisabled?: boolean;
  isPending?: boolean;
  disabledReason?: string;
  onChange: (isSelected: boolean) => void;
}

export function SettingSwitch({
  label,
  hint,
  isSelected,
  isDisabled = false,
  isPending = false,
  disabledReason,
  onChange,
}: SettingSwitchProps) {
  const reasonId = useId();
  const reason = isDisabled ? disabledReason : undefined;

  return (
    <>
      <Switch
        isSelected={isSelected}
        isDisabled={isDisabled}
        isReadOnly={isPending}
        aria-describedby={reason ? reasonId : undefined}
        onChange={onChange}
        size="lg"
        className="w-full"
      >
        <Switch.Content className={cn(hint ? HINTED_ROW : SHORT_ROW, reason && 'pb-0 md:pb-0')}>
          <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5 text-start">
            <Label className="text-base font-normal">{label}</Label>
            {hint ? (
              <Description aria-hidden className={HINT_TEXT}>
                {hint}
              </Description>
            ) : null}
          </span>
          {isPending ? <Spinner size="sm" aria-hidden /> : null}
          <Switch.Control>
            <Switch.Thumb />
          </Switch.Control>
        </Switch.Content>
      </Switch>
      {reason ? (
        <p id={reasonId} className={cn(HINT_TEXT, 'pb-2.5 md:pb-3')}>
          {reason}
        </p>
      ) : null}
    </>
  );
}

export function SettingSwitchSkeleton() {
  return (
    <div className={HINTED_ROW}>
      <span className="flex flex-1 flex-col gap-2">
        <Skeleton className="h-4 w-40 rounded-md" />
        <Skeleton className="h-3 w-3/4 rounded-md" />
      </span>
      <Skeleton className="h-7 w-12 shrink-0 rounded-full" />
    </div>
  );
}
