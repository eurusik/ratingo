import { cn } from '@ratingo/web-core/lib';
import { SWITCH_LIST } from '../setting-switch/setting-switch';

export const CARD_LIST = cn(SWITCH_LIST, 'md:rounded-3xl md:px-6');

export const PHONE_CARD_LIST = cn(CARD_LIST, 'md:rounded-none md:bg-transparent md:px-0');
