import type { ReactNode } from 'react';

interface ForeignTextProps {
  as?: 'p' | 'span';
  lang: string;
  className?: string;
  children: ReactNode;
}

export function ForeignText({ as: Tag = 'span', lang, className, children }: ForeignTextProps) {
  return (
    <Tag lang={lang} translate="no" className={className}>
      {children}
    </Tag>
  );
}
