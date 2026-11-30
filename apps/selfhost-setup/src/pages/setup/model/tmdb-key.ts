const ACCESS_TOKEN_PREFIX = 'eyJ';
const LONGEST_API_KEY = 64;

export function looksLikeAccessToken(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.startsWith(ACCESS_TOKEN_PREFIX) || trimmed.length > LONGEST_API_KEY;
}
