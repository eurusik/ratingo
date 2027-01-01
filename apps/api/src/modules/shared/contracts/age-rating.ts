export const AGE_RATINGS = ['0+', '6+', '12+', '16+', '18+'] as const;
export type AgeRating = (typeof AGE_RATINGS)[number];
