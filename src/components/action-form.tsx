"use client";

import * as React from "react";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import type { ActionState } from "@/lib/action-state";
import { cn } from "@/lib/utils";

export type FormAction = (
  state: ActionState,
  formData: FormData,
) => Promise<ActionState>;

const PendingContext = React.createContext(false);

export function SubmitButton({
  children,
  pendingLabel = "Procesando…",
  ...props
}: ButtonProps & { pendingLabel?: string }) {
  const status = useFormStatus();
  const actionPending = React.useContext(PendingContext);
  const pending = status.pending || actionPending;
  return (
    <Button
      type="submit"
      disabled={pending || props.disabled}
      aria-disabled={pending}
      {...props}
    >
      {pending && <Loader2 className="animate-spin" aria-hidden />}
      {pending ? pendingLabel : children}
    </Button>
  );
}

const FieldErrorsContext = React.createContext<
  Record<string, string> | undefined
>(undefined);
export function useFieldError(name: string): string | undefined {
  return React.useContext(FieldErrorsContext)?.[name];
}

/**
 * Generic form bound to a Server Action with inline success/error feedback.
 * `children` may be a render function receiving the latest state.
 */
export function ActionForm({
  action,
  children,
  submitLabel,
  pendingLabel,
  submitVariant = "default",
  submitSize,
  className,
  hideSubmit,
  successMessage = true,
  resetOnSuccess = false,
  onSuccess,
  inline = false,
  submitClassName,
}: {
  action: FormAction;
  children?: React.ReactNode | ((state: ActionState) => React.ReactNode);
  submitLabel?: React.ReactNode;
  pendingLabel?: string;
  submitVariant?: ButtonProps["variant"];
  submitSize?: ButtonProps["size"];
  className?: string;
  hideSubmit?: boolean;
  successMessage?: boolean;
  resetOnSuccess?: boolean;
  onSuccess?: (state: NonNullable<ActionState>) => void;
  inline?: boolean;
  submitClassName?: string;
}) {
  const [state, formAction, isPending] = useActionState(action, null);
  const formRef = React.useRef<HTMLFormElement>(null);

  // React 19 resets uncontrolled fields after every <form action> submission, even when the
  // server returns validation errors. Dispatching from onSubmit keeps what the user typed;
  // `action` stays as the no-JS fallback before hydration.
  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const submitter = (e.nativeEvent as SubmitEvent)
      .submitter as HTMLElement | null;
    const fd = new FormData(e.currentTarget, submitter ?? undefined);
    React.startTransition(() => formAction(fd));
  };
  const lastHandled = React.useRef<ActionState>(null);

  React.useEffect(() => {
    if (state && state !== lastHandled.current) {
      lastHandled.current = state;
      if (state.ok) {
        if (resetOnSuccess) formRef.current?.reset();
        onSuccess?.(state);
      }
    }
  }, [state, resetOnSuccess, onSuccess]);

  return (
    <FieldErrorsContext.Provider value={state?.fieldErrors}>
      <PendingContext.Provider value={isPending}>
        <form
          ref={formRef}
          action={formAction}
          onSubmit={onSubmit}
          aria-busy={isPending || undefined}
          className={cn(
            inline ? "inline-flex flex-wrap items-center gap-2" : "space-y-4",
            className,
          )}
          noValidate={false}
        >
          {typeof children === "function" ? children(state) : children}
          {!hideSubmit && submitLabel && (
            <SubmitButton
              variant={submitVariant}
              size={submitSize}
              pendingLabel={pendingLabel}
              className={submitClassName}
            >
              {submitLabel}
            </SubmitButton>
          )}
          <div aria-live="polite" className={cn(inline && "basis-full")}>
            {state && !state.ok && state.message && (
              <Alert variant="danger" role="alert" className="mt-1">
                {state.message}
                {state.fieldErrors &&
                  Object.keys(state.fieldErrors).length > 0 && (
                    <ul className="mt-1 list-disc pl-4 text-xs">
                      {Object.entries(state.fieldErrors).map(([k, v]) => (
                        <li key={k}>{v}</li>
                      ))}
                    </ul>
                  )}
              </Alert>
            )}
            {state && state.ok && successMessage && state.message && (
              <Alert variant="success" role="status" className="mt-1">
                {state.message}
              </Alert>
            )}
          </div>
        </form>
      </PendingContext.Provider>
    </FieldErrorsContext.Provider>
  );
}
