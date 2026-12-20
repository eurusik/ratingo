import { ROW_STILL_HEIGHT_PX } from '@/shared/ui';

export const ROW_PADDING_Y = { className: 'py-2', px: 8 } as const;

export const EPISODE_ROW_HEIGHT_PX = ROW_STILL_HEIGHT_PX + 2 * ROW_PADDING_Y.px;
