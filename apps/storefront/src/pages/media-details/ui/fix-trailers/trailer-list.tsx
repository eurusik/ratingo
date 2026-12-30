'use client';

import { useId, useState } from 'react';
import { Button, Skeleton } from '@heroui/react';
import { EyeOff, Pencil } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import { NamedLanguage, TrailerFrame } from '@/entities/fix';
import type { ModeratedTrailer, TitleTrailers } from '@/shared/api';
import { interpolate, useTranslation } from '@/shared/i18n';
import { Reveal, RowMenuDropdown } from '@/shared/ui';
import type { TrailerSwitchRequest } from '@/pages/media-details/model/fix-trailers/use-accept-trailers';
import { RETURN_FOCUS } from '../fix-steps/step-screen';
import { useRowMotion } from './use-row-motion';

const THUMB = 'w-28 rounded-xl md:w-36';

const THUMB_SIZES = '(min-width: 768px) 144px, 112px';

const ROW = 'flex items-center gap-1 py-2';

const ROW_BODY = 'flex min-w-0 flex-1 items-center gap-3.5 text-start';

const SKELETON_ROWS = 3;

export function TrailerListSkeleton() {
  return (
    <ul aria-hidden>
      {Array.from({ length: SKELETON_ROWS }, (_, index) => (
        <li key={index} className={ROW}>
          <span className={ROW_BODY}>
            <Skeleton className={cn('aspect-video shrink-0', THUMB)} />
            <span className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-4 w-4/5 rounded-full" />
              <Skeleton className="h-3.5 w-2/5 rounded-full" />
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function TrailerText({ trailer, isDead }: { trailer: ModeratedTrailer; isDead?: boolean }) {
  const { dead } = useTranslation().dict.fixTrailer;

  return (
    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
      <span className="line-clamp-2 text-[15px] leading-snug font-semibold break-words whitespace-normal">
        {trailer.name}
      </span>
      {isDead ? (
        <span className="text-[13px] whitespace-normal text-muted">{dead}</span>
      ) : (
        <NamedLanguage
          use="trailer"
          language={trailer.language}
          className="text-[13px] text-muted"
        />
      )}
    </span>
  );
}

interface SwitchButtonProps {
  label: string;
  name: string;
  isDisabled: boolean;
  onPress: () => void;
}

function SwitchButton({ label, name, isDisabled, onPress }: SwitchButtonProps) {
  return (
    <Button
      variant="ghost"
      isDisabled={isDisabled}
      aria-label={`${label}: ${name}`}
      onPress={onPress}
      className="min-h-tap shrink-0 px-3 text-[15px] font-semibold text-accent"
    >
      {label}
    </Button>
  );
}

interface TrailerRowProps {
  trailer: ModeratedTrailer;
  isBusy: boolean;
  isDisabled: boolean;
  onSwitch: (request: TrailerSwitchRequest) => void;
}

interface ShownRowProps extends TrailerRowProps {
  isLastEdited: boolean;
  onEdit: (trailer: ModeratedTrailer) => void;
}

function ShownRow({ trailer, isBusy, isDisabled, isLastEdited, onSwitch, onEdit }: ShownRowProps) {
  const { dict } = useTranslation();
  const copy = dict.fixTrailer;
  const [isDead, setIsDead] = useState(false);
  const { key, name, headSeq } = trailer;
  const hide = () => onSwitch({ key, headSeq, action: 'hide' });

  return (
    <li data-moving-row={key} className={ROW}>
      <Button
        variant="ghost"
        isDisabled={isDisabled}
        onPress={() => onEdit(trailer)}
        {...(isLastEdited ? RETURN_FOCUS : {})}
        className={cn(
          ROW_BODY,
          'h-auto justify-start rounded-xl bg-transparent p-0 font-normal hover:bg-transparent hover:opacity-85',
        )}
      >
        <TrailerFrame
          videoKey={key}
          sizes={THUMB_SIZES}
          className={THUMB}
          onDead={() => setIsDead(true)}
        />
        <TrailerText trailer={trailer} isDead={isDead} />
      </Button>
      {isDead ? (
        <SwitchButton
          label={copy.hide}
          name={name}
          isDisabled={isDisabled || isBusy}
          onPress={hide}
        />
      ) : isDisabled || isBusy ? (
        <span className="size-11 shrink-0" />
      ) : (
        <RowMenuDropdown
          label={interpolate(copy.menuFor, { name })}
          items={[
            { id: 'edit', icon: Pencil, label: copy.edit, onAction: () => onEdit(trailer) },
            { id: 'hide', icon: EyeOff, label: copy.hide, onAction: hide },
          ]}
        />
      )}
    </li>
  );
}

function HiddenRow({ trailer, isBusy, isDisabled, onSwitch }: TrailerRowProps) {
  const { show } = useTranslation().dict.fixTrailer;
  const { key, name, headSeq } = trailer;

  return (
    <li data-moving-row={key} className={ROW}>
      <span className={ROW_BODY}>
        <TrailerFrame videoKey={key} sizes={THUMB_SIZES} className={cn(THUMB, 'opacity-50')} />
        <TrailerText trailer={trailer} />
      </span>
      <SwitchButton
        label={show}
        name={name}
        isDisabled={isDisabled || isBusy}
        onPress={() => onSwitch({ key, headSeq, action: 'show' })}
      />
    </li>
  );
}

function NothingShown({ title, text }: { title: string; text: string }) {
  return (
    <Reveal className="flex flex-col gap-1">
      <h3 className="text-lg font-bold">{title}</h3>
      <p className="text-[15px] leading-snug text-muted">{text}</p>
    </Reveal>
  );
}

interface TrailerListProps {
  trailers: TitleTrailers;
  lastEditedKey?: string;
  isReadOnly: boolean;
  isSwitching: (key: string) => boolean;
  onSwitch: (request: TrailerSwitchRequest) => void;
  onEdit: (trailer: ModeratedTrailer) => void;
}

export function TrailerList({
  trailers: { shown, hidden, limit },
  lastEditedKey,
  isReadOnly,
  isSwitching,
  onSwitch,
  onEdit,
}: TrailerListProps) {
  const copy = useTranslation().dict.fixTrailer;
  const hiddenTitleId = useId();
  const rows = useRowMotion<HTMLDivElement>();
  const nothing =
    shown.length > 0 ? null : hidden.length > 0 ? (
      <NothingShown {...copy.allHidden} />
    ) : (
      <NothingShown {...copy.empty} />
    );

  return (
    <div ref={rows} className="relative flex flex-col gap-4.5">
      {nothing ?? (
        <ul>
          {shown.map((trailer) => (
            <ShownRow
              key={trailer.key}
              trailer={trailer}
              isBusy={isSwitching(trailer.key)}
              isDisabled={isReadOnly}
              isLastEdited={trailer.key === lastEditedKey}
              onSwitch={onSwitch}
              onEdit={onEdit}
            />
          ))}
        </ul>
      )}
      {hidden.length > 0 ? (
        <section aria-labelledby={hiddenTitleId} className="flex flex-col gap-1">
          <h3 id={hiddenTitleId} className="flex items-center gap-2 text-[15px] font-bold">
            {copy.hidden}
            <span className="font-normal text-muted tabular-nums">{hidden.length}</span>
          </h3>
          <ul>
            {hidden.map((trailer) => (
              <HiddenRow
                key={trailer.key}
                trailer={trailer}
                isBusy={isSwitching(trailer.key)}
                isDisabled={isReadOnly || shown.length >= limit}
                onSwitch={onSwitch}
              />
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
