import { act, render, screen } from '@testing-library/react';
import { ToastProvider, toast } from '@heroui/react';
import { showFailureToast } from './failure-toast';

const DEFAULT_TOAST_TIMEOUT = 4000;
const PAST_DEFAULT_TIMEOUT = DEFAULT_TOAST_TIMEOUT + 2000;

describe('showFailureToast', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    render(<ToastProvider />);
  });

  afterEach(() => {
    act(() => {
      toast.clear();
      jest.runOnlyPendingTimers();
    });
    jest.useRealTimers();
  });

  it('keeps a toast with a retry open past the default timeout', () => {
    act(() =>
      showFailureToast('episode-1', 'Не вдалося позначити: Розрив S02E03', {
        label: 'Ще раз',
        onRetry: jest.fn(),
      }),
    );
    act(() => jest.advanceTimersByTime(PAST_DEFAULT_TIMEOUT));

    expect(screen.getByText('Не вдалося позначити: Розрив S02E03')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ще раз' })).toBeInTheDocument();
  });

  it('lets a toast without a retry close at the default timeout', () => {
    act(() => showFailureToast('episode-1', 'Не вдалося скасувати: Розрив S02E03'));
    act(() => jest.advanceTimersByTime(PAST_DEFAULT_TIMEOUT));

    expect(screen.queryByText('Не вдалося скасувати: Розрив S02E03')).not.toBeInTheDocument();
  });

  it('closes the toast and retries when the retry is pressed', () => {
    const onRetry = jest.fn();
    act(() =>
      showFailureToast('episode-1', 'Не вдалося позначити: Розрив S02E03', {
        label: 'Ще раз',
        onRetry,
      }),
    );

    act(() => screen.getByRole('button', { name: 'Ще раз' }).click());
    act(() => jest.advanceTimersByTime(1000));

    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Не вдалося позначити: Розрив S02E03')).not.toBeInTheDocument();
  });

  it('replaces the open toast of the same episode', () => {
    const retry = { label: 'Ще раз', onRetry: jest.fn() };
    act(() => showFailureToast('episode-1', 'Не вдалося позначити: Розрив S02E03', retry));
    act(() => showFailureToast('episode-1', 'Не вдалося позначити: Розрив S02E03', retry));
    act(() => jest.advanceTimersByTime(1000));

    expect(screen.getAllByText('Не вдалося позначити: Розрив S02E03')).toHaveLength(1);
  });
});
