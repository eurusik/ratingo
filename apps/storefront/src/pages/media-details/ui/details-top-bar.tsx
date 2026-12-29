'use client';

import { usePublishedText } from '@/features/fix-text';
import { GlassTopBar } from '@/shared/ui';
import { useTranslation } from '@/shared/i18n';
import { FixHint } from './fix-hint';
import { MoreMenu, type MoreMenuMedia } from './more-menu';
import { WatchingNowBadge } from './watching-now-badge';

interface DetailsTopBarProps {
  media: MoreMenuMedia;
  backHref: string;
  watchingLabel?: string;
}

export function DetailsTopBar({ media, backHref, watchingLabel }: DetailsTopBarProps) {
  const { dict } = useTranslation();
  const title = usePublishedText(media, 'media.title', media.title) ?? media.title;

  return (
    <GlassTopBar
      title={title}
      backHref={backHref}
      backLabel={dict.details.back}
      resting={watchingLabel ? <WatchingNowBadge label={watchingLabel} /> : null}
      trailing={(buttonClassName) => (
        <>
          <MoreMenu media={{ ...media, title }} className={buttonClassName} />
          <FixHint side="below" />
        </>
      )}
    />
  );
}
