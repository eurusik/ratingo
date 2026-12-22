import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import { useAuth } from '@ratingo/web-core/auth';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { LibraryShell } from './library-shell';

jest.mock('@ratingo/web-core/auth', () => ({ useAuth: jest.fn() }));
jest.mock('./library-nav', () => ({ LibraryNav: () => null }));

function Wrapper({ children }: { children: ReactNode }) {
  return (
    <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
      {children}
    </I18nProvider>
  );
}

describe('LibraryShell', () => {
  it('asks a guest to sign in instead of showing the people list', () => {
    jest
      .mocked(useAuth)
      .mockReturnValue({ user: null, isLoading: false } as ReturnType<typeof useAuth>);

    render(
      <LibraryShell current="people" header={null} skeleton={null}>
        <p>Стежите</p>
      </LibraryShell>,
      { wrapper: Wrapper },
    );

    expect(screen.getByText('Увійдіть, щоб бачити своє')).toBeInTheDocument();
    expect(screen.getByText(/люди, за якими стежите/)).toBeInTheDocument();
    expect(screen.queryByText('Стежите')).not.toBeInTheDocument();
  });
});
