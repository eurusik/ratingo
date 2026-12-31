'use client';

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useClientKey, type FixPlace, type OfferUndo } from '@/entities/fix';
import type { ModeratedTrailer, TitleTrailers, TrailerFixRequest } from '@/shared/api';
import { useModeratorRequest } from '@/shared/auth';
import { publishTrailer, type TrailerProblem } from './publish-trailer';
import { useAcceptTrailers } from './use-accept-trailers';
import { useTrailerLookup } from './use-trailer-lookup';

export const MAX_TRAILER_NAME_LENGTH = 150;

interface Draft {
  edited?: ModeratedTrailer;
  link: string;
  name?: string;
  language?: string;
}

const NEW_TRAILER: Draft = { link: '' };

function isGone(problem: TrailerProblem): boolean {
  return problem === 'trailer_unknown' || problem === 'trailer_hidden';
}

interface TrailerFormOptions {
  place: FixPlace;
  trailers: TitleTrailers | undefined;
  offerUndo: OfferUndo;
  onPublished: () => void;
  onGone: () => void;
}

export function useTrailerForm({
  place,
  trailers,
  offerUndo,
  onPublished,
  onGone,
}: TrailerFormOptions) {
  const { mediaItemId } = place;
  const asModerator = useModeratorRequest();
  const clientKeyFor = useClientKey();
  const { accept, refresh } = useAcceptTrailers(place, offerUndo);
  const [draft, setDraft] = useState<Draft>(NEW_TRAILER);
  const publishing = useMutation({
    networkMode: 'always',
    mutationFn: (request: Omit<TrailerFixRequest, 'clientKey'>) =>
      asModerator(() => publishTrailer({ clientKey: clientKeyFor(request), ...request })),
    onSuccess: (outcome) => {
      if (outcome.kind === 'saved') {
        accept(outcome);
        onPublished();
        return;
      }
      refresh();
      if (draft.edited && outcome.kind === 'refused' && isGone(outcome.problem)) onGone();
    },
  });
  const lookup = useTrailerLookup(
    mediaItemId,
    draft.edited ? '' : draft.link,
    publishing.isPending,
  );
  const edited =
    draft.edited && (trailers?.shown.find(({ key }) => key === draft.edited?.key) ?? draft.edited);
  const newVideo = lookup.found?.status === 'new' ? lookup.found : undefined;
  const video = draft.edited ? edited : newVideo;
  const name = draft.name ?? video?.name ?? '';
  const language = draft.language ?? video?.language ?? null;
  const hasChanges = edited
    ? name.trim() !== edited.name || language !== edited.language
    : newVideo !== undefined;

  const outcome = publishing.data;
  const change = (next: Partial<Draft>) => {
    if (publishing.isPending) return;
    setDraft((current) => ({ ...current, ...next }));
    publishing.reset();
  };

  return {
    lookup,
    link: draft.link,
    video,
    name,
    language,
    hasChanges,
    problem: outcome?.kind === 'refused' ? outcome.problem : undefined,
    wasChangedByOther: outcome?.kind === 'changedByOther',
    hasFailed: publishing.isError,
    isPublishing: publishing.isPending,
    canPublish: hasChanges && name.trim() !== '' && language !== null,
    startNew: () => {
      setDraft(NEW_TRAILER);
      publishing.reset();
    },
    startEdit: (trailer: ModeratedTrailer) => {
      setDraft({ edited: trailer, link: '' });
      publishing.reset();
    },
    changeLink: (link: string) => change({ link, name: undefined, language: undefined }),
    changeName: (next: string) => change({ name: next }),
    changeLanguage: (next: string) => change({ language: next }),
    publish: () => {
      if (!video || language === null || publishing.isPending) return;
      publishing.mutate({
        mediaItemId,
        key: video.key,
        expectedHeadSeq: video.headSeq,
        action: draft.edited ? 'edit' : 'add',
        name: name.trim(),
        language,
      });
    },
  };
}

export type TrailerForm = ReturnType<typeof useTrailerForm>;
