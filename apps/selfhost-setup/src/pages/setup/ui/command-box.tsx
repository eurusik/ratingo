import { useEffect, useState } from 'react';
import { Button } from '@heroui/react';
import { useTranslation } from '@/shared/i18n';
import { copyText } from '../model/copy-text';

const FEEDBACK_MS = 2_500;

type CopyState = 'idle' | 'copied' | 'failed';

export function CommandBox({ command, canCopy = true }: { command: string; canCopy?: boolean }) {
  const { dict } = useTranslation();
  const [state, setState] = useState<CopyState>('idle');

  useEffect(() => {
    if (state === 'idle') return;
    const timer = setTimeout(() => setState('idle'), FEEDBACK_MS);
    return () => clearTimeout(timer);
  }, [state]);

  const copy = async () => {
    setState((await copyText(command)) ? 'copied' : 'failed');
  };

  const feedback = { idle: '', copied: dict.common.copied, failed: dict.common.copyManually }[
    state
  ];

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2 rounded-xl bg-background px-3 py-2">
        <code className="min-w-0 flex-1 font-mono text-sm wrap-anywhere select-all">{command}</code>
        {canCopy ? (
          <Button variant="secondary" className="min-h-tap shrink-0" onPress={copy}>
            {state === 'copied' ? dict.common.copied : dict.common.copy}
          </Button>
        ) : null}
      </div>
      <span role="status" className={state === 'failed' ? 'text-sm text-muted' : 'sr-only'}>
        {feedback}
      </span>
    </div>
  );
}
