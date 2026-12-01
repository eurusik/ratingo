import { stat } from 'node:fs/promises';
import { resolve } from 'node:path';

import { type Clock, type HostFiles, type InstalledCommand } from '../application/ports';

import { folderOf, isFolderOnPath } from './host-paths';

const MS_PER_SECOND = 1_000;
const CURRENT_FOLDER = '.';

const kindOf = async (path: string): Promise<'file' | 'folder' | 'other' | 'absent'> => {
  try {
    const found = await stat(path);
    if (found.isFile()) return 'file';
    return found.isDirectory() ? 'folder' : 'other';
  } catch {
    return 'absent';
  }
};

export const nodeHostFiles: HostFiles = {
  isFile: async (path) => (await kindOf(path)) === 'file',
  isFolder: async (path) => (await kindOf(path)) === 'folder',
  absolute: (...parts) => resolve(...parts),
  currentFolder: () => CURRENT_FOLDER,
};

export const systemClock: Clock = {
  now: () => new Date(),
  sleep: (seconds) =>
    new Promise((wakeUp) => {
      setTimeout(wakeUp, seconds * MS_PER_SECOND);
    }),
  within: (seconds, work) =>
    new Promise((resolve, reject) => {
      const tooLate = setTimeout(() => resolve(null), seconds * MS_PER_SECOND);
      work()
        .then(resolve, reject)
        .finally(() => clearTimeout(tooLate));
    }),
};

export const installedCommand = (
  commandPath: string,
  pathVariable: string | undefined,
  version: string | null,
): InstalledCommand => {
  const folder = folderOf(commandPath);
  return { path: commandPath, folder, isOnPath: isFolderOnPath(pathVariable, folder), version };
};
