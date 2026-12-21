'use client';

import { useCallback, useSyncExternalStore } from 'react';
import { useAuth } from '@ratingo/web-core/auth';
import { track } from '@/shared/lib';
import { forgetPendingIntent } from './pending-intent';

export type AuthMode = 'login' | 'register';

interface MediaIntent<Kind extends string> {
  kind: Kind;
  title: string;
  mediaItemId: string;
}

interface FollowIntent {
  kind: 'follow';
  title: string;
  personTmdbId: number;
}

interface ReactIntent extends MediaIntent<'react'> {
  reviewId: string;
  replyId: string | null;
  reaction: string;
}

interface ReplyIntent extends MediaIntent<'reply'> {
  reviewId: string;
  target: { replyId: string; branchId: string; username: string } | null;
}

export type AuthIntent =
  MediaIntent<'save'> | MediaIntent<'review'> | FollowIntent | ReactIntent | ReplyIntent;

export type AuthIntentKind = AuthIntent['kind'];

export type AuthIntentOf<Kind extends AuthIntentKind> = Extract<AuthIntent, { kind: Kind }>;

export interface AuthRequest {
  mode: AuthMode;
  intent?: AuthIntent;
  onSignedIn?: () => void;
}

let currentRequest: AuthRequest | null = null;
const listeners = new Set<() => void>();

function publish(request: AuthRequest | null): void {
  currentRequest = request;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const readRequest = () => currentRequest;
const readServerRequest = () => null;

export function openAuth({ mode = 'login', ...rest }: Partial<AuthRequest> = {}): void {
  track('auth_prompt', { intent: rest.intent?.kind ?? 'none' });
  publish({ mode, ...rest });
}

export function closeAuth(): void {
  forgetPendingIntent();
  publish(null);
}

export function useAuthRequest(): AuthRequest | null {
  return useSyncExternalStore(subscribe, readRequest, readServerRequest);
}

export function useSignedInAction(): (action: () => void, intent?: AuthIntent) => void {
  const { isAuthenticated } = useAuth();

  return useCallback(
    (action, intent) => {
      if (isAuthenticated) action();
      else openAuth({ intent, onSignedIn: action });
    },
    [isAuthenticated],
  );
}
