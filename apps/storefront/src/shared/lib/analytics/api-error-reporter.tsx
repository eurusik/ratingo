'use client';

import { useEffect } from 'react';
import { CancelledError, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { ApiError } from '@ratingo/web-core/api';
import { track } from './track';

const AREA_SEGMENTS = 2;
const UNKNOWN_AREA = 'unknown';
const UNAUTHORIZED = 401;

function areaOf(key: QueryKey | undefined): string {
  const segments = (key ?? [])
    .slice(0, AREA_SEGMENTS)
    .filter((segment): segment is string | number => {
      return typeof segment === 'string' || typeof segment === 'number';
    });
  return segments.length > 0 ? segments.join('.') : UNKNOWN_AREA;
}

function isAborted(error: unknown): boolean {
  return error instanceof CancelledError || (error instanceof Error && error.name === 'AbortError');
}

const TIMEOUT_CODE = 'TIMEOUT';
const NETWORK_CODE = 'NETWORK';

const FETCH_FAILURE_MESSAGES = [
  'Failed to fetch',
  'NetworkError when attempting to fetch resource.',
  'Load failed',
];

const reported = new WeakSet<object>();

function isFetchFailure(error: unknown): boolean {
  return error instanceof TypeError && FETCH_FAILURE_MESSAGES.includes(error.message);
}

function statusOf(error: unknown): number | undefined {
  if (error instanceof ApiError) return error.statusCode;
  if (error instanceof Error && error.name === 'HTTPError') {
    const { response } = error as Error & { response?: { status?: unknown } };
    return typeof response?.status === 'number' ? response.status : undefined;
  }
  return undefined;
}

function codeOf(error: unknown): string | undefined {
  if (error instanceof ApiError) return error.code;
  if (error instanceof Error && error.name === 'TimeoutError') return TIMEOUT_CODE;
  if (isFetchFailure(error)) return NETWORK_CODE;
  return undefined;
}

function isReported(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  if (reported.has(error)) return true;
  reported.add(error);
  return false;
}

function report(kind: 'mutation' | 'query', key: QueryKey | undefined, error: unknown): void {
  if (isAborted(error)) return;
  const status = statusOf(error);
  if (status === UNAUTHORIZED) return;
  if (isReported(error)) return;
  track('app_error', {
    kind,
    area: areaOf(key),
    status,
    code: codeOf(error),
  });
}

export function ApiErrorReporter() {
  const queryClient = useQueryClient();

  useEffect(() => {
    const unsubscribeMutations = queryClient.getMutationCache().subscribe((event) => {
      if (event.type !== 'updated' || event.action.type !== 'error') return;
      report(
        'mutation',
        event.mutation.options.mutationKey as QueryKey | undefined,
        event.action.error,
      );
    });
    const unsubscribeQueries = queryClient.getQueryCache().subscribe((event) => {
      if (event.type !== 'updated' || event.action.type !== 'error') return;
      report('query', event.query.queryKey as QueryKey, event.action.error);
    });
    return () => {
      unsubscribeMutations();
      unsubscribeQueries();
    };
  }, [queryClient]);

  return null;
}
