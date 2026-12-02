'use client';

import type { ReactNode } from 'react';
import { Sheet as HeroSheet } from '@heroui/react';
import {
  DismissOnSystemBack,
  KeyboardInset,
  SheetScrollUnlock,
  ViewportBottomFill,
} from '@ratingo/ui/overlay';
import { useTranslation } from '@/shared/i18n';
import type { DialogSurfaceProps } from './dialog-surface-props';

interface SheetProps extends DialogSurfaceProps {
  leading?: ReactNode;
  description?: string;
}

function SheetHeading({
  title,
  leading,
  description,
}: Pick<SheetProps, 'title' | 'leading' | 'description'>) {
  if (!leading && !description) return <HeroSheet.Heading>{title}</HeroSheet.Heading>;
  return (
    <div className="flex items-center gap-3.5 pe-8">
      {leading}
      <div className="flex min-w-0 flex-col gap-0.5">
        <HeroSheet.Heading>{title}</HeroSheet.Heading>
        {description ? <p className="text-sm text-muted">{description}</p> : null}
      </div>
    </div>
  );
}

export function Sheet({
  trigger,
  isOpen,
  onOpenChange,
  title,
  size = 'content',
  isHeaderless = false,
  footer,
  leading,
  description,
  children,
}: SheetProps) {
  const { dict } = useTranslation();

  return (
    <HeroSheet isOpen={isOpen} onOpenChange={onOpenChange}>
      {trigger ? <HeroSheet.Trigger>{trigger}</HeroSheet.Trigger> : null}
      <HeroSheet.Backdrop>
        <HeroSheet.Content className={size === 'full' ? 'full-height-sheet' : undefined}>
          <HeroSheet.Dialog>
            <ViewportBottomFill tone="panel" />
            <DismissOnSystemBack />
            <SheetScrollUnlock />
            <HeroSheet.Handle />
            {isHeaderless ? null : <HeroSheet.CloseTrigger aria-label={dict.common.close} />}
            <HeroSheet.Header className={isHeaderless ? 'sr-only' : undefined}>
              <SheetHeading title={title} leading={leading} description={description} />
            </HeroSheet.Header>
            <HeroSheet.Body>{children}</HeroSheet.Body>
            {footer ? <HeroSheet.Footer>{footer}</HeroSheet.Footer> : null}
            <KeyboardInset />
          </HeroSheet.Dialog>
        </HeroSheet.Content>
      </HeroSheet.Backdrop>
    </HeroSheet>
  );
}
