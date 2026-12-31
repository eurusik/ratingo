'use client';

import { AlertDialog, Button } from '@heroui/react';
import { DismissOnSystemBack, ViewportBottomFill } from '@ratingo/ui/overlay';

export interface ConfirmCopy {
  title: string;
  text: string;
  keep: string;
  confirm: string;
}

interface ConfirmDialogProps {
  copy: ConfirmCopy;
  isOpen: boolean;
  onKeep: () => void;
  onConfirm: () => void;
}

export function ConfirmDialog({ copy, isOpen, onKeep, onConfirm }: ConfirmDialogProps) {
  return (
    <AlertDialog.Backdrop
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!open) onKeep();
      }}
    >
      <AlertDialog.Container>
        <AlertDialog.Dialog className="sm:max-w-sm">
          <ViewportBottomFill tone="backdrop" />
          <DismissOnSystemBack />
          <AlertDialog.Header>
            <AlertDialog.Heading>{copy.title}</AlertDialog.Heading>
          </AlertDialog.Header>
          <AlertDialog.Body>
            <p className="text-sm wrap-anywhere text-muted">{copy.text}</p>
          </AlertDialog.Body>
          <AlertDialog.Footer>
            <Button autoFocus variant="tertiary" onPress={onKeep} className="min-h-tap flex-1">
              {copy.keep}
            </Button>
            <Button variant="danger" onPress={onConfirm} className="min-h-tap flex-1">
              {copy.confirm}
            </Button>
          </AlertDialog.Footer>
        </AlertDialog.Dialog>
      </AlertDialog.Container>
    </AlertDialog.Backdrop>
  );
}
