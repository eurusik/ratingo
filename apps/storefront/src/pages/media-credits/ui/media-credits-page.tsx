import { cn } from '@ratingo/web-core/lib';
import type { MediaType } from '@/shared/api';
import { mediaRoute } from '@/shared/config';
import { getDictionary, interpolate, type Locale } from '@/shared/i18n';
import { SUB_PAGE_TITLE, SubPageBackLink, SubPageTopBar } from '@/shared/ui';
import { loadCreditsSubject } from '../api/load-credits';
import type { CreditsView } from '../model/credits-view';
import { CreditTabs } from './credit-tabs';
import { CreditsBoard } from './credits-board';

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
    <article className="flex flex-col gap-3 pb-10 md:gap-4">
      <SubPageTopBar {...navigation} />
      <SubPageBackLink {...navigation} />
      <div className="flex flex-col gap-3 px-4 md:gap-4 md:px-0">
        <h1 className={cn(SUB_PAGE_TITLE, 'text-balance')}>{dict.heading}</h1>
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
      </div>
    </article>
  );
}
