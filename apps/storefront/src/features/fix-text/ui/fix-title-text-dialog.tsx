'use client';

import { useState } from 'react';
import type { FixPlace, PublishedFix, SiteContext } from '@/entities/fix';
import { useTranslation } from '@/shared/i18n';
import { fieldsEditedWith, type TitleText } from '../model/title-texts';
import { useFixForm } from '../model/use-fix-form';
import { fieldLabel } from './fix-fields';
import { FixFormDialog } from './fix-form-dialog';

export interface FixTitleTextDialogProps {
  place: FixPlace;
  text: TitleText;
  context: SiteContext;
  isOpen: boolean;
  onSheetSettledOpen?: () => void;
  onPublished: (published: PublishedFix[], isFirstEver: boolean) => void;
  onBack: () => void;
  onClose: () => void;
}

export function FixTitleTextDialog({
  place,
  text,
  context,
  onPublished,
  ...surface
}: FixTitleTextDialogProps) {
  const { dict, locale } = useTranslation();
  const [fields] = useState(() => fieldsEditedWith(text, context.data, locale));
  const form = useFixForm({ place, context, fields, onPublished });

  return <FixFormDialog form={form} fields={fields} title={fieldLabel(text, dict)} {...surface} />;
}
