import { NO_TEXT_LANGUAGE } from '@/entities/fix';
import type { FixContext, FixablePicture, PictureFixField, TitleImage } from '@/shared/api';
import { isOwnImagePath } from '@/shared/config';

export const SCREENS = ['phone', 'desktop'] as const;

export type Screen = (typeof SCREENS)[number];

export interface BackdropPicture extends Pick<TitleImage, 'path' | 'image'> {
  language?: string | null;
}

interface BackdropSlot {
  picked?: BackdropPicture;
  isKept: boolean;
}

export type BackdropSlots = Record<Screen, BackdropSlot>;

export type SiteBackdrops = Record<Screen, FixablePicture | undefined>;

const SHARED_FIELD = 'media.backdropPath' as const satisfies PictureFixField;
const PHONE_FIELD = 'media.mobileBackdropPath' as const satisfies PictureFixField;

type BackdropField = typeof SHARED_FIELD | typeof PHONE_FIELD;

const FIELDS = [SHARED_FIELD, PHONE_FIELD] as const;

export interface BackdropReplacement {
  field: BackdropField;
  seen: string | null;
  value: string | null;
}

export interface BackdropChange extends BackdropReplacement {
  language?: string;
}

const AS_ON_SITE: BackdropSlot = { isKept: true };

export const NOTHING_PICKED: BackdropSlots = { phone: AS_ON_SITE, desktop: AS_ON_SITE };

function pictureFor(context: FixContext | undefined, field: PictureFixField) {
  return context?.pictures.find((picture) => picture.field === field && picture.path !== null);
}

export function backdropsOnSite(context: FixContext | undefined): SiteBackdrops {
  const shared = pictureFor(context, SHARED_FIELD);
  return { desktop: shared, phone: pictureFor(context, PHONE_FIELD) ?? shared };
}

export function hasOwnPhoneBackdrop({ phone }: SiteBackdrops): boolean {
  return phone?.field === PHONE_FIELD;
}

function changeSlots(
  slots: BackdropSlots,
  screens: readonly Screen[],
  change: Partial<BackdropSlot>,
): BackdropSlots {
  const changed = (screen: Screen): BackdropSlot =>
    screens.includes(screen) ? { ...slots[screen], ...change } : slots[screen];
  return { phone: changed('phone'), desktop: changed('desktop') };
}

export function pickFor(
  slots: BackdropSlots,
  screens: readonly Screen[],
  picked: BackdropPicture,
): BackdropSlots {
  return changeSlots(slots, screens, { picked, isKept: false });
}

export function keepSiteFor(slots: BackdropSlots, screens: readonly Screen[]): BackdropSlots {
  return changeSlots(slots, screens, { isKept: true });
}

export function bringBackNewFor(slots: BackdropSlots, screen: Screen): BackdropSlots {
  return changeSlots(slots, [screen], { isKept: false });
}

export function isPickedEverywhere(slots: BackdropSlots, { path }: BackdropPicture): boolean {
  return SCREENS.every((screen) => !slots[screen].isKept && slots[screen].picked?.path === path);
}

export function canBringBackNew(
  site: SiteBackdrops,
  slots: BackdropSlots,
  screen: Screen,
): boolean {
  const { picked, isKept } = slots[screen];
  return isKept && picked !== undefined && picked.path !== site[screen]?.path;
}

export function pictureToShow(
  site: SiteBackdrops,
  slots: BackdropSlots,
  screen: Screen,
): BackdropPicture | FixablePicture | undefined {
  const { picked, isKept } = slots[screen];
  return isKept ? site[screen] : picked;
}

export function isNewOn(site: SiteBackdrops, slots: BackdropSlots, screen: Screen): boolean {
  return pictureToShow(site, slots, screen)?.path !== site[screen]?.path;
}

function pathsOf(
  desktop: string | null,
  phone: string | null,
): Record<BackdropField, string | null> {
  return { [SHARED_FIELD]: desktop, [PHONE_FIELD]: phone === desktop ? null : phone };
}

function pathsOnSite(site: SiteBackdrops): Record<BackdropField, string | null> {
  return {
    [SHARED_FIELD]: site.desktop?.path ?? null,
    [PHONE_FIELD]: hasOwnPhoneBackdrop(site) ? (site.phone?.path ?? null) : null,
  };
}

function differencesBetween(
  seen: Record<BackdropField, string | null>,
  wanted: Record<BackdropField, string | null>,
): BackdropReplacement[] {
  return FIELDS.filter((field) => seen[field] !== wanted[field]).map((field) => ({
    field,
    seen: seen[field],
    value: wanted[field],
  }));
}

export function siteReplacements(
  before: SiteBackdrops,
  after: SiteBackdrops,
): BackdropReplacement[] {
  return differencesBetween(pathsOnSite(before), pathsOnSite(after));
}

function languageOf(path: string | null, known: readonly BackdropPicture[]): string | undefined {
  if (path === null || !isOwnImagePath(path)) return undefined;
  return known.find((picture) => picture.path === path)?.language ?? NO_TEXT_LANGUAGE;
}

export function backdropChanges(
  site: SiteBackdrops,
  slots: BackdropSlots,
  listed: readonly BackdropPicture[] = [],
): BackdropChange[] {
  const [phone = null, desktop = null] = SCREENS.map(
    (screen) => pictureToShow(site, slots, screen)?.path,
  );
  const known = [...SCREENS.flatMap((screen) => slots[screen].picked ?? []), ...listed];
  return differencesBetween(pathsOnSite(site), pathsOf(desktop, phone)).map((change) => ({
    ...change,
    language: languageOf(change.value, known),
  }));
}

export function screensChangedByOthers(
  before: SiteBackdrops,
  after: SiteBackdrops,
  slots: BackdropSlots,
): Screen[] {
  return SCREENS.filter((screen) => {
    const pathNow = after[screen]?.path;
    return (
      isNewOn(before, slots, screen) &&
      pathNow !== before[screen]?.path &&
      pathNow !== slots[screen].picked?.path
    );
  });
}
