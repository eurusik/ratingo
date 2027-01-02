'use client';

import type { ReactNode } from 'react';
import { Button } from '@heroui/react';
import { ChevronLeft } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import { MY_ROUTE, SETTINGS_ROUTE } from '@/shared/config';
import { useTranslation } from '@/shared/i18n';
import { BackLink, SECTION_TITLE_DESKTOP } from '@/shared/ui';
import { useGuardedLink } from '../model/leave-guard';

export interface StepBack {
  label: string;
  ariaLabel: string;
  onPress: () => void;
}

export interface HeaderProgress {
  value: number;
  max: number;
  label?: string;
}

interface PhoneBarProps {
  title: string;
  backTo?: 'settings' | 'my';
  stepBack?: StepBack;
  progress?: HeaderProgress;
}

const BACK_CONTROL =
  'flex h-11 max-w-full min-w-0 items-center gap-0.5 justify-self-start rounded-full pe-1.5 text-base font-semibold text-accent no-underline';
const BACK_LINK_FOCUS =
  'outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-focus';

function EdgeProgress({ value, max, label }: HeaderProgress) {
  const total = Math.max(max, 1);
  const share = Math.min(value, total) / total;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={Math.min(value, total)}
      className="absolute inset-x-0 bottom-0 h-0.5 bg-separator"
    >
      <div
        className="h-full origin-left bg-accent transition-transform duration-300 ease-out motion-reduce:transition-none rtl:origin-right"
        style={{ transform: `scaleX(${share})` }}
      />
    </div>
  );
}

export function PhoneBar({ title, backTo = 'settings', stepBack, progress }: PhoneBarProps) {
  const { dict } = useTranslation();
  const copy = dict.settings;
  const isBackToMy = backTo === 'my';
  const backHref = isBackToMy ? MY_ROUTE : SETTINGS_ROUTE;
  const guardedLink = useGuardedLink();

  return (
    <div
      className={cn(
        'sticky top-0 z-20 grid min-h-14 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1 bg-background/90 px-1.5 pt-(--safe-top) backdrop-blur-xl md:hidden',
        !progress && 'border-b border-separator',
      )}
    >
      {stepBack ? (
        <Button
          variant="ghost"
          aria-label={stepBack.ariaLabel}
          onPress={stepBack.onPress}
          className={cn(BACK_CONTROL, 'bg-transparent px-0')}
        >
          <ChevronLeft aria-hidden className="size-5.5 shrink-0" />
          <span className="truncate">{stepBack.label}</span>
        </Button>
      ) : (
        <BackLink
          fallbackHref={backHref}
          returnsOnlyToFallback
          aria-label={isBackToMy ? copy.backToMyLabel : copy.backLabel}
          onNavigate={guardedLink({ href: backHref, isWayBack: true })}
          className={cn(BACK_CONTROL, BACK_LINK_FOCUS)}
        >
          <ChevronLeft aria-hidden className="size-5.5 shrink-0" />
          <span className="truncate">{isBackToMy ? copy.backToMy : copy.back}</span>
        </BackLink>
      )}
      <h1 className="max-w-[55vw] truncate text-center text-[17px] font-bold">{title}</h1>
      <span aria-hidden />
      {progress ? <EdgeProgress {...progress} /> : null}
    </div>
  );
}

interface SectionHeaderProps {
  title: string;
  subtitle?: ReactNode;
  progress?: HeaderProgress;
}

export function SectionHeader({ title, subtitle, progress }: SectionHeaderProps) {
  return (
    <div
      className={cn(
        'sticky top-16 z-20 box-content flex min-h-11 items-center gap-3 bg-background pb-4 max-md:hidden',
        !progress && 'border-b border-separator',
      )}
    >
      <h1 className={cn('font-extrabold', SECTION_TITLE_DESKTOP)}>{title}</h1>
      {subtitle ? (
        <>
          <span aria-hidden className="h-6 w-px shrink-0 bg-separator" />
          <span className="min-w-0 truncate text-sm text-muted tabular-nums">{subtitle}</span>
        </>
      ) : null}
      {progress ? <EdgeProgress {...progress} /> : null}
    </div>
  );
}
