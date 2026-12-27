import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap transition-colors",
  {
    variants: {
      variant: {
        default: "border-teal-200/70 bg-teal-50/90 text-teal-800",
        accent: "border-orange-200/70 bg-orange-50 text-orange-700",
        success: "border-emerald-200/70 bg-emerald-50 text-emerald-800",
        warning: "border-amber-200/70 bg-amber-50 text-amber-800",
        info: "border-sky-200/70 bg-sky-50 text-sky-800",
        destructive: "border-rose-200/70 bg-rose-50 text-rose-700",
        secondary: "border-slate-200/70 bg-slate-100/90 text-slate-700",
        outline: "border-slate-200 text-foreground bg-white",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
