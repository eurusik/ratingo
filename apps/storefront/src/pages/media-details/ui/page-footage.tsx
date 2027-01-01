'use client';

import { useRef, useState, type RefObject } from 'react';
import { useAuth } from '@ratingo/web-core/auth';
import {
  TRAILER_FIELD,
  publishedStillsOf,
  publishedValueOf,
  usePublishedValues,
} from '@/entities/fix';
import { useTranslation } from '@/shared/i18n';
import { useRememberedState } from '@/shared/lib';
import { RailPager, SwitchedReveal, TitleSwitch } from '@/shared/ui';
import { useModeratedStills } from '../model/fix-stills/use-moderated-stills';
import { useTitleTrailers } from '../model/fix-trailers/use-title-trailers';
import { stillsInRail, type TitleStills } from '../model/stills/stills';
import type { StillsOwner } from '../model/stills/use-gallery-stills';
import { toTrailer, type Trailer } from '../model/trailers';
import { DetailsSection } from './details-section';
import { useExpectShift } from './refresh/moving-blocks';
import { StillsGallery, useGallery, type Gallery } from './stills/stills-gallery';
import { StillsShowcase } from './stills/stills-showcase';
import { TrailersRail } from './trailers-rail';

type Footage = 'trailers' | 'stills';

const FOOTAGE_MEMORY = 'details-footage';

function useShownTrailers(mediaItemId: string, pageTrailers: Trailer[]): Trailer[] {
  const { canModerate } = useAuth();
  const wasChangedHere =
    publishedValueOf(usePublishedValues(), { mediaItemId }, TRAILER_FIELD) !== undefined;
  const { data } = useTitleTrailers(mediaItemId, canModerate && wasChangedHere);
  return wasChangedHere && data ? data.shown.map(toTrailer) : pageTrailers;
}

function useShownStills(mediaItemId: string, pageStills: TitleStills): TitleStills {
  const { canModerate } = useAuth();
  const wasChangedHere = publishedStillsOf(usePublishedValues(), mediaItemId).length > 0;
  const { data } = useModeratedStills(mediaItemId, canModerate && wasChangedHere);
  return wasChangedHere && data ? stillsInRail(data.shown) : pageStills;
}

interface FootageSectionProps {
  trailers: Trailer[];
  stills: TitleStills;
  owner: StillsOwner;
  gallery: Gallery;
  stillsScroller: RefObject<HTMLDivElement | null>;
}

function FootageSection({ trailers, stills, owner, gallery, stillsScroller }: FootageSectionProps) {
  const { dict } = useTranslation();
  const [selected, setSelected] = useRememberedState<Footage>(FOOTAGE_MEMORY, 'trailers');
  const [hasSwitched, setHasSwitched] = useState(false);
  const expectShift = useExpectShift();
  const hasTrailers = trailers.length > 0;
  const hasStills = stills.items.length > 0;
  if (!hasTrailers && !hasStills) return null;

  const isSwitchable = hasTrailers && hasStills;
  const onlyKind: Footage = hasTrailers ? 'trailers' : 'stills';
  const shown = isSwitchable ? selected : onlyKind;
  const titles: Record<Footage, string> = {
    trailers: dict.details.trailers.title,
    stills: dict.details.stills.title,
  };
  const select = (kind: Footage) => {
    expectShift();
    setHasSwitched(true);
    setSelected(kind);
  };
  const content =
    shown === 'trailers' ? (
      <TrailersRail trailers={trailers} />
    ) : (
      <StillsShowcase
        owner={owner}
        preview={stills}
        scrollerRef={stillsScroller}
        onOpenStill={(path) => gallery.openStill({ path, from: 'rail', isHidden: false })}
        onOpenAll={gallery.openGrid}
      />
    );

  return (
    <DetailsSection
      id="details-footage"
      title={isSwitchable ? dict.details.stills.withTrailers : titles[shown]}
      switcher={
        isSwitchable ? (
          <TitleSwitch
            size="section"
            label={dict.details.stills.withTrailers}
            options={[
              { id: 'trailers', label: titles.trailers },
              { id: 'stills', label: titles.stills },
            ]}
            value={shown}
            onSelect={select}
          />
        ) : undefined
      }
      actions={shown === 'stills' ? <RailPager scrollerRef={stillsScroller} /> : undefined}
    >
      {hasSwitched ? <SwitchedReveal key={shown}>{content}</SwitchedReveal> : content}
    </DetailsSection>
  );
}

interface PageFootageProps extends StillsOwner {
  title: string;
  pageTrailers: Trailer[];
  stills: TitleStills;
}

export function PageFootage({
  mediaItemId,
  type,
  slug,
  title,
  pageTrailers,
  stills: pageStills,
}: PageFootageProps) {
  const trailers = useShownTrailers(mediaItemId, pageTrailers);
  const stills = useShownStills(mediaItemId, pageStills);
  const gallery = useGallery();
  const stillsScroller = useRef<HTMLDivElement>(null);
  const owner = { mediaItemId, type, slug };

  return (
    <>
      <FootageSection
        trailers={trailers}
        stills={stills}
        owner={owner}
        gallery={gallery}
        stillsScroller={stillsScroller}
      />
      <StillsGallery
        gallery={gallery}
        owner={owner}
        title={title}
        preview={stills}
        railRef={stillsScroller}
      />
    </>
  );
}
