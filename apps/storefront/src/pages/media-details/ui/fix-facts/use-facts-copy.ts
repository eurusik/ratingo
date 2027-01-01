'use client';

import { detailLabel, detailNameOf, detailText, isTextProblem } from '@/entities/fix';
import type { FormCopy } from '@/features/fix-text';
import type { DetailFixField, MediaType } from '@/shared/api';
import { interpolate, useTranslation } from '@/shared/i18n';

export function useFactsCopy(type: MediaType): FormCopy<DetailFixField> {
  const { dict, locale } = useTranslation();
  const copy = dict.fixFacts;
  const { clear, conflict } = copy;

  const valueOf = (field: DetailFixField, value: string | null) =>
    value && detailText(field, value, copy, locale);

  return {
    labelOf: (field) => detailLabel(field, type, copy),
    valueOf,
    problemOf: (problem) => {
      if (problem === 'not_clearable' || !isTextProblem(problem)) return copy.problems[problem];
      return dict.fixText.problems[problem];
    },
    leave: copy.leave,
    clear: (cleared) => {
      const { keep, confirm } = clear;
      const [only, ...others] = cleared;
      if (!only || others.length > 0) {
        return { title: clear.manyTitle, text: clear.manyText, keep, confirm };
      }
      const value = valueOf(only.field, only.sourceText);
      return {
        title: clear.title[detailNameOf(only.field)],
        text: value ? interpolate(clear.toSource, { value }) : clear.toNothing,
        keep,
        confirm,
      };
    },
    conflict: {
      titleOf: ([only, ...others]) =>
        only && others.length === 0 ? conflict.title[detailNameOf(only.field)] : conflict.manyTitle,
      textOf: (conflicts) => (conflicts.length === 1 ? conflict.text : conflict.manyText),
      mine: conflict.mine,
      none: copy.none,
      publishMine: conflict.publishMine,
      keepSite: conflict.keepSite,
      editMine: conflict.editMine,
      isSideBySide: true,
    },
  };
}
