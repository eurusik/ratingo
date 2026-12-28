import { Check, Eye, Play, Plus, Repeat, type LucideIcon } from 'lucide-react';
import type { MediaSummary } from '@/entities/media';
import type { MediaType } from '@/shared/api';
import { interpolate, type Dictionary } from '@/shared/i18n';
import type { HomeBlock } from '@/shared/lib';
import type { SaveButtonLook } from '../model/save-toggle';

export type SaveButtonTone = 'surface' | 'overlay';

export interface SaveButtonProps {
  media: Pick<MediaSummary, 'mediaItemId' | 'title' | 'type' | 'slug'>;
  tone?: SaveButtonTone;
  origin?: HomeBlock;
}

const TONE_CLASSES: Record<SaveButtonTone, string> = {
  surface: '',
  overlay: 'poster-glass hover:bg-default',
};

const ROUND_TOUCH_TARGET = 'size-11 shrink-0 touch-manipulation rounded-full';
const NO_TOUCH_CALLOUT = 'select-none [-webkit-touch-callout:none]';
const SAVED_COLORS =
  'data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground data-[selected=true]:hover:bg-accent-hover';

export function saveButtonClass(tone: SaveButtonTone): string {
  return `${ROUND_TOUCH_TARGET} ${NO_TOUCH_CALLOUT} ${SAVED_COLORS} ${TONE_CLASSES[tone]}`;
}

const LOOK_ICONS: Record<SaveButtonLook, LucideIcon> = {
  unsaved: Plus,
  saved: Check,
  watching: Play,
  watched: Eye,
  again: Repeat,
};

export function saveButtonLabel(dict: Dictionary, title: string, look: SaveButtonLook): string {
  const { save, watching, watched, again } = dict.saveToLibrary;
  const labels: Record<SaveButtonLook, string> = {
    unsaved: save,
    saved: save,
    watching,
    watched,
    again,
  };
  return interpolate(labels[look], { title });
}

const WATCHED_LOOKS: ReadonlySet<SaveButtonLook> = new Set(['watched', 'again']);

export function watchAgainLabel(
  dict: Dictionary,
  type: MediaType,
  look: SaveButtonLook,
): string | undefined {
  if (!WATCHED_LOOKS.has(look)) return undefined;
  return type === 'movie' ? dict.saveToLibrary.watchedAgain : dict.saveToLibrary.startOver;
}

export function saveMenuLabel(
  dict: Dictionary,
  look: SaveButtonLook,
  saved: boolean,
): string | undefined {
  if (saved) return dict.saveToLibrary.menu.unsave;
  if (look === 'watching') return undefined;
  return look === 'watched' ? dict.saveToLibrary.wantToRewatch : dict.saveToLibrary.wantToWatch;
}

export function SaveIcon({ look }: { look: SaveButtonLook }) {
  const Icon = LOOK_ICONS[look];
  return <Icon aria-hidden className="size-5" />;
}
