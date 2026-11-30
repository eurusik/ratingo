import type { ReactNode, Ref } from 'react';
import { Description, FieldError, Input, Label, TextField } from '@heroui/react';
import type { SetupFieldName } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';

interface SetupFieldProps {
  name: SetupFieldName;
  label: string;
  hint?: ReactNode;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  isRequired?: boolean;
  placeholder?: string;
  inputMode?: 'text' | 'url';
  autoCapitalize?: 'none' | 'characters';
  inputRef?: Ref<HTMLInputElement>;
}

export function SetupField({
  name,
  label,
  hint,
  value,
  onChange,
  error,
  isRequired = false,
  placeholder,
  inputMode = 'text',
  autoCapitalize = 'none',
  inputRef,
}: SetupFieldProps) {
  const { dict } = useTranslation();

  return (
    <TextField
      name={name}
      value={value}
      onChange={onChange}
      autoComplete="off"
      isRequired={isRequired}
      isInvalid={error ? true : undefined}
      validate={(current) => (isRequired && !current.trim() ? dict.common.required : null)}
      fullWidth
    >
      <Label>
        {label}
        {isRequired ? null : (
          <span className="ms-1.5 font-normal text-muted">({dict.common.optional})</span>
        )}
      </Label>
      <Input
        ref={inputRef}
        variant="secondary"
        placeholder={placeholder}
        inputMode={inputMode}
        spellCheck="false"
        autoCorrect="off"
        autoCapitalize={autoCapitalize}
        className="text-base"
      />
      {hint ? <Description className="text-pretty">{hint}</Description> : null}
      <FieldError>{error}</FieldError>
    </TextField>
  );
}
