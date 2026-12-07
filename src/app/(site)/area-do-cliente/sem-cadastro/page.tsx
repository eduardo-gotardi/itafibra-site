import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { Button } from "@/components/ui/button";
import { signOutAction } from "@/features/customer-area/actions";
import { AuthShell, WhatsAppHelp } from "@/features/customer-area/components/ui";
import { CUSTOMER_AREA_HOME, CUSTOMER_LOGIN_PATH } from "@/features/customer-area/schemas";
import { getSessionContext } from "@/features/customer-area/session";

export const metadata: Metadata = { title: "Conta sem cadastro · Área do cliente" };

/** Conta válida, mas sem cadastro de cliente (ex.: conta da equipe). */
export default async function NoCustomerPage() {
  const context = await getSessionContext();
  if (!context) redirect(CUSTOMER_LOGIN_PATH);
  if (context.customer) redirect(CUSTOMER_AREA_HOME);

  // A política staff_read_own deixa cada um ler só o próprio perfil da equipe.
  const { data: staff } = await context.supabase
    .from("staff_profiles")
    .select("user_id")
    .eq("user_id", context.userId)
    .maybeSingle();

  if (staff) {
    return (
      <AuthShell
        eyebrow="Área do cliente"
        title="Você está conectado com a conta da equipe"
        description={`${context.authEmail ?? "Esta conta"} é uma conta do painel da equipe, não de cliente. Para usar a Área do cliente, saia e entre com o e-mail e a senha do cliente.`}
      >
        <div className="flex flex-wrap items-center gap-3">
          <form action={signOutAction}>
            <Button type="submit" className="h-10 px-4">
              Sair e entrar como cliente
            </Button>
          </form>
          <Link href="/admin" className="text-sm font-medium text-brand-700 hover:underline">
            Voltar ao painel
          </Link>
        </div>
        <p className="mt-4 text-xs text-muted-foreground">
          Dica: para usar o painel e a Área do cliente ao mesmo tempo, abra uma delas numa janela anônima.
        </p>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      eyebrow="Área do cliente"
      title="Não encontramos um cadastro de cliente"
      description="Esta conta não está vinculada a nenhum cliente ITAFIBRA. Se você acabou de contratar, aguarde a aprovação do pedido."
    >
      <WhatsAppHelp message="Olá! Entrei na Área do cliente ITAFIBRA, mas minha conta aparece sem cadastro." />
      <form action={signOutAction} className="mt-6 border-t pt-5">
        <Button type="submit" variant="outline" className="h-10 px-4">
          Sair e entrar com outra conta
        </Button>
      </form>
    </AuthShell>
  );
}
