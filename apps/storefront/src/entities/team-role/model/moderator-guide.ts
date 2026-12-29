'use client';

import { useSyncExternalStore } from 'react';
import { useAuth } from '@ratingo/web-core/auth';

const STORAGE_KEY = 'ratingo:moderator-guide:v1';

const GUIDE_STEPS = ['start', 'hint', 'firstFix'] as const;

export type GuideStep = (typeof GUIDE_STEPS)[number];

interface Guide {
  userId: string;
  steps: readonly GuideStep[];
}

let guide: Guide | null = null;
let hasRead = false;
const listeners = new Set<() => void>();

const isGuideStep = (value: unknown): value is GuideStep =>
  GUIDE_STEPS.some((step) => step === value);

function parseGuide(stored: string | null): Guide | null {
  if (stored === null) return null;
  const value: unknown = JSON.parse(stored);
  if (typeof value !== 'object' || value === null) return null;
  if (!('userId' in value) || typeof value.userId !== 'string') return null;
  if (!('steps' in value) || !Array.isArray(value.steps)) return null;
  return { userId: value.userId, steps: value.steps.filter(isGuideStep) };
}

function readStorage(): Guide | null {
  try {
    return parseGuide(window.localStorage.getItem(STORAGE_KEY));
  } catch (error) {
    console.warn('Could not read the moderator guide, hiding it', { error });
    return null;
  }
}

function writeStorage(next: Guide): void {
  try {
    if (next.steps.length > 0) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch (error) {
    console.warn('Could not save the moderator guide, keeping it until reload', { error });
  }
}

function readGuide(): Guide | null {
  if (!hasRead) {
    guide = readStorage();
    hasRead = true;
  }
  return guide;
}

function setGuide(next: Guide): void {
  guide = next;
  hasRead = true;
  writeStorage(next);
  listeners.forEach((listener) => listener());
}

function readAgain(event: StorageEvent): void {
  if (event.key !== null && event.key !== STORAGE_KEY) return;
  guide = readStorage();
  hasRead = true;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  window.addEventListener('storage', readAgain);
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const readNothingOnServer = () => null;

export function beginModeratorGuide(userId: string): void {
  setGuide({ userId, steps: GUIDE_STEPS });
}

export function repeatModeratorGuide(userId: string): void {
  const current = readGuide();
  const left = current?.userId === userId ? current.steps : [];
  setGuide({
    userId,
    steps: GUIDE_STEPS.filter((step) => step !== 'firstFix' || left.includes(step)),
  });
}

export function finishGuideStep(step: GuideStep): void {
  const current = readGuide();
  if (!current?.steps.includes(step)) return;
  setGuide({ ...current, steps: current.steps.filter((candidate) => candidate !== step) });
}

export function completeFirstFix(userId: string | undefined): boolean {
  const current = readGuide();
  if (!current || current.userId !== userId || !current.steps.includes('firstFix')) return false;
  setGuide({ ...current, steps: [] });
  return true;
}

export function useGuideStep(step: GuideStep): boolean {
  const { user, isLoading } = useAuth();
  const current = useSyncExternalStore(subscribe, readGuide, readNothingOnServer);
  if (!current?.steps.includes(step)) return false;
  return isLoading || current.userId === user?.id;
}
