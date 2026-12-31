'use client';

import { useState } from 'react';
import { Sheet as HeroSheet } from '@heroui/react';
import {
  DismissOnSystemBack,
  KeyboardInset,
  SheetScrollUnlock,
  ViewportBottomFill,
} from '@ratingo/ui/overlay';
import { cn } from '@ratingo/web-core/lib';
import { useTranslation } from '@/shared/i18n';
import { useUnseenClosing } from '@/shared/lib';
import { DialogHeading } from './dialog-heading';
import type { DialogSurfaceProps } from './dialog-surface-props';

export function Sheet({
  trigger,
  isOpen,
  onOpenChange,
  onSheetSettledOpen,
  onSystemBack,
  backSteps,
  title,
  size = 'content',
  isCovered = false,
  isHeaderless = false,
  footer,
  leading,
  description,
  children,
}: DialogSurfaceProps) {
  const { dict } = useTranslation();
  const { generation, dropClosing } = useUnseenClosing(isOpen);
  const [closeRequests, setCloseRequests] = useState(0);
  const changeOpen = (open: boolean) => {
    if (!open) setCloseRequests((count) => count + 1);
    onOpenChange?.(open);
  };

  return (
    <HeroSheet key={generation} isOpen={isOpen} onOpenChange={changeOpen}>
      {trigger ? <HeroSheet.Trigger>{trigger}</HeroSheet.Trigger> : null}
      <HeroSheet.Backdrop>
        <HeroSheet.Content
          className={cn(
            (size === 'full' || isCovered) && 'full-height-sheet',
            isCovered && 'invisible',
          )}
        >
          <HeroSheet.Dialog>
            {isCovered ? null : <ViewportBottomFill tone="panel" />}
            <DismissOnSystemBack
              onBack={onSystemBack}
              backSteps={backSteps}
              onClosingShown={dropClosing}
            />
            <SheetScrollUnlock closeRequests={closeRequests} onSettledOpen={onSheetSettledOpen} />
            <HeroSheet.Handle />
            {isHeaderless ? null : <HeroSheet.CloseTrigger aria-label={dict.common.close} />}
            <HeroSheet.Header className={isHeaderless ? 'sr-only' : undefined}>
              <DialogHeading
                heading={<HeroSheet.Heading>{title}</HeroSheet.Heading>}
                leading={leading}
                description={description}
              />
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
