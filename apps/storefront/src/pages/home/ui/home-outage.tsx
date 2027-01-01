'use client';

import { Button } from '@heroui/react';
import { MY_ROUTE } from '@/shared/config';
import { useTranslation } from '@/shared/i18n';
import { useRefreshRetry } from '@/shared/lib';
import { ERROR_STATE_ACTION, ERROR_STATE_LINK, ErrorState, ForwardLink } from '@/shared/ui';

export function HomeOutage() {
  const { dict } = useTranslation();
  const { retry, isRetrying } = useRefreshRetry();
  const copy = dict.home.outage;

  return (
    <>
      <meta name="robots" content="noindex" />
      <ErrorState
        mascot="grumpy"
        title={copy.title}
        text={copy.text}
        titleAs="h2"
        actions={
          <>
            <Button size="lg" className={ERROR_STATE_ACTION} isPending={isRetrying} onPress={retry}>
              {dict.common.retry}
            </Button>
            <ForwardLink href={MY_ROUTE} className={ERROR_STATE_LINK}>
              {copy.openMy}
            </ForwardLink>
          </>
        }
      />
    </>
  );
}
