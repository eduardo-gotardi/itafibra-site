import type { Metadata } from "next";
import Link from "next/link";
import { redirect, unstable_rethrow } from "next/navigation";

import { LoginForm } from "@/features/customer-area/components/login-form";
import { AuthShell, WhatsAppHelp } from "@/features/customer-area/components/ui";
import { safeNextPath } from "@/features/customer-area/schemas";
import { getSessionContext } from "@/features/customer-area/session";

export const metadata: Metadata = { title: "Entrar · Área do cliente" };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const target = safeNextPath(next);

  let configured = true;
  try {
    const context = await getSessionContext();
    if (context?.customer) redirect(target);
  } catch (error) {
    unstable_rethrow(error); // deixa o redirect() do Next seguir
    configured = false;
  }

  return (
    <AuthShell
      eyebrow="Área do cliente"
      title="Entrar na sua conta"
      description="Use o e-mail informado na contratação e a senha enviada pela equipe ITAFIBRA."
    >
      {configured ? (
        <LoginForm next={target} />
      ) : (
        <p className="text-sm leading-relaxed text-muted-foreground">
          A área do cliente está temporariamente indisponível. Fale com a equipe pelo WhatsApp.
        </p>
      )}

      <div className="mt-6 border-t pt-5">
        <p className="text-sm font-medium text-navy-900">Esqueceu a senha ou ainda não tem acesso?</p>
        <p className="mt-1 text-sm text-muted-foreground">
          O acesso é liberado após a aprovação do pedido. Fale com a equipe:
        </p>
        <div className="mt-3">
          <WhatsAppHelp message="Olá! Sou cliente ITAFIBRA e preciso de ajuda para acessar a Área do cliente." />
        </div>
      </div>

      <p className="mt-6 text-sm text-muted-foreground">
        Ainda não é cliente?{" "}
        <Link href="/contratar" className="font-medium text-brand-600 underline-offset-4 hover:underline">
          Contrate um plano
        </Link>
      </p>
    </AuthShell>
  );
}
