import { ExternalLink, ListChecks, Pause, X } from 'lucide-react';
import type { Shelf } from '@/features/shelve-show';
import type { UpNextItem } from '@/shared/api';
import { mediaRoute } from '@/shared/config';
import { interpolate, type Dictionary } from '@/shared/i18n';
import type { RowMenu } from '@/shared/ui';

interface MenuActions {
  markSeveral: () => void;
  shelve: (shelf: Shelf) => void;
  stopRewatch: () => void;
}

export function upNextMenu(item: UpNextItem, dict: Dictionary, actions: MenuActions): RowMenu {
  const copy = dict.home.upNext;
  const show = item.mediaSummary;
  return {
    label: interpolate(copy.more, { title: show.title }),
    items: [
      {
        id: 'mark-several',
        label: copy.markSeveral,
        icon: ListChecks,
        onAction: actions.markSeveral,
      },
      { id: 'pause', label: copy.pause, icon: Pause, onAction: () => actions.shelve('paused') },
      ...(item.rewatch
        ? [
            {
              id: 'stop-rewatch',
              label: dict.saveToLibrary.stopRewatch,
              icon: X,
              onAction: actions.stopRewatch,
            },
          ]
        : []),
      { id: 'open', label: copy.open, icon: ExternalLink, href: mediaRoute(show.type, show.slug) },
    ],
    destructive: item.rewatch
      ? undefined
      : {
          id: 'drop',
          label: copy.drop,
          icon: X,
          onAction: () => actions.shelve('dropped'),
        },
  };
}
