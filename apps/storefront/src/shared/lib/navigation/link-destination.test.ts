import { staysOnPage } from './link-destination';

describe('staysOnPage', () => {
  beforeEach(() => window.history.replaceState(null, '', '/calendar?type=show'));

  it('keeps a link to the same page in place, whatever its query or anchor', () => {
    expect(staysOnPage('/calendar?type=movie')).toBe(true);
    expect(staysOnPage('#day-2026-12-18')).toBe(true);
  });

  it('treats a link to another page as a new screen', () => {
    expect(staysOnPage('/settings/import')).toBe(false);
    expect(staysOnPage('/calendar/premieres')).toBe(false);
  });
});
