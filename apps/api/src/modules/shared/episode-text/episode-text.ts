export const UKRAINIAN_LETTERS = 'А-ЩЬЮЯа-щьюяІіЇїЄєҐґ';
export const RUSSIAN_ONLY_LETTERS = 'ЁёЪъЫыЭэ';
export const PLACEHOLDER_EPISODE_TITLE_PATTERN =
  '^\\s*([Сс]ерія|[Сс]ерия|[Ее]пізод)\\s*[0-9]+\\s*$';
export const SOURCE_PLACEHOLDER_EPISODE_TITLE_PATTERN =
  '^\\s*(ep(isode)?\\.?(\\s*#?\\s*[0-9]+(\\.[0-9]+)?)?|tba|tbd|to be announced)\\s*$';

const UKRAINIAN_LETTER = new RegExp(`[${UKRAINIAN_LETTERS}]`);
const NON_UKRAINIAN_LETTER = new RegExp(`[^${UKRAINIAN_LETTERS}]`, 'g');
const RUSSIAN_ONLY_LETTER = new RegExp(`[${RUSSIAN_ONLY_LETTERS}]`);
const NON_LETTER = /[^\p{L}]/gu;
const PLACEHOLDER_EPISODE_TITLE = new RegExp(PLACEHOLDER_EPISODE_TITLE_PATTERN);
const SOURCE_PLACEHOLDER_EPISODE_TITLE = new RegExp(SOURCE_PLACEHOLDER_EPISODE_TITLE_PATTERN, 'i');

function isMostlyUkrainian(text: string): boolean {
  if (RUSSIAN_ONLY_LETTER.test(text)) return false;
  const ukrainian = text.replace(NON_UKRAINIAN_LETTER, '').length;
  return ukrainian > 0 && ukrainian * 2 >= text.replace(NON_LETTER, '').length;
}

function hasUkrainianWords(text: string): boolean {
  return !RUSSIAN_ONLY_LETTER.test(text) && UKRAINIAN_LETTER.test(text);
}

export function pickUkrainianText(text: string | null | undefined): string | null {
  const trimmed = text?.trim();
  return trimmed && isMostlyUkrainian(trimmed) ? trimmed : null;
}

export function pickUkrainianEpisodeTitle(title: string | null | undefined): string | null {
  const trimmed = title?.trim();
  return trimmed && hasUkrainianWords(trimmed) && !PLACEHOLDER_EPISODE_TITLE.test(trimmed)
    ? trimmed
    : null;
}

export function pickSourceEpisodeTitle(title: string | null | undefined): string | null {
  const trimmed = title?.trim();
  return trimmed &&
    !SOURCE_PLACEHOLDER_EPISODE_TITLE.test(trimmed) &&
    !PLACEHOLDER_EPISODE_TITLE.test(trimmed)
    ? trimmed
    : null;
}
