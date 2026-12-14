'use client';

import { ExternalLink, Trash2, Undo2, X } from 'lucide-react';
import { mediaIdentity } from '@/entities/media';
import { mediaRoute } from '@/shared/config';
import { interpolate, useTranslation } from '@/shared/i18n';
import { MediaRow, RowTextButton, type RowMenuItem } from '@/shared/ui';
import { alsoKnownAsNote } from '../model/library-search';
import type { LibraryActions } from '../model/library-actions';
import type { ShelfRow } from '../model/watching-filters';

export function ShelfRowItem({ row, actions }: { row: ShelfRow; actions: LibraryActions }) {
  const { dict } = useTranslation();
  const { title } = row;
  const isPaused = row.kind === 'paused';
  const returnLabel = isPaused ? dict.my.watching.resume : dict.my.watching.restore;
  const returnToWatching = () => actions.restore(title, row.kind);
  const drop: RowMenuItem = {
    id: 'drop',
    label: dict.my.actions.drop,
    icon: X,
    isDanger: true,
    onAction: () => actions.dropPaused(title),
  };
  const remove: RowMenuItem = {
    id: 'remove',
    label: dict.library.remove,
    swipeLabel: dict.my.actions.delete,
    icon: Trash2,
    onAction: () => actions.removeFromLibrary(title, row.kind),
  };

  return (
    <MediaRow
      href={mediaRoute(title.type, title.slug)}
      title={title.title}
      note={alsoKnownAsNote(title, dict)}
      imageUrl={title.imageUrl}
      identity={mediaIdentity(title, dict)}
      action={
        <RowTextButton
          label={interpolate(
            isPaused ? dict.my.watching.resumeLabel : dict.my.watching.restoreLabel,
            { title: title.title },
          )}
          onPress={returnToWatching}
        >
          {returnLabel}
        </RowTextButton>
      }
      menu={{
        label: interpolate(dict.my.actions.more, { title: title.title }),
        items: [
          { id: 'return', label: returnLabel, icon: Undo2, onAction: returnToWatching },
          ...(isPaused ? [drop] : []),
          {
            id: 'open',
            label: dict.my.actions.open,
            icon: ExternalLink,
            href: mediaRoute(title.type, title.slug),
          },
        ],
        destructive: remove,
        swipe: isPaused ? [drop] : [remove],
      }}
    />
  );
}
