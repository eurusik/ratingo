import * as fc from 'fast-check';

import {
  describeInspected,
  failureReasonIn,
  saysObjectIsMissing,
  saysPermissionDenied,
  tellingLineOf,
} from './docker-output';

describe('describeInspected', () => {
  it('reads what the CLI needs out of docker inspect', () => {
    expect(
      describeInspected({
        State: { Running: true },
        Image: 'sha256:abc',
        Config: {
          Image: 'ghcr.io/eurusik/ratingo:2.3',
          Env: ['TMDB_API_KEY=a=b', 'EMPTY', 'PATH=/bin'],
          Labels: { 'org.opencontainers.image.version': ' 2.3.1 ' },
        },
        HostConfig: { PortBindings: { '8080/tcp': [{ HostIp: '', HostPort: '9000' }] } },
        Mounts: [
          { Type: 'bind', Source: '/tmp/x', Destination: '/other' },
          { Type: 'volume', Name: 'ratingo', Source: '/var/lib/x', Destination: '/data' },
        ],
      }),
    ).toEqual({
      running: true,
      image: 'ghcr.io/eurusik/ratingo:2.3',
      imageId: 'sha256:abc',
      version: '2.3.1',
      settings: { TMDB_API_KEY: 'a=b', EMPTY: '', PATH: '/bin' },
      port: { hostAddress: null, hostPort: '9000' },
      data: { kind: 'volume', source: 'ratingo' },
    });
  });

  it('tells a folder mount from a volume and keeps the address the port is bound to', () => {
    expect(
      describeInspected({
        HostConfig: { PortBindings: { '8080/tcp': [{ HostIp: '127.0.0.1', HostPort: '8080' }] } },
        Mounts: [{ Type: 'bind', Source: '/srv/ratingo', Destination: '/data' }],
      }),
    ).toMatchObject({
      port: { hostAddress: '127.0.0.1', hostPort: '8080' },
      data: { kind: 'folder', source: '/srv/ratingo' },
    });
  });

  it('copes with a container that has none of it', () => {
    expect(describeInspected({})).toEqual({
      running: false,
      image: '',
      imageId: '',
      version: null,
      settings: {},
      port: null,
      data: null,
    });
  });
});

describe('what Docker says', () => {
  it.each([
    ['Bind for 0.0.0.0:8080 failed: port is already allocated', 'port-busy'],
    ['listen tcp4 0.0.0.0:8080: bind: address already in use', 'port-busy'],
    ['write /var/lib/docker: No space left on device', 'disk-full'],
    ['something else', 'other'],
  ])('reads %s as %s', (output, reason) => {
    expect(failureReasonIn(output)).toBe(reason);
  });

  it('tells a missing container from a daemon that will not answer', () => {
    expect(saysObjectIsMissing('Error response from daemon: No such container: ratingo')).toBe(
      true,
    );
    expect(saysObjectIsMissing('error: no such object: ratingo')).toBe(true);
    expect(saysObjectIsMissing('Cannot connect to the Docker daemon')).toBe(false);
    expect(saysPermissionDenied('permission denied while trying to connect')).toBe(true);
  });

  it('quotes the line that carries the reason, not the usage hint under it', () => {
    expect(
      tellingLineOf(
        "docker: Error response from daemon: no command specified\n\nRun 'docker run --help' for more information\n",
      ),
    ).toBe('docker: Error response from daemon: no command specified');
    expect(tellingLineOf('a\n  b  \n\n')).toBe('b');
    expect(tellingLineOf('')).toBe('');
  });

  it('always quotes one of the lines it was given', () => {
    fc.assert(
      fc.property(fc.array(fc.string()), (lines) => {
        const telling = tellingLineOf(lines.join('\n'));
        expect(telling === '' || lines.join('\n').includes(telling)).toBe(true);
        expect(telling).toBe(telling.trim());
      }),
    );
  });
});
