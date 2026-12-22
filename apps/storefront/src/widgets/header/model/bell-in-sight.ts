const OPEN_DIALOG_SELECTOR = '[role="dialog"], [role="alertdialog"]:not(.toast)';
const NAV_TRANSITION_ATTRIBUTE = 'data-nav-transition';
const MOSTLY_VISIBLE = 0.9;

function isScreenCalm(): boolean {
  return (
    document.visibilityState === 'visible' &&
    !document.documentElement.hasAttribute(NAV_TRANSITION_ATTRIBUTE) &&
    document.querySelector(OPEN_DIALOG_SELECTOR) === null
  );
}

export function onceInSight(bell: Element, onSeen: () => void): () => void {
  let isOnScreen = false;

  const check = () => {
    if (!isOnScreen || !isScreenCalm()) return;
    stop();
    onSeen();
  };
  const position = new IntersectionObserver(
    (entries) => {
      isOnScreen = (entries.at(-1)?.intersectionRatio ?? 0) >= MOSTLY_VISIBLE;
      check();
    },
    { threshold: MOSTLY_VISIBLE },
  );
  const dialogs = new MutationObserver(check);
  const transition = new MutationObserver(check);
  const stop = () => {
    position.disconnect();
    dialogs.disconnect();
    transition.disconnect();
    document.removeEventListener('visibilitychange', check);
  };

  position.observe(bell);
  dialogs.observe(document.body, { childList: true, subtree: true });
  transition.observe(document.documentElement, { attributeFilter: [NAV_TRANSITION_ATTRIBUTE] });
  document.addEventListener('visibilitychange', check);
  return stop;
}
