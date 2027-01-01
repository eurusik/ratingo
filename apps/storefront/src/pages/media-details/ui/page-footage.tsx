'use client';

import { useRef, useState } from 'react';
import { useAuth } from '@ratingo/web-core/auth';
import { TRAILER_FIELD, publishedValueOf, usePublishedValues } from '@/entities/fix';
import type { MediaType } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';
import { useRememberedState } from '@/shared/lib';
import { RailPager, SwitchedReveal, TitleSwitch } from '@/shared/ui';
import { useTitleTrailers } from '../model/fix-trailers/use-title-trailers';
import type { TitleStills } from '../model/stills/stills';
import { toTrailer, type Trailer } from '../model/trailers';
import { DetailsSection } from './details-section';
import { useExpectShift } from './refresh/moving-blocks';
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

interface PageFootageProps {
  mediaItemId: string;
  type: MediaType;
  slug: string;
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
  stills,
}: PageFootageProps) {
  const { dict } = useTranslation();
  const trailers = useShownTrailers(mediaItemId, pageTrailers);
  const [selected, setSelected] = useRememberedState<Footage>(FOOTAGE_MEMORY, 'trailers');
  const [hasSwitched, setHasSwitched] = useState(false);
  const stillsScroller = useRef<HTMLDivElement>(null);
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
        type={type}
        slug={slug}
        title={title}
        preview={stills}
        scrollerRef={stillsScroller}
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
