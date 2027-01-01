'use client';

import { isTextProblem, textKindOf, textNameOf, type WrittenField } from '@/entities/fix';
import type { TextFixField } from '@/shared/api';
import { interpolate, useTranslation, type Dictionary } from '@/shared/i18n';
import type { ConfirmCopy } from '@/shared/ui';
import type { FixInput, InputProblem } from '../model/use-fix-form';

export interface FormCopy<Field extends WrittenField = WrittenField> {
  labelOf: (field: Field) => string;
  valueOf: (field: Field, value: string | null) => string | null;
  problemOf: (problem: InputProblem) => string;
  leave: ConfirmCopy;
  clear: (cleared: readonly FixInput<Field>[]) => ConfirmCopy;
  conflict: {
    titleOf: (conflicts: readonly FixInput<Field>[]) => string;
    textOf: (conflicts: readonly FixInput<Field>[]) => string;
    mine: string;
    none: string;
    publishMine: string;
    keepSite: string;
    editMine: string;
    isSideBySide: boolean;
  };
}

export function fieldLabel(field: TextFixField, dict: Dictionary): string {
  return field === 'episode.overview'
    ? dict.fixText.fields.episodeOverview
    : dict.fixText.fields[textNameOf(field)];
}

function areTitles(inputs: readonly FixInput<TextFixField>[]): boolean {
  return inputs.every(({ field }) => textKindOf(field) === 'title');
}

export function useTextFormCopy(): FormCopy<TextFixField> {
  const { dict } = useTranslation();
  const { clear, conflict, problems, failed, leave } = dict.fixText;
  const { noText, mine, publishMine, keepSite, editMine } = conflict;

  return {
    labelOf: (field) => fieldLabel(field, dict),
    valueOf: (_, value) => value,
    problemOf: (problem) => (isTextProblem(problem) ? problems[problem] : failed),
    leave,
    clear: (cleared) => {
      const { keep, confirm } = clear;
      const [only, ...others] = cleared;
      if (!only || others.length > 0) {
        const title = areTitles(cleared) ? clear.bothTitles : clear.manyTitle;
        return { title, text: clear.manyText, keep, confirm };
      }
      return {
        title: clear.title[textNameOf(only.field)],
        text: only.sourceText
          ? interpolate(clear.toSource, { text: only.sourceText })
          : clear.toNothing[textKindOf(only.field)],
        keep,
        confirm,
      };
    },
    conflict: {
      titleOf: (conflicts) => {
        const [only, ...others] = conflicts;
        if (only && others.length === 0) return conflict.title[textNameOf(only.field)];
        return areTitles(conflicts) ? conflict.bothTitles : conflict.manyTitle;
      },
      textOf: () => conflict.text,
      mine,
      none: noText,
      publishMine,
      keepSite,
      editMine,
      isSideBySide: false,
    },
  };
}
