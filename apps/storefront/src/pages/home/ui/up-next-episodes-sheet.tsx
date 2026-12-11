'use client';

import { useEffect, useEffectEvent, useState } from 'react';
import dynamic from 'next/dynamic';
import { toast } from '@heroui/react';
import { useShowEpisodes, type ShowEpisodes } from '@/entities/episode';
import { useTranslation } from '@/shared/i18n';
import { useEpisodesTracker } from '@/widgets/episodes-sheet';

const loadEpisodesSheet = () =>
  import('@/widgets/episodes-sheet/index.client').then((module) => module.EpisodesSheet);

const EpisodesSheet = dynamic(loadEpisodesSheet, { ssr: false });

export interface SheetShow {
  mediaItemId: string;
  slug: string;
  title: string;
  season: number;
}

interface UpNextEpisodesSheetProps {
  show: SheetShow;
  onClose: () => void;
}

function OpenSheet({
  show,
  episodes,
  onClose,
}: UpNextEpisodesSheetProps & { episodes: ShowEpisodes }) {
  const tracker = useEpisodesTracker({ ...episodes, mediaItemId: show.mediaItemId });
  const [isPicking, setIsPicking] = useState(false);

  return (
    <EpisodesSheet
      show={{ ...episodes, mediaItemId: show.mediaItemId, slug: show.slug, title: show.title }}
      tracker={tracker}
      isOpen
      isPicking={isPicking}
      initialSeason={show.season}
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
      onPickingChange={setIsPicking}
    />
  );
}

export function UpNextEpisodesSheet({ show, onClose }: UpNextEpisodesSheetProps) {
  const { dict } = useTranslation();
  const episodes = useShowEpisodes(show.slug);
  const closeOnFailure = useEffectEvent(() => {
    toast.danger(dict.home.upNext.sheetFailed);
    onClose();
  });

  useEffect(() => {
    if (episodes.isError) closeOnFailure();
  }, [episodes.isError]);

  if (!episodes.data) return null;
  return <OpenSheet show={show} episodes={episodes.data} onClose={onClose} />;
}

export function preloadUpNextSheet(): void {
  void loadEpisodesSheet();
}
