import { act, renderHook } from '@testing-library/react';
import { useAuth } from '@ratingo/web-core/auth';
import {
  beginModeratorGuide,
  completeFirstFix,
  finishGuideStep,
  repeatModeratorGuide,
  useGuideStep,
  type GuideStep,
} from './moderator-guide';

jest.mock('@ratingo/web-core/auth', () => ({ useAuth: jest.fn() }));

const STORAGE_KEY = 'ratingo:moderator-guide:v1';

const viewer = (id: string | null, isLoading = false) =>
  jest.mocked(useAuth).mockReturnValue({ user: id ? { id } : null, isLoading } as never);
const isDue = (step: GuideStep) => renderHook(() => useGuideStep(step)).result.current;
const changeInAnotherTab = (value: string | null) => {
  if (value === null) localStorage.removeItem(STORAGE_KEY);
  else localStorage.setItem(STORAGE_KEY, value);
  act(() => void window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY })));
};

describe('moderator guide', () => {
  beforeEach(() => {
    viewer('oksana');
    renderHook(() => useGuideStep('start'));
    changeInAnotherTab(null);
  });

  it('shows nothing until it begins', () => {
    expect(isDue('start')).toBe(false);
    expect(completeFirstFix('oksana')).toBe(false);
  });

  it('leads through the steps one by one', () => {
    const start = renderHook(() => useGuideStep('start'));
    act(() => beginModeratorGuide('oksana'));
    expect(start.result.current).toBe(true);

    act(() => finishGuideStep('start'));
    expect(start.result.current).toBe(false);
    expect(isDue('hint')).toBe(true);
  });

  it('ends with the first fix, whatever was left', () => {
    beginModeratorGuide('oksana');

    expect(completeFirstFix('oksana')).toBe(true);
    expect(isDue('start')).toBe(false);
    expect(isDue('hint')).toBe(false);
    expect(completeFirstFix('oksana')).toBe(false);
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('belongs to one person on a shared device', () => {
    beginModeratorGuide('oksana');
    viewer('danylo');

    expect(isDue('start')).toBe(false);
    expect(completeFirstFix('danylo')).toBe(false);
    expect(completeFirstFix(undefined)).toBe(false);
  });

  it('is there while the person is still loading, so that the page does not jump', () => {
    beginModeratorGuide('oksana');
    viewer(null, true);

    expect(isDue('start')).toBe(true);
  });

  it('does not call a later fix the first one after a repeat', () => {
    beginModeratorGuide('oksana');
    completeFirstFix('oksana');

    repeatModeratorGuide('oksana');
    expect(isDue('start')).toBe(true);
    expect(isDue('hint')).toBe(true);
    expect(completeFirstFix('oksana')).toBe(false);
  });

  it('keeps the first fix ahead when repeated before it', () => {
    beginModeratorGuide('oksana');
    repeatModeratorGuide('oksana');

    expect(completeFirstFix('oksana')).toBe(true);
  });

  it('follows another tab', () => {
    const start = renderHook(() => useGuideStep('start'));
    act(() => beginModeratorGuide('oksana'));

    changeInAnotherTab(JSON.stringify({ userId: 'oksana', steps: ['hint', 'unknown'] }));
    expect(start.result.current).toBe(false);
    expect(isDue('hint')).toBe(true);
  });

  it.each(['not json', '7', 'null', '{"userId":7,"steps":[]}', '{"userId":"oksana"}'])(
    'ignores a broken record %s',
    (stored) => {
      jest.spyOn(console, 'warn').mockImplementation(() => {});
      changeInAnotherTab(stored);

      expect(isDue('start')).toBe(false);
      jest.restoreAllMocks();
    },
  );

  it('works until reload when the browser refuses to store', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied');
    });
    beginModeratorGuide('oksana');

    expect(isDue('start')).toBe(true);
    expect(warn).toHaveBeenCalled();
    jest.restoreAllMocks();
  });
});
