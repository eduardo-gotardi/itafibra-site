import type { Metadata } from "next";

import { CreateStaffForm, ResetStaffPassword, StaffRowForm } from "@/features/admin/components/staff-forms";
import { DataTable, PageHeader } from "@/features/admin/components/ui";
import { listStaff } from "@/features/admin/data";
import { PERMISSIONS, staffRoleLabels } from "@/features/admin/permissions";
import { requireStaff } from "@/features/admin/session";
import { Panel, StatusBadge } from "@/features/customer-area/components/ui";

export const metadata: Metadata = { title: "Funcionários" };

const PERMISSION_TEXT: Record<keyof typeof PERMISSIONS, string> = {
  "requests.manage": "Ver e analisar pedidos e cadastros não concluídos",
  "requests.approve": "Aprovar pedidos (libera a Área do cliente)",
  "customers.view": "Ver clientes, assinaturas e suporte",
  "customers.edit-basic": "Corrigir nome, telefone e RG",
  "customers.edit-identity": "Corrigir CPF, nascimento e e-mail de login",
  "customers.reset-access": "Gerar nova senha provisória do cliente",
  "subscriptions.status": "Marcar instalação, suspender ou cancelar assinatura",
  "wifi.reveal": "Ver a senha do Wi-Fi (fica registrado)",
  "support.manage": "Atender chamados de suporte (situação e resposta ao cliente)",
  "sgp.view": "Ver contratos e mensalidades do cliente no SGP",
  "sgp.link": "Vincular a assinatura a um contrato do SGP (fica registrado)",
  "sgp.import": "Importar cliente do SGP (cria o acesso à Área do cliente)",
  "plans.manage": "Criar e editar planos",
  "staff.manage": "Cadastrar e gerir funcionários",
  "audit.view": "Ver o registro de atividades",
};

export default async function AdminStaffPage() {
  const ctx = await requireStaff({ permission: "staff.manage" });
  const staff = await listStaff();

  return (
    <>
      <PageHeader title="Funcionários" description="Contas da equipe com acesso ao painel." />
      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <DataTable head={["Nome", "Perfil e situação", "Senha"]} empty={staff.length === 0 && "Nenhum funcionário."}>
            {staff.map((s) => (
              <tr key={s.userId} className="align-top">
                <td className="px-4 py-3">
                  <span className="font-medium text-navy-900">{s.fullName}</span>
                  <span className="block max-w-64 truncate text-xs text-muted-foreground">{s.email ?? "—"}</span>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {!s.active ? <StatusBadge tone="neutral">Desativado</StatusBadge> : null}
                    {s.active && s.mustChangePassword ? <StatusBadge tone="info">Aguardando 1º acesso</StatusBadge> : null}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <StaffRowForm userId={s.userId} role={s.role} active={s.active} isSelf={s.userId === ctx.userId} />
                </td>
                <td className="px-4 py-3">
                  {s.userId !== ctx.userId && s.active ? <ResetStaffPassword userId={s.userId} name={s.fullName} /> : null}
                </td>
              </tr>
            ))}
          </DataTable>

          <Panel title="O que cada perfil pode fazer">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[480px] text-sm">
                <thead>
                  <tr className="text-left text-xs text-slate-500 uppercase">
                    <th className="py-2 pr-4 font-medium">Permissão</th>
                    <th className="py-2 pr-4 font-medium">{staffRoleLabels.admin}</th>
                    <th className="py-2 font-medium">{staffRoleLabels.atendente}</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {(Object.keys(PERMISSIONS) as (keyof typeof PERMISSIONS)[]).map((p) => (
                    <tr key={p}>
                      <td className="py-2 pr-4">{PERMISSION_TEXT[p]}</td>
                      <td className="py-2 pr-4">{(PERMISSIONS[p] as readonly string[]).includes("admin") ? "Sim" : "—"}</td>
                      <td className="py-2">{(PERMISSIONS[p] as readonly string[]).includes("atendente") ? "Sim" : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>

        <Panel title="Cadastrar funcionário" description="Recebe uma senha provisória e cria a própria no primeiro acesso.">
          <CreateStaffForm />
        </Panel>
      </div>
    </>
  );
}
