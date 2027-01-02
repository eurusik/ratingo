import { Suspense } from 'react';
import { AllReviewsSection, ReviewsBoardSkeleton, parseReviewSort } from '@/widgets/media-reviews';
import type { MediaType } from '@/shared/api';
import { mediaRoute } from '@/shared/config';
import { getDictionary, interpolate, type Locale } from '@/shared/i18n';
import { AfterNavigationTransition, Reveal, SubPageBackLink, SubPageTopBar } from '@/shared/ui';
import { loadReviewsSubject } from '../api/load-reviews-subject';

interface MediaReviewsPageProps {
  type: MediaType;
  slug: string;
  sort?: string;
  locale: Locale;
}

export async function MediaReviewsPage({ type, slug, sort, locale }: MediaReviewsPageProps) {
  const { media, community } = await loadReviewsSubject(type, slug);
  const dict = getDictionary(locale).reviews;
  const navigation = {
    title: media.title,
    backHref: mediaRoute(type, media.slug),
    backLabel: interpolate(dict.backToTitle, { title: media.title }),
  };

  return (
    <article className="flex flex-col gap-3 pb-10 md:gap-4">
      <SubPageTopBar {...navigation} />
      <SubPageBackLink {...navigation} />
      <div className="px-4 md:px-0">
        <Suspense
          fallback={<ReviewsBoardSkeleton label={getDictionary(locale).common.loading} withSort />}
        >
          <AfterNavigationTransition>
            <Reveal>
              <AllReviewsSection media={media} community={community} sort={parseReviewSort(sort)} />
            </Reveal>
          </AfterNavigationTransition>
        </Suspense>
      </div>
    </article>
  );
}
