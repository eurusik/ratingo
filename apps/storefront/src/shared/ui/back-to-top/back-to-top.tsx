'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@heroui/react';
import { ArrowUp } from 'lucide-react';
import { useTranslation } from '@/shared/i18n';
import { HIDDEN_AT_TOP, nextBackToTopState, type BackToTopState } from './back-to-top-visibility';
import { isListEndInView } from './list-end';
import { scrollToTop } from './scroll-to-top';

const VISIBLE_TOAST_SELECTOR = '[data-slot="toast"]:not([data-exiting="true"])';

function isToastShown(): boolean {
  return document.querySelector(VISIBLE_TOAST_SELECTOR) !== null;
}

function BackToTopLabel() {
  const { dict } = useTranslation();
  return (
    <>
      <ArrowUp aria-hidden className="size-4" />
      {dict.common.backToTop}
    </>
  );
}

export function BackToTop() {
  const [isVisible, setIsVisible] = useState(false);
  const stateRef = useRef<BackToTopState>(HIDDEN_AT_TOP);

  useEffect(() => {
    const update = () => {
      stateRef.current = nextBackToTopState(stateRef.current, {
        y: window.scrollY,
        viewportHeight: window.innerHeight,
        isListEndInView: isListEndInView(),
        isToastShown: isToastShown(),
      });
      setIsVisible(stateRef.current.isVisible);
    };
    const toasts = new MutationObserver(update);
    toasts.observe(document.body, { childList: true });
    window.addEventListener('scroll', update, { passive: true });
    return () => {
      toasts.disconnect();
      window.removeEventListener('scroll', update);
    };
  }, []);

  if (!isVisible) return null;

  return (
    <Button
      variant="secondary"
      onPress={() => scrollToTop()}
      className="fixed bottom-[calc(var(--tab-bar-height)+var(--safe-bottom)+1.5rem)] left-1/2 z-30 -translate-x-1/2 gap-1.5 rounded-full shadow-overlay md:bottom-8"
    >
      <BackToTopLabel />
    </Button>
  );
}

export function BackToTopInline() {
  return (
    <Button
      variant="ghost"
      onPress={() => scrollToTop()}
      className="min-h-tap gap-1.5 rounded-full px-4 text-accent-soft-foreground"
    >
      <BackToTopLabel />
    </Button>
  );
}
