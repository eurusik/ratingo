'use client';

import { useState, type Key } from 'react';
import { Dropdown, Label, ToggleButton } from '@heroui/react';
import { episodeCode } from '@/entities/episode';
import { useActiveRewatch, useMediaState, useOwnScore } from '@/entities/library';
import { mediaRoute } from '@/shared/config';
import { interpolate, useTranslation } from '@/shared/i18n';
import { useShareLink } from '@/shared/lib';
import { ForwardLink } from '@/shared/ui';
import { useRewatchShow, type RewatchEpisode } from '../model/rewatch-show';
import { useSaveButton } from '../model/save-toggle';
import { useWatchAgain } from '../model/watch-again';
import {
  SaveIcon,
  saveButtonClass,
  saveButtonLabel,
  saveMenuLabel,
  watchAgainLabel,
  type SaveButtonProps,
  type SaveButtonTone,
} from './save-button-parts';

const MENU_KEYS = {
  toggle: 'toggle',
  watchAgain: 'watch-again',
  nextEpisode: 'next-episode',
  stopRewatch: 'stop-rewatch',
  open: 'open',
  share: 'share',
} as const;

interface NextEpisodeItemProps {
  mediaItemId: string;
  onMark: (episode: RewatchEpisode) => void;
}

function NextEpisodeItem({ mediaItemId, onMark }: NextEpisodeItemProps) {
  const { dict } = useTranslation();
  const { watchedNext, watchedNextPending } = dict.saveToLibrary;
  const next = useMediaState(mediaItemId).mediaState?.continuePoint;
  const episode = next?.episodeId
    ? {
        episodeId: next.episodeId,
        code: episodeCode({ seasonNumber: next.season, number: next.episode }, dict),
      }
    : undefined;
  const label = episode ? interpolate(watchedNext, { code: episode.code }) : watchedNextPending;

  return (
    <Dropdown.Item
      id={MENU_KEYS.nextEpisode}
      textValue={label}
      isDisabled={episode === undefined}
      onAction={() => episode && onMark(episode)}
    >
      <Label>{label}</Label>
    </Dropdown.Item>
  );
}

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
  const watchAgain = useWatchAgain();
  const rewatchShow = useRewatchShow();
  const rewatch = useActiveRewatch(media.mediaItemId);
  const isRated = useOwnScore(media.mediaItemId) !== undefined;
  const { look, saved, isSelected, opensMenuOnTap, toggle } = useSaveButton(media, origin);
  const isRewatching = look === 'watching' && rewatch !== null;
  const href = mediaRoute(media.type, media.slug);
  const toggleLabel = saveMenuLabel(dict, look, saved);
  const toggleItem = toggleLabel ? (
    <Dropdown.Item key={MENU_KEYS.toggle} id={MENU_KEYS.toggle} textValue={toggleLabel}>
      <Label>{toggleLabel}</Label>
    </Dropdown.Item>
  ) : null;
  const { toast, stopRewatch } = dict.saveToLibrary;
  const againLabel = watchAgainLabel(dict, media.type, look);
  const watchAgainItem = againLabel ? (
    <Dropdown.Item key={MENU_KEYS.watchAgain} id={MENU_KEYS.watchAgain} textValue={againLabel}>
      <Label>{againLabel}</Label>
    </Dropdown.Item>
  ) : null;

  const startAgain = () => {
    if (media.type === 'show') {
      rewatchShow.start(media);
      return;
    }
    watchAgain(
      media,
      <ForwardLink href={href} className="text-sm font-semibold text-accent no-underline">
        {isRated ? toast.changeRating : toast.rate}
      </ForwardLink>,
    );
  };

  const onMenuAction = (key: Key) => {
    if (key === MENU_KEYS.toggle) toggle();
    if (key === MENU_KEYS.watchAgain) startAgain();
    if (key === MENU_KEYS.stopRewatch && rewatch) rewatchShow.stop(media, rewatch);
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
          {isRewatching ? (
            <NextEpisodeItem
              mediaItemId={media.mediaItemId}
              onMark={(episode) => rewatchShow.markWatched(media, episode)}
            />
          ) : null}
          {isRewatching ? (
            <Dropdown.Item id={MENU_KEYS.stopRewatch} textValue={stopRewatch}>
              <Label>{stopRewatch}</Label>
            </Dropdown.Item>
          ) : null}
          {look === 'again' ? [watchAgainItem, toggleItem] : [toggleItem, watchAgainItem]}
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
