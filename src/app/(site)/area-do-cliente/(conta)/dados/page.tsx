import type { Metadata } from "next";
import Link from "next/link";

import { ChangePasswordForm } from "@/features/customer-area/components/change-password-form";
import { FormAlert } from "@/features/customer-area/components/form-bits";
import { InfoList, Panel } from "@/features/customer-area/components/ui";
import { getCustomerDetails } from "@/features/customer-area/data";
import { requireCustomer } from "@/features/customer-area/session";
import { formatDate, formatIsoDate, maskCpf } from "@/lib/format";
import { formatPhone } from "@/lib/validation/br";

export const metadata: Metadata = { title: "Meus dados · Área do cliente" };

export default async function CustomerDataPage({ searchParams }: { searchParams: Promise<{ senha?: string }> }) {
  const context = await requireCustomer();
  const [details, { senha }] = await Promise.all([getCustomerDetails(context), searchParams]);

  return (
    <>
      <Panel title="Dados cadastrais" description={`Cliente desde ${formatDate(details.createdAt)}`}>
        <InfoList
          items={[
            { label: "Nome completo", value: details.fullName },
            { label: "CPF", value: maskCpf(details.cpf) },
            { label: "RG", value: details.rg ?? "—" },
            { label: "Data de nascimento", value: formatIsoDate(details.birthDate) },
            { label: "Telefone", value: formatPhone(details.phone) },
            { label: "E-mail (login)", value: details.email },
          ]}
        />
        <p className="mt-5 border-t pt-4 text-sm text-muted-foreground">
          Algum dado errado?{" "}
          <Link href="/area-do-cliente/suporte" className="font-medium text-brand-600 underline-offset-4 hover:underline">
            Abra uma solicitação
          </Link>{" "}
          com o assunto “Alteração de dados cadastrais”.
        </p>
      </Panel>

      <Panel title="Senha de acesso" description="Altere a senha usada para entrar na Área do cliente.">
        <div className="max-w-md space-y-5">
          {senha === "alterada" ? <FormAlert tone="success">Senha alterada com sucesso.</FormAlert> : null}
          <ChangePasswordForm forced={false} />
        </div>
      </Panel>
    </>
  );
}
