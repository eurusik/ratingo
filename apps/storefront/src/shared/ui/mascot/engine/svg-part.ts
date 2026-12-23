export function findParts(root: ParentNode, name: string): Element[] {
  return Array.from(root.querySelectorAll(`[data-part="${name}"]`));
}

export function findPart(root: ParentNode, name: string): Element {
  const part = root.querySelector(`[data-part="${name}"]`);
  if (!part) throw new Error(`Mascot art has no "${name}" part`);
  return part;
}

export function writeAttribute(element: Element, name: string, value: string): void {
  if (element.getAttribute(name) !== value) element.setAttribute(name, value);
}

export function writeNumber(element: Element, name: string, value: number): void {
  writeAttribute(element, name, value.toFixed(1));
}

export function setShown(element: Element, isShown: boolean): void {
  if (isShown) element.removeAttribute('display');
  else writeAttribute(element, 'display', 'none');
}
