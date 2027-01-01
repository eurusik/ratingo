'use client';

import { useState } from 'react';
import {
  EpisodeStill,
  episodeCode,
  episodeOriginalTitle,
  episodeTitle,
  type Episode,
} from '@/entities/episode';
import { useFixContext, type PublishedFix } from '@/entities/fix';
import type { TextFixField } from '@/shared/api';
import { interpolate, useTranslation } from '@/shared/i18n';
import { originalTitleLang } from '@/shared/lib';
import { ForeignText } from '@/shared/ui';
import { useFixForm } from '../model/use-fix-form';
import { FixFields, FixFieldsSkeleton } from './fix-fields';
import { FixFormDialog } from './fix-form-dialog';
import { useTextFormCopy } from './form-copy';

const EPISODE_FIELDS = ['episode.title', 'episode.overview'] as const satisfies TextFixField[];

function EpisodePreview({ episode }: { episode: Episode }) {
  const { dict, locale } = useTranslation();
  const originalTitle = episodeOriginalTitle(episode, locale);

  return (
    <div className="flex items-center gap-3.5">
      <EpisodeStill episode={episode} badge={episodeCode(episode, dict)} size="card" />
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="line-clamp-2 text-base font-bold break-words">
          {episodeTitle(episode, dict)}
        </p>
        {originalTitle ? (
          <ForeignText
            as="p"
            lang={originalTitleLang(episode.originalTitleLanguage)}
            className="truncate text-sm text-muted"
          >
            {originalTitle}
          </ForeignText>
        ) : null}
      </div>
    </div>
  );
}

export interface FixEpisodeDialogProps {
  mediaItemId: string;
  episode: Episode;
  isOpen: boolean;
  onClose: () => void;
  onPublished: (published: PublishedFix[], isFirstEver: boolean) => void;
}

export function FixEpisodeDialog({
  mediaItemId,
  episode,
  isOpen,
  onClose,
  onPublished,
}: FixEpisodeDialogProps) {
  const { dict } = useTranslation();
  const copy = useTextFormCopy();
  const [place] = useState({
    mediaItemId,
    episode: { seasonNumber: episode.seasonNumber, episodeNumber: episode.number },
  });
  const context = useFixContext(place);
  const form = useFixForm({
    place,
    context,
    fields: EPISODE_FIELDS,
    onPublished: (published, isFirstEver) => {
      onClose();
      onPublished(published, isFirstEver);
    },
  });

  return (
    <FixFormDialog
      form={form}
      copy={copy}
      inputs={<FixFields form={form} copy={copy} />}
      skeleton={<FixFieldsSkeleton fields={EPISODE_FIELDS} />}
      isOpen={isOpen}
      title={interpolate(dict.fixText.episodePlace, {
        season: episode.seasonNumber,
        episode: episode.number,
      })}
      preview={<EpisodePreview episode={episode} />}
      onClose={onClose}
    />
  );
}
