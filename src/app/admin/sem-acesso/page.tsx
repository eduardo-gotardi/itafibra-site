import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { staffSignOutAction } from "@/features/admin/actions/auth";
import { AdminAuthShell } from "@/features/admin/components/ui";
import { getStaffSession } from "@/features/admin/session";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Sem acesso" };

/** Conta logada que não é da equipe (ou foi desativada). */
export default async function AdminNoAccessPage() {
  const session = await getStaffSession();
  if (!session) redirect("/admin/entrar");
  if (session.staff) redirect("/admin");

  return (
    <AdminAuthShell
      title="Sem acesso ao painel"
      description="Esta conta não tem acesso ao painel da equipe ou foi desativada. Se você é cliente, use a Área do cliente."
    >
      <form action={staffSignOutAction}>
        <Button type="submit" variant="outline" className="h-10 w-full">
          Sair desta conta
        </Button>
      </form>
    </AdminAuthShell>
  );
}
