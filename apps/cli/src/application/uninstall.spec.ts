import { EXIT } from '../domain/exit-code';
import { testCli } from '../test-support/fakes';

describe('uninstall', () => {
  it('removes the container after a yes, keeps the data and says how to delete it', async () => {
    const cli = testCli();
    cli.runtime.install('ratingo');
    cli.terminal.answer = 'yes';

    expect(await cli.perform('uninstall')).toBe(EXIT.DONE);
    expect(cli.terminal.questions).toEqual([cli.messages.uninstallQuestion]);
    expect(cli.runtime.calls).toEqual(['stop ratingo', 'remove ratingo']);
    expect(cli.terminal.results).toEqual([cli.messages.uninstalled('ratingo')]);
    expect(cli.terminal.notes).toEqual([
      cli.messages.deleteVolumeHint('ratingo'),
      cli.messages.removeCommandHint('/usr/local/bin/ratingo'),
    ]);
  });

  it('does not offer to delete a volume when the data is a folder', async () => {
    const cli = testCli({ assumeYes: true });
    cli.runtime.install('ratingo', { data: { kind: 'folder', source: '/srv/ratingo' } });

    await cli.perform('uninstall');

    expect(cli.terminal.results).toEqual([cli.messages.uninstalled('/srv/ratingo')]);
    expect(cli.terminal.notes).toEqual([cli.messages.removeCommandHint('/usr/local/bin/ratingo')]);
  });

  it('warns that the data goes too when it lives inside the container, and never says it stayed', async () => {
    const cli = testCli();
    cli.runtime.install('ratingo', { data: null });
    cli.terminal.answer = 'yes';

    expect(await cli.perform('uninstall')).toBe(EXIT.DONE);
    expect(cli.terminal.questions).toEqual([cli.messages.uninstallWithDataQuestion]);
    expect(cli.terminal.results).toEqual([cli.messages.uninstalledWithData]);
    expect(cli.terminal.notes).toEqual([cli.messages.removeCommandHint('/usr/local/bin/ratingo')]);
  });

  it('removes a hung container without first asking it how it feels', async () => {
    const cli = testCli({ assumeYes: true });
    cli.runtime.install('ratingo');
    cli.ratingo.phase = async () => {
      throw new Error('the container does not answer');
    };

    expect(await cli.perform('uninstall')).toBe(EXIT.DONE);
  });

  it('keeps the install, running again, when Ctrl-C lands while it is being stopped', async () => {
    const cli = testCli({ assumeYes: true });
    cli.runtime.install('ratingo');
    const stop = cli.runtime.stop;
    cli.runtime.stop = async (name) => {
      cli.interruptions.interrupted = true;
      await stop(name);
    };

    expect(await cli.perform('uninstall')).toBe(EXIT.INTERRUPTED);
    expect(cli.runtime.containers.get('ratingo')).toMatchObject({ running: true });
  });

  it('does not stop a container that is already stopped', async () => {
    const cli = testCli({ assumeYes: true });
    cli.runtime.install('ratingo', { running: false });

    await cli.perform('uninstall');

    expect(cli.runtime.calls).toEqual(['remove ratingo']);
  });

  it('keeps everything when the answer is not yes', async () => {
    const cli = testCli();
    cli.runtime.install('ratingo');
    cli.terminal.answer = '';

    expect(await cli.perform('uninstall')).toBe(EXIT.FAILED);
    expect(cli.runtime.calls).toEqual([]);
  });

  it('has nothing to remove when Ratingo is not installed', async () => {
    const cli = testCli({ assumeYes: true });

    expect(await cli.perform('uninstall')).toBe(EXIT.NOT_INSTALLED);
  });
});
