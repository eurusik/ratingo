const SHOW_AFTER_SCREENS = 2;
const SHOW_AFTER_UP_PX = 120;
const HIDE_AFTER_DOWN_PX = 40;

export interface ScrollSample {
  y: number;
  viewportHeight: number;
  isListEndInView: boolean;
  isToastShown: boolean;
}

export interface BackToTopState {
  isVisible: boolean;
  turnY: number;
  lastY: number;
}

export const HIDDEN_AT_TOP: BackToTopState = { isVisible: false, turnY: 0, lastY: 0 };

function isBlocked(sample: ScrollSample): boolean {
  return (
    sample.y <= sample.viewportHeight * SHOW_AFTER_SCREENS ||
    sample.isListEndInView ||
    sample.isToastShown
  );
}

function turnOf(state: BackToTopState, y: number): number {
  const isMovingUp = y < state.lastY;
  const keepsDirection = state.isVisible ? isMovingUp : !isMovingUp;
  return keepsDirection ? y : state.turnY;
}

export function nextBackToTopState(state: BackToTopState, sample: ScrollSample): BackToTopState {
  const { y } = sample;
  if (isBlocked(sample)) return { isVisible: false, turnY: y, lastY: y };
  if (y === state.lastY) return state;

  const turnY = turnOf(state, y);
  const distance = state.isVisible ? y - turnY : turnY - y;
  const threshold = state.isVisible ? HIDE_AFTER_DOWN_PX : SHOW_AFTER_UP_PX;
  if (distance >= threshold) return { isVisible: !state.isVisible, turnY: y, lastY: y };
  return { isVisible: state.isVisible, turnY, lastY: y };
}
