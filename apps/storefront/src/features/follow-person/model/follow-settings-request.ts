export type SettingsOpener = () => void;

const openersByPerson = new Map<number, SettingsOpener[]>();

export function registerSettingsOpener(tmdbId: number, opener: SettingsOpener): () => void {
  openersByPerson.set(tmdbId, [...(openersByPerson.get(tmdbId) ?? []), opener]);
  return () => {
    const remaining = (openersByPerson.get(tmdbId) ?? []).filter((each) => each !== opener);
    if (remaining.length > 0) openersByPerson.set(tmdbId, remaining);
    else openersByPerson.delete(tmdbId);
  };
}

export function openFollowSettings(tmdbId: number, requestedBy?: SettingsOpener): void {
  const openers = openersByPerson.get(tmdbId) ?? [];
  const opener = openers.find((each) => each === requestedBy) ?? openers[0];
  opener?.();
}

export function hasSettingsOpener(tmdbId: number): boolean {
  return openersByPerson.has(tmdbId);
}
