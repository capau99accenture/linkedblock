import * as React from "react";
import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

const styles = {
  info: { box: "border-sky-200 bg-sky-50 text-sky-950", Icon: Info },
  success: { box: "border-teal-200 bg-teal-50 text-teal-950", Icon: CheckCircle2 },
  warning: { box: "border-amber-300 bg-amber-50 text-amber-950", Icon: AlertTriangle },
  danger: { box: "border-red-200 bg-red-50 text-red-900", Icon: XCircle },
} as const;

export function Alert({
  variant = "info",
  title,
  children,
  className,
  role,
}: {
  variant?: keyof typeof styles;
  title?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
  role?: "status" | "alert";
}) {
  const { box, Icon } = styles[variant];
  return (
    <div role={role} className={cn("flex gap-3 rounded-lg border p-3 text-sm", box, className)}>
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
      <div className="space-y-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className="leading-relaxed">{children}</div>}
      </div>
    </div>
  );
}
