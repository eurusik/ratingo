import { useEffect, useState } from 'react';
import { act, render, screen } from '@testing-library/react';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { rememberPublishedValues, type FixPlace } from '@/entities/fix';
import type { FixField } from '@/shared/api';
import type { PageSnapshot } from '@/pages/media-details/model/refresh/page-snapshot';
import {
  showRefreshed,
  type PageUpdate,
} from '@/pages/media-details/model/refresh/refreshed-pages';
import { FreshNumber } from './fresh-text';
import { PageRefresh } from './page-refresh';

const mockRefresh = jest.fn();
const mockRouter = { refresh: mockRefresh };
jest.mock('next/navigation', () => ({ useRouter: () => mockRouter }));

let seen: (entries: { isIntersecting: boolean }[]) => void = () => {};

const SNAPSHOT: PageSnapshot = {
  episodeCount: 28,
  trailerKeys: [],
  ratings: 'a',
  dates: 'a',
  names: 'a',
  overview: 'a',
  pictures: 'a',
  people: 'a',
  episodes: 'a',
  rest: 'a',
};

const FACTS = { 'media.ageRating': '16+' };

let showCount: (count: number) => void = () => {};

function Page() {
  const [count, setCount] = useState(28);
  useEffect(() => {
    showCount = setCount;
  }, []);
  return (
    <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
      <PageRefresh mediaItemId="bear" snapshot={{ ...SNAPSHOT, episodeCount: count }} facts={FACTS}>
        <p data-testid="count">
          <FreshNumber value={count} text={`${count} серій`} />
        </p>
      </PageRefresh>
    </I18nProvider>
  );
}

async function refreshed(meanwhile: () => void = () => {}): Promise<PageUpdate | undefined> {
  let update: PageUpdate | undefined;
  await act(async () => {
    void showRefreshed('bear').then((result) => {
      update = result;
    });
    meanwhile();
  });
  return update;
}

const color = () => screen.getByTestId('count').firstElementChild!.className;

describe('PageRefresh', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockRefresh.mockReset();
    window.IntersectionObserver = jest.fn((callback) => {
      seen = callback as unknown as typeof seen;
      return { observe: jest.fn(), disconnect: jest.fn() };
    }) as unknown as typeof IntersectionObserver;
  });
  afterEach(() => jest.useRealTimers());

  it('marks what the refresh changed until it has been seen', async () => {
    render(<Page />);
    mockRefresh.mockImplementation(() => showCount(38));

    const update = await refreshed();

    expect(update).toEqual({ kind: 'changed', summary: '10 нових серій' });
    expect(color()).toContain('text-(--header-action)');
    act(() => jest.advanceTimersByTime(60_000));
    expect(color()).toContain('text-(--header-action)');

    act(() => seen([{ isIntersecting: true }]));
    act(() => jest.advanceTimersByTime(4000));
    expect(color()).not.toContain('text-(--header-action)');
  });

  it('keeps the usual color when the text changes without a refresh', () => {
    render(<Page />);
    act(() => showCount(38));

    expect(color()).not.toContain('text-(--header-action)');
  });

  it('answers that nothing is new for the same page', async () => {
    render(<Page />);

    const update = await refreshed();

    expect(update).toEqual({ kind: 'same' });
    expect(mockRefresh).toHaveBeenCalledTimes(1);
  });

  it('reloads once for a fact that was published over the one on the page', () => {
    render(<Page />);
    const publish = (place: FixPlace, field: FixField, before: string | null, value: string) =>
      act(() => rememberPublishedValues(place, [{ field, value, replaced: [before] }]));

    publish({ mediaItemId: 'other' }, 'media.ageRating', '16+', '12+');
    publish({ mediaItemId: 'bear' }, 'media.ageRating', '0+', '16+');
    expect(mockRefresh).not.toHaveBeenCalled();

    publish({ mediaItemId: 'bear' }, 'media.ageRating', '16+', '12+');
    publish({ mediaItemId: 'bear', stillPath: '/a.jpg' }, 'media.stills', null, 'hidden');
    publish({ mediaItemId: 'bear' }, 'media.title', 'Ведмідь', 'Кухня');
    expect(mockRefresh).toHaveBeenCalledTimes(2);
  });

  it('answers that the page was left when it goes away', async () => {
    const { unmount } = render(<Page />);
    const update = await refreshed(unmount);

    expect(update).toEqual({ kind: 'left' });
  });
});
