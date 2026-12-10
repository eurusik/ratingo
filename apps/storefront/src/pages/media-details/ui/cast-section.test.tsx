import type { ComponentProps } from 'react';
import { render, screen } from '@testing-library/react';
import type { Credits } from '../model/credits';
import { CastSection } from './cast-section';

jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('next/link', () => ({
  __esModule: true,
  default: ({
    prefetch,
    children,
    ...props
  }: ComponentProps<'a'> & { prefetch?: boolean | null }) => (
    <a data-prefetch={String(prefetch)} {...props}>
      {children}
    </a>
  ),
}));

const credits: Credits = {
  cast: [
    {
      id: 'tmdb:1190668',
      name: 'Тімоті Шаламе',
      character: 'Пол Атрід',
      href: '/people/1190668-timothee-chalamet',
    },
    { id: 'imdb:nm1', name: 'Без сторінки' },
  ],
  directors: [{ id: 'tmdb:137427', name: 'Дені Вільнев', href: '/people/137427-denis-villeneuve' }],
  writers: [
    { id: 'tmdb:137427', name: 'Дені Вільнев', href: '/people/137427-denis-villeneuve' },
    { id: 'tmdb:79', name: 'Джон Спейгтс', href: '/people/79-jon-spaihts' },
  ],
  creators: [],
};

const SECTION = {
  type: 'movie',
  slug: 'dyuna-chastyna-druha',
  castCount: 87,
  locale: 'uk',
} as const;

describe('CastSection', () => {
  it('counts the whole cast in the heading and links to it', () => {
    render(<CastSection {...SECTION} credits={credits} />);

    expect(screen.getByRole('heading', { name: 'Актори 87' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Усі актори' })).toHaveAttribute(
      'href',
      '/movies/dyuna-chastyna-druha/cast',
    );
    expect(screen.getByRole('link', { name: 'Усі 87 акторів' })).toHaveAttribute(
      'href',
      '/movies/dyuna-chastyna-druha/cast',
    );
  });

  it('leaves out the count and the links when the cast count is unknown', () => {
    render(<CastSection {...SECTION} castCount={0} credits={credits} />);

    expect(screen.getByRole('heading', { name: 'Актори' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Усі актори' })).toBeNull();
  });

  it('counts the cast but leaves out the links when every actor is already shown', () => {
    render(<CastSection {...SECTION} castCount={2} credits={credits} />);

    expect(screen.getByRole('heading', { name: 'Актори 2' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Усі актори' })).toBeNull();
    expect(screen.queryByRole('link', { name: /^Усі 2/ })).toBeNull();
  });

  it('does not prefetch person pages, which would sync each person from TMDB', () => {
    render(<CastSection {...SECTION} credits={credits} />);

    const people = screen
      .getAllByRole('link')
      .filter((link) => link.getAttribute('href')?.startsWith('/people/'));
    expect(people).not.toHaveLength(0);
    for (const link of people) expect(link).toHaveAttribute('data-prefetch', 'false');
  });

  it('links a cast member with the name and the character', () => {
    render(<CastSection {...SECTION} credits={credits} />);

    expect(screen.getByRole('link', { name: 'Тімоті Шаламе Пол Атрід' })).toHaveAttribute(
      'href',
      '/people/1190668-timothee-chalamet',
    );
  });

  it('shows a cast member without a person page as plain text', () => {
    render(<CastSection {...SECTION} credits={credits} />);

    expect(screen.getByText('Без сторінки').closest('a')).toBeNull();
  });

  it('links each crew name under a gender-neutral role', () => {
    render(<CastSection {...SECTION} credits={credits} />);

    expect(screen.getByText('Режисура')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Дені Вільнев' })).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'Джон Спейгтс' })).toHaveAttribute(
      'href',
      '/people/79-jon-spaihts',
    );
    expect(screen.getByText('Сценарій').parentElement).toHaveTextContent(
      'Сценарій Дені Вільнев, Джон Спейгтс',
    );
  });

  it('lets the cards take focus instead of the scroll region when every card is a link', () => {
    const linked = { ...credits, cast: credits.cast.filter((member) => member.href) };
    const { container } = render(<CastSection {...SECTION} credits={linked} />);

    expect(container.querySelector('[data-slot="scroll-shadow"]')).not.toHaveAttribute('tabindex');
  });

  it('keeps the scroll region focusable while any card is not a link', () => {
    const { container } = render(<CastSection {...SECTION} credits={credits} />);

    expect(container.querySelector('[data-slot="scroll-shadow"]')).toHaveAttribute('tabindex', '0');
  });
});
