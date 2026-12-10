import { render, screen } from '@testing-library/react';
import type { Credits } from '../model/credits';
import { CastSection } from './cast-section';

jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }));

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

describe('CastSection', () => {
  it('links a cast member with the name and the character', () => {
    render(<CastSection type="movie" credits={credits} locale="uk" />);

    expect(screen.getByRole('link', { name: 'Тімоті Шаламе Пол Атрід' })).toHaveAttribute(
      'href',
      '/people/1190668-timothee-chalamet',
    );
  });

  it('shows a cast member without a person page as plain text', () => {
    render(<CastSection type="movie" credits={credits} locale="uk" />);

    expect(screen.getByText('Без сторінки').closest('a')).toBeNull();
  });

  it('links each crew name under a gender-neutral role', () => {
    render(<CastSection type="movie" credits={credits} locale="uk" />);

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
    const { container } = render(<CastSection type="movie" credits={linked} locale="uk" />);

    expect(container.querySelector('[data-slot="scroll-shadow"]')).not.toHaveAttribute('tabindex');
  });

  it('keeps the scroll region focusable while any card is not a link', () => {
    const { container } = render(<CastSection type="movie" credits={credits} locale="uk" />);

    expect(container.querySelector('[data-slot="scroll-shadow"]')).toHaveAttribute('tabindex', '0');
  });
});
