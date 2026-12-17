import { isAutomatedBrowser } from './automated-browser';

const CHROME =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
const GOOGLEBOT =
  'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.6778.139 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';

const browserWith = (userAgent: string) =>
  jest.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(userAgent);

describe('isAutomatedBrowser', () => {
  afterEach(() => jest.restoreAllMocks());

  it('is false in a person’s browser', () => {
    browserWith(CHROME);
    expect(isAutomatedBrowser()).toBe(false);
  });

  it('is true in a search engine renderer', () => {
    browserWith(GOOGLEBOT);
    expect(isAutomatedBrowser()).toBe(true);
  });
});
