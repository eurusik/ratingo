'use client';

import { Alert } from '@heroui/react';
import { useTranslation } from '@/shared/i18n';
import { Reveal } from '@/shared/ui';

export function LostAccessNotice({ text }: { text: string }) {
  const { dict } = useTranslation();

  return (
    <Reveal>
      <Alert status="warning" role="alert">
        <Alert.Indicator />
        <Alert.Content>
          <Alert.Title>{dict.fixText.lostAccess.title}</Alert.Title>
          <Alert.Description>{text}</Alert.Description>
        </Alert.Content>
      </Alert>
    </Reveal>
  );
}
