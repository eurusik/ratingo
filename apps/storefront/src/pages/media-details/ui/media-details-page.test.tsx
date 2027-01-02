import { connection } from 'next/server';
import { loadMovieBySlug, loadShowBySlug, type MovieDetails, type ShowDetails } from '@/shared/api';
import { fromMovieDetails, fromShowDetails } from '../model/details-view';
import { MovieDetailsPage, ShowDetailsPage } from './media-details-page';

jest.mock('next/server', () => ({ connection: jest.fn() }));
jest.mock('@/shared/api', () => ({
  ...jest.requireActual<typeof import('@/shared/api')>('@/shared/api'),
  loadMovieBySlug: jest.fn(),
  loadShowBySlug: jest.fn(),
}));
jest.mock('../model/details-view', () => ({
  fromMovieDetails: jest.fn(),
  fromShowDetails: jest.fn(),
}));
jest.mock('../model/details-seo', () => ({ movieJsonLd: jest.fn(), showJsonLd: jest.fn() }));
jest.mock('./media-details-view', () => ({ MediaDetailsView: () => null }));
jest.mock('./pending-title', () => ({ PendingTitle: () => null }));

const LOADED_AT = new Date('2027-01-01T12:00:00Z');
const OPENED_AT = new Date('2027-01-01T12:01:00Z');
const MOVIE = { slug: 'dune' } as MovieDetails;
const SHOW = { slug: 'the-bear' } as ShowDetails;

function holdVisitor(): () => void {
  let arrive = () => {};
  jest.mocked(connection).mockReturnValue(new Promise<void>((resolve) => (arrive = resolve)));
  return arrive;
}

describe('title pages', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: LOADED_AT });
    jest.mocked(loadMovieBySlug).mockResolvedValue(MOVIE);
    jest.mocked(loadShowBySlug).mockResolvedValue(SHOW);
  });
  afterEach(() => jest.useRealTimers());

  it('counts the days of a show from the visit, not from the prerender', async () => {
    const visitorArrives = holdVisitor();

    const page = ShowDetailsPage({ slug: SHOW.slug, locale: 'uk', trackingHints: null });
    await jest.advanceTimersByTimeAsync(OPENED_AT.getTime() - LOADED_AT.getTime());
    visitorArrives();
    await page;

    expect(fromShowDetails).toHaveBeenCalledWith(SHOW, OPENED_AT);
  });

  it('draws a movie with its dates only for a visit', async () => {
    const visitorArrives = holdVisitor();

    const page = MovieDetailsPage({ slug: MOVIE.slug, locale: 'uk' });
    await jest.advanceTimersByTimeAsync(0);
    expect(fromMovieDetails).not.toHaveBeenCalled();
    visitorArrives();
    await page;

    expect(fromMovieDetails).toHaveBeenCalledWith(MOVIE);
  });
});
