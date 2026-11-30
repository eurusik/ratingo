import { useRef } from 'react';
import { checkSetupCode } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';
import { CommandBox } from './command-box';
import { HowTo } from './how-to';
import { SetupField } from './setup-field';
import { StepForm } from './step-form';

const CODE_PROBLEMS = ['wrong_code'] as const;

interface CodeStepProps {
  value: string;
  onChange: (value: string) => void;
  onDone: () => void;
}

export function CodeStep({ value, onChange, onDone }: CodeStepProps) {
  const { dict } = useTranslation();
  const input = useRef<HTMLInputElement>(null);

  return (
    <StepForm
      step={1}
      title={dict.code.title}
      lead={dict.code.lead}
      submitLabel={dict.common.next}
      fieldProblems={CODE_PROBLEMS}
      check={() => checkSetupCode(value)}
      onDone={onDone}
      onFieldProblem={() => input.current?.focus()}
    >
      {(fieldError, clearError) => (
        <>
          <HowTo
            title={dict.code.howTitle}
            steps={[
              dict.code.howOpen,
              <>
                {dict.code.howRun}
                <CommandBox command={dict.code.command} />
                <span className="text-muted">{dict.code.commandNote}</span>
                <span className="text-muted">{dict.code.howRunOtherwise}</span>
              </>,
              <>
                {dict.code.howFind}
                <CommandBox command={dict.code.logExample} canCopy={false} />
              </>,
            ]}
          />
          <SetupField
            name="setupCode"
            label={dict.code.label}
            placeholder={dict.code.placeholder}
            value={value}
            onChange={(next) => {
              onChange(next);
              clearError();
            }}
            error={fieldError}
            autoCapitalize="characters"
            inputRef={input}
            isRequired
          />
        </>
      )}
    </StepForm>
  );
}
