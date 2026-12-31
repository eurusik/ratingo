import { act, render, screen } from '@testing-library/react';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { ResponsiveDialog } from './responsive-dialog';

class FakeCloseWatcher {
  static open: FakeCloseWatcher[] = [];
  onclose: (() => void) | null = null;

  constructor() {
    FakeCloseWatcher.open.push(this);
  }

  destroy() {
    FakeCloseWatcher.open = FakeCloseWatcher.open.filter((watcher) => watcher !== this);
  }
}

const goBackInSystem = () =>
  act(() => {
    const watcher = FakeCloseWatcher.open.at(-1);
    watcher?.destroy();
    watcher?.onclose?.();
  });

describe('the back gesture of the system over a dialog', () => {
  const onOpenChange = jest.fn();
  const openDialog = (onSystemBack?: () => void) =>
    render(
      <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
        <ResponsiveDialog
          isOpen
          onOpenChange={onOpenChange}
          onSystemBack={onSystemBack}
          title="Постер"
        >
          <p>Вміст</p>
        </ResponsiveDialog>
      </I18nProvider>,
    );

  beforeEach(() => {
    onOpenChange.mockClear();
    FakeCloseWatcher.open = [];
    Object.assign(globalThis, { CloseWatcher: FakeCloseWatcher });
  });

  afterEach(() => {
    Reflect.deleteProperty(globalThis, 'CloseWatcher');
  });

  it('closes a dialog without steps', () => {
    openDialog();
    goBackInSystem();

    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('goes one step back every time while the dialog stays open', () => {
    const goBack = jest.fn();
    openDialog(goBack);
    goBackInSystem();
    goBackInSystem();

    expect(goBack).toHaveBeenCalledTimes(2);
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.getByText('Вміст')).toBeInTheDocument();
    expect(FakeCloseWatcher.open).toHaveLength(1);
  });
});
