'use client';

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import {
  isPictureProblem,
  publishFix,
  rememberPublishedValues,
  useClientKey,
  useRefreshSite,
  type FixPlace,
  type PictureProblem,
  type PublishedFix,
  type SiteContext,
} from '@/entities/fix';
import { completeFirstFix } from '@/entities/team-role';
import type { FixContext, FixablePicture, PictureFixField, TitleImage } from '@/shared/api';
import { useModeratorRequest } from '@/shared/auth';

interface PictureChange {
  seen: string | null;
  image: TitleImage;
}

type PublishResult = 'published' | 'conflict' | PictureProblem;

function pictureIn(
  context: FixContext | undefined,
  field: PictureFixField,
): FixablePicture | undefined {
  return context?.pictures.find((picture) => picture.field === field);
}

interface FixPictureOptions {
  place: FixPlace;
  field: PictureFixField;
  context: SiteContext;
  onPublished: (published: PublishedFix[], isFirstEver: boolean) => void;
  onConflict: () => void;
  onPictureGone: () => void;
}

export function useFixPicture({
  place,
  field,
  context,
  onPublished,
  onConflict,
  onPictureGone,
}: FixPictureOptions) {
  const { user, isAuthenticated, canModerate } = useAuth();
  const asModerator = useModeratorRequest();
  const refreshSite = useRefreshSite();
  const clientKeyFor = useClientKey();
  const [picked, setPicked] = useState<TitleImage>();
  const current = pictureIn(context.data, field);

  const finish = ({ seen, image }: PictureChange, published: PublishedFix[]) => {
    rememberPublishedValues(place, [{ field, value: image.path, replaced: [seen] }]);
    refreshSite();
    onPublished(published, published.length > 0 && completeFirstFix(user?.id));
  };

  const publish = async (change: PictureChange): Promise<PublishResult> => {
    const { seen, image } = change;
    const request = {
      mediaItemId: place.mediaItemId,
      changes: [{ field, seen, value: image.path }],
    };
    const clientKey = clientKeyFor(request);
    const outcome = await asModerator(() => publishFix({ clientKey, ...request }));

    if (outcome.kind === 'published') {
      finish(
        change,
        outcome.saved.map(({ revisionId, seq }) => ({
          field,
          revisionId,
          seq,
          valueBefore: seen,
          valueAfter: image.path,
        })),
      );
      return 'published';
    }
    if (outcome.kind === 'invalid') {
      if (!isPictureProblem(outcome.problem)) throw new Error('A text problem came for a picture');
      if (outcome.problem === 'image_unknown') onPictureGone();
      return outcome.problem;
    }

    const onSite = pictureIn(await context.readAgain(), field)?.path ?? null;
    if (onSite === image.path) {
      finish(change, []);
      return 'published';
    }
    if (onSite === seen) throw new Error('The picture changed back while publishing');
    rememberPublishedValues(place, [{ field, value: onSite, replaced: [seen] }]);
    refreshSite();
    onConflict();
    return 'conflict';
  };

  const publishing = useMutation({ mutationFn: publish, networkMode: 'always' });
  const { data: result } = publishing;

  return {
    current,
    picked,
    isPublishing: publishing.isPending,
    hasFailed: publishing.isError,
    hasLostAccess: isAuthenticated && !canModerate,
    problem: result && isPictureProblem(result) ? result : undefined,
    pick: (image: TitleImage) => {
      setPicked(image);
      publishing.reset();
    },
    publish: () => {
      if (!picked || !current || publishing.isPending) return;
      publishing.mutate({ seen: current.path, image: picked });
    },
  };
}
