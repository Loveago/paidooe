import * as React from "react";
import { cn } from "@/lib/utils";

type Variant =
  | "default"
  | "destructive"
  | "outline"
  | "secondary"
  | "ghost"
  | "link";
type Size = "default" | "sm" | "lg" | "icon";

const variants: Record<Variant, string> = {
  default:
    "bg-[#4F46E5] text-white hover:bg-[#4338CA] dark:bg-[#6366F1] dark:hover:bg-[#4F46E5] focus-visible:ring-[#4F46E5] dark:focus-visible:ring-[#6366F1]",
  destructive:
    "bg-[#DC2626] text-white hover:bg-[#B91C1C] dark:bg-[#EF4444] dark:hover:bg-[#DC2626] focus-visible:ring-[#DC2626] dark:focus-visible:ring-[#EF4444]",
  outline:
    "border border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-[#F1F5F9] dark:border-[#252B3B] dark:bg-[#11141D] dark:text-[#F8FAFC] dark:hover:bg-[#1A1F2C] focus-visible:ring-[#4F46E5] dark:focus-visible:ring-[#6366F1]",
  secondary:
    "bg-[#F1F5F9] text-[#0F172A] hover:bg-[#E2E8F0] dark:bg-[#1A1F2C] dark:text-[#F8FAFC] dark:hover:bg-[#252B3B] focus-visible:ring-[#4F46E5] dark:focus-visible:ring-[#6366F1]",
  ghost:
    "text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:bg-[#1A1F2C] dark:hover:text-[#F8FAFC] focus-visible:ring-[#4F46E5] dark:focus-visible:ring-[#6366F1]",
  link: "text-[#4F46E5] underline-offset-4 hover:underline dark:text-[#6366F1] focus-visible:ring-[#4F46E5] dark:focus-visible:ring-[#6366F1]",
};

const sizes: Record<Size, string> = {
  default: "h-9 px-4 py-2 text-sm",
  sm: "h-8 px-3 text-xs",
  lg: "h-10 px-6 text-base",
  icon: "h-9 w-9",
};

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "default", size = "default", type, ...props }, ref) => (
    <button
      ref={ref}
      type={type ?? "button"}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[#F8FAFC] dark:focus-visible:ring-offset-[#090B10] disabled:pointer-events-none disabled:opacity-50",
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    />
  )
);
Button.displayName = "Button";
