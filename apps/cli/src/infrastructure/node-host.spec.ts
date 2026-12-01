import { commandLocation, nodeHostFiles } from './node-host';

describe('commandLocation', () => {
  it('knows the folder of the command and whether the shell will find it there', () => {
    expect(commandLocation('/usr/local/bin/ratingo', '/usr/bin:/usr/local/bin')).toEqual({
      path: '/usr/local/bin/ratingo',
      folder: '/usr/local/bin',
      isOnPath: true,
    });
    expect(commandLocation('/home/me/.local/bin/ratingo', '/usr/bin').isOnPath).toBe(false);
    expect(commandLocation('/home/me/.local/bin/ratingo', undefined).isOnPath).toBe(false);
  });
});

describe('nodeHostFiles', () => {
  it('tells a file from a folder from nothing', async () => {
    expect(await nodeHostFiles.isFile(__filename)).toBe(true);
    expect(await nodeHostFiles.isFolder(__filename)).toBe(false);
    expect(await nodeHostFiles.isFolder(__dirname)).toBe(true);
    expect(await nodeHostFiles.isFile(`${__filename}.missing`)).toBe(false);
  });

  it('makes a path absolute from its parts', () => {
    expect(nodeHostFiles.absolute('/home/me', 'a.dump')).toBe('/home/me/a.dump');
    expect(nodeHostFiles.absolute('a.dump')).toBe(`${process.cwd()}/a.dump`);
  });
});
