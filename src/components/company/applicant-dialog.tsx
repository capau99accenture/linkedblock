"use client";

import * as React from "react";
import { FileSearch } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";

/** Opens the full shared application (snapshot, history, notes, messages) in an accessible modal. */
export function ApplicantDialog({
  title,
  description,
  triggerLabel = "Ver candidatura",
  children,
}: {
  title: string;
  description?: React.ReactNode;
  triggerLabel?: string;
  children: React.ReactNode;
}) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="w-full">
          <FileSearch aria-hidden /> {triggerLabel}
        </Button>
      </DialogTrigger>
      <DialogContent title={title} description={description} className="max-w-3xl">
        {children}
      </DialogContent>
    </Dialog>
  );
}
