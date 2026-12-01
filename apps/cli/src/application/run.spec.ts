import { EXIT } from '../domain/exit-code';
import { COMMAND_VERSION, testCli } from '../test-support/fakes';

import { Interrupted, RuntimeFailure } from './ports';

describe('runCommand', () => {
  it('explains a wrong command line without touching Docker', async () => {
    const cli = testCli();
    cli.runtime.available = 'missing';

    expect(await cli.perform('frob')).toBe(EXIT.MISUSE);
    expect(cli.terminal.problems).toEqual([cli.messages.unknownCommand('frob')]);
  });

  it('shows the help even without Docker', async () => {
    const cli = testCli();
    cli.runtime.available = 'missing';

    expect(await cli.perform('--help')).toBe(EXIT.DONE);
    expect(cli.terminal.results).toEqual([cli.messages.help]);
    expect(cli.terminal.helpVersions).toEqual([COMMAND_VERSION]);
  });

  it.each([
    ['missing', 'dockerMissing'],
    ['not-running', 'dockerNotRunning'],
    ['no-permission', 'dockerNoPermission'],
  ] as const)('says what to do when Docker is %s', async (available, message) => {
    const cli = testCli();
    cli.runtime.available = available;

    expect(await cli.perform('status')).toBe(EXIT.FAILED);
    expect(cli.terminal.problems).toEqual([cli.messages[message]]);
  });

  it('counts Ctrl-C during the very first look at Docker as an interruption', async () => {
    const cli = testCli();
    cli.runtime.availability = async () => {
      throw new Interrupted();
    };

    expect(await cli.perform('status')).toBe(EXIT.INTERRUPTED);
    expect(cli.terminal.problems).toEqual([cli.messages.interrupted]);
  });

  describe('after an update that was killed halfway', () => {
    it('puts the previous version back before a command that changes things', async () => {
      const cli = testCli();
      cli.runtime.install('ratingo-previous', { running: false });

      expect(await cli.perform('start')).toBe(EXIT.DONE);
      expect(cli.runtime.calls).toEqual(['rename ratingo-previous ratingo', 'start ratingo']);
      expect(cli.terminal.notes).toEqual([cli.messages.interruptedUpdateRepaired]);
    });

    it('replaces a new container that never started with the previous version', async () => {
      const cli = testCli();
      cli.runtime.install('ratingo', { running: false, imageId: 'sha256:new' });
      cli.runtime.install('ratingo-previous', { running: false });

      expect(await cli.perform('start')).toBe(EXIT.DONE);
      expect(cli.runtime.calls).toEqual([
        'remove ratingo',
        'rename ratingo-previous ratingo',
        'start ratingo',
      ]);
      expect(cli.runtime.containers.get('ratingo')).toMatchObject({ imageId: 'sha256:old' });
    });

    it('only clears the parked container when the new version is already running', async () => {
      const cli = testCli();
      cli.runtime.install('ratingo');
      cli.runtime.install('ratingo-previous', { running: false });

      expect(await cli.perform('stop')).toBe(EXIT.DONE);
      expect(cli.runtime.calls).toEqual(['remove ratingo-previous', 'stop ratingo']);
      expect(cli.terminal.notes).toEqual([]);
    });

    it.each(['status', 'logs', 'version'])(
      'changes nothing for %s and says how to recover',
      async (command) => {
        const cli = testCli();
        cli.runtime.install('ratingo-previous', { running: false });

        expect(await cli.perform(command)).toBe(EXIT.NOT_READY);
        expect(cli.runtime.calls).toEqual([]);
        expect(cli.terminal.problems).toEqual([cli.messages.updateWasInterrupted]);
      },
    );
  });

  it('turns an unexpected Docker failure into one plain sentence', async () => {
    const cli = testCli();
    cli.runtime.install('ratingo');
    cli.runtime.stop = async () => {
      throw new RuntimeFailure('other', 'Error: daemon is busy');
    };

    expect(await cli.perform('stop')).toBe(EXIT.FAILED);
    expect(cli.terminal.problems).toEqual([cli.messages.dockerSaid('Error: daemon is busy')]);
  });

  it('names the port the install really uses when Docker says it is busy', async () => {
    const cli = testCli();
    cli.runtime.install('ratingo', { port: { hostAddress: null, hostPort: '9100' } });
    cli.runtime.stop = async () => {
      throw new RuntimeFailure('port-busy', 'port is already allocated');
    };

    await cli.perform('stop');

    expect(cli.terminal.problems).toEqual([cli.messages.portBusyForExisting('9100')]);
  });

  it('still explains the failure when Docker cannot even describe the install', async () => {
    const cli = testCli();
    cli.runtime.describe = async () => {
      throw new RuntimeFailure('other', 'Error: daemon is busy');
    };

    expect(await cli.perform('stop')).toBe(EXIT.FAILED);
    expect(cli.terminal.problems).toEqual([cli.messages.dockerSaid('Error: daemon is busy')]);
  });

  it('lets a failure it does not understand surface as it is', async () => {
    const cli = testCli();
    cli.runtime.describe = async () => {
      throw new TypeError('not Docker at all');
    };

    await expect(cli.perform('status')).rejects.toThrow('not Docker at all');
  });
});
