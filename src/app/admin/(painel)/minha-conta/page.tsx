import type { Metadata } from "next";

import { AdminPasswordForm } from "@/features/admin/components/auth-forms";
import { PageHeader } from "@/features/admin/components/ui";
import { staffRoleLabels } from "@/features/admin/permissions";
import { requireStaff } from "@/features/admin/session";
import { FormAlert } from "@/features/customer-area/components/form-bits";
import { InfoList, Panel } from "@/features/customer-area/components/ui";

export const metadata: Metadata = { title: "Minha conta" };

type Props = { searchParams: Promise<{ senha?: string }> };

export default async function AdminMyAccountPage({ searchParams }: Props) {
  const ctx = await requireStaff();
  const { senha } = await searchParams;

  return (
    <>
      <PageHeader title="Minha conta" />
      <div className="grid max-w-4xl gap-6 lg:grid-cols-2">
        <Panel title="Dados">
          <InfoList
            items={[
              { label: "Nome", value: ctx.staff.fullName },
              { label: "E-mail (login)", value: ctx.authEmail ?? "—" },
              { label: "Perfil", value: staffRoleLabels[ctx.staff.role] },
            ]}
          />
        </Panel>
        <Panel title="Trocar senha">
          {senha === "alterada" ? (
            <div className="mb-5">
              <FormAlert tone="success">Senha alterada com sucesso.</FormAlert>
            </div>
          ) : null}
          <AdminPasswordForm forced={false} />
        </Panel>
      </div>
    </>
  );
}
