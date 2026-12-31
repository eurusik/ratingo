import { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { ConfirmDialog } from './confirm-dialog';

const COPY = { title: 'Скинути зміни?', text: 'Текст зникне', keep: 'Лишити', confirm: 'Скинути' };
const SAFARI_ON_IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';

const ENDLESS_ANIMATION = { playState: 'running', finished: new Promise(() => {}) };

function AskingPage() {
  const [isOpen, setIsOpen] = useState(true);
  const close = () => setIsOpen(false);
  return (
    <ConfirmDialog copy={COPY} isOpen={isOpen} backSteps={1} onKeep={close} onConfirm={close} />
  );
}

async function goBack(): Promise<void> {
  await act(async () => {
    const hasArrived = new Promise((resolve) =>
      window.addEventListener('popstate', resolve, { once: true }),
    );
    window.history.back();
    await hasArrived;
  });
}

describe('ConfirmDialog on an iPhone', () => {
  beforeEach(() => {
    Object.defineProperty(navigator, 'platform', { value: 'iPhone', configurable: true });
    Object.defineProperty(navigator, 'userAgent', { value: SAFARI_ON_IPHONE, configurable: true });
  });

  afterEach(() => {
    Reflect.deleteProperty(navigator, 'platform');
    Reflect.deleteProperty(navigator, 'userAgent');
  });

  it.each([
    { gesture: 'a swipe from the screen edge', from: 5, to: { x: 40, y: 302 }, isLeft: true },
    { gesture: 'a swipe from the middle', from: 200, to: { x: 240, y: 302 }, isLeft: false },
    { gesture: 'a pull down at the screen edge', from: 5, to: { x: 6, y: 340 }, isLeft: false },
  ])('leaves to the system only what may go back: $gesture', async ({ from, to, isLeft }) => {
    render(<ConfirmDialog copy={COPY} isOpen onKeep={jest.fn()} onConfirm={jest.fn()} />);
    const text = await screen.findByText(COPY.text);

    fireEvent.touchStart(text, { touches: [{ clientX: from, clientY: 300 }] });
    const isUntouched = fireEvent.touchMove(text, {
      touches: [{ clientX: to.x, clientY: to.y }],
    });

    expect(isUntouched).toBe(isLeft);
  });
});

describe('ConfirmDialog closed by going back', () => {
  afterEach(() => {
    Reflect.deleteProperty(PopStateEvent.prototype, 'hasUAVisualTransition');
    Reflect.deleteProperty(Element.prototype, 'getAnimations');
  });

  it.each([
    { way: 'a swipe that has shown the closing', isShown: true, dialogsLeft: 0 },
    { way: 'a back button', isShown: false, dialogsLeft: 1 },
  ])('plays its own closing only when nobody did: $way', async ({ isShown, dialogsLeft }) => {
    Object.defineProperty(PopStateEvent.prototype, 'hasUAVisualTransition', {
      value: isShown,
      configurable: true,
    });
    render(<AskingPage />);
    await screen.findByText(COPY.text);
    Object.defineProperty(Element.prototype, 'getAnimations', {
      value: () => [ENDLESS_ANIMATION],
      configurable: true,
    });

    await goBack();

    expect(screen.queryAllByText(COPY.text)).toHaveLength(dialogsLeft);
  });
});
