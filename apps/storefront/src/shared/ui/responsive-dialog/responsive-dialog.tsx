'use client';

import { cloneElement, useState } from 'react';
import { Modal } from '@heroui/react';
import { DismissOnSystemBack, ViewportBottomFill } from '@ratingo/ui/overlay';
import { cn } from '@ratingo/web-core/lib';
import { useTranslation } from '@/shared/i18n';
import { DESKTOP_MEDIA_QUERY } from '@/shared/config';
import { useUnseenClosing, useMediaQuery } from '@/shared/lib';
import { DialogHeading, Sheet, type DialogSurfaceProps } from '../sheet';
import { SidePanel } from '../side-panel/side-panel';

function DesktopModal({
  isOpen,
  onOpenChange,
  onSystemBack,
  backSteps,
  title,
  leading,
  description,
  isHeaderless = false,
  isWide = false,
  isCovered = false,
  isOverDialog = false,
  footer,
  children,
}: DialogSurfaceProps) {
  const { dict } = useTranslation();
  const { generation, dropClosing } = useUnseenClosing(isOpen);

  return (
    <Modal.Backdrop
      key={generation}
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      variant={isOverDialog ? 'transparent' : 'opaque'}
    >
      <Modal.Container
        scroll="inside"
        className={cn('transition-opacity duration-150', isCovered && 'opacity-0')}
      >
        <Modal.Dialog className={isWide ? 'max-w-2xl' : undefined}>
          <ViewportBottomFill tone="backdrop" />
          <DismissOnSystemBack
            onBack={onSystemBack}
            backSteps={backSteps}
            onClosingShown={dropClosing}
          />
          {isHeaderless ? null : <Modal.CloseTrigger aria-label={dict.common.close} />}
          <Modal.Header className={isHeaderless ? 'sr-only' : undefined}>
            <DialogHeading
              heading={<Modal.Heading>{title}</Modal.Heading>}
              leading={leading}
              description={description}
            />
          </Modal.Header>
          <Modal.Body className="-mx-3 px-3">{children}</Modal.Body>
          {footer ? <Modal.Footer>{footer}</Modal.Footer> : null}
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}

interface ResponsiveDialogProps extends DialogSurfaceProps {
  desktop?: 'modal' | 'side';
}

export function ResponsiveDialog({
  trigger,
  isOpen,
  onOpenChange,
  desktop = 'modal',
  ...surface
}: ResponsiveDialogProps) {
  const isDesktop = useMediaQuery(DESKTOP_MEDIA_QUERY);
  const [isOpenUncontrolled, setIsOpenUncontrolled] = useState(false);
  const isControlled = isOpen !== undefined;
  const open = isControlled ? isOpen : isOpenUncontrolled;

  const changeOpen = (next: boolean) => {
    if (!isControlled) setIsOpenUncontrolled(next);
    onOpenChange?.(next);
  };

  const DesktopSurface = desktop === 'side' ? SidePanel : DesktopModal;
  const Surface = isDesktop ? DesktopSurface : Sheet;
  return (
    <>
      {trigger ? cloneElement(trigger, { onPress: () => changeOpen(true) }) : null}
      <Surface {...surface} isOpen={open} onOpenChange={changeOpen} />
    </>
  );
}
