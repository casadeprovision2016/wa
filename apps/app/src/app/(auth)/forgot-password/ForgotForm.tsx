"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { Field, Input } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { forgotPasswordAction, type AuthFormState } from "@/lib/auth/actions";

type Props = {
  initialError?: string | null;
};

const INITIAL: AuthFormState = { error: null, success: false };

export function ForgotForm({ initialError }: Props) {
  const [state, formAction, isPending] = useActionState<AuthFormState, FormData>(
    forgotPasswordAction,
    initialError ? { error: initialError, success: false } : INITIAL,
  );

  return (
    <div className="border border-line bg-paper-elev p-6 flex flex-col gap-5">
      {state.error && (
        <div
          role="alert"
          className="border border-line bg-paper p-3 text-[12px] text-err"
        >
          {state.error}
        </div>
      )}

      <form action={formAction} className="flex flex-col gap-4">
        <Field id="email" label="E-mail">
          <Input
            id="email"
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder="voce@empresa.com"
          />
        </Field>
        <Button type="submit" size="lg" disabled={isPending}>
          {isPending ? (
            <>
              <Loader2 size={16} className="animate-spin" />
              Enviando…
            </>
          ) : (
            "Enviar link de redefinição"
          )}
        </Button>
      </form>

      <p className="text-[12px] text-ink-mute text-center">
        Lembrou a senha?{" "}
        <Link
          href="/sign-in"
          className="text-ink underline underline-offset-4 hover:no-underline"
        >
          Voltar para o login
        </Link>
      </p>
    </div>
  );
}
