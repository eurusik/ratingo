import { getRequestLocale } from '@/app/entrypoint';
import { HomePageSkeleton } from '@/pages/home';
import { getDictionary } from '@/shared/i18n';

export default async function HomeLoading() {
  const dict = getDictionary(await getRequestLocale());
  return <HomePageSkeleton label={dict.common.loading} />;
}
