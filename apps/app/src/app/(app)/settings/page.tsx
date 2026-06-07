import { Suspense } from "react";
import { Fingerprint, KeyRound, Mail, UserCircle2, type LucideIcon } from "lucide-react";
import { Topbar } from "@/components/layout/Topbar";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Divider } from "@/components/ui/Divider";
import { Button } from "@/components/ui/Button";
import { getCurrentUser } from "@/lib/auth/server";
import { signOutAction } from "@/lib/auth/actions";

export const metadata = { title: "Configurações" };

export default function SettingsPage() {
  return (
    <>
      <Suspense fallback={<div className="h-16 sticky top-0 border-b border-line bg-paper/80 backdrop-blur-md" />}>
        <TopbarWithUser />
      </Suspense>
      <main className="flex-1 px-6 py-8 max-w-[900px] w-full flex flex-col gap-6">
        <Suspense fallback={<Card className="h-64 animate-pulse bg-paper-elev border border-line" />}>
          <IdentityCard />
        </Suspense>

        <Card>
          <CardHeader>
            <CardTitle eyebrow="Sessão">Detalhes técnicos</CardTitle>
          </CardHeader>
          <CardBody>
            <ul className="text-[13px] text-ink-soft leading-relaxed flex flex-col gap-2">
              <li>
                Tokens são criptografados com{" "}
                <code className="font-mono text-ink">jose HS256</code> e
                armazenados em cookie <code className="font-mono text-ink">HttpOnly</code> +{" "}
                <code className="font-mono text-ink">SameSite=Lax</code>.
              </li>
              <li>
                Refresh transparente acontece em Server Components via{" "}
                <code className="font-mono text-ink">lib/auth/server.ts</code>{" "}
                quando o access token vence.
              </li>
              <li>
                Cada chamada à API envia{" "}
                <code className="font-mono text-ink">Authorization: Bearer</code>{" "}
                validado pelo Traefik (ForwardAuth → /auth/validate).
              </li>
            </ul>
          </CardBody>
        </Card>
      </main>
    </>
  );
}

async function TopbarWithUser() {
  const user = await getCurrentUser();
  if (!user) return <div className="h-16 sticky top-0 border-b border-line bg-paper/80 backdrop-blur-md" />;
  return <Topbar user={user} eyebrow="Conta" title="Configurações" />;
}

async function IdentityCard() {
  const user = await getCurrentUser();
  if (!user) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle eyebrow="Identidade">Sessão atual</CardTitle>
      </CardHeader>
      <CardBody>
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4">
          <Row Icon={UserCircle2} label="Nome">
            {user.name ?? <span className="text-ink-faint">—</span>}
          </Row>
          <Row Icon={Fingerprint} label="Username">
            <span className="font-mono">{user.username}</span>
          </Row>
          <Row Icon={Mail} label="E-mail">
            {user.email ?? <span className="text-ink-faint">—</span>}
          </Row>
          <Row Icon={KeyRound} label="Sub (Keycloak)">
            <span className="font-mono text-[12px] text-ink-soft break-all">
              {user.sub}
            </span>
          </Row>
        </dl>
        <Divider className="my-6" />
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex flex-col gap-1">
            <span className="eyebrow text-ink-mute">Roles</span>
            <div className="flex flex-wrap gap-1.5 mt-1">
              {user.roles.length === 0 && (
                <span className="text-[13px] text-ink-faint">
                  Nenhuma role atribuída
                </span>
              )}
              {user.roles.map((r) => (
                <Badge key={r} tone="neutral">
                  {r}
                </Badge>
              ))}
            </div>
          </div>
          <form action={signOutAction}>
            <Button type="submit" variant="outline">
              Encerrar sessão
            </Button>
          </form>
        </div>
      </CardBody>
    </Card>
  );
}

function Row({
  Icon,
  label,
  children,
}: {
  Icon: LucideIcon;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="eyebrow text-ink-faint inline-flex items-center gap-1.5">
        <Icon size={12} strokeWidth={1.5} />
        {label}
      </dt>
      <dd className="text-[15px] text-ink">{children}</dd>
    </div>
  );
}
