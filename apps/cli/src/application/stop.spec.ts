import { EXIT } from '../domain/exit-code';
import { testCli } from '../test-support/fakes';

describe('stop', () => {
  it('stops a running install once and is calm about a stopped one', async () => {
    const cli = testCli();
    cli.runtime.install('ratingo');

    expect(await cli.perform('stop')).toBe(EXIT.DONE);
    expect(await cli.perform('stop')).toBe(EXIT.DONE);
    expect(cli.runtime.calls).toEqual(['stop ratingo']);
    expect(cli.terminal.waitedFor).toEqual([cli.messages.stopping]);
    expect(cli.terminal.results).toEqual([cli.messages.stopped, cli.messages.stopped]);
  });

  it('stops an install that is still starting', async () => {
    const cli = testCli();
    cli.runtime.install('ratingo');
    cli.ratingo.currentPhase = 'starting';

    expect(await cli.perform('stop')).toBe(EXIT.DONE);
    expect(cli.runtime.calls).toEqual(['stop ratingo']);
  });

  it('has nothing to stop when Ratingo is not installed', async () => {
    const cli = testCli();

    expect(await cli.perform('stop')).toBe(EXIT.NOT_INSTALLED);
  });
});
