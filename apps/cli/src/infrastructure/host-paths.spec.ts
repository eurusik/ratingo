import * as fc from 'fast-check';

import { backupNameFor, fileNameOf, folderOf, isFolderOnPath } from './host-paths';

const fileName = fc.stringMatching(/^[a-z0-9][a-z0-9._-]{0,16}$/);
const posixFolder = fc.stringMatching(/^\/[a-z]{1,6}(\/[a-z]{1,6}){0,2}$/);

describe('host paths', () => {
  it('splits a path into its folder and file name on macOS, Linux and Windows', () => {
    expect(folderOf('/usr/local/bin/ratingo')).toBe('/usr/local/bin');
    expect(fileNameOf('/usr/local/bin/ratingo')).toBe('ratingo');
    expect(folderOf('C:\\Tools\\ratingo.exe')).toBe('C:\\Tools');
    expect(fileNameOf('C:\\backups\\a.dump')).toBe('a.dump');
  });

  it('puts a folder and a file name back together the way it took them apart', () => {
    fc.assert(
      fc.property(posixFolder, fileName, (folder, name) => {
        expect(folderOf(`${folder}/${name}`)).toBe(folder);
        expect(fileNameOf(`${folder}/${name}`)).toBe(name);
      }),
    );
  });

  it('gives a backup the name Ratingo expects, whatever folder it came from', () => {
    fc.assert(
      fc.property(posixFolder, fileName, (folder, name) => {
        const inside = backupNameFor(`${folder}/${name}`);
        expect(inside.endsWith('.dump')).toBe(true);
        expect(inside).not.toContain('/');
        expect(backupNameFor(inside)).toBe(inside);
      }),
    );
  });

  it('sees a folder on PATH whatever the trailing slash', () => {
    expect(isFolderOnPath('/usr/bin:/usr/local/bin/', '/usr/local/bin')).toBe(true);
    expect(isFolderOnPath('/usr/bin', '/usr/local/bin')).toBe(false);
    expect(isFolderOnPath(undefined, '/usr/local/bin')).toBe(false);
    expect(isFolderOnPath('C:\\Windows;C:\\Tools', 'C:\\Tools')).toBe(true);
  });

  it('finds every folder that is listed and none that is not', () => {
    fc.assert(
      fc.property(fc.uniqueArray(posixFolder, { minLength: 1 }), (folders) => {
        for (const folder of folders) {
          expect(isFolderOnPath(folders.join(':'), folder)).toBe(true);
        }
        expect(isFolderOnPath(folders.join(':'), '/not/listed/anywhere')).toBe(false);
      }),
    );
  });
});
