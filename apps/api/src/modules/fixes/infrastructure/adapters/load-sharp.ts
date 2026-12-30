import type { default as Sharp } from 'sharp';

export type SharpLibrary = typeof Sharp;

export async function loadSharp(): Promise<SharpLibrary> {
  const library = (await import('sharp')) as unknown as SharpLibrary | { default: SharpLibrary };
  return 'default' in library ? library.default : library;
}
