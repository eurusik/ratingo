import { toast } from '@heroui/react';
import { closeUndoToast, onUndoOutdated, showUndoToast } from './undo-toast';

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
    jest.resetAllMocks();
  });

  it('replaces the earlier undo of the same title', () => {
    offerUndo('dune');
    offerUndo('dune');

    expect(jest.mocked(toast.close).mock.calls).toEqual([['first']]);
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
