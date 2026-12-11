import { rememberUpNext, upNextHintScript, UP_NEXT_EXPECTED_CLASS } from './up-next-hint';

function runHintScript() {
  new Function(upNextHintScript)();
}

function clearCookie() {
  document.cookie = 'ratingo_tracking=; Max-Age=0; Path=/';
}

describe('up-next hint', () => {
  beforeEach(() => {
    document.documentElement.classList.remove(UP_NEXT_EXPECTED_CLASS);
    localStorage.clear();
    clearCookie();
  });

  afterAll(clearCookie);

  it('reserves the carousel for a signed-in device', () => {
    document.cookie = 'ratingo_tracking=v1/severance=w; Path=/';
    runHintScript();
    expect(document.documentElement).toHaveClass(UP_NEXT_EXPECTED_CLASS);
  });

  it('reserves nothing for a guest', () => {
    runHintScript();
    expect(document.documentElement).not.toHaveClass(UP_NEXT_EXPECTED_CLASS);
  });

  it('reserves nothing once the last visit had no shows to watch', () => {
    document.cookie = 'ratingo_tracking=v1; Path=/';
    rememberUpNext(false);
    runHintScript();
    expect(document.documentElement).not.toHaveClass(UP_NEXT_EXPECTED_CLASS);

    rememberUpNext(true);
    runHintScript();
    expect(document.documentElement).toHaveClass(UP_NEXT_EXPECTED_CLASS);
  });
});
