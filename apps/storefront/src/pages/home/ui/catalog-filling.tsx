'use client';

import { Button, Card } from '@heroui/react';
import { useTranslation } from '@/shared/i18n';
import { useRefreshRetry } from '@/shared/lib';

export function CatalogFilling() {
  const { dict } = useTranslation();
  const { retry, isRetrying } = useRefreshRetry();
  const copy = dict.home.filling;

  return (
    <>
      <meta name="robots" content="noindex" />
      <section aria-labelledby="catalog-filling" className="px-4 md:px-0">
        <Card className="gap-3 rounded-3xl p-5 md:max-w-2xl md:p-6">
          <Card.Header className="gap-1.5 p-0">
            <h2 id="catalog-filling" className="text-xl font-extrabold tracking-tight">
              {copy.title}
            </h2>
            <Card.Description className="text-sm">{copy.text}</Card.Description>
          </Card.Header>
          <Card.Footer className="p-0">
            <Button className="min-h-tap" isPending={isRetrying} onPress={retry}>
              {copy.refresh}
            </Button>
          </Card.Footer>
        </Card>
      </section>
    </>
  );
}
