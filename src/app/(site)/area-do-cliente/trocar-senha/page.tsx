import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { signOutAction } from "@/features/customer-area/actions";
import { ChangePasswordForm } from "@/features/customer-area/components/change-password-form";
import { AuthShell } from "@/features/customer-area/components/ui";
import { requireCustomer } from "@/features/customer-area/session";

export const metadata: Metadata = { title: "Criar senha · Área do cliente" };

/** Troca obrigatória no primeiro acesso (senha provisória). */
export default async function ForcedPasswordChangePage() {
  const context = await requireCustomer({ allowPendingPasswordChange: true });
  // Troca voluntária fica em "Meus dados".
  if (!context.customer.mustChangePassword) redirect("/area-do-cliente/dados");

  return (
    <AuthShell
      eyebrow="Primeiro acesso"
      title="Crie sua senha"
      description="Por segurança, troque a senha provisória enviada pela equipe antes de continuar."
    >
      <ChangePasswordForm forced />
      <form action={signOutAction} className="mt-6 border-t pt-4">
        <button type="submit" className="text-sm text-muted-foreground underline-offset-4 hover:text-navy-900 hover:underline">
          Sair
        </button>
      </form>
    </AuthShell>
  );
}
