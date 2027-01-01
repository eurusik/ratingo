'use client';

import type { FixPlace, PublishedFix, SiteContext } from '@/entities/fix';
import { FixFormDialog, useFixForm } from '@/features/fix-text';
import type { MediaType } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';
import { factFieldsOf, findFactProblem } from '@/pages/media-details/model/fix-facts/fact-fields';
import { FactsInputs, FactsSkeleton } from './facts-inputs';
import { partlyWrittenDates } from './partly-written';
import { useFactsCopy } from './use-facts-copy';

export interface FixFactsDialogProps {
  place: FixPlace;
  type: MediaType;
  context: SiteContext;
  isOpen: boolean;
  onSheetSettledOpen?: () => void;
  onPublished: (published: PublishedFix[], isFirstEver: boolean) => void;
  onBack: () => void;
  onClose: () => void;
}

export function FixFactsDialog({
  place,
  type,
  context,
  onPublished,
  ...surface
}: FixFactsDialogProps) {
  const { title } = useTranslation().dict.fixFacts;
  const copy = useFactsCopy(type);
  const form = useFixForm({
    place,
    context,
    fields: factFieldsOf(type),
    findProblem: findFactProblem,
    onPublished,
  });

  return (
    <FixFormDialog
      form={form}
      copy={copy}
      title={title}
      inputs={<FactsInputs type={type} form={form} copy={copy} />}
      skeleton={<FactsSkeleton type={type} />}
      findProblemsInForm={partlyWrittenDates}
      {...surface}
    />
  );
}
