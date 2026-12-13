import type { ReactNode } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { MissingTitleOpenerContext } from '../model/missing-title-opener';
import { toCreditTile } from '../model/person-credits';
import { creditFixture, imageFixture } from '../model/person-fixtures.testing';
import { CreditPosterTile } from './credit-poster-tile';

jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@/features/save-to-library', () => ({
  SaveButton: () => <button type="button">Хочу подивитись</button>,
}));

const uk = getDictionary('uk');
const openMissingTitle = jest.fn();

function Wrapper({ children }: { children: ReactNode }) {
  return (
    <I18nProvider locale="uk" dictionary={uk}>
      <MissingTitleOpenerContext value={openMissingTitle}>{children}</MissingTitleOpenerContext>
    </I18nProvider>
  );
}

function renderMissing(poster: ReturnType<typeof imageFixture> | null) {
  const tile = toCreditTile(creditFixture({ title: 'Пожежі', media: null, poster }), uk);
  return render(<CreditPosterTile tile={tile} />, { wrapper: Wrapper });
}

describe('CreditPosterTile for a title not in Ratingo', () => {
  beforeEach(() => openMissingTitle.mockReset());

  it('looks like a plain tile: real poster, unfaded, no link, save button, ratings or catalog note', () => {
    const { container } = renderMissing(imageFixture('incendies.jpg'));

    const poster = container.querySelector('img');
    expect(poster).toHaveAttribute('src', expect.stringContaining('incendies.jpg'));
    expect(poster).toHaveAttribute('loading', 'lazy');
    expect(container.querySelector('.opacity-75')).toBeNull();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(screen.queryByText('IMDb')).not.toBeInTheDocument();
    expect(screen.getByText('Пожежі')).toBeInTheDocument();
    expect(screen.queryByText('Немає в Ratingo')).not.toBeInTheDocument();
    expect(screen.queryByText('Епізод')).not.toBeInTheDocument();
  });

  it('keeps the placeholder when there is no poster', () => {
    const { container } = renderMissing(null);

    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('svg')).not.toBeNull();
    expect(screen.getByText('Пожежі')).toBeInTheDocument();
  });

  it('is a button that asks to open the title by importing it', () => {
    renderMissing(imageFixture('incendies.jpg'));

    fireEvent.click(screen.getByRole('button', { name: 'Відкрити «Пожежі»: додамо в Ratingo' }));

    expect(openMissingTitle).toHaveBeenCalledWith({
      type: 'movie',
      tmdbId: 438631,
      title: 'Пожежі',
      posterUrl: expect.stringContaining('incendies.jpg'),
    });
  });
});

describe('CreditPosterTile for a guest TV part', () => {
  const guestPart = creditFixture({
    mediaType: 'show',
    title: 'Сімпсони',
    creditGroups: ['acting'],
    episodeCount: 1,
    episodicGroups: ['acting'],
  });

  it('labels the tile in the role where it is a guest part', () => {
    render(<CreditPosterTile tile={toCreditTile(guestPart, uk)} group="acting" />, {
      wrapper: Wrapper,
    });

    expect(screen.getByText('Епізод')).toBeInTheDocument();
  });

  it('keeps the tile plain in other roles and outside the filmography', () => {
    const { rerender } = render(
      <CreditPosterTile tile={toCreditTile(guestPart, uk)} group="directing" />,
      { wrapper: Wrapper },
    );
    expect(screen.queryByText('Епізод')).not.toBeInTheDocument();

    rerender(<CreditPosterTile tile={toCreditTile(guestPart, uk)} />);
    expect(screen.queryByText('Епізод')).not.toBeInTheDocument();
  });

  it('labels a guest part the same way when the title is not in Ratingo yet', () => {
    render(
      <CreditPosterTile tile={toCreditTile({ ...guestPart, media: null }, uk)} group="acting" />,
      { wrapper: Wrapper },
    );

    expect(screen.getByText('Епізод')).toBeInTheDocument();
    expect(screen.queryByText('Немає в Ratingo')).not.toBeInTheDocument();
  });
});
