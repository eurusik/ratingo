import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { toCreditTile } from '../model/person-credits';
import { creditFixture, imageFixture } from '../model/person-fixtures.testing';
import { CreditPosterTile } from './credit-poster-tile';

jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@/features/save-to-library', () => ({
  SaveButton: () => <button type="button">Хочу подивитись</button>,
}));

const uk = getDictionary('uk');

function Wrapper({ children }: { children: ReactNode }) {
  return (
    <I18nProvider locale="uk" dictionary={uk}>
      {children}
    </I18nProvider>
  );
}

function renderMissing(poster: ReturnType<typeof imageFixture> | null) {
  const tile = toCreditTile(creditFixture({ title: 'Пожежі', media: null, poster }), uk);
  return render(<CreditPosterTile tile={tile} />, { wrapper: Wrapper });
}

describe('CreditPosterTile for a title not in Ratingo', () => {
  it('shows the real poster, muted, without a link, save button or ratings', () => {
    const { container } = renderMissing(imageFixture('incendies.jpg'));

    const poster = container.querySelector('img');
    expect(poster).toHaveAttribute('src', expect.stringContaining('incendies.jpg'));
    expect(poster).toHaveAttribute('loading', 'lazy');
    expect(poster?.closest('.opacity-75')).not.toBeNull();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByText('IMDb')).not.toBeInTheDocument();
    expect(screen.getByText('Пожежі')).toBeInTheDocument();
    expect(screen.getByText('Немає в Ratingo')).toBeInTheDocument();
  });

  it('keeps the placeholder when there is no poster', () => {
    const { container } = renderMissing(null);

    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('svg')).not.toBeNull();
    expect(screen.getByText('Немає в Ratingo')).toBeInTheDocument();
  });
});
