import { testCli } from '../test-support/fakes';

import { RuntimeFailure } from './ports';

const standingShownFor = async (cli: ReturnType<typeof testCli>) => {
  await cli.perform('help');
  return cli.terminal.standings[0];
};

describe('the standing line of the help', () => {
  it('says Ratingo is running and where', async () => {
    const cli = testCli();
    cli.runtime.install('ratingo', { port: { hostAddress: null, hostPort: '9100' } });

    expect(await standingShownFor(cli)).toEqual({
      tone: 'good',
      label: cli.messages.badgeRunning,
      pointer: 'http://localhost:9100',
    });
  });

  it('says one step is left and where to finish it', async () => {
    const cli = testCli();
    cli.runtime.install('ratingo');
    cli.ratingo.currentPhase = 'needs-setup';

    expect(await standingShownFor(cli)).toEqual({
      tone: 'attention',
      label: cli.messages.badgeNeedsSetup,
      pointer: 'http://localhost:8080',
    });
  });

  it('points at the logs while Ratingo is still starting', async () => {
    const cli = testCli();
    cli.runtime.install('ratingo');
    cli.ratingo.currentPhase = 'starting';

    expect(await standingShownFor(cli)).toEqual({
      tone: 'attention',
      label: cli.messages.standingStarting,
      pointer: 'ratingo logs',
    });
  });

  it.each([
    ['stopped', { running: false }, 'standingStopped'],
    ['not installed', undefined, 'standingMissing'],
  ] as const)('names the command to run when Ratingo is %s', async (_case, container, label) => {
    const cli = testCli();
    if (container) cli.runtime.install('ratingo', container);

    expect(await standingShownFor(cli)).toEqual({
      tone: 'quiet',
      label: cli.messages[label],
      pointer: 'ratingo start',
    });
  });

  it.each(['missing', 'not-running', 'no-permission'] as const)(
    'says nothing when Docker is %s, and the help still comes',
    async (available) => {
      const cli = testCli();
      cli.runtime.available = available;

      expect(await standingShownFor(cli)).toBeNull();
      expect(cli.terminal.results).toEqual([cli.messages.help]);
      expect(cli.terminal.problems).toEqual([]);
    },
  );

  it('says nothing when Docker fails halfway through the look', async () => {
    const cli = testCli();
    cli.runtime.describe = async () => {
      throw new RuntimeFailure('other', 'Error: daemon is busy');
    };

    expect(await standingShownFor(cli)).toBeNull();
  });

  it('says nothing when the look takes too long', async () => {
    const cli = testCli();
    cli.runtime.install('ratingo');
    cli.clock.within = async () => null;

    expect(await standingShownFor(cli)).toBeNull();
  });

  it('changes nothing while looking', async () => {
    const cli = testCli();
    cli.runtime.install('ratingo-previous', { running: false });

    await cli.perform('help');

    expect(cli.runtime.calls).toEqual([]);
  });
});
