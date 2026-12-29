'use client';

import { useId, useRef, useState, type FormEvent } from 'react';
import { Description, FieldError, Form, Input, Label, TextField } from '@heroui/react';
import { useTranslation } from '@/shared/i18n';
import { ResponsiveDialog, SheetAction } from '@/shared/ui';
import { useAddModerator } from '../model/team-queries';

const MAX_USERNAME_LENGTH = 100;

function usernameIn(typed: string): string {
  return typed.trim().replace(/^@/, '');
}

interface AddModeratorDialogProps {
  isOpen: boolean;
  onClose: () => void;
}

export function AddModeratorDialog({ isOpen, onClose }: AddModeratorDialogProps) {
  const { dict } = useTranslation();
  const copy = dict.moderation.team.add;
  const formId = useId();
  const field = useRef<HTMLInputElement>(null);
  const [typed, setTyped] = useState('');
  const [isEmpty, setIsEmpty] = useState(false);
  const adding = useAddModerator(onClose);
  const problem = isEmpty ? 'empty' : adding.problem;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const username = usernameIn(typed);
    setIsEmpty(!username);
    if (username) adding.send(username);
    else field.current?.focus();
  };

  return (
    <ResponsiveDialog
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!open && !adding.isPending) onClose();
      }}
      title={copy.action}
      description={copy.text}
      footer={
        <SheetAction type="submit" form={formId} isPending={adding.isPending}>
          {copy.submit}
        </SheetAction>
      }
    >
      <Form id={formId} onSubmit={submit} validationBehavior="aria">
        <TextField
          name="moderator"
          value={typed}
          onChange={(value) => {
            setTyped(value);
            setIsEmpty(false);
            adding.forgetProblem();
          }}
          maxLength={MAX_USERNAME_LENGTH}
          isInvalid={problem !== undefined}
          isReadOnly={adding.isPending}
          autoFocus
          fullWidth
        >
          <Label>{copy.username}</Label>
          <Input
            ref={field}
            variant="secondary"
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="done"
            className="min-h-12 text-base sm:text-base"
          />
          <Description>{copy.hint}</Description>
          <FieldError>
            <span role="alert">{problem ? copy[problem] : null}</span>
          </FieldError>
        </TextField>
      </Form>
    </ResponsiveDialog>
  );
}
