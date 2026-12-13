import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-lg text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gov-blue disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        primary: "bg-gov-blue text-white hover:bg-gov-blue-deep shadow-sm",
        emerald: "bg-civic-emerald text-white hover:bg-civic-emerald-deep shadow-sm",
        secondary: "bg-muted text-primary-text hover:bg-slate-200 border border-border",
        outline: "border border-border bg-white hover:bg-muted text-primary-text",
        danger: "bg-danger text-white hover:bg-red-700 shadow-sm",
        success: "bg-success text-white hover:bg-green-800 shadow-sm",
        ghost: "hover:bg-muted text-primary-text",
      },
      size: {
        sm: "h-8 px-3 text-xs",
        md: "h-10 px-4",
        lg: "h-12 px-5 text-base",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  )
);
Button.displayName = "Button";
