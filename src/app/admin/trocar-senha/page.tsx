import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { staffSignOutAction } from "@/features/admin/actions/auth";
import { AdminPasswordForm } from "@/features/admin/components/auth-forms";
import { AdminAuthShell } from "@/features/admin/components/ui";
import { requireStaff } from "@/features/admin/session";

export const metadata: Metadata = { title: "Criar senha" };

/** Primeiro acesso: troca obrigatória da senha provisória. */
export default async function AdminForcedPasswordPage() {
  const ctx = await requireStaff({ allowPendingPasswordChange: true });
  if (!ctx.staff.mustChangePassword) redirect("/admin/minha-conta");

  return (
    <AdminAuthShell
      title="Crie a sua senha"
      description={`Olá, ${ctx.staff.fullName.split(" ")[0]}. Por segurança, troque a senha provisória antes de usar o painel.`}
    >
      <AdminPasswordForm forced />
      <form action={staffSignOutAction} className="mt-4 border-t pt-4">
        <button type="submit" className="text-sm text-muted-foreground underline underline-offset-2 hover:text-navy-900">
          Sair
        </button>
      </form>
    </AdminAuthShell>
  );
}
