import { render } from '@testing-library/react';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { secondaryTitle } from '@/shared/lib';
import { pendingTitleFor } from '@/shared/lib';
import { PendingTitleSkeleton } from './pending-title-skeleton';

jest.mock('next/navigation', () => ({ usePathname: () => '/movies/a' }));
jest.mock('@/shared/lib', () => ({
  ...jest.requireActual('@/shared/lib'),
  pendingTitleFor: jest.fn(),
}));

const pendingTitle = jest.mocked(pendingTitleFor);

function renderSkeleton() {
  return render(
    <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
      <PendingTitleSkeleton />
    </I18nProvider>,
  );
}

function hiddenTexts(container: HTMLElement): string[] {
  return [...container.querySelectorAll('[aria-hidden].invisible')].map(
    (node) => node.textContent ?? '',
  );
}

describe('PendingTitleSkeleton', () => {
  it('reserves one title line and one original line when the opened title is unknown', () => {
    pendingTitle.mockReturnValue(null);

    const { container } = renderSkeleton();

    expect(container.querySelectorAll('.skeleton')).toHaveLength(2);
    expect(hiddenTexts(container)).toEqual([]);
  });

  it('lays out the clicked title invisibly so the bars take its height', () => {
    pendingTitle.mockReturnValue({ title: 'Пірати Карибського моря: Прокляття Чорної перлини' });

    const { container } = renderSkeleton();

    expect(hiddenTexts(container)).toEqual(['Пірати Карибського моря: Прокляття Чорної перлини']);
    expect(container.firstElementChild).toHaveClass('md:text-[40px]');
    expect(container.querySelectorAll('.skeleton')).toHaveLength(2);
  });

  it('lays out a known original title the same way the hero will show it', () => {
    pendingTitle.mockReturnValue({ title: 'Король Талси', originalTitle: 'Tulsa King' });

    const { container } = renderSkeleton();

    expect(hiddenTexts(container)).toEqual(['Король Талси', 'Tulsa King']);
  });

  it('leaves the original line out when the hero will not show one', () => {
    pendingTitle.mockReturnValue({ title: 'Зрадники', originalTitle: 'Зрадники' });

    const { container } = renderSkeleton();

    expect(hiddenTexts(container)).toEqual(['Зрадники']);
    expect(container.querySelectorAll('.skeleton')).toHaveLength(1);
  });

  it('lays out the English title when the reader cannot read the original', () => {
    pendingTitle.mockReturnValue({
      title: 'Магічна битва',
      originalTitle: '呪術廻戦',
      englishTitle: 'JUJUTSU KAISEN',
    });

    const { container } = renderSkeleton();

    expect(hiddenTexts(container)).toEqual(['Магічна битва', 'JUJUTSU KAISEN']);
  });

  it('keeps the generic bar when the original is unreadable and the English title is unknown', () => {
    pendingTitle.mockReturnValue({ title: 'Магічна битва', originalTitle: '呪術廻戦' });

    const { container } = renderSkeleton();

    expect(hiddenTexts(container)).toEqual(['Магічна битва']);
    expect(container.querySelectorAll('.skeleton')).toHaveLength(2);
  });

  it('reserves exactly the line the hero will show for the same names', () => {
    const names = {
      title: 'Гра в кальмара',
      originalTitle: '오징어 게임',
      englishTitle: 'Squid Game',
    };
    pendingTitle.mockReturnValue(names);

    const { container } = renderSkeleton();

    expect(hiddenTexts(container)[1]).toBe(secondaryTitle(names, 'uk')?.text);
  });
});
