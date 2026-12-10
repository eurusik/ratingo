'use client';

import { Description, Label, Switch } from '@heroui/react';

export const SWITCH_LIST =
  'rounded-[20px] bg-surface px-3.5 [&>li+li]:border-t [&>li+li]:border-separator';

export const SWITCH_ROW =
  'flex min-h-16 w-full items-center gap-3 py-2.5 md:min-h-17 md:gap-4 md:py-3';

interface SettingSwitchProps {
  label: string;
  hint: string;
  isSelected: boolean;
  isDisabled?: boolean;
  disabledReason?: string;
  onChange: (isSelected: boolean) => void;
}

export function SettingSwitch({
  label,
  hint,
  isSelected,
  isDisabled = false,
  disabledReason,
  onChange,
}: SettingSwitchProps) {
  return (
    <Switch
      isSelected={isSelected}
      isDisabled={isDisabled}
      onChange={onChange}
      size="lg"
      className="w-full"
    >
      <Switch.Content className={SWITCH_ROW}>
        <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5 text-start">
          <Label className="text-base font-normal">{label}</Label>
          <Description aria-hidden className="text-[13px] leading-snug text-muted md:text-sm">
            {hint}
            {isDisabled && disabledReason ? (
              <span className="sr-only">{` ${disabledReason}`}</span>
            ) : null}
          </Description>
        </span>
        <Switch.Control>
          <Switch.Thumb />
        </Switch.Control>
      </Switch.Content>
    </Switch>
  );
}
