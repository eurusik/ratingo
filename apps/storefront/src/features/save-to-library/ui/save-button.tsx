'use client';

import { useId, useRef, useState, type ComponentType, type RefObject } from 'react';
import { toast } from '@heroui/react';
import { useTranslation } from '@/shared/i18n';
import { useSaveButton } from '../model/save-toggle';
import {
  SaveIcon,
  saveButtonClass,
  saveButtonLabel,
  type SaveButtonProps,
  type SaveButtonTone,
} from './save-button-parts';
import type { SaveMenuButtonProps } from './save-menu-button';
import { useMenuIntent, type MenuIntent } from './use-menu-intent';

const HEROUI_ICON_TOGGLE_BUTTON =
  'toggle-button toggle-button--icon-only toggle-button--md toggle-button--default';

const OPENS_MENU: Record<MenuIntent, boolean> = {
  hover: false,
  focus: false,
  longPress: true,
  shortcut: true,
  tap: true,
};

interface LoadedMenuButton {
  MenuButton: ComponentType<SaveMenuButtonProps>;
  handoff: Pick<SaveMenuButtonProps, 'autoFocus' | 'defaultOpen'>;
}

type MenuButtonComponent = LoadedMenuButton['MenuButton'];

export const preloadSaveMenuButton = () =>
  import('./save-menu-button').then((module) => module.SaveMenuButton);

export function SaveButton({ media, tone = 'surface', origin }: SaveButtonProps) {
  const { dict } = useTranslation();
  const [loaded, setLoaded] = useState<LoadedMenuButton | null>(null);
  const instantButtonRef = useRef<HTMLButtonElement>(null);
  const pointerGestureRef = useRef(false);
  const isLoadingMenuButton = useRef(false);
  const wantsOpenMenu = useRef(false);
  const deferredMenuButton = useRef<MenuButtonComponent | null>(null);

  if (loaded) {
    const { MenuButton, handoff } = loaded;
    return <MenuButton media={media} tone={tone} origin={origin} {...handoff} />;
  }

  const showMenuButton = (MenuButton: MenuButtonComponent) => {
    setLoaded({
      MenuButton,
      handoff: {
        autoFocus: document.activeElement === instantButtonRef.current,
        defaultOpen: wantsOpenMenu.current,
      },
    });
  };

  const showMenuButtonUnlessPressed = (MenuButton: MenuButtonComponent) => {
    if (pointerGestureRef.current && !wantsOpenMenu.current) {
      deferredMenuButton.current = MenuButton;
      return;
    }
    showMenuButton(MenuButton);
  };

  const showDeferredMenuButton = () => {
    const MenuButton = deferredMenuButton.current;
    deferredMenuButton.current = null;
    if (MenuButton) showMenuButton(MenuButton);
  };

  const swapToMenuButton = (intent: MenuIntent) => {
    wantsOpenMenu.current ||= OPENS_MENU[intent];
    if (isLoadingMenuButton.current) return;
    isLoadingMenuButton.current = true;
    void preloadSaveMenuButton().then(showMenuButtonUnlessPressed, (error: unknown) => {
      console.error('Loading the save menu failed', { mediaItemId: media.mediaItemId, error });
      if (wantsOpenMenu.current) toast.danger(dict.saveToLibrary.menu.failed);
      isLoadingMenuButton.current = false;
      wantsOpenMenu.current = false;
    });
  };

  return (
    <InstantSaveButton
      buttonRef={instantButtonRef}
      media={media}
      tone={tone}
      origin={origin}
      pointerGestureRef={pointerGestureRef}
      onMenuIntent={swapToMenuButton}
      onGestureEnd={showDeferredMenuButton}
    />
  );
}

interface InstantSaveButtonProps extends SaveButtonProps {
  tone: SaveButtonTone;
  buttonRef: RefObject<HTMLButtonElement | null>;
  pointerGestureRef: RefObject<boolean>;
  onMenuIntent: (intent: MenuIntent) => void;
  onGestureEnd: () => void;
}

function InstantSaveButton({
  buttonRef,
  media,
  tone,
  origin,
  pointerGestureRef,
  onMenuIntent,
  onGestureEnd,
}: InstantSaveButtonProps) {
  const { dict } = useTranslation();
  const hintId = useId();
  const { look, isSelected, opensMenuOnTap, toggle } = useSaveButton(media, origin);
  const intentHandlers = useMenuIntent({
    onIntent: onMenuIntent,
    onActivate: opensMenuOnTap ? () => onMenuIntent('tap') : toggle,
    onGestureEnd,
    pointerGestureRef,
  });

  return (
    <button
      ref={buttonRef}
      type="button"
      data-slot="toggle-button"
      data-selected={isSelected || undefined}
      aria-pressed={isSelected}
      aria-haspopup
      aria-expanded={false}
      aria-label={saveButtonLabel(dict, media.title, look)}
      aria-describedby={hintId}
      className={`${HEROUI_ICON_TOGGLE_BUTTON} ${saveButtonClass(tone)}`}
      {...intentHandlers}
    >
      <SaveIcon look={look} />
      <span id={hintId} hidden>
        {dict.saveToLibrary.menu.hint}
      </span>
    </button>
  );
}
