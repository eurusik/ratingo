import { getRequestLocale } from '@/app/entrypoint';
import { CreditsPageSkeleton } from '@/pages/media-credits';
import { getDictionary } from '@/shared/i18n';

export default async function CreditsLoading() {
  const dict = getDictionary(await getRequestLocale());
  return <CreditsPageSkeleton label={dict.common.loading} />;
}
