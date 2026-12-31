'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@ratingo/web-core/lib';

const EMPTY_DOCUMENT = '<!doctype html><html><head></head><body></body></html>';

const STYLE_SOURCES = 'link[rel="stylesheet"], style';

function copyAttributes(from: Element, to: Element): void {
  for (const { name, value } of from.attributes) to.setAttribute(name, value);
}

function stylesheetArrival(link: HTMLLinkElement): Promise<void> {
  return new Promise((resolve) => {
    link.addEventListener('load', () => resolve(), { once: true });
    link.addEventListener('error', () => resolve(), { once: true });
  });
}

async function dressLikeThisPage(frameDocument: Document): Promise<void> {
  copyAttributes(document.documentElement, frameDocument.documentElement);
  frameDocument.documentElement.style.overflow = 'hidden';
  const arrivals: Promise<void>[] = [];
  for (const source of document.querySelectorAll(STYLE_SOURCES)) {
    const copy = frameDocument.importNode(source, true);
    if (copy instanceof HTMLLinkElement || copy.nodeName === 'LINK') {
      arrivals.push(stylesheetArrival(copy as HTMLLinkElement));
    }
    frameDocument.head.append(copy);
  }
  await Promise.all(arrivals);
}

function useWidth() {
  const [width, setWidth] = useState(0);
  const observer = useRef<ResizeObserver>(undefined);
  const ref = useCallback((element: HTMLElement | null) => {
    observer.current?.disconnect();
    if (!element) return;
    setWidth(element.clientWidth);
    observer.current = new ResizeObserver(() => setWidth(element.clientWidth));
    observer.current.observe(element);
  }, []);
  return [ref, width] as const;
}

interface PageFrameProps {
  title: string;
  pageWidth: number;
  pageHeight: number;
  className?: string;
  children: ReactNode;
}

export function PageFrame({ title, pageWidth, pageHeight, className, children }: PageFrameProps) {
  const [box, width] = useWidth();
  const [body, setBody] = useState<HTMLElement>();
  const [isDressed, setIsDressed] = useState(false);
  const isMounted = useRef(false);

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  const prepare = (frame: HTMLIFrameElement) => {
    const frameDocument = frame.contentDocument;
    if (!frameDocument || body === frameDocument.body) return;
    setBody(frameDocument.body);
    void dressLikeThisPage(frameDocument).then(() => {
      if (isMounted.current) setIsDressed(true);
    });
  };

  return (
    <div
      ref={box}
      className={cn('poster-outline relative overflow-hidden bg-default', className)}
      style={{ aspectRatio: `${pageWidth} / ${pageHeight}` }}
    >
      <iframe
        title={title}
        srcDoc={EMPTY_DOCUMENT}
        inert
        tabIndex={-1}
        onLoad={(event) => prepare(event.currentTarget)}
        className={cn(
          'absolute top-0 left-0 max-w-none origin-top-left border-0 transition-opacity duration-200 motion-reduce:transition-none',
          !isDressed && 'opacity-0',
        )}
        style={{
          width: pageWidth,
          height: pageHeight,
          transform: `scale(${width / pageWidth})`,
        }}
      />
      {body ? createPortal(children, body) : null}
    </div>
  );
}
