import type { MediaType } from '@/shared/api';
import { mediaRoute } from '@/shared/config';
import { getDictionary, interpolate, type Locale } from '@/shared/i18n';
import { SwitchedReveal, SubPageBackLink, SubPageTopBar } from '@/shared/ui';
import { loadCreditsSubject } from '../api/load-credits';
import type { CreditsView } from '../model/credits-view';
import { CreditTabs } from './credit-tabs';
import { CreditsBoard } from './credits-board';
import { CREDITS_PAGE_FRAME } from './credits-page-frame';

interface MediaCreditsPageProps {
  type: MediaType;
  slug: string;
  view: CreditsView;
  locale: Locale;
}

export async function MediaCreditsPage({ type, slug, view, locale }: MediaCreditsPageProps) {
  const subject = await loadCreditsSubject(type, slug, view);
  const dict = getDictionary(locale).credits;
  const navigation = {
    title: subject.title,
    backHref: mediaRoute(type, subject.slug),
    backLabel: interpolate(dict.backToTitle, { title: subject.title }),
  };

  return (
    <article className={CREDITS_PAGE_FRAME}>
      <SubPageTopBar {...navigation} hasToolbarBelow />
      <h1 className="sr-only">{interpolate(dict.pageTitle, { title: subject.title })}</h1>
      <SubPageBackLink {...navigation} look="title" />
      <SwitchedReveal className="px-4 md:px-0">
        <CreditsBoard
          mediaItemId={subject.mediaItemId}
          credits={subject.credits}
          tabs={
            <CreditTabs
              type={type}
              slug={subject.slug}
              current={view}
              counts={{ cast: subject.castCount, crew: subject.crewCount }}
              locale={locale}
            />
          }
        />
      </SwitchedReveal>
    </article>
  );
}
