'use client';

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import {
  isGonePicture,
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
import { useModeratorRequest } from '@/shared/auth';
import {
  NOTHING_PICKED,
  SCREENS,
  backdropChanges,
  backdropsOnSite,
  bringBackNewFor,
  keepSiteFor,
  pickFor,
  screensChangedByOthers,
  siteReplacements,
  type BackdropChange,
  type BackdropPicture,
  type BackdropReplacement,
  type BackdropSlots,
  type Screen,
  type SiteBackdrops,
} from './backdrop-plan';

interface BackdropPlan {
  site: SiteBackdrops;
  slots: BackdropSlots;
}

type PublishResult = 'published' | 'conflict' | PictureProblem;

interface FixBackdropOptions {
  place: FixPlace;
  context: SiteContext;
  firstPick?: BackdropPicture;
  listed: readonly BackdropPicture[];
  onPublished: (published: PublishedFix[], isFirstEver: boolean) => void;
  onConflict: () => void;
  onPictureGone: () => void;
}

export function useFixBackdrop({
  place,
  context,
  firstPick,
  listed,
  onPublished,
  onConflict,
  onPictureGone,
}: FixBackdropOptions) {
  const { user, isAuthenticated, canModerate } = useAuth();
  const asModerator = useModeratorRequest();
  const refreshSite = useRefreshSite();
  const clientKeyFor = useClientKey();
  const [slots, setSlots] = useState(() =>
    firstPick ? pickFor(NOTHING_PICKED, SCREENS, firstPick) : NOTHING_PICKED,
  );
  const [conflicts, setConflicts] = useState<readonly Screen[]>([]);
  const site = backdropsOnSite(context.data);
  const changes = backdropChanges(site, slots, listed);

  const showOnPage = (sent: readonly BackdropReplacement[]) => {
    rememberPublishedValues(
      place,
      sent.map(({ field, seen, value }) => ({ field, value, replaced: [seen] })),
    );
    refreshSite();
  };
  const finish = (sent: readonly BackdropChange[], published: PublishedFix[]) => {
    showOnPage(sent);
    onPublished(published, published.length > 0 && completeFirstFix(user?.id));
  };

  const publish = async (plan: BackdropPlan, isSecondTry = false): Promise<PublishResult> => {
    const sent = backdropChanges(plan.site, plan.slots, listed);
    const request = { mediaItemId: place.mediaItemId, changes: sent };
    const clientKey = clientKeyFor(request);
    const outcome = await asModerator(() => publishFix({ clientKey, ...request }));

    if (outcome.kind === 'published') {
      const published = outcome.saved.flatMap(({ field, revisionId, seq }) => {
        const change = sent.find((candidate) => candidate.field === field);
        if (!change) return [];
        return [{ field, revisionId, seq, valueBefore: change.seen, valueAfter: change.value }];
      });
      finish(sent, published);
      return 'published';
    }
    if (outcome.kind === 'invalid') {
      if (!isPictureProblem(outcome.problem)) throw new Error('A text problem came for a picture');
      if (isGonePicture(outcome.problem)) onPictureGone();
      return outcome.problem;
    }

    const siteNow = backdropsOnSite(await context.readAgain());
    if (backdropChanges(siteNow, plan.slots).length === 0) {
      finish(sent, []);
      return 'published';
    }
    const changedByOthers = screensChangedByOthers(plan.site, siteNow, plan.slots);
    if (changedByOthers.length === 0) {
      if (isSecondTry) throw new Error('The backdrop keeps changing while publishing');
      return publish({ site: siteNow, slots: plan.slots }, true);
    }
    showOnPage(siteReplacements(plan.site, siteNow));
    setConflicts(changedByOthers);
    onConflict();
    return 'conflict';
  };

  const publishing = useMutation({
    mutationFn: (plan: BackdropPlan) => publish(plan),
    networkMode: 'always',
  });
  const { data: result } = publishing;
  const change = (changeSlots: (current: BackdropSlots) => BackdropSlots) => {
    setSlots(changeSlots);
    publishing.reset();
  };

  return {
    site,
    slots,
    conflicts,
    hasChanges: changes.length > 0,
    isPublishing: publishing.isPending,
    hasFailed: publishing.isError,
    hasLostAccess: isAuthenticated && !canModerate,
    problem: result && isPictureProblem(result) ? result : undefined,
    pick: (screens: readonly Screen[], picture: BackdropPicture) =>
      change((current) => pickFor(current, screens, picture)),
    keepSite: (screen: Screen) => change((current) => keepSiteFor(current, [screen])),
    bringBackNew: (screen: Screen) => change((current) => bringBackNewFor(current, screen)),
    publish: () => {
      if (publishing.isPending || changes.length === 0) return;
      publishing.mutate({ site, slots });
    },
    keepConflictsOnSite: (close: () => void) => {
      const rest = keepSiteFor(slots, conflicts);
      change(() => rest);
      if (backdropChanges(site, rest).length > 0) publishing.mutate({ site, slots: rest });
      else close();
    },
  };
}
