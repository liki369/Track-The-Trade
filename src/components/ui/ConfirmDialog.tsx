'use client';

import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button } from './Button';
import { Input } from './Input';
import { Modal } from './Modal';

export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'primary';
  requiredText?: string;
  loading?: boolean;
}

function ConfirmDialogBody({
  description,
  requiredText,
  typedValue,
  onTypedValueChange,
  variant,
}: {
  description: string;
  requiredText?: string;
  typedValue: string;
  onTypedValueChange: (val: string) => void;
  variant: 'danger' | 'primary';
}) {
  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3">
        {variant === 'danger' && (
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--status-loss-bg)] text-[var(--status-loss)]"
            aria-hidden="true"
          >
            <AlertTriangle className="h-5 w-5" />
          </div>
        )}
        <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
          {description}
        </p>
      </div>

      {requiredText && (
        <Input
          label={`Type ${requiredText} to confirm`}
          value={typedValue}
          onChange={(e) => onTypedValueChange(e.target.value)}
          placeholder={requiredText}
          autoComplete="off"
        />
      )}
    </div>
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  requiredText,
  loading = false,
}: ConfirmDialogProps) {
  const [typedValue, setTypedValue] = useState('');

  const confirmDisabled =
    loading || (requiredText ? typedValue.trim() !== requiredText : false);

  function handleClose() {
    if (loading) return;
    setTypedValue('');
    onClose();
  }

  async function handleConfirm() {
    if (confirmDisabled) return;
    await onConfirm();
    setTypedValue('');
  }

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={title}
      size="sm"
      closeOnBackdrop={!loading}
      closeOnEscape={!loading}
      footer={
        <>
          <Button variant="secondary" onClick={handleClose} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button
            variant={variant === 'danger' ? 'danger' : 'primary'}
            onClick={handleConfirm}
            disabled={confirmDisabled}
            loading={loading}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <ConfirmDialogBody
        description={description}
        requiredText={requiredText}
        typedValue={typedValue}
        onTypedValueChange={setTypedValue}
        variant={variant}
      />
    </Modal>
  );
}
