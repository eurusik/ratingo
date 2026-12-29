'use client';

import { useId, type ReactNode } from 'react';
import { Modal, Sheet } from '@heroui/react';
import { DismissOnSystemBack, SheetScrollUnlock, ViewportBottomFill } from '@ratingo/ui/overlay';
import { DESKTOP_MEDIA_QUERY } from '@/shared/config';
import { useTranslation } from '@/shared/i18n';
import { useMediaQuery } from '@/shared/lib';

const HEADING =
  'text-[26px] font-extrabold leading-tight tracking-tight text-balance text-foreground';
const TEXT = 'text-[15px] leading-snug text-pretty wrap-anywhere text-muted';

interface SurfaceProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  textId: string;
  title: string;
  text: ReactNode;
  picture: ReactNode;
  action: ReactNode;
  hasCloseOnPhone?: boolean;
  children: ReactNode;
}

function PhoneSheet({
  isOpen,
  onOpenChange,
  textId,
  title,
  text,
  picture,
  action,
  hasCloseOnPhone = false,
  children,
}: SurfaceProps) {
  const { dict } = useTranslation();

  return (
    <Sheet isOpen={isOpen} onOpenChange={onOpenChange}>
      <Sheet.Backdrop>
        <Sheet.Content>
          <Sheet.Dialog aria-describedby={textId}>
            <ViewportBottomFill tone="panel" />
            <DismissOnSystemBack />
            <SheetScrollUnlock />
            <Sheet.Handle />
            {hasCloseOnPhone ? <Sheet.CloseTrigger aria-label={dict.common.close} /> : null}
            <Sheet.Header className="flex flex-col items-center gap-3 pt-1.5 text-center">
              {picture}
              <Sheet.Heading className={HEADING}>{title}</Sheet.Heading>
              <p id={textId} className={TEXT}>
                {text}
              </p>
            </Sheet.Header>
            <Sheet.Body>{children}</Sheet.Body>
            <Sheet.Footer>{action}</Sheet.Footer>
          </Sheet.Dialog>
        </Sheet.Content>
      </Sheet.Backdrop>
    </Sheet>
  );
}

function DesktopModal({
  isOpen,
  onOpenChange,
  textId,
  title,
  text,
  picture,
  action,
  children,
}: SurfaceProps) {
  const { dict } = useTranslation();

  return (
    <Modal>
      <Modal.Backdrop isOpen={isOpen} onOpenChange={onOpenChange}>
        <Modal.Container scroll="inside">
          <Modal.Dialog aria-describedby={textId} className="max-w-[520px] p-8">
            <ViewportBottomFill tone="backdrop" />
            <DismissOnSystemBack />
            <Modal.CloseTrigger aria-label={dict.common.close} />
            <Modal.Header className="flex-row items-center gap-4 pe-10">
              {picture}
              <span className="flex min-w-0 flex-col gap-1">
                <Modal.Heading className={HEADING}>{title}</Modal.Heading>
                <p id={textId} className={TEXT}>
                  {text}
                </p>
              </span>
            </Modal.Header>
            <Modal.Body className="mt-6">{children}</Modal.Body>
            <Modal.Footer className="mt-6">{action}</Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}

interface AnnouncementDialogProps extends Omit<SurfaceProps, 'onOpenChange' | 'textId'> {
  onDismiss: () => void;
}

export function AnnouncementDialog({ onDismiss, ...surface }: AnnouncementDialogProps) {
  const isDesktop = useMediaQuery(DESKTOP_MEDIA_QUERY);
  const textId = useId();
  const Surface = isDesktop ? DesktopModal : PhoneSheet;

  return (
    <Surface
      {...surface}
      textId={textId}
      onOpenChange={(isOpen) => {
        if (!isOpen) onDismiss();
      }}
    />
  );
}
