"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { Field, Input } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { registerAction, type AuthFormState } from "@/lib/auth/actions";

type Props = {
  initialEmail?: string;
  initialError?: string | null;
};

const INITIAL: AuthFormState = { error: null, success: false };

export function SignUpForm({ initialEmail, initialError }: Props) {
  const [state, formAction, isPending] = useActionState<AuthFormState, FormData>(
    registerAction,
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
        <Field id="name" label="Nome">
          <Input
            id="name"
            name="name"
            type="text"
            required
            autoComplete="name"
            minLength={1}
            maxLength={80}
            placeholder="Seu nome completo"
          />
        </Field>
        <Field id="email" label="E-mail">
          <Input
            key={initialEmail ?? "empty"}
            id="email"
            name="email"
            type="email"
            required
            autoComplete="email"
            defaultValue={initialEmail ?? ""}
            placeholder="voce@empresa.com"
          />
        </Field>
        <p className="text-[12px] text-ink-mute leading-relaxed">
          Você receberá um e-mail para verificar o endereço e definir sua
          senha. A senha precisa ter no mínimo 12 caracteres.
        </p>
        <Button type="submit" size="lg" disabled={isPending}>
          {isPending ? (
            <>
              <Loader2 size={16} className="animate-spin" />
              Criando…
            </>
          ) : (
            "Criar conta"
          )}
        </Button>
      </form>

      <p className="text-[12px] text-ink-mute text-center">
        Já tem conta?{" "}
        <Link
          href="/sign-in"
          className="text-ink underline underline-offset-4 hover:no-underline"
        >
          Entrar
        </Link>
      </p>
    </div>
  );
}
