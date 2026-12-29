'use client';

import { useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import { completeFirstFix } from '@/entities/team-role';
import { moderationApi, type FixContext, type FixField, type FixableText } from '@/shared/api';
import { useModeratorRequest } from '@/shared/auth';
import { randomUuid } from '@/shared/lib';
import { textKindOf, trimmedText, type FixPlace } from './fix-target';
import { publishFix, type ValueProblem } from './publish-fix';
import { rememberPublishedTexts } from './published-texts';
import { fixContextKey, useRefreshTexts } from './refresh-texts';

export interface FixInput extends FixableText {
  value: string;
}

export interface PublishedFix {
  field: FixField;
  revisionId: string;
  seq: number;
  textBefore: string | null;
  textAfter: string | null;
}

interface TextChange {
  field: FixField;
  seen: string | null;
  value: string | null;
  sourceText: string | null;
}

type Drafts = Partial<Record<FixField, string>>;
type Problems = Partial<Record<FixField, ValueProblem>>;

function inputsOf(
  context: FixContext | undefined,
  fields: readonly FixField[],
  drafts: Drafts,
): FixInput[] {
  return fields.flatMap((field) => {
    const text = context?.texts.find((candidate) => candidate.field === field);
    return text ? [{ ...text, value: drafts[field] ?? text.text ?? '' }] : [];
  });
}

function changesIn(inputs: readonly FixInput[]): TextChange[] {
  return inputs
    .filter(({ value, text }) => trimmedText(value) !== trimmedText(text))
    .map(({ field, text, value, sourceText }) => ({
      field,
      seen: text,
      value: trimmedText(value),
      sourceText,
    }));
}

function problemsIn(inputs: readonly FixInput[]): Problems {
  return Object.fromEntries(
    inputs
      .filter(({ value, text, canClear }) => !trimmedText(value) && trimmedText(text) && !canClear)
      .map(({ field }) => [field, textKindOf(field) === 'title' ? 'empty' : 'not_clearable']),
  );
}

function clientKeyFor(
  payload: string,
  last: { payload: string; key: string } | undefined,
): { payload: string; key: string } {
  return last?.payload === payload ? last : { payload, key: randomUuid() };
}

interface FixFormOptions {
  place: FixPlace;
  fields: readonly FixField[];
  onPublished: (published: PublishedFix[], isFirstEver: boolean) => void;
}

export function useFixForm({ place, fields, onPublished }: FixFormOptions) {
  const { user, isAuthenticated, canModerate } = useAuth();
  const asModerator = useModeratorRequest();
  const [formId] = useState(randomUuid);
  const context = useQuery({
    queryKey: fixContextKey(formId),
    queryFn: ({ signal }) => asModerator(() => moderationApi.getFixContext(place, signal)),
    staleTime: Infinity,
  });
  const refreshTexts = useRefreshTexts();
  const lastRequest = useRef<{ payload: string; key: string }>(undefined);
  const [drafts, setDrafts] = useState<Drafts>({});
  const [problems, setProblems] = useState<Problems>({});
  const [conflicts, setConflicts] = useState<readonly FixField[]>([]);
  const [hasEpisodeMoved, setHasEpisodeMoved] = useState(false);
  const [isAskingToClear, setIsAskingToClear] = useState(false);

  const inputs = inputsOf(context.data, fields, drafts);
  const changes = changesIn(inputs);

  const finish = (sent: readonly TextChange[], published: PublishedFix[]) => {
    rememberPublishedTexts(
      place,
      sent.map(({ field, seen, value, sourceText }) => ({
        field,
        text: value ?? sourceText,
        replaced: [seen],
      })),
    );
    refreshTexts();
    onPublished(published, published.length > 0 && completeFirstFix(user?.id));
  };

  const readTextsAgain = async (): Promise<FixContext> => {
    const { data } = await context.refetch({ throwOnError: true });
    if (!data) throw new Error('The texts of the site came back empty');
    return data;
  };

  const publish = async (sent: readonly TextChange[]): Promise<void> => {
    const anchor = context.data?.anchor;
    const request = {
      mediaItemId: place.mediaItemId,
      ...(place.episode && anchor && { episode: { ...place.episode, anchor } }),
      changes: sent.map(({ field, seen, value }) => ({ field, seen, value })),
    };
    lastRequest.current = clientKeyFor(JSON.stringify(request), lastRequest.current);
    const { key: clientKey } = lastRequest.current;
    const outcome = await asModerator(() => publishFix({ clientKey, ...request }));

    if (outcome.kind === 'published') {
      const saved = outcome.saved.flatMap(({ field, revisionId, seq }) => {
        const change = sent.find((candidate) => candidate.field === field);
        if (!change) return [];
        const textAfter = change.value ?? change.sourceText;
        return [{ field, revisionId, seq, textBefore: change.seen, textAfter }];
      });
      return finish(sent, saved);
    }
    if (outcome.kind === 'invalid') {
      setConflicts([]);
      setProblems({ [outcome.field]: outcome.problem });
      return undefined;
    }

    const current = await readTextsAgain();
    if (outcome.kind === 'episodeMoved') {
      setConflicts([]);
      setHasEpisodeMoved(true);
      return undefined;
    }
    const pending = changesIn(inputsOf(current, fields, drafts)).filter(({ field }) =>
      sent.some((change) => change.field === field),
    );
    if (pending.length === 0) return finish(sent, []);
    const changedByOthers = pending.filter(({ field, seen }) =>
      sent.some((change) => change.field === field && change.seen !== seen),
    );
    if (changedByOthers.length === 0) throw new Error('The text changed back while publishing');
    setConflicts(changedByOthers.map(({ field }) => field));
    rememberPublishedTexts(
      place,
      changedByOthers.map(({ field, seen }) => ({
        field,
        text: seen,
        replaced: sent.filter((change) => change.field === field).map((change) => change.seen),
      })),
    );
    refreshTexts();
    return undefined;
  };

  const publishing = useMutation({ mutationFn: publish, networkMode: 'always' });

  const send = (sent: readonly TextChange[]) => {
    setHasEpisodeMoved(false);
    publishing.mutate(sent);
  };

  return {
    context,
    inputs,
    problems,
    conflicts: inputs.filter(({ field }) => conflicts.includes(field)),
    cleared: inputs.filter(({ value, text }) => !trimmedText(value) && trimmedText(text)),
    isAskingToClear,
    hasChanges: changes.length > 0,
    hasEpisodeMoved,
    hasLostAccess: isAuthenticated && !canModerate,
    isPublishing: publishing.isPending,
    hasFailed: publishing.isError,

    change: (field: FixField, value: string) => {
      setDrafts((current) => ({ ...current, [field]: value }));
      setProblems((current) => ({ ...current, [field]: undefined }));
      if (publishing.isError) publishing.reset();
    },
    submit: () => {
      if (publishing.isPending || changes.length === 0) return;
      const found = problemsIn(inputs);
      setProblems(found);
      if (Object.keys(found).length > 0) return;
      if (changes.some(({ value }) => value === null)) setIsAskingToClear(true);
      else send(changes);
    },
    confirmClear: () => {
      setIsAskingToClear(false);
      send(changes);
    },
    cancelClear: () => setIsAskingToClear(false),

    publishMine: () => send(changes),
    editMine: () => setConflicts([]),
    keepSiteText: (close: () => void) => {
      const rest = changes.filter(({ field }) => !conflicts.includes(field));
      setDrafts((current) => ({
        ...current,
        ...Object.fromEntries(conflicts.map((field) => [field, undefined])),
      }));
      setConflicts([]);
      if (rest.length > 0) send(rest);
      else close();
    },
  };
}

export type FixFormState = ReturnType<typeof useFixForm>;
