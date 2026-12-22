import { render } from '@testing-library/react';
import {
  isLaunchIntroExpected,
  isLaunchIntroPlanned,
  planLaunchIntro,
  whenIdleOnFastConnection,
} from '@/shared/lib';
import { LaunchIntroPlanner } from './launch-intro-planner';

jest.mock('@/entities/episode', () => ({
  useUpNext: () => ({ data: undefined, isSignedIn: false, isResolvingUser: false }),
}));
jest.mock('@/shared/lib', () => ({
  ...jest.requireActual('@/shared/lib'),
  isLaunchIntroExpected: jest.fn(),
  isLaunchIntroPlanned: jest.fn(),
  planLaunchIntro: jest.fn(),
  whenIdleOnFastConnection: jest.fn(),
}));

const POPULAR_POSTERS: string[] = [];

function openHome({ isExpected, isPlanned }: { isExpected: boolean; isPlanned: boolean }) {
  jest.mocked(isLaunchIntroExpected).mockReturnValue(isExpected);
  jest.mocked(isLaunchIntroPlanned).mockReturnValue(isPlanned);
  render(<LaunchIntroPlanner popularPosters={POPULAR_POSTERS} />);
}

describe('LaunchIntroPlanner', () => {
  beforeEach(() => jest.clearAllMocks());

  it('plans at once when the launch is waiting for its first posters', () => {
    openHome({ isExpected: true, isPlanned: false });

    expect(planLaunchIntro).toHaveBeenCalledTimes(1);
  });

  it('leaves the posters alone while the launch is reading them', () => {
    openHome({ isExpected: true, isPlanned: true });

    expect(planLaunchIntro).not.toHaveBeenCalled();
    expect(whenIdleOnFastConnection).toHaveBeenCalledTimes(1);
  });

  it('waits for an idle moment when no intro is about to play', () => {
    openHome({ isExpected: false, isPlanned: false });

    expect(planLaunchIntro).not.toHaveBeenCalled();
    expect(whenIdleOnFastConnection).toHaveBeenCalledTimes(1);
  });
});
