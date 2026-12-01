import { useState } from 'react';
import type { SetupFieldName, SetupForm } from '@/shared/api';
import { CodeStep } from './code-step';
import { FinishStep } from './finish-step';
import { TmdbStep } from './tmdb-step';

type WizardStep = 'code' | 'tmdb' | 'finish';

interface SetupWizardProps {
  defaultSiteUrl: string;
  onAccepted: () => void;
}

export function SetupWizard({ defaultSiteUrl, onAccepted }: SetupWizardProps) {
  const [step, setStep] = useState<WizardStep>('code');
  const [values, setValues] = useState<SetupForm>({
    setupCode: '',
    tmdbApiKey: '',
    siteUrl: defaultSiteUrl,
    traktClientId: '',
    omdbApiKey: '',
    mdblistApiKey: '',
  });

  const change = (name: SetupFieldName, value: string) =>
    setValues((current) => ({ ...current, [name]: value }));

  if (step === 'code') {
    return (
      <CodeStep
        value={values.setupCode}
        onChange={(value) => change('setupCode', value)}
        onDone={() => setStep('tmdb')}
      />
    );
  }

  if (step === 'tmdb') {
    return (
      <TmdbStep
        setupCode={values.setupCode}
        siteUrl={values.siteUrl}
        value={values.tmdbApiKey}
        onChange={(value) => change('tmdbApiKey', value)}
        onDone={() => setStep('finish')}
        onBack={() => setStep('code')}
      />
    );
  }

  return (
    <FinishStep
      values={values}
      onChange={change}
      onDone={onAccepted}
      onBack={() => setStep('tmdb')}
    />
  );
}
