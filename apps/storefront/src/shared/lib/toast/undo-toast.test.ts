import { toast } from '@heroui/react';
import { closeUndoToast, dismissUndoToasts, onUndoOutdated, showUndoToast } from './undo-toast';

jest.mock('@heroui/react', () => ({
  toast: Object.assign(jest.fn(), { close: jest.fn() }),
}));

const offerUndo = (key: string) =>
  showUndoToast({ key, message: 'Stopped', undoLabel: 'Undo', onUndo: jest.fn() });

describe('undo toast', () => {
  beforeEach(() => {
    jest.mocked(toast).mockReturnValueOnce('first').mockReturnValueOnce('second');
  });

  afterEach(() => {
    closeUndoToast('dune');
    closeUndoToast('andor');
    jest.resetAllMocks();
  });

  it('replaces the earlier undo of the same title', () => {
    offerUndo('dune');
    offerUndo('dune');

    expect(jest.mocked(toast.close).mock.calls).toEqual([['first']]);
  });

  it('dismisses every open undo without calling the changes outdated', () => {
    const dropUndo = jest.fn();
    offerUndo('dune');
    offerUndo('andor');
    const stopListening = onUndoOutdated('dune', dropUndo);

    dismissUndoToasts();
    stopListening();

    expect(jest.mocked(toast.close).mock.calls).toEqual([['first'], ['second']]);
    expect(dropUndo).not.toHaveBeenCalled();
  });

  it('tells the listeners of that title only, until they stop listening', () => {
    const dropUndo = jest.fn();
    const stopListening = onUndoOutdated('dune', dropUndo);

    offerUndo('andor');
    expect(dropUndo).not.toHaveBeenCalled();
    offerUndo('dune');
    closeUndoToast('dune');
    expect(dropUndo).toHaveBeenCalledTimes(2);

    stopListening();
    closeUndoToast('dune');
    expect(dropUndo).toHaveBeenCalledTimes(2);
  });
});
