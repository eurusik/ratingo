export interface TextChange<Field extends string> {
  previous: Readonly<Record<Field, string | null>>;
  next: Readonly<Record<Field, string | null>>;
}

export interface DivertedChange<Field extends string> {
  next: Record<Field, string | null>;
  sourceValues: Partial<Record<Field, string>>;
}

export function divertOverridden<Field extends string>(
  { previous, next }: TextChange<Field>,
  ours: Readonly<Partial<Record<Field, string>>>,
): DivertedChange<Field> {
  const diverted: DivertedChange<Field> = { next: { ...next }, sourceValues: {} };
  for (const field of Object.keys(ours) as Field[]) {
    const incoming = next[field];
    if (previous[field] !== ours[field] || incoming === previous[field]) continue;
    diverted.next[field] = previous[field];
    if (incoming !== null && incoming !== '') diverted.sourceValues[field] = incoming;
  }
  return diverted;
}
