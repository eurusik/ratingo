import { EXIT } from '../domain/exit-code';
import { COMMAND_VERSION, IMAGE, testCli } from '../test-support/fakes';

const NEWER = '2.5.0';

const upToDateInstall = (shell = {}) => {
  const cli = testCli({}, shell);
  cli.runtime.install('ratingo');
  cli.runtime.images.set(IMAGE, 'sha256:old');
  return cli;
};

describe('ratingo update and the command itself', () => {
  it('replaces the command too when a newer one is out, and says so', async () => {
    const cli = upToDateInstall();
    cli.releases.latest = NEWER;

    expect(await cli.perform('update')).toBe(EXIT.DONE);
    expect(cli.releases.calls).toEqual(['look for a newer command', 'replace the command']);
    expect(cli.terminal.waitedFor).toContain(cli.messages.updatingCommand);
    expect(cli.terminal.notes).toEqual([cli.messages.commandUpdated(NEWER)]);
  });

  it.each([
    ['the same version is out', COMMAND_VERSION],
    ['an older version is out', '2.3.0'],
    ['the release does not say its version', null],
    ['the answer is not a version', '<html>Not Found</html>'],
  ])('leaves the command alone when %s', async (_case, latest) => {
    const cli = upToDateInstall();
    cli.releases.latest = latest;

    expect(await cli.perform('update')).toBe(EXIT.DONE);
    expect(cli.releases.calls).toEqual(['look for a newer command']);
    expect(cli.terminal.notes).toEqual([]);
  });

  it.each(['not-permitted', 'failed'] as const)(
    'says how to update by hand when replacing was %s, and still counts the update as done',
    async (replacement) => {
      const cli = upToDateInstall();
      cli.releases.latest = NEWER;
      cli.releases.replacement = replacement;

      expect(await cli.perform('update')).toBe(EXIT.DONE);
      expect(cli.terminal.notes).toEqual([cli.messages.commandUpdateIsManual(NEWER)]);
      expect(cli.terminal.problems).toEqual([]);
    },
  );

  it('does not look for a newer command when asked not to', async () => {
    const cli = upToDateInstall({ RATINGO_CLI_UPDATE: 'off' });
    cli.releases.latest = NEWER;

    await cli.perform('update');

    expect(cli.releases.calls).toEqual([]);
  });

  it('does not replace a build that does not know its own version', async () => {
    const cli = upToDateInstall();
    cli.command.version = null;
    cli.releases.latest = NEWER;

    await cli.perform('update');

    expect(cli.releases.calls).toEqual([]);
  });

  it('touches the command only after Ratingo itself updated fine', async () => {
    const cli = testCli();
    cli.releases.latest = NEWER;

    expect(await cli.perform('update')).toBe(EXIT.NOT_INSTALLED);
    expect(cli.releases.calls).toEqual([]);
  });

  it('is not part of any other command', async () => {
    const cli = upToDateInstall();
    cli.releases.latest = NEWER;

    await cli.perform('status');
    await cli.perform('start');

    expect(cli.releases.calls).toEqual([]);
  });
});

describe('ratingo version and the command itself', () => {
  it('names the version of the command next to the version of Ratingo', async () => {
    const cli = upToDateInstall();

    expect(await cli.perform('version')).toBe(EXIT.DONE);
    expect(cli.terminal.notes).toEqual([cli.messages.commandVersionIs(COMMAND_VERSION)]);
    expect(cli.terminal.plainValues).toEqual(['2.3.1']);
  });

  it('names it even when Docker is missing', async () => {
    const cli = testCli();
    cli.runtime.available = 'missing';

    expect(await cli.perform('--version')).toBe(EXIT.FAILED);
    expect(cli.terminal.notes).toEqual([cli.messages.commandVersionIs(COMMAND_VERSION)]);
  });

  it('says nothing about a build that does not know its version', async () => {
    const cli = upToDateInstall();
    cli.command.version = null;

    await cli.perform('version');

    expect(cli.terminal.notes).toEqual([]);
  });
});
