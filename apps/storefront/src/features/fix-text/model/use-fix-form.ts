'use client';

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import {
  fixableValueIn,
  isDetailField,
  isValueProblem,
  publishFix,
  rememberPublishedValues,
  textKindOf,
  trimmedText,
  useClientKey,
  useRefreshSite,
  type FixPlace,
  type FixableValue,
  type PublishedFix,
  type SiteContext,
  type ValueProblem,
  type WrittenField,
} from '@/entities/fix';
import { completeFirstFix } from '@/entities/team-role';
import type { FixContext, FixField } from '@/shared/api';
import { useModeratorRequest } from '@/shared/auth';

export interface FixInput<Field extends WrittenField = WrittenField> extends FixableValue<Field> {
  value: string;
}

interface TextChange {
  field: WrittenField;
  seen: string | null;
  value: string | null;
  sourceText: string | null;
}

type Drafts = Partial<Record<FixField, string>>;
type Problems = Partial<Record<FixField, InputProblem>>;

export type InputProblem = ValueProblem | 'incomplete' | 'bad_year';
export type FindProblem = (input: FixInput) => InputProblem | null;

function inputsOf<Field extends WrittenField>(
  context: FixContext | undefined,
  fields: readonly Field[],
  drafts: Drafts,
): FixInput<Field>[] {
  return fields.flatMap((field) => {
    const shown = fixableValueIn(context, field);
    return shown ? [{ ...shown, value: drafts[field] ?? shown.text ?? '' }] : [];
  });
}

function isChanged({ value, text }: FixInput): boolean {
  return trimmedText(value) !== trimmedText(text);
}

function isCleared({ value, text }: FixInput): boolean {
  return !trimmedText(value) && trimmedText(text) !== null;
}

function valueToPublish({ field, value, sourceText }: FixInput): string | null {
  const isBackToSource = isDetailField(field) && trimmedText(value) === trimmedText(sourceText);
  return isBackToSource ? null : trimmedText(value);
}

function changesIn(inputs: readonly FixInput[]): TextChange[] {
  return inputs.filter(isChanged).map((input) => ({
    field: input.field,
    seen: input.text,
    value: valueToPublish(input),
    sourceText: input.sourceText,
  }));
}

function findClearProblem(input: FixInput): InputProblem | null {
  if (!isCleared(input) || input.canClear) return null;
  return !isDetailField(input.field) && textKindOf(input.field) === 'title'
    ? 'empty'
    : 'not_clearable';
}

const noProblem: FindProblem = () => null;

function problemsIn(inputs: readonly FixInput[], findProblem: FindProblem): Problems {
  return Object.fromEntries(
    inputs.filter(isChanged).flatMap((input) => {
      const problem = findClearProblem(input) ?? findProblem(input);
      return problem ? [[input.field, problem]] : [];
    }),
  );
}

interface FixFormOptions<Field extends WrittenField> {
  place: FixPlace;
  context: SiteContext;
  fields: readonly Field[];
  findProblem?: FindProblem;
  onPublished: (published: PublishedFix[], isFirstEver: boolean) => void;
}

export function useFixForm<Field extends WrittenField>({
  place,
  context,
  fields,
  findProblem = noProblem,
  onPublished,
}: FixFormOptions<Field>) {
  const { user, isAuthenticated, canModerate } = useAuth();
  const asModerator = useModeratorRequest();
  const refreshSite = useRefreshSite();
  const clientKeyFor = useClientKey();
  const [drafts, setDrafts] = useState<Drafts>({});
  const [problems, setProblems] = useState<Problems>({});
  const [conflicts, setConflicts] = useState<readonly FixField[]>([]);
  const [hasEpisodeMoved, setHasEpisodeMoved] = useState(false);
  const [isAskingToClear, setIsAskingToClear] = useState(false);

  const inputs = inputsOf(context.data, fields, drafts);
  const changes = changesIn(inputs);
  const cleared = inputs.filter(isCleared);

  const finish = (sent: readonly TextChange[], published: PublishedFix[]) => {
    rememberPublishedValues(
      place,
      sent.map(({ field, seen, value, sourceText }) => ({
        field,
        value: value ?? sourceText,
        replaced: [seen],
      })),
    );
    refreshSite();
    onPublished(published, published.length > 0 && completeFirstFix(user?.id));
  };

  const publish = async (sent: readonly TextChange[]): Promise<void> => {
    const anchor = context.data?.anchor;
    const request = {
      mediaItemId: place.mediaItemId,
      ...(place.episode && anchor && { episode: { ...place.episode, anchor } }),
      changes: sent.map(({ field, seen, value }) => ({ field, seen, value })),
    };
    const clientKey = clientKeyFor(request);
    const outcome = await asModerator(() => publishFix({ clientKey, ...request }));

    if (outcome.kind === 'published') {
      const saved = outcome.saved.flatMap(({ field, revisionId, seq }) => {
        const change = sent.find((candidate) => candidate.field === field);
        if (!change) return [];
        const valueAfter = change.value ?? change.sourceText;
        return [{ field, revisionId, seq, valueBefore: change.seen, valueAfter }];
      });
      return finish(sent, saved);
    }
    if (outcome.kind === 'invalid') {
      if (!isValueProblem(outcome.problem)) throw new Error('A picture problem came for a text');
      setConflicts([]);
      setProblems({ [outcome.field]: outcome.problem });
      return undefined;
    }

    const current = await context.readAgain();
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
    rememberPublishedValues(
      place,
      changedByOthers.map(({ field, seen }) => ({
        field,
        value: seen,
        replaced: sent.filter((change) => change.field === field).map((change) => change.seen),
      })),
    );
    refreshSite();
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
    cleared,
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
    check: (field: FixField, known?: InputProblem) => {
      const problem = known ?? problemsIn(inputs, findProblem)[field];
      setProblems((current) => ({ ...current, [field]: problem }));
    },
    submit: (known: Problems = {}) => {
      if (publishing.isPending || changes.length === 0) return;
      const found = { ...problemsIn(inputs, findProblem), ...known };
      setProblems(found);
      if (Object.keys(found).length > 0) return;
      if (cleared.length > 0) setIsAskingToClear(true);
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

export type FixFormState<Field extends WrittenField = WrittenField> = ReturnType<
  typeof useFixForm<Field>
>;
