import { useEffect, useRef, useState, useTransition, type FormEvent, type ReactNode } from 'react';
import { Alert, Button, Form } from '@heroui/react';
import type { SetupProblem } from '@/shared/api';
import { BRAND_NAME } from '@/shared/config';
import { interpolate, useTranslation } from '@/shared/i18n';

const TOTAL_STEPS = 3;

interface StepFormProps {
  step: number;
  title: string;
  lead: string;
  submitLabel: string;
  fieldProblems: readonly SetupProblem[];
  blockedBy?: string;
  check: () => Promise<SetupProblem | null>;
  onDone: () => void;
  onBack?: () => void;
  onFieldProblem: () => void;
  children: (fieldError: string | undefined, clearError: () => void) => ReactNode;
}

function StepProgress({ step }: { step: number }) {
  const { dict } = useTranslation();
  const label = interpolate(dict.common.step, { current: step, total: TOTAL_STEPS });

  return (
    <div className="flex flex-col gap-2">
      <p aria-current="step" className="text-sm font-semibold text-muted">
        {label}
      </p>
      <div aria-hidden className="flex gap-1.5">
        {Array.from({ length: TOTAL_STEPS }, (_, index) => (
          <span
            key={index}
            className={`h-1 flex-1 rounded-full ${index < step ? 'bg-accent' : 'bg-default'}`}
          />
        ))}
      </div>
    </div>
  );
}

export function StepForm({
  step,
  title,
  lead,
  submitLabel,
  fieldProblems,
  blockedBy,
  check,
  onDone,
  onBack,
  onFieldProblem,
  children,
}: StepFormProps) {
  const { dict } = useTranslation();
  const [problem, setProblem] = useState<SetupProblem | null>(null);
  const [isPending, startTransition] = useTransition();
  const heading = useRef<HTMLHeadingElement>(null);
  const alert = useRef<HTMLDivElement>(null);
  const belongsToField = problem !== null && fieldProblems.includes(problem);
  const showsAlert = problem !== null && !belongsToField;

  useEffect(() => {
    heading.current?.focus();
    window.scrollTo({ top: 0 });
  }, []);

  useEffect(() => {
    if (showsAlert) alert.current?.focus();
  }, [showsAlert]);

  useEffect(() => {
    document.title = `${title} · ${BRAND_NAME}`;
  }, [title]);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isPending) return;
    if (blockedBy) {
      onFieldProblem();
      return;
    }
    setProblem(null);
    startTransition(async () => {
      const found = await check();
      if (!found) {
        onDone();
        return;
      }
      setProblem(found);
      if (fieldProblems.includes(found)) onFieldProblem();
    });
  };

  return (
    <Form onSubmit={submit} aria-busy={isPending} className="flex flex-col gap-6">
      <StepProgress step={step} />
      <header className="flex flex-col gap-2">
        <h1 ref={heading} tabIndex={-1} className="text-2xl font-bold text-balance outline-none">
          {title}
        </h1>
        <p className="text-pretty text-muted">{lead}</p>
      </header>
      {children(blockedBy ?? (belongsToField ? dict.problems[problem] : undefined), () =>
        setProblem(null),
      )}
      <div ref={alert} tabIndex={-1} className="outline-none empty:hidden">
        {showsAlert ? (
          <Alert status="danger" role="alert">
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Description>{dict.problems[problem]}</Alert.Description>
            </Alert.Content>
          </Alert>
        ) : null}
      </div>
      <div className="flex gap-3">
        {onBack ? (
          <Button
            type="button"
            size="lg"
            variant="secondary"
            onPress={onBack}
            isDisabled={isPending}
          >
            {dict.common.back}
          </Button>
        ) : null}
        <Button type="submit" size="lg" className="flex-1" isPending={isPending}>
          {isPending ? dict.common.checking : submitLabel}
        </Button>
      </div>
    </Form>
  );
}
