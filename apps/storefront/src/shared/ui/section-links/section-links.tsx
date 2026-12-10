import type { ReactNode } from 'react';
import { ForwardLink } from '../forward-link/forward-link';

interface SectionLinkProps {
  href: string;
  children: ReactNode;
}

export function SectionAllLink({ href, label, children }: SectionLinkProps & { label: string }) {
  return (
    <ForwardLink
      href={href}
      aria-label={label}
      className="inline-flex min-h-tap items-center px-1 text-[15px] font-semibold text-accent no-underline md:hidden"
    >
      {children}
    </ForwardLink>
  );
}

export function SectionFooterLink({ href, children }: SectionLinkProps) {
  return (
    <ForwardLink
      href={href}
      className="flex min-h-12 items-center justify-center self-stretch rounded-full border border-separator px-5 text-[15px] font-semibold text-foreground no-underline md:self-start"
    >
      {children}
    </ForwardLink>
  );
}
