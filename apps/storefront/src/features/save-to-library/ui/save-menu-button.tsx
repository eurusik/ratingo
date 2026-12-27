'use client';

import { useState, type Key } from 'react';
import { Dropdown, Label, ToggleButton } from '@heroui/react';
import { mediaRoute } from '@/shared/config';
import { useTranslation } from '@/shared/i18n';
import { useShareLink } from '@/shared/lib';
import { useSaveButton } from '../model/save-toggle';
import {
  SaveIcon,
  saveButtonClass,
  saveButtonLabel,
  saveMenuLabel,
  type SaveButtonProps,
  type SaveButtonTone,
} from './save-button-parts';

const MENU_KEYS = { toggle: 'toggle', open: 'open', share: 'share' } as const;

export interface SaveMenuButtonProps extends SaveButtonProps {
  tone: SaveButtonTone;
  autoFocus: boolean;
  defaultOpen: boolean;
}

export function SaveMenuButton({
  media,
  tone,
  origin,
  autoFocus,
  defaultOpen,
}: SaveMenuButtonProps) {
  const { dict } = useTranslation();
  const [isMenuOpen, setIsMenuOpen] = useState(defaultOpen);
  const share = useShareLink();
  const { look, saved, isSelected, opensMenuOnTap, toggle } = useSaveButton(media, origin);
  const href = mediaRoute(media.type, media.slug);
  const toggleLabel = saveMenuLabel(dict, look, saved);

  const onMenuAction = (key: Key) => {
    if (key === MENU_KEYS.toggle) toggle();
    if (key === MENU_KEYS.share) void share({ href, title: media.title });
  };

  return (
    <Dropdown trigger="longPress" isOpen={isMenuOpen} onOpenChange={setIsMenuOpen}>
      <ToggleButton
        autoFocus={autoFocus}
        isIconOnly
        isSelected={isSelected}
        onPress={opensMenuOnTap ? () => setIsMenuOpen(true) : toggle}
        aria-label={saveButtonLabel(dict, media.title, look)}
        className={saveButtonClass(tone)}
      >
        <SaveIcon look={look} />
      </ToggleButton>
      <Dropdown.Popover placement="bottom end">
        <Dropdown.Menu onAction={onMenuAction}>
          {toggleLabel ? (
            <Dropdown.Item id={MENU_KEYS.toggle} textValue={toggleLabel}>
              <Label>{toggleLabel}</Label>
            </Dropdown.Item>
          ) : null}
          <Dropdown.Item id={MENU_KEYS.open} href={href} textValue={dict.saveToLibrary.menu.open}>
            <Label>{dict.saveToLibrary.menu.open}</Label>
          </Dropdown.Item>
          <Dropdown.Item id={MENU_KEYS.share} textValue={dict.saveToLibrary.menu.share}>
            <Label>{dict.saveToLibrary.menu.share}</Label>
          </Dropdown.Item>
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>
  );
}
