import * as React from "react";
import { cn } from "@/lib/utils";

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, type, ...props }, ref) => (
  <input
    ref={ref}
    type={type}
    className={cn(
      "flex h-9 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-1 text-sm text-[#0F172A] transition-colors placeholder:text-[#64748B] caret-[#4F46E5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#252B3B] dark:bg-[#11141D] dark:text-[#F8FAFC] dark:placeholder:text-[#64748B] dark:caret-[#6366F1] dark:focus-visible:ring-[#6366F1]",
      className
    )}
    {...props}
  />
));
Input.displayName = "Input";

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      "flex min-h-[70px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] transition-colors placeholder:text-[#64748B] caret-[#4F46E5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#252B3B] dark:bg-[#11141D] dark:text-[#F8FAFC] dark:placeholder:text-[#64748B] dark:caret-[#6366F1] dark:focus-visible:ring-[#6366F1]",
      className
    )}
    {...props}
  />
));
Textarea.displayName = "Textarea";

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, children, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      "flex h-9 w-full appearance-none rounded-lg border border-[#E2E8F0] bg-white px-3 py-1 text-sm text-[#0F172A] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#252B3B] dark:bg-[#11141D] dark:text-[#F8FAFC] dark:focus-visible:ring-[#6366F1] [&>option]:bg-white [&>option]:text-[#0F172A] dark:[&>option]:bg-[#11141D] dark:[&>option]:text-[#F8FAFC]",
      className
    )}
    {...props}
  >
    {children}
  </select>
));
Select.displayName = "Select";

export const Label = React.forwardRef<
  HTMLLabelElement,
  React.LabelHTMLAttributes<HTMLLabelElement>
>(({ className, ...props }, ref) => (
  <label
    ref={ref}
    className={cn(
      "text-sm font-medium leading-none text-[#0F172A] dark:text-[#F8FAFC]",
      className
    )}
    {...props}
  />
));
Label.displayName = "Label";
