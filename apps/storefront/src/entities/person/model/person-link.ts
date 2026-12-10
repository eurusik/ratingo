export type PersonLinkRel = 'nofollow';

export function personLinkRel(isStub: boolean): PersonLinkRel | undefined {
  return isStub ? 'nofollow' : undefined;
}
