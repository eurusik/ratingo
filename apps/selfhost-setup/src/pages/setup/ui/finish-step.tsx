import { useId, useRef } from 'react';
import { submitSetup, type SetupFieldName, type SetupForm } from '@/shared/api';
import { MDBLIST_KEY_URL, OMDB_KEY_URL, TRAKT_APPS_URL } from '@/shared/config';
import { useTranslation } from '@/shared/i18n';
import { ExternalLink } from './external-link';
import { SetupField } from './setup-field';
import { StepForm } from './step-form';

const FINISH_PROBLEMS = ['site_url_invalid'] as const;

interface FinishStepProps {
  values: SetupForm;
  onChange: (name: SetupFieldName, value: string) => void;
  onDone: () => void;
  onBack: () => void;
}

export function FinishStep({ values, onChange, onDone, onBack }: FinishStepProps) {
  const { dict } = useTranslation();
  const siteUrlInput = useRef<HTMLInputElement>(null);
  const extrasTitleId = useId();

  return (
    <StepForm
      step={3}
      title={dict.finish.title}
      lead={dict.finish.lead}
      submitLabel={dict.finish.submit}
      fieldProblems={FINISH_PROBLEMS}
      check={() => submitSetup(values)}
      onDone={onDone}
      onBack={onBack}
      onFieldProblem={() => siteUrlInput.current?.focus()}
    >
      {(fieldError, clearError) => (
        <>
          <SetupField
            name="siteUrl"
            label={dict.finish.siteUrlLabel}
            hint={dict.finish.siteUrlHint}
            value={values.siteUrl}
            onChange={(next) => {
              onChange('siteUrl', next);
              clearError();
            }}
            error={fieldError}
            inputMode="url"
            inputRef={siteUrlInput}
            isRequired
          />
          <section
            aria-labelledby={extrasTitleId}
            className="flex flex-col gap-4 rounded-2xl bg-default/60 p-4"
          >
            <header className="flex flex-col gap-1">
              <h2 id={extrasTitleId} className="text-sm font-semibold">
                {dict.finish.extrasTitle}
              </h2>
              <p className="text-sm text-pretty text-muted">{dict.finish.extrasLead}</p>
            </header>
            <SetupField
              name="traktClientId"
              label={dict.finish.traktLabel}
              hint={
                <>
                  {dict.finish.traktHint}{' '}
                  <ExternalLink href={TRAKT_APPS_URL}>{dict.finish.traktLink}</ExternalLink>
                </>
              }
              value={values.traktClientId}
              onChange={(next) => onChange('traktClientId', next)}
            />
            <SetupField
              name="omdbApiKey"
              label={dict.finish.omdbLabel}
              hint={
                <>
                  {dict.finish.omdbHint}{' '}
                  <ExternalLink href={OMDB_KEY_URL}>{dict.finish.omdbLink}</ExternalLink>
                </>
              }
              value={values.omdbApiKey}
              onChange={(next) => onChange('omdbApiKey', next)}
            />
            <SetupField
              name="mdblistApiKey"
              label={dict.finish.mdblistLabel}
              hint={
                <>
                  {dict.finish.mdblistHint}{' '}
                  <ExternalLink href={MDBLIST_KEY_URL}>{dict.finish.mdblistLink}</ExternalLink>
                </>
              }
              value={values.mdblistApiKey}
              onChange={(next) => onChange('mdblistApiKey', next)}
            />
          </section>
        </>
      )}
    </StepForm>
  );
}
