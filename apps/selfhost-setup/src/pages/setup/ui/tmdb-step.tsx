import { useRef } from 'react';
import { checkTmdbKey } from '@/shared/api';
import { TMDB_KEY_URL } from '@/shared/config';
import { useTranslation } from '@/shared/i18n';
import { looksLikeAccessToken } from '../model/tmdb-key';
import { ExternalLink } from './external-link';
import { HowTo } from './how-to';
import { SetupField } from './setup-field';
import { StepForm } from './step-form';

const TMDB_PROBLEMS = ['tmdb_key_missing', 'tmdb_key_rejected'] as const;

interface TmdbStepProps {
  setupCode: string;
  siteUrl: string;
  value: string;
  onChange: (value: string) => void;
  onDone: () => void;
  onBack: () => void;
}

function KeyExample({ name, looks, isRight }: { name: string; looks: string; isRight: boolean }) {
  return (
    <li
      className={`flex flex-col gap-0.5 rounded-xl border px-3 py-2 ${
        isRight ? 'border-success/60 bg-success/10' : 'border-border bg-background'
      }`}
    >
      <span className="font-semibold">
        <span aria-hidden>{isRight ? '✓ ' : '✕ '}</span>
        {name}
      </span>
      <span className="text-muted">{looks}</span>
    </li>
  );
}

export function TmdbStep({ setupCode, siteUrl, value, onChange, onDone, onBack }: TmdbStepProps) {
  const { dict } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const hasKey = value.trim() !== '';

  return (
    <StepForm
      step={2}
      title={dict.tmdb.title}
      lead={dict.tmdb.lead}
      submitLabel={dict.tmdb.submit}
      fieldProblems={TMDB_PROBLEMS}
      blockedBy={looksLikeAccessToken(value) ? dict.problems.pasted_token : undefined}
      check={() => checkTmdbKey(setupCode, value)}
      onDone={onDone}
      onBack={onBack}
      onFieldProblem={() => input.current?.focus()}
    >
      {(fieldError, clearError) => (
        <>
          <div className="flex flex-col gap-2">
            <ExternalLink
              href={TMDB_KEY_URL}
              appearance={hasKey ? 'secondary-button' : 'primary-button'}
            >
              {dict.tmdb.open}
            </ExternalLink>
            <p className="text-center text-sm text-pretty text-muted">{dict.tmdb.openNote}</p>
          </div>
          <HowTo
            title={dict.tmdb.howTitle}
            steps={[
              dict.tmdb.howAccount,
              dict.tmdb.howRequest,
              <>
                {dict.tmdb.howForm}
                <ul
                  role="list"
                  lang="en"
                  className="flex flex-col gap-1 rounded-xl bg-background px-3 py-2 select-text"
                >
                  <li>{dict.tmdb.formUse}</li>
                  <li>{dict.tmdb.formName}</li>
                  <li className="break-all">
                    {dict.tmdb.formUrl} {siteUrl}
                  </li>
                  <li>{dict.tmdb.formSummary}</li>
                </ul>
                <span className="text-muted">{dict.tmdb.formUrlNote}</span>
              </>,
              <>
                {dict.tmdb.howCopy}
                <ul role="list" aria-label={dict.tmdb.whichTitle} className="flex flex-col gap-2">
                  <KeyExample name={dict.tmdb.keyGoodName} looks={dict.tmdb.keyGoodLooks} isRight />
                  <KeyExample
                    name={dict.tmdb.keyBadName}
                    looks={dict.tmdb.keyBadLooks}
                    isRight={false}
                  />
                </ul>
              </>,
            ]}
          />
          <SetupField
            name="tmdbApiKey"
            label={dict.tmdb.label}
            placeholder={dict.tmdb.placeholder}
            value={value}
            onChange={(next) => {
              onChange(next);
              clearError();
            }}
            error={fieldError}
            inputRef={input}
            isRequired
          />
        </>
      )}
    </StepForm>
  );
}
