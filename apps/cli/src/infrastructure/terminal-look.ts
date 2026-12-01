import { type Environment } from '../domain/config';

export type ColorDepth = 'none' | 'basic' | 'full';

export interface Look {
  decorated: boolean;
  colors: ColorDepth;
  unicode: boolean;
}

const FULL_COLOR_SIGNS = ['truecolor', '24bit'];
const PLAIN_TERMINAL = 'dumb';
const PLAIN_LOCALES = ['C', 'POSIX'];
const WINDOWS = 'win32';
const UNICODE_WINDOWS_TERMINAL = 'vscode';

export const PLAIN_LOOK: Look = { decorated: false, colors: 'none', unicode: false };

const isSet = (value: string | undefined): boolean => value !== undefined && value !== '';

const speaksUnicode = (env: Environment, platform: string): boolean => {
  if (platform === WINDOWS) {
    return isSet(env.WT_SESSION) || env.TERM_PROGRAM === UNICODE_WINDOWS_TERMINAL;
  }
  return !PLAIN_LOCALES.includes(env.LC_ALL || env.LC_CTYPE || env.LANG || '');
};

const colorDepth = (env: Environment): ColorDepth => {
  if (isSet(env.NO_COLOR)) return 'none';
  return FULL_COLOR_SIGNS.includes(env.COLORTERM ?? '') ? 'full' : 'basic';
};

export const lookFor = (env: Environment, isTerminal: boolean, platform: string): Look => {
  if (!isTerminal || env.TERM === PLAIN_TERMINAL) return PLAIN_LOOK;
  return { decorated: true, colors: colorDepth(env), unicode: speaksUnicode(env, platform) };
};
