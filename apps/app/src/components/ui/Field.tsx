import { forwardRef, type InputHTMLAttributes, type LabelHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils";

const fieldInput =
  "w-full h-10 px-3 bg-paper text-ink " +
  "border border-line rounded-xs " +
  "font-body text-[15px] " +
  "placeholder:text-ink-faint " +
  "transition-[border-color,background-color] duration-(--duration-fast) ease-(--ease-out-quint) " +
  "hover:border-ink-mute " +
  "focus:outline-none focus:border-ink focus:bg-paper-elev " +
  "disabled:opacity-50 disabled:cursor-not-allowed";

type FieldProps = {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  id: string;
};

export function Field({
  label,
  hint,
  error,
  id,
  children,
  className,
}: FieldProps & { children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="eyebrow text-ink-soft">
        {label}
      </label>
      {children}
      {hint && !error && <p className="text-[12px] text-ink-mute">{hint}</p>}
      {error && <p className="text-[12px] text-err">{error}</p>}
    </div>
  );
}

type InputProps = InputHTMLAttributes<HTMLInputElement>;

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, ...rest },
  ref,
) {
  return <input ref={ref} className={cn(fieldInput, className)} {...rest} />;
});

type LabelProps = LabelHTMLAttributes<HTMLLabelElement>;

export const Label = forwardRef<HTMLLabelElement, LabelProps>(function Label(
  { className, ...rest },
  ref,
) {
  return (
    <label
      ref={ref}
      className={cn("eyebrow text-ink-soft block", className)}
      {...rest}
    />
  );
});
