import { cn } from '@ratingo/web-core/lib';
import { getDictionary, type Locale } from '@/shared/i18n';
import { formatCalendarDate } from '@/shared/lib';
import { ForwardLink } from '@/shared/ui';
import type { CreditName } from '../model/credits';
import { formatMoney } from '../model/details-format';
import type { MediaDetailsView } from '../model/details-view';
import { FreshText } from './refresh/fresh-text';

const FACTS_HEADING_ID = 'details-facts';

const FACT_ROW =
  'flex min-h-12 items-center gap-3 border-t border-separator first:border-t-0 md:min-h-11';

const PERSON_LINK =
  'rounded-sm text-inherit underline decoration-transparent underline-offset-4 transition-[text-decoration-color] motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-focus [@media(hover:hover)]:hover:decoration-foreground';

interface Fact {
  label: string;
  value?: string;
  people?: CreditName[];
}

function crewFacts(view: MediaDetailsView, locale: Locale): Fact[] {
  const dict = getDictionary(locale).details.facts;
  const { credits } = view;
  if (view.type === 'show') return [{ label: dict.creators, people: credits.creators }];
  return [
    { label: dict.directing, people: credits.directors },
    { label: dict.writing, people: credits.writers },
  ];
}

function factsOf(view: MediaDetailsView, locale: Locale): Fact[] {
  const dict = getDictionary(locale).details;
  const date = (iso?: string) => (iso ? formatCalendarDate(iso, locale) : undefined);
  const releaseDate = view.isReleaseYearOnly ? view.year?.toString() : date(view.releaseDate);
  const money = (amount?: number) =>
    amount === undefined ? undefined : formatMoney(amount, locale, dict);

  if (view.type === 'movie') {
    return [
      { label: dict.facts.status, value: view.status && dict.movieStatus[view.status] },
      ...crewFacts(view, locale),
      { label: dict.facts.worldPremiere, value: releaseDate },
      { label: dict.facts.inTheaters, value: date(view.theatricalReleaseDate) },
      { label: dict.facts.online, value: date(view.digitalReleaseDate) },
      { label: dict.facts.budget, value: money(view.budget) },
      { label: dict.facts.revenue, value: money(view.revenue) },
    ];
  }
  return [
    ...crewFacts(view, locale),
    { label: dict.facts.premiere, value: releaseDate },
    { label: dict.facts.lastEpisode, value: date(view.lastAirDate) },
  ];
}

function hasValue(fact: Fact): boolean {
  return Boolean(fact.value) || (fact.people?.length ?? 0) > 0;
}

function PeopleValue({ people }: { people: CreditName[] }) {
  return (
    <dd className="flex flex-col items-end gap-1 text-end text-sm font-semibold">
      {people.map((person) =>
        person.href ? (
          <ForwardLink key={person.id} href={person.href} rel={person.rel} className={PERSON_LINK}>
            {person.name}
          </ForwardLink>
        ) : (
          <span key={person.id}>{person.name}</span>
        ),
      )}
    </dd>
  );
}

function FactRow({ fact }: { fact: Fact }) {
  if (fact.people) {
    return (
      <div className={cn(FACT_ROW, 'items-start py-3.5 md:py-3')}>
        <dt className="flex-1 text-sm text-muted">{fact.label}</dt>
        <PeopleValue people={fact.people} />
      </div>
    );
  }
  return (
    <div className={FACT_ROW}>
      <dt className="flex-1 text-sm text-muted">{fact.label}</dt>
      <dd className="text-end text-sm font-semibold tabular-nums">
        {fact.value ? <FreshText text={fact.value} /> : null}
      </dd>
    </div>
  );
}

export function FactsCard({ view, locale }: { view: MediaDetailsView; locale: Locale }) {
  const title = getDictionary(locale).details.facts.title;
  const facts = factsOf(view, locale).filter(hasValue);

  if (facts.length === 0) return null;

  return (
    <section
      aria-labelledby={FACTS_HEADING_ID}
      className="flex flex-col gap-2.5 md:gap-1 md:rounded-3xl md:bg-surface md:px-4.5 md:py-2"
    >
      <h2
        id={FACTS_HEADING_ID}
        className="text-xl font-extrabold tracking-tight md:mt-2.5 md:text-lg"
      >
        {title}
      </h2>
      <dl className="rounded-3xl bg-surface px-3.5 py-1 md:rounded-none md:bg-transparent md:p-0">
        {facts.map((fact) => (
          <FactRow key={fact.label} fact={fact} />
        ))}
      </dl>
    </section>
  );
}
