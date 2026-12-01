import { useTranslation } from '@/shared/i18n';
import type { ImportSource } from '@/pages/settings/model/import/import-sources';

export function useSkippedTemplate(source: ImportSource, fallback: string): string {
  const { dict } = useTranslation();
  const guide = dict.settings.import.sources[source];
  return 'skipped' in guide ? guide.skipped : fallback;
}

export function useEmptyFileText(source: ImportSource, fallback: string): string {
  const { dict } = useTranslation();
  const guide = dict.settings.import.sources[source];
  return 'empty' in guide ? guide.empty : fallback;
}
