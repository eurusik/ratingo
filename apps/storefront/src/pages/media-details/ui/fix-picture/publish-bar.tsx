'use client';

import { useTranslation } from '@/shared/i18n';
import { SheetAction } from '@/shared/ui';

const BAR =
  'sticky bottom-0 z-10 mt-auto flex flex-col gap-3 bg-overlay pt-3 max-md:-bottom-2 max-md:-mb-[calc(max(1rem,var(--safe-bottom))+0.5rem)] max-md:pb-[calc(max(1rem,var(--safe-bottom))+0.5rem)]';

interface PublishBarProps {
  error: string | null;
  isPublishing: boolean;
  isDisabled: boolean;
  onPublish: () => void;
}

export function PublishBar({ error, isPublishing, isDisabled, onPublish }: PublishBarProps) {
  const { dict } = useTranslation();

  return (
    <div className={BAR}>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      <SheetAction isPending={isPublishing} isDisabled={isDisabled} onPress={onPublish}>
        {isPublishing ? dict.fixText.publishing : dict.fixText.publish}
      </SheetAction>
    </div>
  );
}
