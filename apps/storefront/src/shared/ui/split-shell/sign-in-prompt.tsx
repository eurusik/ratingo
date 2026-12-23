'use client';

import { Button } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import { EmptyPage, MASCOT_CARD_ACTION } from '../mascot';
import { SPLIT_SHELL_SIDE_PADDING } from './split-shell';

interface SignInPromptProps {
  title: string;
  text: string;
  action: string;
  onSignIn: () => void;
}

export function SignInPrompt({ title, text, action, onSignIn }: SignInPromptProps) {
  return (
    <div className={cn('flex flex-1 flex-col', SPLIT_SHELL_SIDE_PADDING)}>
      <EmptyPage mascot="wave" title={title} text={text}>
        <Button className={MASCOT_CARD_ACTION} onPress={onSignIn}>
          {action}
        </Button>
      </EmptyPage>
    </div>
  );
}
