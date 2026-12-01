import { EXIT } from '../domain/exit-code';
import { testCli } from '../test-support/fakes';

describe('status', () => {
  it.each([
    ['nothing is installed', undefined, EXIT.NOT_INSTALLED, 'notInstalled'],
    ['it is stopped', { running: false }, EXIT.NOT_READY, 'isStopped'],
  ] as const)('reports that %s', async (_case, container, exitCode, message) => {
    const cli = testCli();
    if (container) cli.runtime.install('ratingo', container);

    expect(await cli.perform('status')).toBe(exitCode);
    expect(cli.terminal.problems).toEqual([cli.messages[message]]);
  });

  it('does not wait: a start in progress is reported as it is', async () => {
    const cli = testCli();
    cli.runtime.install('ratingo');
    cli.ratingo.currentPhase = 'starting';

    expect(await cli.perform('status')).toBe(EXIT.NOT_READY);
    expect(cli.slept).toEqual([]);
  });
});

describe('version', () => {
  it('prints the installed version, bare for another program', async () => {
    const cli = testCli();
    cli.runtime.install('ratingo');

    expect(await cli.perform('--version')).toBe(EXIT.DONE);
    expect(cli.terminal.results).toEqual(['Ratingo 2.3.1']);
    expect(cli.terminal.plainValues).toEqual(['2.3.1']);
  });

  it('keeps the output empty for another program when the image carries no version', async () => {
    const cli = testCli();
    cli.runtime.install('ratingo', { version: null });

    expect(await cli.perform('version')).toBe(EXIT.DONE);
    expect(cli.terminal.results).toEqual([]);
    expect(cli.terminal.problems).toEqual([cli.messages.versionUnknown]);
  });

  it('has no version to print when Ratingo is not installed', async () => {
    const cli = testCli();

    expect(await cli.perform('version')).toBe(EXIT.NOT_INSTALLED);
  });
});

describe('logs', () => {
  it('prints the last log lines, also of a stopped install', async () => {
    const cli = testCli();
    cli.runtime.install('ratingo', { running: false });
    cli.runtime.logText = 'line';

    expect(await cli.perform('logs')).toBe(EXIT.DONE);
    expect(cli.terminal.results).toEqual(['line']);
  });

  it('has no logs to print when Ratingo is not installed', async () => {
    const cli = testCli();

    expect(await cli.perform('logs')).toBe(EXIT.NOT_INSTALLED);
  });
});
