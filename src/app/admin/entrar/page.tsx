import type { Metadata } from "next";
import { redirect, unstable_rethrow } from "next/navigation";

import { AdminLoginForm } from "@/features/admin/components/auth-forms";
import { AdminAuthShell } from "@/features/admin/components/ui";
import { getStaffSession } from "@/features/admin/session";
import { FormAlert } from "@/features/customer-area/components/form-bits";
import { supabasePublicEnv } from "@/server/supabase/env";

export const metadata: Metadata = { title: "Entrar" };

export default async function AdminLoginPage() {
  const configured = Boolean(supabasePublicEnv());
  if (configured) {
    try {
      const session = await getStaffSession();
      if (session?.staff) redirect("/admin");
    } catch (error) {
      unstable_rethrow(error);
      // Falha ao ler a sessão: mostra o formulário normalmente.
    }
  }

  return (
    <AdminAuthShell title="Painel da equipe" description="Entre com o e-mail e a senha da sua conta da equipe.">
      {configured ? <AdminLoginForm /> : <FormAlert>O acesso ao painel está indisponível: o Supabase não foi configurado.</FormAlert>}
    </AdminAuthShell>
  );
}
