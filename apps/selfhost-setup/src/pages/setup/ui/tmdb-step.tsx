import { useRef } from 'react';
import { checkTmdbKey } from '@/shared/api';
import { TMDB_FORM_ANSWERS, TMDB_KEY_URL, TMDB_SITE_URL_FIELD } from '@/shared/config';
import { useTranslation } from '@/shared/i18n';
import { looksLikeAccessToken } from '../model/tmdb-key';
import { CommandBox } from './command-box';
import { ExternalLink } from './external-link';
import { HowToSteps } from './how-to';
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

function WhichKey() {
  const { dict } = useTranslation();

  return (
    <ul role="list" aria-label={dict.tmdb.whichTitle} className="flex flex-col gap-2 text-sm">
      <KeyExample name={dict.tmdb.keyGoodName} looks={dict.tmdb.keyGoodLooks} isRight />
      <KeyExample name={dict.tmdb.keyBadName} looks={dict.tmdb.keyBadLooks} isRight={false} />
    </ul>
  );
}

function FormAnswer({ field, answer }: { field: string; answer: string }) {
  return (
    <li className="flex flex-col gap-1">
      <span lang="en" className="text-muted">
        {field}
      </span>
      <CommandBox command={answer} />
    </li>
  );
}

function GetKeyGuide({ siteUrl }: { siteUrl: string }) {
  const { dict } = useTranslation();

  return (
    <details className="rounded-2xl bg-default/60 p-4 text-sm leading-relaxed">
      <summary className="min-h-tap cursor-pointer content-center font-semibold">
        {dict.tmdb.getTitle}
      </summary>
      <div className="flex flex-col gap-4 pt-3">
        <div className="flex flex-col gap-2">
          <ExternalLink href={TMDB_KEY_URL} appearance="secondary-button">
            {dict.tmdb.open}
          </ExternalLink>
          <p className="text-center text-pretty text-muted">{dict.tmdb.openNote}</p>
        </div>
        <HowToSteps
          steps={[
            dict.tmdb.howAccount,
            <>
              {dict.tmdb.howRequest}
              <ul role="list" className="flex flex-col gap-2">
                {TMDB_FORM_ANSWERS.map(({ field, answer }) => (
                  <FormAnswer key={field} field={field} answer={answer} />
                ))}
                <FormAnswer field={TMDB_SITE_URL_FIELD} answer={siteUrl} />
              </ul>
              <span className="text-muted">{dict.tmdb.formUrlNote}</span>
            </>,
            dict.tmdb.howCopy,
          ]}
        />
      </div>
    </details>
  );
}

export function TmdbStep({ setupCode, siteUrl, value, onChange, onDone, onBack }: TmdbStepProps) {
  const { dict } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const pastedToken = looksLikeAccessToken(value);

  return (
    <StepForm
      step={2}
      title={dict.tmdb.title}
      lead={dict.tmdb.lead}
      submitLabel={dict.tmdb.submit}
      fieldProblems={TMDB_PROBLEMS}
      blockedBy={pastedToken ? dict.problems.pasted_token : undefined}
      check={() => checkTmdbKey(setupCode, value)}
      onDone={onDone}
      onBack={onBack}
      onFieldProblem={() => input.current?.focus()}
    >
      {(fieldError, clearError) => (
        <>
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
          {pastedToken || fieldError === dict.problems.tmdb_key_rejected ? <WhichKey /> : null}
          <GetKeyGuide siteUrl={siteUrl} />
        </>
      )}
    </StepForm>
  );
}
