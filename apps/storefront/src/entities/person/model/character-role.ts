export interface CharacterRole {
  role: string;
  moreCount: number;
}

const ROLE_SEPARATOR = /\s+\/\s+/;
const ROLE_NOTE = /\s*\([^)]*(?:\)|$)/g;

function cleanRole(role: string): string {
  return role.replace(ROLE_NOTE, '').replace(/\s+/g, ' ').trim();
}

export function characterRoles(character: string | null | undefined): string[] {
  return [...new Set((character ?? '').split(ROLE_SEPARATOR).map(cleanRole))].filter(Boolean);
}

export function characterRole(character: string | null | undefined): CharacterRole | undefined {
  const roles = characterRoles(character);
  const [role] = roles;
  return role ? { role, moreCount: roles.length - 1 } : undefined;
}
