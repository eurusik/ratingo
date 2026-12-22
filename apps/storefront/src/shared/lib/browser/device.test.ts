import { isInAppBrowser, isIosDevice, isIosOlderThan } from './device';

const SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const TELEGRAM =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const INSTAGRAM = `${TELEGRAM} Instagram 330.0`;

function visitWith(userAgent: string) {
  jest.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);
}

describe('device', () => {
  afterEach(() => jest.restoreAllMocks());

  it('tells Safari from the browsers inside other apps', () => {
    visitWith(SAFARI);
    expect(isIosDevice()).toBe(true);
    expect(isInAppBrowser()).toBe(false);

    visitWith(TELEGRAM);
    expect(isInAppBrowser()).toBe(true);

    visitWith(INSTAGRAM);
    expect(isInAppBrowser()).toBe(true);
  });

  it.each([
    ['16_3', true],
    ['16_4', false],
    ['15_8', true],
    ['17_0', false],
  ])('compares iOS %s with 16.4', (version, isOlder) => {
    visitWith(SAFARI.replace('17_5', version));

    expect(isIosOlderThan(16, 4)).toBe(isOlder);
  });
});
