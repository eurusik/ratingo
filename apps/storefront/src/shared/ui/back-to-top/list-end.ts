export const LIST_END_PROPS = { 'data-list-end': '' } as const;

const LIST_END_SELECTOR = '[data-list-end]';

export function isListEndInView(): boolean {
  return [...document.querySelectorAll(LIST_END_SELECTOR)].some((element) => {
    const { top, bottom } = element.getBoundingClientRect();
    return top < window.innerHeight && bottom > 0;
  });
}
