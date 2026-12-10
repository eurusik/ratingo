import type { ReactNode } from 'react';
import { render } from '@testing-library/react';
import { useFollowedPeopleCount } from '@/entities/person';
import type { FollowedUpcomingTitle } from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { useFollowedUpcoming } from '../model/people-queries';
import { PeopleListSkeleton } from './people-skeleton';

jest.mock('@/entities/person', () => ({
  ...jest.requireActual<object>('@/entities/person'),
  useFollowedPeopleCount: jest.fn(),
}));
jest.mock('../model/people-queries', () => ({ useFollowedUpcoming: jest.fn() }));

type UpcomingQuery = ReturnType<typeof useFollowedUpcoming>;

function Wrapper({ children }: { children: ReactNode }) {
  return (
    <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
      {children}
    </I18nProvider>
  );
}

function given(peopleCount: number | undefined, upcoming: Partial<NonNullable<UpcomingQuery>>) {
  jest.mocked(useFollowedPeopleCount).mockReturnValue(peopleCount);
  jest.mocked(useFollowedUpcoming).mockReturnValue({
    data: undefined,
    isPending: false,
    isError: false,
    ...upcoming,
  } as UpcomingQuery);
}

function renderSkeleton() {
  const { container } = render(<PeopleListSkeleton />, { wrapper: Wrapper });
  const lists = [...container.querySelectorAll('ul')];
  const railTiles = lists.find((list) => list.getAttribute('aria-label'))?.children;
  const rows = lists.find((list) => !list.getAttribute('aria-label'))?.children;
  return { container, railTiles, rows };
}

const titles = (count: number) => Array.from({ length: count }) as FollowedUpcomingTitle[];

describe('PeopleListSkeleton', () => {
  it('draws one row per followed person, up to ten', () => {
    given(3, { isPending: true });
    expect(renderSkeleton().rows).toHaveLength(3);

    given(40, { isPending: true });
    expect(renderSkeleton().rows).toHaveLength(10);
  });

  it('draws five rows while the number of people is unknown', () => {
    given(undefined, { isPending: true });

    expect(renderSkeleton().rows).toHaveLength(5);
  });

  it('draws nothing for a viewer who follows nobody', () => {
    given(0, { isPending: true });

    expect(renderSkeleton().container).toBeEmptyDOMElement();
  });

  it('sizes the rail from the coming titles already loaded', () => {
    given(3, { data: titles(2) });

    expect(renderSkeleton().railTiles).toHaveLength(2);
  });

  it('fills the visible rail slots of each screen size while the titles load', () => {
    given(3, { isPending: true });

    const tiles = [...(renderSkeleton().railTiles ?? [])];
    expect(tiles).toHaveLength(9);
    expect(tiles.filter((tile) => !tile.className.includes('hidden'))).toHaveLength(4);
    expect(tiles[4]).toHaveClass('max-md:hidden');
    expect(tiles[8]).toHaveClass('max-2xl:hidden');
  });

  it('leaves the rail out when there are no coming titles to expect', () => {
    given(3, { data: [] });
    expect(renderSkeleton().railTiles).toBeUndefined();

    given(3, { isError: true });
    expect(renderSkeleton().railTiles).toBeUndefined();

    given(undefined, { isPending: true });
    expect(renderSkeleton().railTiles).toBeUndefined();
  });

  it('keeps a place for the phone count next to «Стежиш»', () => {
    given(3, { isPending: true });

    expect(renderSkeleton().container.querySelector('.md\\:hidden.ms-2')).not.toBeNull();
  });
});
