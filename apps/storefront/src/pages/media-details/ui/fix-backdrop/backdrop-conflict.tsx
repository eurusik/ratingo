'use client';

import {
  ConflictActions,
  ConflictHeading,
  PictureCard,
  PicturePair,
  useSiteValueLabel,
} from '@/entities/fix';
import { useTranslation } from '@/shared/i18n';
import type {
  BackdropSlots,
  Screen,
  SiteBackdrops,
} from '@/pages/media-details/model/fix-backdrop/backdrop-plan';
import { ScreenName } from './screen-slot';

interface BackdropConflictProps {
  conflicts: readonly Screen[];
  site: SiteBackdrops;
  slots: BackdropSlots;
  error: string | null;
  isPublishing: boolean;
  isDisabled: boolean;
  onPublish: () => void;
  onKeepSite: () => void;
  onPickAnother: () => void;
}

export function BackdropConflict({
  conflicts,
  site,
  slots,
  error,
  isPublishing,
  isDisabled,
  onPublish,
  onKeepSite,
  onPickAnother,
}: BackdropConflictProps) {
  const { dict } = useTranslation();
  const copy = dict.fixBackdrop.conflict;
  const { text, mine, none, pickAnother } = dict.fixPicture.conflict;
  const siteLabel = useSiteValueLabel();
  const [first] = conflicts;
  const isBoth = conflicts.length > 1;

  return (
    <>
      <ConflictHeading
        title={isBoth || !first ? copy.title.both : copy.title[first]}
        text={isBoth ? copy.textBoth : text}
      />
      {conflicts.map((screen) => {
        const onSite = site[screen];
        return (
          <section key={screen} className="flex flex-col gap-2">
            {isBoth ? (
              <h4 className="flex items-center gap-2 text-[15px] font-semibold">
                <ScreenName screen={screen} />
              </h4>
            ) : null}
            <PicturePair kind="backdrop">
              <PictureCard
                kind="backdrop"
                label={siteLabel(onSite?.changedBy ?? null)}
                picture={onSite?.image ? { image: onSite.image } : null}
                emptyText={none}
              />
              <PictureCard
                kind="backdrop"
                label={mine.backdrop}
                tone="accent"
                picture={slots[screen].picked ?? null}
                emptyText=""
              />
            </PicturePair>
          </section>
        );
      })}
      <ConflictActions
        publishLabel={isBoth ? copy.publishBoth : undefined}
        keepLabel={isBoth ? copy.keepBoth : undefined}
        retryLabel={isBoth ? copy.pickOthers : pickAnother}
        isPublishing={isPublishing}
        isDisabled={isDisabled}
        error={error}
        onPublish={onPublish}
        onKeepSite={onKeepSite}
        onRetry={onPickAnother}
      />
    </>
  );
}
