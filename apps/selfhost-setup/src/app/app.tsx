import { useEffect, useState } from 'react';
import { Button, I18nProvider as AriaI18nProvider } from '@heroui/react';
import { SetupPage } from '@/pages/setup';
import {
  getDictionary,
  I18nProvider,
  interpolate,
  LOCALE_NAMES,
  otherLocale,
  readStoredLocale,
  storeLocale,
  type Locale,
} from '@/shared/i18n';

const ARIA_LOCALES: Record<Locale, string> = { uk: 'uk-UA', en: 'en-US' };

export function App() {
  const [locale, setLocale] = useState<Locale>(() => readStoredLocale());
  const dictionary = getDictionary(locale);
  const next = otherLocale(locale);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const switchLocale = () => {
    storeLocale(next);
    setLocale(next);
  };

  return (
    <AriaI18nProvider locale={ARIA_LOCALES[locale]}>
      <I18nProvider locale={locale} dictionary={dictionary}>
        <SetupPage
          languageSwitch={
            <Button
              variant="ghost"
              lang={next}
              className="min-h-tap min-w-tap"
              aria-label={interpolate(dictionary.common.switchLanguage, {
                language: LOCALE_NAMES[next],
              })}
              onPress={switchLocale}
            >
              {LOCALE_NAMES[next]}
            </Button>
          }
        />
      </I18nProvider>
    </AriaI18nProvider>
  );
}
