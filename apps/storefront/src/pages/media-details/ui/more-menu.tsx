'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Description, Dropdown, Label, Spinner, type Key } from '@heroui/react';
import { Check, Ellipsis, Pencil, RefreshCw, Repeat, Share, Trash2, X } from 'lucide-react';
import { useMediaState } from '@/entities/library';
import { finishGuideStep } from '@/entities/team-role';
import { refreshCommunity } from '@/features/community-rating';
import { useFixSession } from '@/features/fix-text';
import { useRemoveFromLibrary } from '@/features/remove-from-library';
import { useRewatchShow, useSaveToggle } from '@/features/save-to-library';
import { mediaRoute } from '@/shared/config';
import { interpolate, useTranslation } from '@/shared/i18n';
import { useShareLink } from '@/shared/lib';
import { MORE_ICON } from '@/shared/ui';
import type { ActionMedia } from '../model/action-media';
import { useTitleRefresh } from '../model/refresh/use-title-refresh';
import { useTitleStatus } from '../model/use-title-status';
import { FixHint } from './fix-hint';
import { HERO_GLASS_BUTTON } from './hero-glass';
import { FixTitleDialog } from './preloaded-fix-dialog';
import { useWatchMovieAgain } from './use-watch-movie-again';

const MENU_KEYS = {
  stopRewatch: 'stop-rewatch',
  watchAgain: 'watch-again',
  plan: 'plan',
  share: 'share',
  fix: 'fix',
  refresh: 'refresh',
  remove: 'remove',
} as const;

export type MoreMenuMedia = Pick<ActionMedia, 'mediaItemId' | 'type' | 'slug' | 'title' | 'showId'>;

interface MoreMenuProps {
  media: MoreMenuMedia;
  className: string;
}

export function MoreMenu({ media, className }: MoreMenuProps) {
  const { dict } = useTranslation();
  const share = useShareLink();
  const watchAgain = useWatchMovieAgain(media);
  const remove = useRemoveFromLibrary();
  const queryClient = useQueryClient();
  const { mediaState } = useMediaState(media.mediaItemId);
  const { saved, toggle } = useSaveToggle(media);
  const { stop } = useRewatchShow(media.showId);
  const fix = useFixSession(FixTitleDialog.preload);
  const { isRefreshing, refresh } = useTitleRefresh(media);
  const rewatch = mediaState?.rewatch;
  const label = interpolate(dict.details.more, { title: media.title });
  const status = useTitleStatus(media);
  const canWatchAgain = media.type === 'movie' && status === 'watched';
  const { watchedAgain, stopRewatch } = dict.saveToLibrary;
  const hasPlanItem =
    media.type === 'show' && (status === 'watched' || (saved && status === 'watching'));
  const planLabel = saved ? dict.saveToLibrary.menu.unsave : dict.saveToLibrary.wantToRewatch;

  const onAction = (key: Key) => {
    if (key === MENU_KEYS.watchAgain) watchAgain();
    if (key === MENU_KEYS.stopRewatch && rewatch) stop(media, rewatch);
    if (key === MENU_KEYS.plan) toggle();
    if (key === MENU_KEYS.share) {
      void share({ href: mediaRoute(media.type, media.slug), title: media.title });
    }
    if (key === MENU_KEYS.fix) fix.open();
    if (key === MENU_KEYS.refresh) refresh();
    if (key === MENU_KEYS.remove) {
      remove(media, { onSettled: () => refreshCommunity(queryClient, media.mediaItemId) });
    }
  };

  return (
    <>
      <Dropdown onOpenChange={(isOpen) => isOpen && fix.canFix && finishGuideStep('hint')}>
        <Dropdown.Trigger
          aria-label={label}
          className={`items-center justify-center rounded-full text-foreground outline-none focus-visible:outline-2 focus-visible:outline-focus ${className}`}
        >
          <Ellipsis aria-hidden className={MORE_ICON} />
        </Dropdown.Trigger>
        <Dropdown.Popover placement="bottom end" className="min-w-56">
          <Dropdown.Menu aria-label={label} onAction={onAction}>
            {canWatchAgain ? (
              <Dropdown.Item id={MENU_KEYS.watchAgain} textValue={watchedAgain}>
                <Check aria-hidden className="size-4.5" />
                <Label>{watchedAgain}</Label>
              </Dropdown.Item>
            ) : null}
            {rewatch ? (
              <Dropdown.Item id={MENU_KEYS.stopRewatch} textValue={stopRewatch}>
                <X aria-hidden className="size-4.5" />
                <Label>{stopRewatch}</Label>
              </Dropdown.Item>
            ) : null}
            {hasPlanItem ? (
              <Dropdown.Item id={MENU_KEYS.plan} textValue={planLabel}>
                <Repeat aria-hidden className="size-4.5" />
                <Label>{planLabel}</Label>
              </Dropdown.Item>
            ) : null}
            <Dropdown.Item id={MENU_KEYS.share} textValue={dict.details.share}>
              <Share aria-hidden className="size-4.5" />
              <Label>{dict.details.share}</Label>
            </Dropdown.Item>
            {fix.canFix ? (
              <Dropdown.Item id={MENU_KEYS.fix} textValue={dict.fixText.action}>
                <Pencil aria-hidden className="size-4.5" />
                <Label>{dict.fixText.action}</Label>
              </Dropdown.Item>
            ) : null}
            {fix.canFix ? (
              <Dropdown.Item id={MENU_KEYS.refresh} textValue={dict.refreshTitle.action}>
                {isRefreshing ? (
                  <Spinner size="sm" color="current" className="size-4.5" />
                ) : (
                  <RefreshCw aria-hidden className="size-4.5" />
                )}
                <div className="flex flex-col">
                  <Label>{isRefreshing ? dict.refreshTitle.busy : dict.refreshTitle.action}</Label>
                  <Description>
                    {isRefreshing ? dict.refreshTitle.longWait : dict.refreshTitle.hint}
                  </Description>
                </div>
              </Dropdown.Item>
            ) : null}
            {mediaState ? (
              <Dropdown.Item id={MENU_KEYS.remove} textValue={dict.library.remove} variant="danger">
                <Trash2 aria-hidden className="size-4.5" />
                <Label>{dict.library.remove}</Label>
              </Dropdown.Item>
            ) : null}
          </Dropdown.Menu>
        </Dropdown.Popover>
      </Dropdown>
      {fix.id > 0 ? (
        <FixTitleDialog
          key={fix.id}
          media={media}
          isOpen={fix.isOpen}
          onClose={fix.close}
          onFixMore={fix.open}
        />
      ) : null}
    </>
  );
}

export function DesktopMoreMenu({ media }: { media: MoreMenuMedia }) {
  return (
    <div className="relative hidden shrink-0 md:flex">
      <MoreMenu media={media} className={`flex size-13 ${HERO_GLASS_BUTTON}`} />
      <FixHint side="above" />
    </div>
  );
}
