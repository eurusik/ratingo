'use client';

import type { ComponentProps, MouseEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { isPlainClick, nameArtOfLink, navigateForward, releaseSharedArt } from '@/shared/lib';

function opensElsewhere(link: HTMLAnchorElement): boolean {
  const target = link.target;
  return (target !== '' && target !== '_self') || link.hasAttribute('download');
}

function staysOnPage(link: HTMLAnchorElement): boolean {
  return link.pathname === window.location.pathname;
}

type ForwardLinkProps = Omit<ComponentProps<typeof Link>, 'href' | 'onClick'> & {
  href: string;
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void | Promise<void>;
  arrivingTitle?: string;
};

export function ForwardLink({
  href,
  arrivingTitle,
  onClick,
  replace,
  scroll,
  ...props
}: ForwardLinkProps) {
  const router = useRouter();

  const navigate = (event: MouseEvent<HTMLAnchorElement>) => {
    const tapEffect = onClick?.(event);
    if (event.defaultPrevented || !isPlainClick(event)) return;
    if (opensElsewhere(event.currentTarget)) return;
    event.preventDefault();
    const open = (options: { scroll?: boolean }) =>
      replace ? router.replace(href, options) : router.push(href, options);
    if (staysOnPage(event.currentTarget)) {
      open({ scroll: event.currentTarget.hash ? false : scroll });
      return;
    }
    const art = nameArtOfLink(event.currentTarget, arrivingTitle);
    void navigateForward(
      () => {
        releaseSharedArt(art);
        open({ scroll });
      },
      { keepScroll: scroll === false, tapEffect },
    );
  };

  return <Link href={href} replace={replace} scroll={scroll} onClick={navigate} {...props} />;
}
