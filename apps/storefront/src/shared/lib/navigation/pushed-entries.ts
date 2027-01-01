import { currentEntryKey } from './browser-navigation';

const pushedEntries = new Set<string>();

export function rememberPushedEntry(): void {
  const key = currentEntryKey();
  if (key !== undefined) pushedEntries.add(key);
}

export function isPushedEntry(key: string | undefined): boolean {
  return key !== undefined && pushedEntries.has(key);
}
