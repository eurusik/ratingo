import { installedCommand, nodeHostFiles, systemClock } from './node-host';

describe('installedCommand', () => {
  it('knows the folder of the command and whether the shell will find it there', () => {
    expect(installedCommand('/usr/local/bin/ratingo', '/usr/bin:/usr/local/bin', '2.4.1')).toEqual({
      path: '/usr/local/bin/ratingo',
      folder: '/usr/local/bin',
      isOnPath: true,
      version: '2.4.1',
    });
    expect(installedCommand('/home/me/.local/bin/ratingo', '/usr/bin', null).isOnPath).toBe(false);
    expect(installedCommand('/home/me/.local/bin/ratingo', undefined, null).isOnPath).toBe(false);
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

describe('systemClock.within', () => {
  it('hands back the work when it finishes in time', async () => {
    expect(await systemClock.within(1, async () => 'done')).toBe('done');
  });

  it('gives up on work that takes too long, without waiting for it', async () => {
    const never = new Promise<string>(() => undefined);

    expect(await systemClock.within(0.02, () => never)).toBeNull();
  });

  it('lets a failure of the work through', async () => {
    await expect(
      systemClock.within(1, async () => {
        throw new Error('no');
      }),
    ).rejects.toThrow('no');
  });
});
