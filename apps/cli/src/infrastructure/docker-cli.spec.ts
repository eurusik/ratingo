import { type PullProgress, RuntimeFailure } from '../application/ports';
import { failing, scriptedDocker } from '../test-support/scripted-docker';

import { DockerCli } from './docker-cli';
import { type RunDocker } from './docker-process';

const PLAN = {
  name: 'ratingo',
  image: 'ghcr.io/eurusik/ratingo:latest',
  port: { hostAddress: null, hostPort: '8080' },
  data: { kind: 'volume' as const, source: 'ratingo' },
  settings: { TMDB_API_KEY: 'secret-value' },
};

describe('DockerCli', () => {
  describe('availability', () => {
    it.each([
      ['ready', {}],
      ['missing', { found: false, exitCode: 1 }],
      ['no-permission', failing('permission denied while trying to connect to the daemon')],
      ['not-running', failing('Cannot connect to the Docker daemon')],
    ] as const)('is %s', async (availability, answer) => {
      const docker = scriptedDocker(() => answer);

      expect(await new DockerCli(docker.run).availability()).toBe(availability);
    });
  });

  describe('describe', () => {
    it('reads a container out of docker inspect', async () => {
      const docker = scriptedDocker(() => ({
        stdout: JSON.stringify([{ State: { Running: true }, Image: 'sha256:abc' }]),
      }));

      expect(await new DockerCli(docker.run).describe('ratingo')).toMatchObject({
        running: true,
        imageId: 'sha256:abc',
      });
      expect(docker.lines()).toEqual(['inspect --type container ratingo']);
    });

    it('says there is no container only when Docker says so', async () => {
      const docker = scriptedDocker(() => failing('Error: No such container: ratingo'));

      expect(await new DockerCli(docker.run).describe('ratingo')).toBeNull();
    });

    it('does not mistake a daemon that will not answer for a missing container', async () => {
      const docker = scriptedDocker(() => failing('Cannot connect to the Docker daemon'));

      await expect(new DockerCli(docker.run).describe('ratingo')).rejects.toThrow(RuntimeFailure);
    });
  });

  it('hands settings to docker run through the environment, never the command line', async () => {
    const docker = scriptedDocker();

    await new DockerCli(docker.run).create(PLAN);

    expect(docker.calls[0].line).toContain('--env TMDB_API_KEY');
    expect(docker.calls[0].line).not.toContain('secret-value');
    expect(docker.calls[0].options.extraEnvironment).toEqual(PLAN.settings);
  });

  it('turns a refused command into a failure with its reason', async () => {
    const docker = scriptedDocker(() =>
      failing(
        'Error response from daemon: Bind for 0.0.0.0:8080 failed: port is already allocated',
      ),
    );

    await expect(new DockerCli(docker.run).create(PLAN)).rejects.toMatchObject({
      reason: 'port-busy',
    });
  });

  it('lets only the steps that are safe to cut short be cut short', async () => {
    const docker = scriptedDocker();
    const cli = new DockerCli(docker.run);

    await cli.pull(PLAN.image);
    await cli.recentLogs('ratingo', 200);
    await cli.stop('ratingo');
    await cli.rename('ratingo', 'ratingo-previous');
    await cli.create(PLAN);
    await cli.remove('ratingo-previous');
    await cli.start('ratingo');
    await cli.restart('ratingo');

    expect(docker.calls.map(({ options }) => options.abortable === true)).toEqual([
      true,
      true,
      false,
      false,
      false,
      false,
      false,
      false,
    ]);
  });

  it('passes on how much of the image has arrived while it downloads', async () => {
    const reports: PullProgress[] = [];
    const docker = scriptedDocker();
    const run: RunDocker = async (args, options) => {
      options?.onOutput?.('a12bd3844df3: Already exists\nb34cd5866e04: Pulling fs layer\n');
      return docker.run(args, options);
    };

    expect(await new DockerCli(run).pull(PLAN.image, (progress) => reports.push(progress))).toBe(
      true,
    );
    expect(reports).toEqual([{ done: 1, total: 2 }]);
  });

  it('reports a failed download without throwing', async () => {
    const docker = scriptedDocker(() => failing('net/http: TLS handshake timeout'));

    expect(await new DockerCli(docker.run).pull(PLAN.image)).toBe(false);
  });

  it('does not pass a full disk off as a failed download', async () => {
    const docker = scriptedDocker(() => failing('write /var/lib/docker: no space left on device'));

    await expect(new DockerCli(docker.run).pull(PLAN.image)).rejects.toMatchObject({
      reason: 'disk-full',
    });
  });

  it('knows an image only when it is on this computer', async () => {
    const present = scriptedDocker(() => ({ stdout: 'sha256:abc\n' }));
    const absent = scriptedDocker(() => failing('Error: No such image'));

    expect(await new DockerCli(present.run).imageId(PLAN.image)).toBe('sha256:abc');
    expect(await new DockerCli(absent.run).imageId(PLAN.image)).toBeNull();
  });

  it('reads the log from both streams and asks only for the last lines', async () => {
    const docker = scriptedDocker(() => ({ stdout: 'out\n', stderr: 'err\n' }));

    expect(await new DockerCli(docker.run).recentLogs('ratingo', 200)).toBe('out\nerr');
    expect(docker.lines()).toEqual(['logs --tail 200 ratingo']);
  });
});
