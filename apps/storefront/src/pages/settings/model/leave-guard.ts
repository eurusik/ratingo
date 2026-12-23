'use client';

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type MouseEvent,
  type RefObject,
} from 'react';
import { useRouter } from 'next/navigation';
import { isPlainClick, navigateBack } from '@/shared/lib';

interface LeaveTarget {
  href: string;
  isWayBack: boolean;
}

export type LeaveGuard = (event: MouseEvent<HTMLAnchorElement>, target: LeaveTarget) => void;

type LinkClickHandler = (event: MouseEvent<HTMLAnchorElement>) => void;

export const LeaveGuardContext = createContext<RefObject<LeaveGuard | null> | null>(null);

function useLeaveGuard(guard: LeaveGuard | null): void {
  const guardRef = useContext(LeaveGuardContext);

  useEffect(() => {
    if (!guardRef) return;
    guardRef.current = guard;
    return () => {
      guardRef.current = null;
    };
  }, [guardRef, guard]);
}

export function useGuardedLink(): (target: LeaveTarget) => LinkClickHandler {
  const guardRef = useContext(LeaveGuardContext);
  return (target) => (event) => guardRef?.current?.(event, target);
}

export function useLeaveWarning(isActive: boolean): void {
  useEffect(() => {
    if (!isActive) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isActive]);
}

export interface LeaveConfirmation {
  isAsking: boolean;
  stay: () => void;
  leave: () => void;
}

export function useLeaveConfirmation(isActive: boolean, onLeave?: () => void): LeaveConfirmation {
  const router = useRouter();
  const [target, setTarget] = useState<LeaveTarget | null>(null);

  useLeaveGuard(
    isActive
      ? (event, next) => {
          if (!isPlainClick(event)) return;
          event.preventDefault();
          setTarget(next);
        }
      : null,
  );

  const leave = () => {
    onLeave?.();
    setTarget(null);
    if (!target) return;
    if (target.isWayBack) {
      void navigateBack(router, target.href, { returnsOnlyToFallback: true });
    } else {
      router.push(target.href);
    }
  };

  return { isAsking: target !== null, stay: () => setTarget(null), leave };
}
