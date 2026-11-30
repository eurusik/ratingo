import type { ReactNode } from 'react';
import { buttonVariants, Link } from '@heroui/react';
import { useTranslation } from '@/shared/i18n';

interface ExternalLinkProps {
  href: string;
  children: ReactNode;
  appearance?: 'link' | 'primary-button' | 'secondary-button';
}

const BUTTON_VARIANT = {
  'primary-button': 'primary',
  'secondary-button': 'secondary',
} as const;

export function ExternalLink({ href, children, appearance = 'link' }: ExternalLinkProps) {
  const { dict } = useTranslation();
  const opensInNewTab = <span className="sr-only"> ({dict.common.opensInNewTab})</span>;

  if (appearance === 'link') {
    return (
      <Link href={href} target="_blank" rel="noopener noreferrer" className="font-semibold">
        {children}
        {opensInNewTab}
        <Link.Icon />
      </Link>
    );
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={buttonVariants({
        variant: BUTTON_VARIANT[appearance],
        size: 'lg',
        fullWidth: true,
      })}
    >
      {children}
      {opensInNewTab}
      <span aria-hidden>↗</span>
    </a>
  );
}
