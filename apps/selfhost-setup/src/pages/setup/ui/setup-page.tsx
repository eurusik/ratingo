import type { ReactNode } from 'react';
import { Spinner } from '@heroui/react';
import { BrandIcon } from '@ratingo/ui/brand';
import { BRAND_NAME, SITE_ROOT } from '@/shared/config';
import { useTranslation } from '@/shared/i18n';
import { useLauncherPhase } from '../model/use-launcher-phase';
import { StartingStatus, TroubleStatus } from './launcher-status';
import { SetupWizard } from './setup-wizard';

function openSite() {
  window.location.replace(SITE_ROOT);
}

export function SetupPage({ languageSwitch }: { languageSwitch: ReactNode }) {
  const { dict } = useTranslation();
  const { phase, showStarting } = useLauncherPhase(openSite);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-lg flex-col gap-6 py-6 pr-[max(1rem,var(--safe-right))] pb-[max(1.5rem,var(--safe-bottom))] pl-[max(1rem,var(--safe-left))] sm:justify-center sm:py-10">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5 text-xl font-extrabold">
          <BrandIcon size={36} playing={phase === 'starting'} />
          {BRAND_NAME}
        </div>
        {languageSwitch}
      </div>
      <div className="rounded-3xl bg-surface p-5 sm:p-7">
        {phase === 'loading' ? (
          <div className="flex justify-center py-10">
            <Spinner size="lg" aria-label={dict.starting.title} />
          </div>
        ) : null}
        {phase === 'setup' ? (
          <SetupWizard defaultSiteUrl={window.location.origin} onAccepted={showStarting} />
        ) : null}
        {phase === 'starting' ? <StartingStatus /> : null}
        {phase === 'stuck' || phase === 'offline' ? <TroubleStatus trouble={phase} /> : null}
      </div>
    </main>
  );
}
