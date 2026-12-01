import { lookFor, PLAIN_LOOK } from './terminal-look';

describe('lookFor', () => {
  it('is plain whenever the output is not a terminal', () => {
    expect(lookFor({ COLORTERM: 'truecolor' }, false, 'darwin')).toEqual(PLAIN_LOOK);
    expect(lookFor({ TERM: 'dumb' }, true, 'linux')).toEqual(PLAIN_LOOK);
    expect(PLAIN_LOOK.decorated).toBe(false);
  });

  it('stays decorated in a terminal even with colors and Unicode both off', () => {
    expect(lookFor({ NO_COLOR: '1', LANG: 'C' }, true, 'linux')).toEqual({
      decorated: true,
      colors: 'none',
      unicode: false,
    });
  });

  it('uses the full Ratingo palette only where the terminal says it can', () => {
    expect(lookFor({ COLORTERM: 'truecolor' }, true, 'darwin').colors).toBe('full');
    expect(lookFor({ COLORTERM: '24bit' }, true, 'darwin').colors).toBe('full');
    expect(lookFor({}, true, 'darwin').colors).toBe('basic');
  });

  it('drops colors when NO_COLOR is set to anything but nothing', () => {
    expect(lookFor({ NO_COLOR: '1', COLORTERM: 'truecolor' }, true, 'linux').colors).toBe('none');
    expect(lookFor({ NO_COLOR: '' }, true, 'linux').colors).toBe('basic');
  });

  it('falls back to ASCII where Unicode is not a safe bet', () => {
    expect(lookFor({ LANG: 'C' }, true, 'linux').unicode).toBe(false);
    expect(lookFor({ LC_ALL: 'POSIX', LANG: 'uk_UA.UTF-8' }, true, 'linux').unicode).toBe(false);
    expect(lookFor({ LC_ALL: '', LANG: 'uk_UA.UTF-8' }, true, 'linux').unicode).toBe(true);
    expect(lookFor({}, true, 'win32').unicode).toBe(false);
    expect(lookFor({ WT_SESSION: 'x' }, true, 'win32').unicode).toBe(true);
    expect(lookFor({ TERM_PROGRAM: 'vscode' }, true, 'win32').unicode).toBe(true);
  });
});
