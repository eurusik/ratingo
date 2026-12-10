'use client';

import { GlassTopBar } from '@/shared/ui';
import { useTranslation } from '@/shared/i18n';
import { MoreMenu, type MoreMenuMedia } from './more-menu';
import { WatchingNowBadge } from './watching-now-badge';

interface DetailsTopBarProps {
  media: MoreMenuMedia;
  backHref: string;
  watchingLabel?: string;
}

export function DetailsTopBar({ media, backHref, watchingLabel }: DetailsTopBarProps) {
  const { dict } = useTranslation();

  return (
    <GlassTopBar
      title={media.title}
      backHref={backHref}
      backLabel={dict.details.back}
      resting={watchingLabel ? <WatchingNowBadge label={watchingLabel} /> : null}
      trailing={(buttonClassName) => <MoreMenu media={media} className={buttonClassName} />}
    />
  );
}
