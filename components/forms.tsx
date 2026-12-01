'use client';
import { useActionState, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import type { FormState } from '@/lib/forms';
import { buttonClass } from './ui';

export function SubmitButton({
  children,
  pendingLabel,
  variant = 'primary',
  full,
  small,
  name,
  value,
}: {
  children: ReactNode;
  pendingLabel: string;
  variant?: 'primary' | 'secondary' | 'text' | 'danger';
  full?: boolean;
  small?: boolean;
  name?: string;
  value?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" name={name} value={value} disabled={pending} aria-disabled={pending} className={buttonClass(variant, { full, small })}>
      {pending ? pendingLabel : children}
    </button>
  );
}

/**
 * A form wired to a server action that returns FormState. Shows the action's error or
 * success message under the fields, announced to screen readers.
 */
export function ActionForm({
  action,
  children,
  className = 'flex flex-col gap-4',
  resetOnSuccess,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  children: ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
}) {
  const [state, formAction] = useActionState(action, null);
  return (
    <form
      action={formAction}
      className={className}
      key={resetOnSuccess && state?.ok ? state.ok : undefined}
    >
      {children}
      <div aria-live="polite">
        {state?.error ? (
          <p role="alert" className="rounded-lg border border-danger bg-danger-tint px-3 py-2 text-sm font-bold text-danger">
            {state.error}
          </p>
        ) : null}
        {state?.ok ? <p className="rounded-lg border border-success bg-success-tint px-3 py-2 text-sm font-bold text-success">{state.ok}</p> : null}
      </div>
    </form>
  );
}
