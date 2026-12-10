import type { AuthIntent, AuthIntentKind, AuthIntentOf } from './auth-opener';

const STORAGE_KEY = 'ratingo:pending-auth-intent:v1';
const MAX_AGE_MS = 15 * 60 * 1000;
const MEDIA_INTENT_KINDS: readonly unknown[] = ['save', 'review'] satisfies AuthIntentKind[];

interface StoredIntent {
  intent: AuthIntent;
  savedAt: number;
}

function isAuthIntent(value: unknown): value is AuthIntent {
  if (typeof value !== 'object' || value === null) return false;
  const intent = value as Record<string, unknown>;
  if (typeof intent.title !== 'string') return false;
  if (intent.kind === 'follow') {
    return Number.isSafeInteger(intent.personTmdbId) && Number(intent.personTmdbId) > 0;
  }
  return (
    MEDIA_INTENT_KINDS.includes(intent.kind) &&
    typeof intent.mediaItemId === 'string' &&
    intent.mediaItemId.length > 0
  );
}

function isIntentOf<Kind extends AuthIntentKind>(
  intent: AuthIntent,
  kind: Kind,
): intent is AuthIntentOf<Kind> {
  return intent.kind === kind;
}

function isStoredIntent(value: unknown): value is StoredIntent {
  if (typeof value !== 'object' || value === null) return false;
  const stored = value as Record<string, unknown>;
  return typeof stored.savedAt === 'number' && isAuthIntent(stored.intent);
}

export function serializePendingIntent(intent: AuthIntent, now: number): string {
  return JSON.stringify({ intent, savedAt: now } satisfies StoredIntent);
}

export function parsePendingIntent(raw: string | null, now: number): AuthIntent | null {
  if (!raw) return null;
  try {
    const stored: unknown = JSON.parse(raw);
    if (!isStoredIntent(stored)) return null;
    const age = now - stored.savedAt;
    return age >= 0 && age <= MAX_AGE_MS ? stored.intent : null;
  } catch {
    return null;
  }
}

function sessionStore(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

export function rememberPendingIntent(intent: AuthIntent, now = Date.now()): void {
  try {
    sessionStore()?.setItem(STORAGE_KEY, serializePendingIntent(intent, now));
  } catch (error) {
    console.warn('Could not keep the sign-in intent across the redirect', { error });
  }
}

export function forgetPendingIntent(): void {
  try {
    sessionStore()?.removeItem(STORAGE_KEY);
  } catch (error) {
    console.warn('Could not clear the sign-in intent', { error });
  }
}

export function hasPendingIntent(): boolean {
  try {
    return sessionStore()?.getItem(STORAGE_KEY) != null;
  } catch {
    return false;
  }
}

export function takePendingIntent<Kind extends AuthIntentKind>(
  kind: Kind,
  now = Date.now(),
): AuthIntentOf<Kind> | null {
  const intent = parsePendingIntent(sessionStore()?.getItem(STORAGE_KEY) ?? null, now);
  if (intent && !isIntentOf(intent, kind)) return null;
  forgetPendingIntent();
  return intent;
}
