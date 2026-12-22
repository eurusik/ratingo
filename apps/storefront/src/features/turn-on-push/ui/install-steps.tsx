'use client';

import { isIpad } from '@/shared/lib';
import { interpolate, useTranslation } from '@/shared/i18n';
import { ResponsiveDialog, SheetAction } from '@/shared/ui';

interface InstallStepsProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
}

export function InstallSteps({ isOpen, onOpenChange }: InstallStepsProps) {
  const { dict } = useTranslation();
  const copy = dict.push.install;
  const device = isOpen && isIpad() ? 'iPad' : 'iPhone';

  return (
    <ResponsiveDialog
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title={copy.title}
      footer={<SheetAction onPress={() => onOpenChange(false)}>{copy.gotIt}</SheetAction>}
    >
      <div className="flex flex-col gap-5">
        <p className="text-[15px] leading-snug text-pretty text-muted">
          {interpolate(copy.reason, { device })}
        </p>
        <ol className="flex flex-col gap-4">
          {copy.steps.map(({ action, hint }, index) => (
            <li key={action} className="flex gap-3.5">
              <span
                aria-hidden
                className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[15px] font-bold text-accent-soft-foreground tabular-nums"
              >
                {index + 1}
              </span>
              <span className="flex min-w-0 flex-col gap-0.5 pt-1">
                <span className="text-base font-semibold">{action}</span>
                <span className="text-sm leading-snug text-pretty text-muted">{hint}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>
    </ResponsiveDialog>
  );
}
