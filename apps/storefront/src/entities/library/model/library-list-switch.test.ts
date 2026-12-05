import type { MouseEvent } from 'react';
import { showLibraryList, showLibraryListOnPlainClick } from './library-list-switch';

function click(init: Partial<MouseEvent<HTMLAnchorElement>> = {}) {
  const event = {
    button: 0,
    metaKey: false,
    ctrlKey: false,
    shiftKey: false,
    altKey: false,
    defaultPrevented: false,
    preventDefault: jest.fn(),
    ...init,
  };
  return event as unknown as MouseEvent<HTMLAnchorElement> & { preventDefault: jest.Mock };
}

describe('library list switch', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/my');
    window.scrollTo = jest.fn();
  });

  it('replaces the list in the address without a new history entry', () => {
    const length = window.history.length;

    showLibraryList('plan', 'replace');

    expect(window.location.search).toBe('?list=plan');
    expect(window.history.length).toBe(length);
  });

  it('drops the parameter for the default list', () => {
    window.history.replaceState(null, '', '/my?list=history');

    showLibraryList('watching', 'push');

    expect(window.location.pathname + window.location.search).toBe('/my');
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0 });
  });

  it('takes over a plain click', () => {
    const event = click();

    showLibraryListOnPlainClick('history', 'push')(event);

    expect(event.preventDefault).toHaveBeenCalled();
    expect(window.location.search).toBe('?list=history');
  });

  it('leaves a modified click to the browser', () => {
    const event = click({ metaKey: true });

    showLibraryListOnPlainClick('history', 'push')(event);

    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(window.location.search).toBe('');
  });
});
