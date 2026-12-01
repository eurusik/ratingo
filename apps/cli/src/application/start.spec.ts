import { EXIT } from '../domain/exit-code';
import { COMMAND_VERSION, IMAGE, testCli } from '../test-support/fakes';

describe('start', () => {
  it('downloads, creates the container and shows the setup code on a new computer', async () => {
    const cli = testCli({}, { RATINGO_PORT: '9000', TMDB_API_KEY: 'key' });
    cli.runtime.pulledImageId = 'sha256:new';
    cli.ratingo.currentPhase = 'needs-setup';
    cli.ratingo.code = 'ABCD2345';

    expect(await cli.perform('start')).toBe(EXIT.DONE);
    expect(cli.runtime.calls).toEqual([`pull ${IMAGE}`, `create ratingo ${IMAGE} 9000 ratingo`]);
    expect(cli.runtime.containers.get('ratingo')?.settings).toEqual({ TMDB_API_KEY: 'key' });
    expect(cli.terminal.waitedFor).toEqual([cli.messages.downloading, cli.messages.waiting]);
    expect(cli.terminal.notes).toEqual([cli.messages.starting]);
    expect(cli.terminal.cards).toEqual([
      {
        badge: { text: cli.messages.badgeNeedsSetup, tone: 'attention' },
        rows: [
          [cli.messages.labelOpen, 'http://localhost:9000'],
          [cli.messages.labelCode, 'ABCD2345'],
        ],
      },
    ]);
    expect(cli.terminal.results).toEqual([
      cli.messages.needsSetup('http://localhost:9000', 'ABCD2345'),
    ]);
  });

  it('shows how much of Ratingo has arrived during the first download', async () => {
    const cli = testCli();
    cli.runtime.pulledImageId = 'sha256:new';
    cli.runtime.pullProgress = [{ done: 2, total: 18 }];

    await cli.perform('start');

    expect(cli.terminal.relabeledTo).toEqual([`${cli.messages.downloading} · 2/18`]);
  });

  it('greets with the wordmark only on the very first start', async () => {
    const cli = testCli();
    cli.runtime.pulledImageId = 'sha256:new';

    await cli.perform('start');
    await cli.perform('start');

    expect(cli.terminal.welcomes).toEqual([COMMAND_VERSION]);
  });

  it('does not greet an install that did not come up', async () => {
    const cli = testCli();
    cli.runtime.pulledImageId = 'sha256:new';
    cli.ratingo.currentPhase = 'starting';

    expect(await cli.perform('start')).toBe(EXIT.NOT_READY);
    expect(cli.terminal.welcomes).toEqual([]);
  });

  it('points at the logs when the setup page is up but its code is not found', async () => {
    const cli = testCli();
    cli.runtime.install('ratingo');
    cli.ratingo.currentPhase = 'needs-setup';

    expect(await cli.perform('start')).toBe(EXIT.DONE);
    expect(cli.terminal.results).toEqual([
      cli.messages.needsSetupWithoutCode('http://localhost:8080'),
    ]);
    expect(cli.terminal.cards[0].rows[1]).toEqual([
      cli.messages.labelCode,
      cli.messages.codeIsInLogs,
    ]);
  });

  it('does nothing but say where it runs when it is already running', async () => {
    const cli = testCli();
    cli.runtime.install('ratingo', { port: { hostAddress: null, hostPort: '9100' } });

    expect(await cli.perform('start')).toBe(EXIT.DONE);
    expect(cli.runtime.calls).toEqual([]);
    expect(cli.terminal.results).toEqual([cli.messages.runningAt('http://localhost:9100')]);
    expect(cli.terminal.cards).toEqual([
      {
        badge: { text: cli.messages.badgeRunning, tone: 'good' },
        rows: [
          [cli.messages.labelAddress, 'http://localhost:9100'],
          [cli.messages.labelVersion, '2.3.1'],
        ],
      },
    ]);
  });

  it('starts a stopped install and waits until the site answers', async () => {
    const cli = testCli();
    cli.runtime.install('ratingo', { running: false });
    cli.ratingo.upcomingPhases = ['starting', 'starting', 'ready'];

    expect(await cli.perform('start')).toBe(EXIT.DONE);
    expect(cli.runtime.calls).toEqual(['start ratingo']);
    expect(cli.slept).toEqual([2, 2]);
  });

  it('keeps waiting when a crashing container is found stopped between restarts', async () => {
    const cli = testCli();
    cli.runtime.install('ratingo');
    const describe = cli.runtime.describe;
    let reads = 0;
    cli.runtime.describe = async (name) => {
      const container = await describe(name);
      reads += 1;
      return container && reads === 2 ? { ...container, running: false } : container;
    };
    cli.ratingo.upcomingPhases = ['starting', 'ready'];

    expect(await cli.perform('start')).toBe(EXIT.DONE);
    expect(cli.slept).toEqual([2]);
    expect(cli.terminal.results).toEqual([cli.messages.runningAt('http://localhost:8080')]);
  });

  it('stops waiting at once on Ctrl-C and leaves the install as it is', async () => {
    const cli = testCli();
    cli.runtime.install('ratingo');
    cli.ratingo.currentPhase = 'starting';
    cli.clock.sleep = async () => {
      cli.interruptions.interrupted = true;
    };

    expect(await cli.perform('start')).toBe(EXIT.INTERRUPTED);
    expect(cli.runtime.calls).toEqual([]);
    expect(cli.terminal.problems).toEqual([cli.messages.interrupted]);
  });

  it('creates nothing when Ctrl-C lands during the download', async () => {
    const cli = testCli();
    cli.runtime.pulledImageId = 'sha256:new';
    const pull = cli.runtime.pull;
    cli.runtime.pull = async (image) => {
      cli.interruptions.interrupted = true;
      return pull(image);
    };

    expect(await cli.perform('start')).toBe(EXIT.INTERRUPTED);
    expect(cli.runtime.containers.has('ratingo')).toBe(false);
  });

  it('gives up waiting after the limit and says where to look', async () => {
    const cli = testCli();
    cli.runtime.install('ratingo', { running: false });
    cli.ratingo.currentPhase = 'starting';

    expect(await cli.perform('start')).toBe(EXIT.NOT_READY);
    expect(cli.slept).toEqual([2, 2, 2]);
    expect(cli.terminal.problems).toEqual([cli.messages.stillStarting]);
  });

  it('names the busy port and leaves no half-made container behind', async () => {
    const cli = testCli();
    cli.runtime.images.set(IMAGE, 'sha256:new');
    cli.runtime.createFailure = 'port-busy';

    expect(await cli.perform('start')).toBe(EXIT.FAILED);
    expect(cli.terminal.problems).toEqual([cli.messages.portBusy('8080')]);
    expect(cli.runtime.containers.has('ratingo')).toBe(false);
  });

  it('names the port of a stopped install that cannot start', async () => {
    const cli = testCli();
    cli.runtime.install('ratingo', {
      running: false,
      port: { hostAddress: null, hostPort: '9100' },
    });
    cli.runtime.startFailure = 'port-busy';

    expect(await cli.perform('start')).toBe(EXIT.FAILED);
    expect(cli.terminal.problems).toEqual([cli.messages.portBusyForExisting('9100')]);
    expect(cli.runtime.containers.has('ratingo')).toBe(true);
  });

  it('says it could not download when there is no image and no internet', async () => {
    const cli = testCli();
    cli.runtime.pullSucceeds = false;

    expect(await cli.perform('start')).toBe(EXIT.FAILED);
    expect(cli.terminal.problems).toEqual([cli.messages.cannotDownload]);
    expect(cli.runtime.calls).toEqual([`pull ${IMAGE}`]);
  });

  it('says how to reach the command when its folder is not on PATH', async () => {
    const cli = testCli({}, { PATH: '/usr/bin' });
    cli.runtime.install('ratingo');

    expect(await cli.perform('start')).toBe(EXIT.DONE);
    expect(cli.terminal.notes).toEqual([
      cli.messages.notOnPath('/usr/local/bin/ratingo', '/usr/local/bin'),
    ]);
  });
});
