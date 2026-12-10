import { getRequestLocale } from '@/app/entrypoint';
import { PersonSkeleton } from '@/pages/person';
import { getDictionary } from '@/shared/i18n';

export default async function PersonLoading() {
  const dict = getDictionary(await getRequestLocale());
  return <PersonSkeleton label={dict.common.loading} />;
}
