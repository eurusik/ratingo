export const CATALOG_PRESENCE = {
  READY: 'ready',
  UNAVAILABLE: 'unavailable',
  ABSENT: 'absent',
} as const;

export type CatalogPresence = (typeof CATALOG_PRESENCE)[keyof typeof CATALOG_PRESENCE];
