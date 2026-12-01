import * as fc from 'fast-check';

import { configFrom } from './config';

describe('configFrom', () => {
  it('has sensible defaults and follows the container name for the volume', () => {
    expect(configFrom({})).toEqual({
      containerName: 'ratingo',
      image: 'ghcr.io/eurusik/ratingo:latest',
      imageIsChosen: false,
      port: '8080',
      volume: 'ratingo',
      language: 'uk',
      releasesUrl: 'https://github.com/eurusik/ratingo/releases/latest/download',
      updatesCommand: true,
      waitSeconds: 600,
      pollSeconds: 2,
    });
    expect(configFrom({ RATINGO_NAME: 'kino' }).volume).toBe('kino');
  });

  it('knows when an image was asked for', () => {
    expect(configFrom({ RATINGO_IMAGE: 'ghcr.io/eurusik/ratingo:edge' })).toMatchObject({
      image: 'ghcr.io/eurusik/ratingo:edge',
      imageIsChosen: true,
    });
    expect(configFrom({ RATINGO_IMAGE: '  ' }).imageIsChosen).toBe(false);
  });

  it.each([
    ['en', 'en'],
    ['EN_us', 'en'],
    ['uk', 'uk'],
    [undefined, 'uk'],
    ['de', 'uk'],
  ])('speaks %s as %s', (value, language) => {
    expect(configFrom({ RATINGO_LANG: value }).language).toBe(language);
  });

  it('never waits a nonsense amount of time, whatever is in the environment', () => {
    fc.assert(
      fc.property(fc.option(fc.string(), { nil: undefined }), (value) => {
        const { waitSeconds, pollSeconds } = configFrom({
          RATINGO_WAIT_SECONDS: value,
          RATINGO_POLL_SECONDS: value,
        });
        expect(Number.isFinite(waitSeconds) && waitSeconds > 0).toBe(true);
        expect(Number.isFinite(pollSeconds) && pollSeconds > 0).toBe(true);
      }),
    );
  });

  it('never ends up with an empty name, port, volume or image', () => {
    fc.assert(
      fc.property(fc.option(fc.string(), { nil: undefined }), (value) => {
        const config = configFrom({
          RATINGO_NAME: value,
          RATINGO_PORT: value,
          RATINGO_VOLUME: value,
          RATINGO_IMAGE: value,
        });
        for (const setting of [config.containerName, config.port, config.volume, config.image]) {
          expect(setting.trim()).not.toBe('');
        }
      }),
    );
  });

  it('downloads the command from the project releases unless a mirror is named', () => {
    expect(configFrom({}).releasesUrl).toBe(
      'https://github.com/eurusik/ratingo/releases/latest/download',
    );
    expect(
      configFrom({ RATINGO_CLI_RELEASES: 'https://mirror.example/ratingo/' }).releasesUrl,
    ).toBe('https://mirror.example/ratingo');
  });

  it('updates the command along with Ratingo unless that is switched off', () => {
    expect(configFrom({}).updatesCommand).toBe(true);
    expect(configFrom({ RATINGO_CLI_UPDATE: ' OFF ' }).updatesCommand).toBe(false);
    expect(configFrom({ RATINGO_CLI_UPDATE: 'yes' }).updatesCommand).toBe(true);
  });
});
