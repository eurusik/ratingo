'use client';

import { useState } from 'react';
import { Button, Chip } from '@heroui/react';
import { CalendarClock, Check, Play, Repeat } from 'lucide-react';
import { episodeCode, type Episode } from '@/entities/episode';
import { isSaved, useSaveStatus } from '@/entities/library';
import { useRewatchShow } from '@/features/save-to-library';
import { interpolate, useTranslation } from '@/shared/i18n';
import type { EpisodesTracker } from '@/widgets/episodes-sheet';
import type { ActionMedia } from '../model/action-media';
import { useTitleStatus } from '../model/use-title-status';
import { GrowingSlot } from './growing-slot';
import { HERO_GLASS_BUTTON } from './hero-glass';

function useLastShown<T>(value: T | undefined): T | undefined {
  const [last, setLast] = useState(value);
  if (value !== undefined && value !== last) setLast(value);
  return value ?? last;
}

export function useWantsToRewatch(media: ActionMedia): boolean {
  const isWatched = useTitleStatus(media) === 'watched';
  const isPlanned = isSaved(useSaveStatus(media.mediaItemId));
  return isWatched && isPlanned;
}

function useViewingMark(
  media: ActionMedia,
  rewatch: EpisodesTracker['rewatch'],
): string | undefined {
  const { dict } = useTranslation();
  const wantsToRewatch = useWantsToRewatch(media);
  if (rewatch) return interpolate(dict.details.viewings.number, { number: rewatch.number });
  return wantsToRewatch ? dict.saveToLibrary.wantToRewatch : undefined;
}

interface ViewingMarkProps {
  media: ActionMedia;
  rewatch: EpisodesTracker['rewatch'];
}

export function ViewingMark({ media, rewatch }: ViewingMarkProps) {
  const { dict } = useTranslation();
  const mark = useViewingMark(media, rewatch);
  const label = useLastShown(mark);

  return (
    <GrowingSlot isOpen={mark !== undefined}>
      {label ? (
        <Chip size="sm" variant="soft" color="accent" className="mb-2">
          {label === dict.saveToLibrary.wantToRewatch ? (
            <Repeat aria-hidden className="size-3" />
          ) : null}
          <Chip.Label>{label}</Chip.Label>
        </Chip>
      ) : null}
    </GrowingSlot>
  );
}

export function StartOverSlot({ media }: { media: ActionMedia }) {
  const { dict } = useTranslation();
  const isWatched = useTitleStatus(media) === 'watched';
  const { start } = useRewatchShow(media.showId);
  const { mediaItemId, title } = media;

  return (
    <GrowingSlot isOpen={isWatched}>
      <Button
        variant="secondary"
        onPress={() => start({ mediaItemId, title })}
        className={`mt-2.5 h-13 w-full touch-manipulation gap-2 rounded-full px-4.5 text-base font-semibold md:w-auto ${HERO_GLASS_BUTTON}`}
      >
        <Play aria-hidden className="size-5 shrink-0" />
        <span className="truncate">{dict.saveToLibrary.startOver}</span>
      </Button>
    </GrowingSlot>
  );
}

interface NewEpisodeSlotProps {
  episode: Episode | undefined;
  onMark: (episode: Episode) => void;
}

export function NewEpisodeSlot({ episode, onMark }: NewEpisodeSlotProps) {
  const { dict } = useTranslation();
  const shown = useLastShown(episode);

  return (
    <GrowingSlot isOpen={episode !== undefined}>
      {shown ? (
        <div className="mt-3 flex items-center gap-2 border-t border-separator pt-1.5 text-[13px] text-muted">
          <CalendarClock aria-hidden className="size-4 shrink-0" />
          <p className="min-w-0 flex-1">
            {interpolate(dict.episodes.newEpisode, { code: episodeCode(shown, dict) })}
          </p>
          <Button
            variant="ghost"
            size="sm"
            aria-label={interpolate(dict.episodes.markNewLabel, {
              code: episodeCode(shown, dict),
            })}
            onPress={() => onMark(shown)}
            className="phone-tap-target -me-2 gap-1.5 rounded-full text-accent"
          >
            <Check aria-hidden className="size-4.5" />
            {dict.episodes.markNew}
          </Button>
        </div>
      ) : null}
    </GrowingSlot>
  );
}
