import type { ReactNode } from 'react';
import { cn } from '@ratingo/web-core/lib';
import { ForwardLink } from '../forward-link/forward-link';

export const FOOTER_ACTION =
  'flex min-h-12 items-center justify-center self-stretch rounded-full border border-separator px-5 text-[15px] font-semibold text-foreground transition-colors hover:bg-default active:bg-default md:self-start';

interface SectionFooterLinkProps {
  href: string;
  className?: string;
  children: ReactNode;
}

export function SectionFooterLink({ href, className, children }: SectionFooterLinkProps) {
  return (
    <ForwardLink href={href} className={cn(FOOTER_ACTION, 'no-underline', className)}>
      {children}
    </ForwardLink>
  );
}
