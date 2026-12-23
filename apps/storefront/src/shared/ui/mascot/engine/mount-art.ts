const SVG_TYPE = 'image/svg+xml';
const REFERENCE_ATTRIBUTE = 'clip-path';
const LOCAL_REFERENCE = 'url(#';

let mountCount = 0;

function scopeIds(art: Element, scope: string): void {
  for (const element of art.querySelectorAll('[id]')) element.id = `${scope}${element.id}`;
  for (const element of art.querySelectorAll(`[${REFERENCE_ATTRIBUTE}]`)) {
    const reference = element.getAttribute(REFERENCE_ATTRIBUTE) ?? '';
    const scoped = reference.replace(LOCAL_REFERENCE, `${LOCAL_REFERENCE}${scope}`);
    element.setAttribute(REFERENCE_ATTRIBUTE, scoped);
  }
}

export function createArt(markup: string): SVGSVGElement {
  const { documentElement } = new DOMParser().parseFromString(markup, SVG_TYPE);
  const art = document.importNode(documentElement, true);
  if (!(art instanceof SVGSVGElement)) throw new Error('Mascot art is not an SVG document');
  mountCount += 1;
  scopeIds(art, `mascot-${mountCount}-`);
  art.style.display = 'block';
  art.style.width = '100%';
  art.style.overflow = 'visible';
  art.style.transformOrigin = '50% 100%';
  return art;
}
