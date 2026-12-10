import { fireEvent, render, screen } from '@testing-library/react';
import type { CastPerson, ShowCast } from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { CreditsBoard } from './credits-board';

jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }));

function castPerson(tmdbId: number, name: string, character: string, episodeCount: number) {
  return {
    tmdbId,
    slug: `person-${tmdbId}`,
    name,
    originalName: null,
    profilePath: null,
    character,
    episodeCount,
  } satisfies CastPerson;
}

const friends: ShowCast = {
  castCount: 3,
  crewCount: 0,
  mainByBilling: false,
  main: [castPerson(1, 'Дженніфер Еністон', 'Rachel Green', 236)],
  recurring: [castPerson(2, 'Джеймс Майкл Тайлер', 'Gunther', 148)],
  guest: [castPerson(3, 'Брюс Вілліс', 'Paul Stevens', 3)],
};

function renderBoard() {
  return render(
    <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
      <CreditsBoard credits={{ kind: 'showCast', data: friends }} tabs={null} />
    </I18nProvider>,
  );
}

function search(text: string) {
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: text } });
}

describe('CreditsBoard', () => {
  it('keeps the search status region mounted before anything is searched', () => {
    renderBoard();

    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('announces the number of people found and the empty result in the same region', () => {
    renderBoard();
    const status = screen.getByRole('status');

    search('пол');
    expect(status).toHaveTextContent('Знайшли 1 людину');

    search('мерседес');
    expect(status).toHaveTextContent('Нікого не знайшли за «мерседес»');
  });

  it('puts the guest fold behind a level two heading that controls its panel', () => {
    renderBoard();

    const toggle = screen.getByRole('button', { name: /Гостьові ролі/ });
    expect(screen.getByRole('heading', { level: 2, name: /Гостьові ролі/ })).toContainElement(
      toggle,
    );
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(toggle);

    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(document.getElementById(toggle.getAttribute('aria-controls')!)).toHaveTextContent(
      'Брюс Вілліс',
    );
  });
});
