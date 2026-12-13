"use client";

import * as React from "react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { ActionForm, type FormAction } from "@/components/action-form";

/** A button that opens an accessible confirmation dialog before running a Server Action. */
export function ConfirmAction({
  action,
  triggerLabel,
  title,
  description,
  confirmLabel = "Confirmar",
  variant = "outline",
  confirmVariant = "default",
  size = "sm",
  children,
}: {
  action: FormAction;
  triggerLabel: React.ReactNode;
  title: string;
  description?: React.ReactNode;
  confirmLabel?: string;
  variant?: ButtonProps["variant"];
  confirmVariant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  children?: React.ReactNode;
}) {
  const [open, setOpen] = React.useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={variant} size={size}>
          {triggerLabel}
        </Button>
      </DialogTrigger>
      <DialogContent title={title} description={description}>
        <ActionForm action={action} submitLabel={confirmLabel} submitVariant={confirmVariant} successMessage>
          {children}
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}
