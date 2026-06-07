"use client";

import {
  forwardRef,
  useState,
  type InputHTMLAttributes,
} from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";

type PasswordInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  inputClassName?: string;
};

export const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(
  function PasswordInput({ className, inputClassName, ...rest }, ref) {
    const [visible, setVisible] = useState(false);
    return (
      <div className={cn("relative", className)}>
        <input
          ref={ref}
          type={visible ? "text" : "password"}
          autoComplete={rest.autoComplete ?? "current-password"}
          spellCheck={false}
          className={cn(
            "w-full h-10 pl-3 pr-10 bg-paper text-ink",
            "border border-line rounded-xs",
            "font-body text-[15px]",
            "placeholder:text-ink-faint",
            "transition-[border-color,background-color] duration-(--duration-fast) ease-(--ease-out-quint)",
            "hover:border-ink-mute",
            "focus:outline-none focus:border-ink focus:bg-paper-elev",
            "disabled:opacity-50 disabled:cursor-not-allowed",
            inputClassName,
          )}
          {...rest}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Ocultar senha" : "Mostrar senha"}
          aria-pressed={visible}
          className={cn(
            "absolute right-1 top-1/2 -translate-y-1/2",
            "grid place-items-center h-8 w-8",
            "text-ink-mute hover:text-ink",
            "transition-colors",
          )}
        >
          {visible ? (
            <EyeOff size={16} strokeWidth={1.5} />
          ) : (
            <Eye size={16} strokeWidth={1.5} />
          )}
        </button>
      </div>
    );
  },
);
