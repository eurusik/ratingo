import { TRACKING_HINT_COOKIE } from './tracking-hint';

export const UP_NEXT_EXPECTED_CLASS = 'up-next-expected';

const HINT_KEY = 'ratingo:up-next';
const NOTHING_UP_NEXT = '0';
const SOMETHING_UP_NEXT = '1';

export function rememberUpNext(hasShows: boolean): void {
  try {
    localStorage.setItem(HINT_KEY, hasShows ? SOMETHING_UP_NEXT : NOTHING_UP_NEXT);
  } catch (error) {
    console.warn('Could not remember the up-next hint', { error });
  }
}

export function forgetUpNext(): void {
  try {
    localStorage.removeItem(HINT_KEY);
  } catch (error) {
    console.warn('Could not forget the up-next hint', { error });
  }
}

export const upNextHintScript = `(function(){try{var signedIn=document.cookie.split('; ').some(function(part){return part.indexOf(${JSON.stringify(`${TRACKING_HINT_COOKIE}=`)})===0});if(signedIn&&localStorage.getItem(${JSON.stringify(HINT_KEY)})!==${JSON.stringify(NOTHING_UP_NEXT)})document.documentElement.classList.add(${JSON.stringify(UP_NEXT_EXPECTED_CLASS)})}catch(error){}})();`;
