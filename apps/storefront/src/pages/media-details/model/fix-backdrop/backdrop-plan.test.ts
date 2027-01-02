import fc from 'fast-check';
import type { FixContext, FixablePicture, ImageUrls, PictureFixField } from '@/shared/api';
import {
  NOTHING_PICKED,
  SCREENS,
  backdropChanges,
  backdropsOnSite,
  bringBackNewFor,
  canBringBackNew,
  isNewOn,
  keepSiteFor,
  pickFor,
  pictureToShow,
  screensChangedByOthers,
  siteReplacements,
  type BackdropPicture,
} from './backdrop-plan';

const OWN = `/own/b${'a'.repeat(32)}.jpg`;

const urls = (path: string): ImageUrls => ({
  thumb: path,
  small: path,
  medium: path,
  large: path,
  original: path,
});
const picture = (path: string, language: string | null = null): BackdropPicture => ({
  path,
  image: urls(path),
  language,
});
const onSite = (field: PictureFixField, path: string | null): FixablePicture => ({
  field,
  path,
  image: path === null ? null : urls(path),
  isOurs: false,
  changedBy: null,
});
const siteWith = (shared: string | null, phone: string | null) =>
  backdropsOnSite({
    pictures: [onSite('media.backdropPath', shared), onSite('media.mobileBackdropPath', phone)],
  } as FixContext);

const paths = fc.constantFrom('/a.jpg', '/b.jpg', '/c.jpg', '/d.jpg');
const sites = fc
  .tuple(paths, fc.option(paths))
  .map(([shared, phone]) => ({ shared, phone: phone === shared ? null : phone }));
const plans = fc.tuple(fc.option(paths), fc.option(paths)).map(([phone, desktop]) =>
  [
    ['phone', phone],
    ['desktop', desktop],
  ].reduce(
    (slots, [screen, path]) => (path ? pickFor(slots, [screen as 'phone'], picture(path)) : slots),
    NOTHING_PICKED,
  ),
);

describe('the plan for two backdrops', () => {
  it('leaves each screen with the picture that its preview showed', () => {
    fc.assert(
      fc.property(sites, plans, ({ shared, phone }, slots) => {
        const site = siteWith(shared, phone);
        const stored = { 'media.backdropPath': shared, 'media.mobileBackdropPath': phone };
        for (const { field, seen, value } of backdropChanges(site, slots)) {
          expect(stored[field]).toBe(seen);
          Object.assign(stored, { [field]: value });
        }
        const after = siteWith(stored['media.backdropPath'], stored['media.mobileBackdropPath']);

        for (const screen of SCREENS) {
          expect(after[screen]?.path).toBe(pictureToShow(site, slots, screen)?.path);
        }
        expect(stored['media.mobileBackdropPath']).not.toBe(stored['media.backdropPath']);
      }),
    );
  });

  it('changes nothing exactly when nothing is new', () => {
    fc.assert(
      fc.property(sites, plans, ({ shared, phone }, slots) => {
        const site = siteWith(shared, phone);
        expect(backdropChanges(site, slots).length === 0).toBe(
          SCREENS.every((screen) => !isNewOn(site, slots, screen)),
        );
      }),
    );
  });

  it('sends one change for both screens and takes away the one that phones had', () => {
    const everywhere = pickFor(NOTHING_PICKED, SCREENS, picture('/new.jpg'));

    expect(backdropChanges(siteWith('/old.jpg', null), everywhere)).toMatchObject([
      { field: 'media.backdropPath', seen: '/old.jpg', value: '/new.jpg' },
    ]);
    expect(backdropChanges(siteWith('/old.jpg', '/phone.jpg'), everywhere)).toMatchObject([
      { field: 'media.backdropPath', seen: '/old.jpg', value: '/new.jpg' },
      { field: 'media.mobileBackdropPath', seen: '/phone.jpg', value: null },
    ]);
  });

  it('gives phones the old picture when only the computer gets a new one', () => {
    const everywhere = pickFor(NOTHING_PICKED, SCREENS, picture('/new.jpg'));

    expect(
      backdropChanges(siteWith('/old.jpg', null), keepSiteFor(everywhere, ['phone'])),
    ).toMatchObject([
      { field: 'media.backdropPath', value: '/new.jpg' },
      { field: 'media.mobileBackdropPath', seen: null, value: '/old.jpg' },
    ]);
  });

  it('names the language of uploaded pictures only, also of the one that is kept', () => {
    const slots = pickFor(NOTHING_PICKED, ['desktop'], picture('/new.jpg', 'en'));
    const [desktop, phone] = backdropChanges(siteWith(OWN, null), slots, [picture(OWN, 'uk')]);

    expect(desktop?.language).toBeUndefined();
    expect(phone).toMatchObject({ value: OWN, language: 'uk' });
    expect(backdropChanges(siteWith(OWN, null), slots)[1]?.language).toBe('zxx');
  });

  it('remembers the new picture while the one on the site is kept', () => {
    const site = siteWith('/old.jpg', null);
    const kept = keepSiteFor(pickFor(NOTHING_PICKED, SCREENS, picture('/new.jpg')), ['phone']);

    expect(canBringBackNew(site, kept, 'phone')).toBe(true);
    expect(canBringBackNew(site, kept, 'desktop')).toBe(false);
    expect(isNewOn(site, bringBackNewFor(kept, 'phone'), 'phone')).toBe(true);
  });

  it('sees a conflict only where a new picture would cover somebody else’s', () => {
    const before = siteWith('/old.jpg', null);
    const phoneOnly = pickFor(NOTHING_PICKED, ['phone'], picture('/new.jpg'));
    const both = pickFor(NOTHING_PICKED, SCREENS, picture('/new.jpg'));
    const phoneChanged = siteWith('/old.jpg', '/theirs.jpg');

    expect(screensChangedByOthers(before, phoneChanged, both)).toEqual(['phone']);
    expect(screensChangedByOthers(before, siteWith('/theirs.jpg', null), both)).toEqual(SCREENS);
    expect(screensChangedByOthers(before, siteWith('/theirs.jpg', '/old.jpg'), phoneOnly)).toEqual(
      [],
    );
    expect(screensChangedByOthers(before, siteWith('/new.jpg', null), both)).toEqual([]);
    expect(siteReplacements(before, phoneChanged)).toEqual([
      { field: 'media.mobileBackdropPath', seen: null, value: '/theirs.jpg' },
    ]);
  });
});
