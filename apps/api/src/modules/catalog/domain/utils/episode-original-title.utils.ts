export function originalTitleLanguageOf(
  originalTitle: string | null,
  storedLanguage: string | null,
  showLanguage: string | null,
): string | null {
  if (originalTitle === null) return null;
  return storedLanguage ?? showLanguage;
}
