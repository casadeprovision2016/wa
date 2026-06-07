"use client";

import { useState, useActionState } from "react";
import Link from "next/link";
import { ArrowUpRight, KeyRound, Mail, Loader2 } from "lucide-react";
import { Field, Input } from "@/components/ui/Field";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { Button } from "@/components/ui/Button";
import { loginAction } from "@/lib/auth/actions";

type Mode = "password" | "oidc";

type Props = {
  next: string;
  initialError?: string | null;
  flash?: "registered" | "reset" | null;
};

export function SignInForm({ next, initialError, flash }: Props) {
  const [mode, setMode] = useState<Mode>("password");
  const [state, formAction, isPending] = useActionState(loginAction, {
    error: initialError ?? null,
    success: false,
  });

  return (
    <div className="border border-line bg-paper-elev p-6 flex flex-col gap-5">
      {/* Tab switch */}
      <div
        role="tablist"
        aria-label="Método de autenticação"
        className="grid grid-cols-2 border border-line"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === "password"}
          onClick={() => setMode("password")}
          className={
            "h-10 px-3 text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-colors " +
            (mode === "password"
              ? "bg-ink text-paper"
              : "bg-paper text-ink-soft hover:bg-[color-mix(in_srgb,var(--color-ink)_4%,transparent)]")
          }
        >
          <Mail size={14} strokeWidth={1.5} />
          E-mail + senha
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "oidc"}
          onClick={() => setMode("oidc")}
          className={
            "h-10 px-3 text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-colors " +
            (mode === "oidc"
              ? "bg-ink text-paper"
              : "bg-paper text-ink-soft hover:bg-[color-mix(in_srgb,var(--color-ink)_4%,transparent)]")
          }
        >
          <KeyRound size={14} strokeWidth={1.5} />
          Keycloak (SSO)
        </button>
      </div>

      {/* Flash banners */}
      {flash === "registered" && (
        <div className="border border-line bg-paper p-3 text-[12px] text-ink-soft">
          Conta criada. Verifique seu e-mail para ativar e definir a senha.
        </div>
      )}
      {flash === "reset" && (
        <div className="border border-line bg-paper p-3 text-[12px] text-ink-soft">
          Se o e-mail estiver cadastrado, você receberá um link de redefinição.
        </div>
      )}

      {state.error && (
        <div
          role="alert"
          className="border border-line bg-paper p-3 text-[12px] text-err"
        >
          {state.error}
        </div>
      )}

      {mode === "password" ? (
        <form action={formAction} className="flex flex-col gap-4">
          <input type="hidden" name="next" value={next} />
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
          <Field id="password" label="Senha">
            <PasswordInput
              id="password"
              name="password"
              required
              autoComplete="current-password"
            />
          </Field>
          <div className="flex items-center justify-between text-[12px]">
            <Link
              href="/forgot-password"
              className="text-ink-mute hover:text-ink underline-offset-4 hover:underline"
            >
              Esqueci minha senha
            </Link>
          </div>
          <Button type="submit" size="lg" disabled={isPending}>
            {isPending ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                Entrando…
              </>
            ) : (
              "Entrar"
            )}
          </Button>
          <p className="text-[12px] text-ink-mute text-center">
            Não tem conta?{" "}
            <Link
              href="/sign-up"
              className="text-ink underline underline-offset-4 hover:no-underline"
            >
              Criar conta
            </Link>
          </p>
        </form>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex items-start gap-3">
            <span className="grid place-items-center h-9 w-9 bg-ink text-paper">
              <KeyRound size={16} strokeWidth={1.5} />
            </span>
            <div className="flex flex-col">
              <span className="text-[14px] text-ink font-medium">
                Single Sign-On
              </span>
              <span className="text-[12px] text-ink-mute">
                Realm <code className="font-mono text-ink-soft">campaigns</code> · PKCE
              </span>
            </div>
          </div>
          <Link
            href={`/api/auth/login${next ? `?next=${encodeURIComponent(next)}` : ""}`}
            className="inline-flex h-12 items-center justify-center gap-2 bg-ink text-paper border border-ink hover:bg-ink-soft text-[15px] font-medium transition-colors"
          >
            Continuar com Keycloak
            <ArrowUpRight size={16} strokeWidth={1.5} />
          </Link>
          <p className="text-[12px] text-ink-mute leading-relaxed">
            Suas credenciais nunca passam pela nossa aplicação — o Keycloak
            gerencia a sessão com Authorization Code + PKCE.
          </p>
        </div>
      )}
    </div>
  );
}
