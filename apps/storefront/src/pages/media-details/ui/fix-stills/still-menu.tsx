'use client';

import { Dropdown, Label, type Key } from '@heroui/react';
import { Ellipsis, Eye, EyeOff, Image as ImageIcon } from 'lucide-react';
import { useTranslation } from '@/shared/i18n';
import { whenClosingOverlaysAreGone } from '@/shared/lib';
import { VIEWER_BUTTON } from '../stills/viewer-bars';

const MENU_KEYS = { backdrop: 'backdrop', switch: 'switch' } as const;

interface StillMenuProps {
  isHidden: boolean;
  onOpen: () => void;
  onUseAsBackdrop?: () => void;
  onSwitch: () => void;
}

export function StillMenu({ isHidden, onOpen, onUseAsBackdrop, onSwitch }: StillMenuProps) {
  const copy = useTranslation().dict.fixStills;
  const switchLabel = isHidden ? copy.show : copy.hide;
  const SwitchIcon = isHidden ? Eye : EyeOff;
  const onAction = async (key: Key) => {
    await whenClosingOverlaysAreGone();
    if (key === MENU_KEYS.backdrop) onUseAsBackdrop?.();
    if (key === MENU_KEYS.switch) onSwitch();
  };

  return (
    <Dropdown onOpenChange={(isOpen) => isOpen && onOpen()}>
      <Dropdown.Trigger aria-label={copy.menu} className={VIEWER_BUTTON}>
        <Ellipsis aria-hidden className="size-5.5" />
      </Dropdown.Trigger>
      <Dropdown.Popover placement="bottom end" className="min-w-56">
        <Dropdown.Menu aria-label={copy.menu} onAction={(key) => void onAction(key)}>
          {onUseAsBackdrop ? (
            <Dropdown.Item id={MENU_KEYS.backdrop} textValue={copy.useAsBackdrop}>
              <ImageIcon aria-hidden className="size-4.5" />
              <Label>{copy.useAsBackdrop}</Label>
            </Dropdown.Item>
          ) : null}
          <Dropdown.Item id={MENU_KEYS.switch} textValue={switchLabel}>
            <SwitchIcon aria-hidden className="size-4.5" />
            <Label>{switchLabel}</Label>
          </Dropdown.Item>
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>
  );
}
