import { revealFocusedFieldWithin } from '@ratingo/ui/overlay';

const VIEW = { top: 100, bottom: 300 };

function rect(top: number, bottom: number): DOMRect {
  return { top, bottom } as DOMRect;
}

function focusFieldAt(top: number, bottom: number): HTMLElement {
  const scroller = document.createElement('div');
  const field = document.createElement('input');
  scroller.append(field);
  document.body.append(scroller);
  scroller.scrollTop = 500;
  scroller.getBoundingClientRect = () => rect(VIEW.top, VIEW.bottom);
  field.getBoundingClientRect = () => rect(top, bottom);
  field.focus();
  return scroller;
}

describe('revealFocusedFieldWithin', () => {
  afterEach(() => document.body.replaceChildren());

  it.each([
    ['hidden under the keyboard', 320, 368, 580],
    ['hidden above the view', 60, 108, 448],
    ['taller than the view, by its top edge', 200, 600, 588],
    ['already visible', 150, 198, 500],
  ])('handles a field that is %s', (_case, top, bottom, expected) => {
    const scroller = focusFieldAt(top, bottom);
    revealFocusedFieldWithin(scroller);
    expect(scroller.scrollTop).toBe(expected);
  });

  it('lifts a field above the bar with the main button', () => {
    const scroller = focusFieldAt(220, 268);
    const bar = document.createElement('div');
    bar.setAttribute('data-step-bar', '');
    bar.getBoundingClientRect = () => rect(230, 300);
    scroller.append(bar);
    revealFocusedFieldWithin(scroller);
    expect(scroller.scrollTop).toBe(550);
  });

  it('leaves the scroll alone when focus is elsewhere', () => {
    const scroller = focusFieldAt(320, 368);
    (document.activeElement as HTMLElement).blur();
    revealFocusedFieldWithin(scroller);
    expect(scroller.scrollTop).toBe(500);
  });
});
