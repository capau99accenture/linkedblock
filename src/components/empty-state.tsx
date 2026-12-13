import * as React from "react";
import { Inbox } from "lucide-react";

export function EmptyState({ title, description, action }: { title: string; description?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-navy-200 bg-white px-6 py-10 text-center">
      <Inbox className="mb-3 size-8 text-navy-300" aria-hidden />
      <p className="font-medium text-navy-900">{title}</p>
      {description && <p className="mt-1 max-w-md text-sm text-navy-600">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
