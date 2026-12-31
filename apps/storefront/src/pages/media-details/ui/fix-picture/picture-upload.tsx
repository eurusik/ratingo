'use client';

import { useRef, type ChangeEvent } from 'react';
import { Button } from '@heroui/react';
import { ImageUp } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import type { ImageKind } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';
import { PICTURE_TYPES } from '@/pages/media-details/model/fix-picture/picture-file';
import { RETURN_FOCUS } from '../fix-steps/step-screen';

const ACCEPTED_TYPES = PICTURE_TYPES.join(',');

export function usePictureInput(onFile: (file: File) => void) {
  const inputRef = useRef<HTMLInputElement>(null);
  const onChange = ({ target }: ChangeEvent<HTMLInputElement>) => {
    const file = target.files?.[0];
    target.value = '';
    if (file) onFile(file);
  };

  return {
    input: (
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED_TYPES}
        hidden
        tabIndex={-1}
        onChange={onChange}
      />
    ),
    open: () => inputRef.current?.click(),
  };
}

const TILE: Record<ImageKind, string> = {
  poster: 'aspect-2/3 rounded-[14px] p-2',
  backdrop: 'aspect-video rounded-[14px] p-2',
};

const WIDE = 'min-h-28 rounded-[20px] p-4';

export interface PictureUploadProps {
  kind: ImageKind;
  canDrop: boolean;
  isDragging: boolean;
  isWide?: boolean;
  isReturning?: boolean;
  label?: string;
  onPress: () => void;
}

export function PictureUpload({
  kind,
  canDrop,
  isDragging,
  isWide = false,
  isReturning = false,
  label,
  onPress,
}: PictureUploadProps) {
  const copy = useTranslation().dict.fixPicture.own;
  const hint = canDrop ? copy.drop[kind] : copy.shape[kind];

  return (
    <Button
      variant="ghost"
      fullWidth
      onPress={onPress}
      {...(isReturning ? RETURN_FOCUS : {})}
      className={cn(
        'h-auto flex-col gap-1.5 border-2 border-dashed border-border bg-transparent text-center whitespace-normal transition-colors',
        isWide ? WIDE : TILE[kind],
        isDragging && 'border-accent bg-accent/8',
      )}
    >
      <ImageUp aria-hidden className="size-6 text-accent" />
      <span
        className={cn(
          'leading-tight font-bold text-accent',
          isWide ? 'text-base' : 'text-sm text-balance',
        )}
      >
        {isDragging ? copy.release : (label ?? copy.upload)}
      </span>
      <span className="text-[13px] leading-snug font-normal text-balance text-muted">{hint}</span>
    </Button>
  );
}
